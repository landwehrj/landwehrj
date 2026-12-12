// The walk and its photo viewer are modal dialogs. Fullscreen their common
// document so the controls and the second dialog stay above the scene.
function createRiverDisplay(dialog) {
  const fullscreen=dialog.querySelector('#garden-fullscreen');
  const autoHide=dialog.querySelector('#garden-autohide');
  const notice=dialog.querySelector('#garden-notice');
  const key='lantern-river.display.v1';
  let idleTimer,noticeTimer,ownsFullscreen=false;
  try{
    const prefs=JSON.parse(localStorage.getItem(key));
    autoHide.checked=prefs?.hide!==false;
  }catch{}
  function notify(text){
    notice.textContent=text;
    notice.hidden=false;
    clearTimeout(noticeTimer);
    noticeTimer=setTimeout(()=>notice.hidden=true,3500);
  }
  function wake(){
    clearTimeout(idleTimer);
    dialog.classList.remove('garden-idle');
    if(autoHide.checked && dialog.open){
      idleTimer=setTimeout(()=>{
        if(dialog.matches('[aria-busy=true],.garden-paused') ||
          dialog.querySelector('.garden-settings-panel:not([hidden]),button:focus-visible,.garden-thumbstick[data-active],button:active,.garden-view[hidden],#garden-sit:not([hidden])'))return;
        dialog.classList.add('garden-idle');
      },4500);
    }
  }
  autoHide.addEventListener('change',()=>{
    wake();
    try{localStorage.setItem(key,JSON.stringify({hide:autoHide.checked}))}catch{}
  });
  for(const name of ['pointerdown','pointermove','pointerup','keydown','focusin','wheel'])
    dialog.addEventListener(name,wake,{passive:true});
  document.querySelector('#viewer').addEventListener('close',wake);

  // A restored desktop window can extend behind the taskbar. Keep the scene
  // edge to edge, but place its controls inside the visible work area.
  const desktop=matchMedia('(pointer: fine) and (display-mode: browser)');
  function fitControls(){
    let overlap=0;
    if(desktop.matches && !document.fullscreenElement){
      const workBottom=(screen.availTop ?? 0)+screen.availHeight;
      const covered=window.screenY+window.outerHeight-workBottom;
      // Window and screen coordinates can disagree across monitors or zoom
      // levels. Ignore offsets larger than a double-height taskbar.
      if(covered>0 && covered<=96)overlap=covered;
    }
    dialog.style.setProperty('--garden-overlap',Math.ceil(overlap)+'px');
  }
  window.addEventListener('resize',fitControls);
  window.addEventListener('focus',fitControls);
  desktop.addEventListener('change',fitControls);
  // Moving a window without resizing it doesn't fire a resize event.
  dialog.addEventListener('pointerenter',fitControls);
  fitControls();

  fullscreen.hidden=!document.fullscreenEnabled;
  async function toggleFullscreen(){
    if(fullscreen.hidden)return;
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else{
        await document.documentElement.requestFullscreen();
        ownsFullscreen=true;
      }
    }catch{notify('Fullscreen is unavailable in this browser.')}
  }
  fullscreen.addEventListener('click',toggleFullscreen);
  document.addEventListener('fullscreenchange',()=>{
    fitControls();
    const active=Boolean(document.fullscreenElement);
    if(!active)ownsFullscreen=false;
    fullscreen.setAttribute('aria-pressed',String(active));
    fullscreen.title=active?'Leave fullscreen (F)':'Fullscreen (F)';
    wake();
  });
  dialog.addEventListener('close',()=>{
    clearTimeout(idleTimer);
    notice.hidden=true;
    if(ownsFullscreen && document.fullscreenElement)document.exitFullscreen().catch(()=>{});
  });
  return {wake,notify,toggleFullscreen};
}

// WebGL still renders the scene. Only the final presentation uses WebGPU.
// Use the full 8-bit precision for dark colors and pack bright highlights
// into the upper part of the range for transfer to the float surface.
function createRiverHDR(source,floatFilm){
  const control=document.querySelector('#garden-hdr');
  const status=document.querySelector('#garden-hdr-status');
  const lights=document.querySelector('#garden-hdr-lights');
  const display=matchMedia('(dynamic-range: high)');
  const video=matchMedia('(video-dynamic-range: high)');
  const output=document.createElement('canvas');
  output.className='river-hdr';
  output.setAttribute('aria-hidden','true');
  const key='lantern-river.hdr';
  let device,context,pipeline,texture,binding,active=false,starting=false,failed=false;
  // Follow the display's HDR capability unless the visitor opted out.
  let wanted=true;
  try{
    wanted=localStorage.getItem(key)!=='off';
    const saved=Number(localStorage.getItem(key+'.lights'));
    if(saved>=1 && saved<=8)lights.value=saved;
  }catch{}
  function showLightLevel(){
    const label=lights.value+'×';
    lights.parentElement.querySelector('output').value=label;
    lights.setAttribute('aria-valuetext',label);
  }
  showLightLevel();
  lights.addEventListener('input',showLightLevel);
  lights.addEventListener('change',()=>{
    try{localStorage.setItem(key+'.lights',lights.value)}catch{}
  });
  control.closest('#garden-hdr-option').hidden=false;
  function unavailable(){
    if(!floatFilm)return 'High precision rendering unavailable.';
    if(!window.isSecureContext)return 'Requires HTTPS or localhost.';
    if(!display.matches && video.matches)return 'This browser reports HDR for video only.';
    if(!navigator.gpu)return 'WebGPU unavailable in this browser.';
    if(!display.matches)return 'No HDR canvas output detected. Check your browser and display settings.';
    if(!window.GPUCanvasContext?.prototype.getConfiguration)return 'This browser cannot confirm HDR canvas support.';
    if(failed)return 'HDR unavailable. Using standard output.';
    return '';
  }
  function stop(){
    active=false;
    output.remove();
    texture?.destroy();
    texture=binding=null;
    context?.unconfigure();
    device?.destroy();
    device=pipeline=null;
  }
  function fail(error){
    console.warn('HDR presentation unavailable',error);
    failed=true;
    stop();
    sync();
  }
  async function start(){
    starting=true;
    // Disabling a focused checkbox would send keyboard shortcuts outside the walk.
    if(document.activeElement===control)source.parentElement.focus({preventScroll:true});
    control.disabled=true;
    status.textContent='Preparing HDR…';
    try{
      context=output.getContext('webgpu');
      if(!context?.getConfiguration)throw Error('Cannot confirm extended tone mapping');
      const adapter=await navigator.gpu.requestAdapter();
      if(!adapter)throw Error('No compatible adapter');
      // Software adapters can accept configure() yet lose both graphics
      // contexts when the compositor requests its first float surface.
      if(adapter.info?.isFallbackAdapter || adapter.isFallbackAdapter ||
        /swiftshader|llvmpipe/i.test(adapter.info?.architecture || '')){
        throw Error('HDR requires hardware presentation');
      }
      const gpu=await adapter.requestDevice();
      device=gpu;
      gpu.lost.then(info=>{if(device===gpu)fail(info)});
      gpu.onuncapturederror=event=>{if(device===gpu)fail(event.error)};
      context.configure({device,format:'rgba16float',toneMapping:{mode:'extended'},alphaMode:'opaque'});
      if(context.getConfiguration()?.toneMapping?.mode!=='extended')throw Error('No extended tone mapping');
      const module=device.createShaderModule({code:`
        @group(0) @binding(0) var frame: texture_2d<f32>;
        @vertex fn vs(@builtin(vertex_index) index:u32)->@builtin(position) vec4f {
          let x=f32((index<<1u)&2u);
          let y=f32(index&2u);
          return vec4f(2.0*x-1.0,2.0*y-1.0,0.0,1.0);
        }
        @fragment fn fs(@builtin(position) p:vec4f)->@location(0) vec4f {
          let encoded=textureLoad(frame,vec2i(p.xy),0).rgb;
          // Invert the highlight compression in the WebGL combine pass.
          return vec4f(encoded+4.0*max(encoded-vec3f(0.6),vec3f(0.0)),1.0);
        }`});
      pipeline=await gpu.createRenderPipelineAsync({layout:'auto',
        vertex:{module,entryPoint:'vs'},
        fragment:{module,entryPoint:'fs',targets:[{format:'rgba16float'}]}
      });
      if(gpu===device)active=true;
    }catch(error){
      fail(error);
    }finally{
      starting=false;
      sync();
    }
  }
  function sync(){
    const reason=unavailable();
    if(starting)return;
    if(reason || !wanted){
      if(device || active)stop();
    }else if(!active){
      start();
      return;
    }
    control.checked=active;
    control.disabled=Boolean(reason);
    lights.parentElement.hidden=!active;
    status.textContent=reason || (active?'HDR active':'Experimental · Extra GPU work');
  }
  control.addEventListener('change',()=>{
    wanted=control.checked;
    try{localStorage.setItem(key,wanted?'on':'off')}catch{}
    sync();
  });
  display.addEventListener('change',sync);
  video.addEventListener('change',sync);
  sync();
  function present(){
    try{
      const {width,height}=source;
      if(!texture || output.width!==width || output.height!==height){
        texture?.destroy();
        output.width=width;output.height=height;
        texture=device.createTexture({size:[width,height],format:'rgba8unorm',
          usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING});
        binding=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),
          entries:[{binding:0,resource:texture.createView()}]});
      }
      device.queue.copyExternalImageToTexture({source},{texture},[width,height]);
      const commands=device.createCommandEncoder();
      const pass=commands.beginRenderPass({colorAttachments:[{
        view:context.getCurrentTexture().createView(),loadOp:'clear',storeOp:'store'
      }]});
      pass.setPipeline(pipeline);pass.setBindGroup(0,binding);pass.draw(3);pass.end();
      device.queue.submit([commands.finish()]);
      if(!output.isConnected)source.after(output);
      return true;
    }catch(error){fail(error);return false}
  }
  return {get active(){return active},get lightGain(){return active?lights.valueAsNumber:1},present};
}
