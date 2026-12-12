// Short-range screen-space occlusion. Reuse the film's resolved depth so the
// forest and all the instanced carpentry only need to be drawn once.
function createRiverAO(T,film,screenMaterial,control,supported){
  if(!supported)return {uniforms:{},shader:'float contactLight(vec2 uv){return 1.;}',render(){}};
  control.parentElement.hidden=false;
  const target=new T.WebGLRenderTarget(1,1,{depthBuffer:false,
    minFilter:T.NearestFilter,magFilter:T.NearestFilter});
  const depth={value:null},clip={value:new T.Vector2()},texel={value:new T.Vector2()};
  const uniforms={contactDepth:depth,contactRange:clip,contactMap:{value:target.texture},
    contactTexel:texel,contactEnabled:{value:false}};
  const common=`
    uniform sampler2D contactDepth;
    uniform vec2 contactRange;
    float viewDepth(vec2 uv){
      float z=texture2D(contactDepth,uv).r;
      return contactRange.x*contactRange.y/mix(contactRange.y,contactRange.x,z);
    }`;
  const pass=screenMaterial({contactDepth:depth,contactRange:clip,
    pixel:{value:new T.Vector2()},slope:{value:new T.Vector2()}},common+`
    varying vec2 screenUV;
    uniform vec2 pixel,slope;
    vec3 pointAt(vec2 uv){return vec3((2.*uv-1.)*slope,-1.)*viewDepth(uv);}
    vec3 derivative(vec3 p,vec2 uv,vec2 offset){
      vec3 a=pointAt(uv+offset)-p,b=p-pointAt(uv-offset);
      return abs(a.z)<abs(b.z)?a:b;
    }
    float horizon(vec3 delta,vec3 eye){
      float dist=max(.0001,length(delta));
      return mix(dot(delta,eye)/dist-.035,-1.,smoothstep(.09,.32,dist));
    }
    void main(){
      vec2 uv=(floor(screenUV/pixel)+.5)*pixel;
      vec3 p=pointAt(uv);
      if(p.z < -18.){gl_FragColor=vec4(1.);return;}
      vec3 eye=normalize(-p);
      vec3 normal=normalize(cross(derivative(p,uv,vec2(pixel.x,0.)),derivative(p,uv,vec2(0.,pixel.y))));
      float nv=max(.001,dot(normal,eye));
      float radius=min(64.,.16/(-p.z*pixel.y*slope.y));
      float light=0.,openSky=0.;
      // Integrate the visible cosine lobe between the two horizons of
      // each slice. Normalize by the same slice on an unobstructed plane.
      for(int i=0;i<3;i++){
        float angle=.26+float(i)*1.047198;
        vec2 axis=vec2(cos(angle),sin(angle));
        vec3 tangent=normalize(vec3(axis,0.)-eye*dot(axis,eye.xy));
        float nt=dot(normal,tangent),n=atan(nt,nv);
        vec2 h=vec2(-1.);
        for(int j=1;j<=3;j++){
          vec2 stepUV=floor(axis*(1.+radius*float(j*j)/12.)+.5)*pixel;
          h=max(h,vec2(horizon(pointAt(uv+stepUV)-p,eye),horizon(pointAt(uv-stepUV)-p,eye)));
        }
        vec2 limits=min(acos(clamp(h,-1.,1.)),1.570796+vec2(n,-n))*vec2(1.,-1.);
        vec2 arc=nv+2.*limits*nt-cos(2.*limits-n)*length(vec2(nv,nt));
        light+=.25*(arc.x+arc.y);
        openSky+=nv+n*nt;
      }
      float visibility=clamp(light/openSky,.56,1.);
      float z=-p.z*255./32.;
      gl_FragColor=vec4(mix(visibility,1.,smoothstep(9.,18.,-p.z)),floor(z)/255.,fract(z),1.);
    }`);
  // Depth-aware bilinear reconstruction keeps dark edges off the sky and water.
  const shader=common+`
    uniform sampler2D contactMap;
    uniform vec2 contactTexel;
    uniform bool contactEnabled;
    float contactLight(vec2 uv){
      if(!contactEnabled)return 1.;
      float z=viewDepth(uv);
      if(z>18.)return 1.;
      vec2 grid=uv/contactTexel-.5,f=fract(grid);
      float weight=.001,light=.001;
      for(int i=0;i<4;i++){
        vec2 k=vec2(float(i-2*(i/2)),float(i/2));
        vec3 tap=texture2D(contactMap,(floor(grid)+k+.5)*contactTexel).rgb;
        float delta=abs(z-32.*(tap.g+tap.b/255.));
        vec2 w=mix(1.-f,f,k);
        float a=w.x*w.y*(1.-smoothstep(.02,.05+.018*z,delta));
        light+=tap.r*a;
        weight+=a;
      }
      return light/weight;
    }`;
  function render(camera,drawPass){
    if(!control.checked)return;
    const scale=Math.min(.5,1152/Math.max(film.width,film.height));
    target.setSize(Math.max(1,Math.round(film.width*scale)),Math.max(1,Math.round(film.height*scale)));
    texel.value.set(1/target.width,1/target.height);
    clip.value.set(camera.near,camera.far);
    const projection=camera.projectionMatrix.elements;
    pass.uniforms.pixel.value.set(1/film.width,1/film.height);
    pass.uniforms.slope.value.set(1/projection[0],1/projection[5]);
    drawPass(pass,target);
  }
  function configure(){
    if(Boolean(film.depthTexture)===control.checked)return;
    film.dispose();
    film.depthTexture=depth.value=control.checked?new T.DepthTexture(1,1,T.UnsignedIntType):null;
    uniforms.contactEnabled.value=control.checked;
    if(!control.checked)target.dispose();
  }
  return {uniforms,shader,render,configure};
}
