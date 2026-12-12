// Ambient sounds share one context so muting or leaving silences both layers.
function createRiverAmbience(onChange) {
  const waterVolume=.048;
  let context, recording, foot=0;
  let enabled=false;
  let banks=[],boat,nextMix=0;

  // Short, softly gated calls and wood creaks. Schedule on the audio clock
  // so a slow frame doesn't stretch or repeat a note.
  function call(source,time,cricket){
    const tone=context.createOscillator(),gain=context.createGain();
    tone.type=cricket?'sine':'triangle';
    tone.connect(gain);gain.connect(source.output);
    const hz=cricket?3650+Math.random()*550:145+Math.random()*55;
    const length=cricket?.34:.58;
    tone.frequency.setValueAtTime(hz,time);
    tone.frequency.exponentialRampToValueAtTime(hz*(cricket?1.05:1.38),time+length*.65);
    tone.frequency.exponentialRampToValueAtTime(hz*.96,time+length);
    gain.gain.value=0;
    if(cricket){
      for(let i=0;i<4;i++){
        const at=time+.084*i;
        gain.gain.setValueAtTime(0,at);
        gain.gain.linearRampToValueAtTime(.004,at+.012);
        gain.gain.exponentialRampToValueAtTime(.00001,at+.064);
      }
    }else{
      for(const [offset,level] of [[0,0],[.09,.01],[.18,.004],[.22,.012],[.41,.003],[.58,0]])
        gain.gain.linearRampToValueAtTime(level,time+offset);
    }
    tone.start(time);tone.stop(time+length);
    tone.onended=()=>{tone.disconnect();gain.disconnect()};
  }
  function shoreSounds(){
    if(!context.createStereoPanner)return;
    const noise=context.createBuffer(1,context.sampleRate*6,context.sampleRate);
    const samples=noise.getChannelData(0);
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
    function emitter(offset){
      const pan=context.createStereoPanner(),output=context.createGain();
      output.gain.value=0;
      output.connect(pan);pan.connect(context.destination);
      function layer(buffer,frequency,rate){
        const source=context.createBufferSource(),gain=context.createGain();
        const filter=context.createBiquadFilter();
        source.buffer=buffer;source.loop=true;source.playbackRate.value=rate;
        source.loopEnd=buffer===recording?riverSounds.waterSeconds:buffer.duration;
        filter.type='bandpass';filter.frequency.value=frequency;filter.Q.value=.65;
        gain.gain.value=0;
        source.connect(filter);filter.connect(gain);gain.connect(output);
        source.start(0,offset%source.loopEnd);
        return gain.gain;
      }
      return {output,pan:pan.pan,layer,nextCall:context.currentTime+3+offset};
    }
    banks=[-1,1].map(side=>{
      const bank=emitter(side<0?0:2.7);
      return {...bank,side,waves:bank.layer(recording,780,1+side*.028),
        wind:bank.layer(noise,230,1+side*.08),leaves:bank.layer(noise,3600,1-side*.12)};
    });
    boat=emitter(1.1);
    boat.waves=boat.layer(recording,530,.93);
  }
  function listen(eye,yaw,indoors,berth,sceneTime){
    if(!enabled || !boat || context.currentTime<nextMix)return;
    const time=context.currentTime;
    nextMix=time+.08;
    const shelter=indoors?.42:1;
    function locate(source,x,z,range){
      const dx=x-eye.x,dz=z-eye.z;
      const distance=Math.hypot(dx,eye.y+.43,dz);
      const right=dx*Math.cos(yaw)-dz*Math.sin(yaw);
      const near=1/(1+(distance/range)**2);
      source.pan.setTargetAtTime(.94*right/Math.max(2,distance),time,.11);
      source.output.gain.setTargetAtTime(shelter*near,time,.18);
      return near;
    }
    for(const bank of banks){
      // Follow the bend of the bank so it also shifts front to back on turns.
      const x=riverShore.bankX(eye.z,bank.side);
      const slope=(riverShore.bankX(eye.z+2,bank.side)-riverShore.bankX(eye.z-2,bank.side))/4;
      const z=eye.z+Math.max(-6,Math.min(6,(eye.x-x)*slope/(1+slope*slope)));
      const bankX=riverShore.bankX(z,bank.side);
      const near=locate(bank,bankX,z,14);
      const gust=.29+.71*riverShore.gust(bankX,z,sceneTime);
      bank.waves.setTargetAtTime(.068+.024*gust,time,.27);
      bank.wind.setTargetAtTime(.013+.047*gust,time,.36);
      bank.leaves.setTargetAtTime((.008+.033*near)*gust,time,.14);
      if(time>bank.nextCall){
        call(bank,time,true);
        bank.nextCall=time+7+Math.random()*13;
      }
    }
    const close=locate(boat,berth.x,berth.z,4.1);
    boat.waves.setTargetAtTime(.12+.055*Math.sin(sceneTime*1.37),time,.22);
    if(time>boat.nextCall && close>.22){
      call(boat,time,false);
      boat.nextCall=time+9+Math.random()*12;
    }
  }

  function prepare() {
    context=new (window.AudioContext || window.webkitAudioContext)();
    context.onstatechange=onChange;
    const bytes=Uint8Array.from(atob(riverSounds.mp3),c=>c.charCodeAt(0));
    context.decodeAudioData(bytes.buffer).then(buffer=>{
      recording=buffer;
      const river=context.createBufferSource();
      river.buffer=recording;
      river.loop=true;
      river.loopEnd=riverSounds.waterSeconds;
      const waterGain=context.createGain();
      waterGain.gain.value=waterVolume;
      river.connect(waterGain);waterGain.connect(context.destination);river.start();
      shoreSounds();
      onChange();
    }).catch(()=>{
      enabled=false;
      recording=null;
      context.close().catch(()=>{});
      context=null;
      onChange();
    });
  }

  function start() {
    if(!window.AudioContext && !window.webkitAudioContext)return;
    enabled=true;
    if(!context)prepare();
    if(context.state!=='running')context.resume().then(onChange,onChange);
    onChange();
  }

  function step(indoors,fast) {
    if(!enabled || context?.state!=='running' || !recording)return;
    const sound=context.createBufferSource(), level=context.createGain();
    sound.buffer=recording;
    sound.playbackRate.value=(indoors?1.02:.97)+Math.random()*.05;
    level.gain.value=(indoors?.065:.082)*(fast?1.08:1);
    sound.connect(level);level.connect(context.destination);
    sound.start(0,riverSounds.firstStep+(foot++%4)*riverSounds.stepSpacing,riverSounds.stepSeconds);
    sound.onended=()=>{sound.disconnect();level.disconnect()};
  }

  function lantern(arrived) {
    if(!enabled || context?.state!=='running')return;
    const now=context.currentTime;
    if(arrived){
      // A single bell with soft, slightly inharmonic overtones.
      for(const [frequency,volume,decay] of [[880,.025,3.6],[1762,.007,2.2],[2650,.003,1]]){
        const tone=context.createOscillator(),level=context.createGain();
        tone.frequency.value=frequency;
        level.gain.setValueAtTime(0,now);
        level.gain.linearRampToValueAtTime(volume,now+.055);
        level.gain.exponentialRampToValueAtTime(.0001,now+decay);
        tone.connect(level);level.connect(context.destination);
        tone.start(now);tone.stop(now+decay);
      }
    }else{
      // Brief folds of paper opening in the breeze.
      const buffer=context.createBuffer(1,Math.ceil(context.sampleRate*.85),context.sampleRate);
      const samples=buffer.getChannelData(0);
      for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
      const noise=context.createBufferSource(),paper=context.createBiquadFilter(),level=context.createGain();
      noise.buffer=buffer;
      paper.type='bandpass';
      paper.frequency.setValueAtTime(2700,now);
      paper.frequency.exponentialRampToValueAtTime(960,now+.8);
      level.gain.setValueAtTime(0,now);
      for(const [offset,gain] of [[.06,.036],[.17,.009],[.26,.028],[.53,.006],[.84,0]])
        level.gain.linearRampToValueAtTime(gain,now+offset);
      noise.connect(paper);paper.connect(level);level.connect(context.destination);
      noise.start();
    }
  }

  return {start,step,lantern,listen,get playing(){return enabled && context?.state==='running' && Boolean(recording)},
    pause(){
      enabled=false;
      if(boat)for(const source of [...banks,boat]){
        const gain=source.output.gain;
        gain.cancelScheduledValues(context.currentTime);
        gain.value=0;
      }
      if(context)context.suspend().then(onChange,onChange);
    }
  };
}
