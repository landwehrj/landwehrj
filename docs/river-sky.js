// The horizon is shared by distant scenery, the sky dome and the lake.
const riverSky=(()=>{
  const atmosphere=`
    uniform vec3 deep,blue,mist,skyMoon;
    vec3 skyAtmosphere(vec3 d){
      float h=max(0.,d.y);
      float angle=max(0.,dot(d,skyMoon));
      float towardMoon=max(0.,dot(d.xz,normalize(skyMoon.xz)));
      float haze=exp(-h*3.45);
      vec3 sky=mix(deep,blue,haze*(.30+.64*pow(towardMoon,4.)));
      sky=mix(sky,mist,.73*exp(-h*12.));
      // Broad scattered light remains visible beyond the bright lunar aureole.
      return sky+vec3(.011,.019,.048)*pow(angle,8.)+vec3(.037,.053,.094)*pow(angle,56.);
    }`;

  // Pack two adjacent slices of periodic noise in R and G for trilinear
  // sampling with one filtered lookup, including on WebGL 1.
  function noiseTexture(T){
    const bytes=new Uint8Array(256*256*4);
    let seed=1982;
    for(let i=0;i<bytes.length;i+=4){
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      bytes[i]=seed>>>24;
    }
    for(let y=0;y<256;y++)for(let x=0;x<256;x++){
      bytes[4*(y*256+x)+1]=bytes[4*(((y+19)&255)*256+((x+37)&255))];
    }
    const texture=new T.DataTexture(bytes,256,256,T.RGBAFormat);
    texture.wrapS=texture.wrapT=T.RepeatWrapping;
    texture.minFilter=texture.magFilter=T.LinearFilter;
    texture.needsUpdate=true;
    return texture;
  }

  const noise=`
    uniform sampler2D skyNoiseMap;
    vec2 eddy(vec2 p){
      vec2 f=fract(p);
      return texture2D(skyNoiseMap,(floor(p)+f*f*(3.-2.*f)+.5)/256.).rg;
    }
    float grain(vec2 p){
      return eddy(p).x;
    }
    float billow(vec3 p){
      vec3 cell=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      vec2 uv=cell.xz+f.xz+vec2(37.,19.)*cell.y;
      vec2 slices=texture2D(skyNoiseMap,(uv+.5)/256.).rg;
      return mix(slices.x,slices.y,f.y);
    }
    float wisps(vec2 p){
      return .49*grain(p)+.27*grain(2.07*p+17.)+.16*grain(4.23*p-8.)+.08*grain(9.1*p);
    }`;

  // The lower bank crosses the sky faster than the cirrus above it.
  // Match these coordinates in the cached lighting and the fine moving edges.
  const wind=`
    const vec2 lowWind=vec2(.0085,.00225);
    const vec2 highWind=vec2(.0035,.00175);
    // Curve the layer away at low elevations so its texture doesn't
    // compress into parallel rows just above the tree line.
    vec2 cloudPlane(vec3 d){
      float h=max(0.,d.y);
      return d.xz/(.5*(h+sqrt(h*h+.18)));
    }
  `;
  const cloudShader=noise+wind+`
    varying vec2 screenUV;
    uniform float cloudTime;
    uniform bool volumetric;
    uniform vec3 toMoon;
    float envelope(vec3 p){
      float layer=(p.y-1.)/.28;
      return smoothstep(0.,.20,layer)*(1.-smoothstep(.49,1.,layer));
    }
    float body(vec3 s){
      vec3 rotated=vec3(.8*s.x-.6*s.z,s.y,.6*s.x+.8*s.z);
      return .68*billow(s)+.32*billow(rotated*2.09+21.);
    }
    const vec3 scale=vec3(2.65,3.5,2.85);
    float density(vec3 p,float feather){
      vec3 s=p*scale;
      // Fold the smaller lobes into scallops along the bank's boundary.
      float erosion=.115*abs(2.*billow(s*4.32)-1.)+.055*abs(2.*billow(s*9.1)-1.);
      return envelope(p)*smoothstep(.49-feather,.60+feather,body(s)-erosion+.034);
    }
    // Larger steps use just the broad lobes of the cloud. Stop sampling
    // as soon as the ray clears the top of this bank.
    float moonShadow(vec3 p){
      if(p.y>=1.28)return 0.;
      return envelope(p)*smoothstep(.48,.64,body(p*scale));
    }
    void main(){
      // Stereographic hemisphere, with no seam across the river.
      vec2 q=screenUV*2.-1.;
      float r=dot(q,q);
      vec3 d=vec3(2.*q.x,1.-r,2.*q.y)/(1.+r);
      if(d.y<.02){gl_FragColor=vec4(0.);return;}
      vec2 plane=cloudPlane(d);
      vec2 drift=plane*1.14-lowWind*cloudTime;
      vec2 curl=eddy(drift*3.7)-.5;
      vec2 lower=plane-lowWind*cloudTime+.16*curl;
      vec2 upper=plane-highWind*cloudTime;
      upper.y+=.19*grain(upper*2.6)+.045*grain(upper*8.);
      float high=smoothstep(.49,.78,wisps(upper*vec2(2.7,8.)+14.));
      // Broaden the density transition away from the moon's backlit rim.
      float feather=.042*(1.-smoothstep(.79,.986,dot(d,toMoon)));
      float opacity=0.,lit=0.;
      if(volumetric){
        vec3 ray=vec3(plane.x,1.,plane.y);
        vec3 stepRay=ray*(.28/12.);
        vec3 p=vec3(lower.x,1.,lower.y)+.5*stepRay;
        float thickness=min(.56,11.*length(stepRay));
        for(int i=0;i<12;i++){
          float mass=density(p,feather);
          if(mass>.001){
            // Short march toward the moon estimates how much light gets
            // through to this slice. Accumulate from front to back.
            float shadow=.56*density(p+toMoon*.035,feather)+.84*moonShadow(p+toMoon*.085)
                        +1.24*moonShadow(p+toMoon*.166)+1.52*moonShadow(p+toMoon*.275);
            float contribution=(1.-opacity)*(1.-exp(-mass*thickness));
            lit+=contribution*exp(-1.64*shadow);
            opacity+=contribution;
          }
          p+=stepRay;
        }
      }else{
        // Blend the middle slice with two softer silhouettes, skipping
        // the light march when volumetric clouds are disabled.
        vec3 ray=vec3(plane.x,1.,plane.y);
        vec3 center=vec3(lower.x,1.,lower.y)+ray*.14;
        opacity=.36*density(center,feather)+.31*moonShadow(center-.07*ray)+.27*moonShadow(center+.05*ray);
        lit=opacity*(1.-.93*moonShadow(center+toMoon*.074))*.56;
      }
      // The galactic dust lanes stay fixed while both cloud layers drift.
      float latitude=dot(d,normalize(vec3(.58,.65,.49)));
      float dust=wisps(d.xy*7.+d.z*4.);
      float band=latitude+.065*(dust-.5);
      float galaxy=exp(-41.*band*band)*(.22+.78*dust)
        *(1.-.75*exp(-440.*band*band)*wisps(d.yz*24.+d.x*9.));
      gl_FragColor=vec4(opacity,lit,high,galaxy);
    }`;

  const skyShader=atmosphere+noise+wind+`
    uniform sampler2D cloudsA,cloudsB;
    uniform float cloudMix,skyTime,meteor,hdrLights;
    uniform bool mirrorView;
    uniform vec2 meteorHeading;
    varying vec3 place;
    vec3 starSeed(vec2 id){
      vec3 p=fract(id.xyx*vec3(.1031,.1030,.0973));
      p+=dot(p,p.yzx+33.33);
      return fract((p.xxy+p.yzz)*p.zyx);
    }
    vec3 stars(vec2 grid,float dust){
      vec3 seed=starSeed(floor(grid));
      vec2 offset=fract(grid)-(.19+.62*seed.xy);
      float pixel=max(.0001,length(fwidth(grid))*.65);
      float size=.029+.019*seed.x+.036*smoothstep(.993,1.,seed.z);
      float width=max(size,pixel*.68);
      float power=clamp((seed.z-.965+.046*dust)/(.035+.046*dust),0.,1.);
      float sparkle=.91+.09*sin(skyTime*(.7+1.4*seed.y)+seed.x*56.);
      float core=exp(-dot(offset,offset)/(width*width));
      float glow=.065*exp(-dot(offset,offset)/(width*width*5.));
      vec3 tint=mix(vec3(.52,.71,1.),vec3(1.,.84,.67),seed.x*seed.x);
      return tint*(core+glow)*(.095+.69*power*power)*smoothstep(0.,.18,power)*sparkle*min(1.,size/width);
    }
    vec3 lunarFace(vec2 uv){
      float depth=sqrt(max(0.,1.-dot(uv,uv)));
      vec2 p=uv*(1.34-.34*depth);
      float relief=wisps(p*5.+7.);
      vec2 west=p+vec2(.33,-.22),east=p-vec2(.36,.19),south=p+vec2(.12,.27);
      float maria=.91*exp(-6.4*dot(west,west))+.85*exp(-10.*dot(east,east))
                 +.53*exp(-13.*dot(south,south));
      float dark=smoothstep(.34,.74,maria+(relief-.5)*.72);
      vec2 craterUV=p*7.5;
      vec3 seed=starSeed(floor(craterUV));
      float crater=length(fract(craterUV)-.3-.4*seed.xy)-(.06+.18*seed.z);
      float rock=.85+.28*(relief-.5)-.24*dark+.12*depth;
      rock+=.085*(exp(-900.*crater*crater)-1.+smoothstep(-.09,.0,crater));
      return vec3(.88,.94,1.)*rock*mix(1.,hdrLights,.8);
    }
    void main(){
      vec3 d=normalize(place);
      vec2 dome=d.xz/(1.+max(0.,d.y));
      vec2 uv=.5+.5*dome;
      vec4 layers=mix(texture2D(cloudsA,uv),texture2D(cloudsB,uv),cloudMix);
      float angle=max(0.,dot(d,skyMoon));
      float high=smoothstep(.08,.42,d.y);
      float clearView=smoothstep(183.,204.,-cameraPosition.z)
        *smoothstep(.87,.98,dot(d,normalize(vec3(0.,.24,-1.))));
      float screenClouds=smoothstep(.06,.29,d.y)*(1.-.86*clearView);
      float dust=layers.a*high*(1.-.82*clearView);
      vec3 c=skyAtmosphere(d);
      c+=vec3(.011,.014,.028)*dust*(.6+.75*grain(dome*143.));
      vec3 points=stars(dome*102.,dust)+.4*stars(dome*212.+17.,dust);
      c+=points*high*(1.-.73*clearView)*(1.-pow(angle,105.));
      float forward=dot(d.xz,-meteorHeading);
      if(meteor>=0. && meteor<1. && forward>.55){
        vec2 path=vec2(.44,-.106);
        vec2 skyPoint=vec2(dot(d.xz,vec2(meteorHeading.y,-meteorHeading.x)),d.y)/forward;
        vec2 toStar=skyPoint-(vec2(-.31,.552)+path*meteor);
        vec2 axis=normalize(path);
        float tail=dot(toStar,axis),side=abs(dot(toStar,vec2(axis.y,-axis.x)));
        float streak=exp(-side*620.-abs(tail)*(tail<0.?20.:460.))+.27*exp(-length(toStar)*103.);
        c+=vec3(.69,.79,1.)*streak*sin(meteor*3.14159)*sqrt(hdrLights);
      }
      // Resolve the fine filaments on every frame. Wind moves them past
      // fixed stars even between updates of the lower-resolution cloud maps.
      vec2 plane=cloudPlane(d);
      vec2 upper=plane-highWind*skyTime;
      vec2 lower=plane*1.14-lowWind*skyTime;
      // Near the horizon a single pixel covers many fine strands.
      vec2 footprint=fwidth(plane);
      float span=max(footprint.x,footprint.y);
      float fine=1.-smoothstep(.006,.021,span);
      float medium=1.-smoothstep(.016,.052,span);
      lower+=.16*(eddy(lower*3.7)-.5);
      // Displace the optical depth and lighting together, leaving the
      // upper wisps and the stars fixed in their own coordinate systems.
      vec2 roll=eddy(lower*11.)-.5;
      vec2 fold=eddy(lower*24.+roll*.82)-.5;
      vec2 fringe=eddy(lower*55.+fold*.9)-.5;
      vec2 turbulence=medium*(roll+.61*fold)+fine*.38*fringe;
      vec2 edgeUV=uv+.007*turbulence*screenClouds;
      vec2 bank=mix(texture2D(cloudsA,edgeUV).rg,texture2D(cloudsB,edgeUV).rg,cloudMix);
      float detail=.5+.31*turbulence.x+.19*fine*(grain(lower*125.+fringe)-.5);
      float fibers=mix(.5,grain(upper*vec2(16.,64.)+grain(upper*10.)*3.),fine);
      float cirrus=layers.b*screenClouds*(.48+fibers);
      float density=bank.r;
      float scattered=pow(angle,7.);
      float edge=density+mix(1.45,2.4,scattered)*(detail-.5)*density*(1.-density);
      float cloud=screenClouds*mix(edge,smoothstep(.02,1.,edge),.32+.68*scattered);
      float aureole=pow(angle,52.);
      vec3 silver=vec3(.125,.164,.226)*(.095+scattered);
      c=mix(c,vec3(.012,.021,.048)+silver*.43,.24*cirrus);
      // Diffuse skylight still reaches the blue underside of thick clouds.
      vec3 ambient=vec3(.007,.012,.026)*(.72+scattered*(.58+.86*detail));
      ambient+=vec3(.003,.006,.013)*density*(.57+.86*detail);
      c=mix(c,ambient,cloud);
      // Backlighting peaks in thin, partly transparent curls. The dense
      // interior receives only the light from the shadow march.
      float lining=4.*cloud*(1.-cloud);
      float direct=bank.g*screenClouds*(.47+1.07*detail);
      c+=silver*direct+vec3(.44,.55,.69)*lining*(.009+.045*scattered+.42*aureole)*(.34+2.5*direct);
      // Direct light has a shorter path through the thin upper layer.
      // Apply its extinction separately from the dim ambient sky.
      // The lake resolves the lunar disc as specular glints on its waves.
      // Only the clouds and broad atmospheric glow belong in the mirror.
      if(!mirrorView && angle>.97){
        vec3 across=normalize(cross(vec3(0.,1.,0.),skyMoon));
        vec3 up=cross(skyMoon,across);
        vec2 lunar=vec2(dot(d,across),dot(d,up))/.018;
        float radius=length(lunar);
        float rim=max(.012,fwidth(radius)*.64);
        float disc=1.-smoothstep(1.-rim,1.+rim,radius);
        float transmission=exp(-.24*cloud-.10*cirrus);
        float halo=exp(-.61*max(0.,radius-1.));
        c+=vec3(.15,.18,.24)*halo*transmission*sqrt(hdrLights);
        if(disc>0.)c=mix(c,lunarFace(lunar)*transmission,disc);
      }
      gl_FragColor=vec4(c,1.);
      #include <encodings_fragment>
    }`;

  function create(T,uniforms,compact,screenMaterial){
    const skyNoiseMap={value:noiseTexture(T)};
    const size=compact?384:768;
    const maps=[0,1,2].map(()=>new T.WebGLRenderTarget(size,size,{depthBuffer:false}));
    const pass=screenMaterial({skyNoiseMap,toMoon:uniforms.skyMoon,cloudTime:{value:0},volumetric:{value:false}},cloudShader);
    const cloudsA={value:null},cloudsB={value:null},cloudMix={value:0};
    const mesh=new T.Mesh(new T.SphereGeometry(1,48,24),new T.ShaderMaterial({
      side:T.BackSide,depthWrite:false,toneMapped:false,extensions:{derivatives:true},
      uniforms:{...uniforms,skyNoiseMap,cloudsA,cloudsB,cloudMix,mirrorView:{value:false}},
      vertexShader:`varying vec3 place;
        void main(){
          place=position;
          gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
          gl_Position.z=gl_Position.w;
        }`,
      fragmentShader:skyShader
    }));
    // Draw last among opaque surfaces so covered sky pixels can fail depth early.
    mesh.renderOrder=100;
    mesh.frustumCulled=false;

    // Interpolate between two complete hemispheres. Build the next map
    // in strips over the interval so the volume march doesn't hitch on turns.
    const interval=.45;
    let previous=-1,rows=0;
    function drawRows(tick,start,finish,drawPass){
      const target=maps[tick%3];
      target.scissorTest=true;
      target.scissor.set(0,start,size,finish-start);
      pass.uniforms.cloudTime.value=tick*interval;
      drawPass(pass,target);
    }
    function update(time,volumetric,drawPass){
      const tick=Math.floor(time/interval);
      const fraction=time/interval-tick;
      if(tick!==previous || pass.uniforms.volumetric.value!==volumetric){
        if(previous>=0 && tick===previous+1 && pass.uniforms.volumetric.value===volumetric){
          if(rows<size)drawRows(tick+1,rows,size,drawPass);
        }else{
          pass.uniforms.volumetric.value=volumetric;
          drawRows(tick,0,size,drawPass);
          drawRows(tick+1,0,size,drawPass);
        }
        cloudsA.value=maps[tick%3].texture;
        cloudsB.value=maps[(tick+1)%3].texture;
        previous=tick;
        rows=0;
      }
      const finish=Math.ceil(fraction*size);
      if(finish>rows){
        drawRows(tick+2,rows,finish,drawPass);
        rows=finish;
      }
      cloudMix.value=fraction;
    }
    return {mesh,update,cloudUniforms:{cloudsA,cloudsB,cloudMix}};
  }
  return {atmosphere,create};
})();
