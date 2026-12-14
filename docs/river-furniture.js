// River-scale furniture, in metres. Local +Z faces the visitor, +Y is up.
function createRiverFurniture(T,{scene,reflected,color,seedRandom,batch,poolGeo,contact,bounceBox}){
  const random=seedRandom(),tau=2*Math.PI;
  const {cos,sin,abs,pow,exp}=Math;
  const vec=p=>new T.Vector3(...p);
  const clamp=x=>Math.min(1,Math.max(0,x));

  // A periodic height field provides the normal and the variation in both
  // reflectance and roughness. Use the same surface scale on adjoining panels.
  function finish(kind,roughness,strength,metalness=0){
    const n=256,field=new Float32Array(n*n);
    const grain=new Uint8Array(n*n*4),normals=new Uint8Array(n*n*4);
    const pile=kind==='pile',woven=kind==='cloth';
    const index=(x,y)=>(y&255)*n+(x&255);
    for(let i=0;i<field.length;i++)field[i]=random();
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const i=index(x,y);
      const warp=cos(x*tau/4),weft=cos(y*tau/4);
      const thread=.5+.22*(warp+weft)+.11*sin((x+y)*tau/8);
      field[i]=woven?.54*thread+.46*field[i]:field[i];
    }
    if(pile){
      // Short, tangled loops of carpet rather than a regular textile weave.
      for(let i=0;i<12500;i++){
        const x=random()*n,y=random()*n,a=random()*tau,v=.12+random()*.88;
        for(let j=0;j<7;j++){
          const k=index(Math.floor(x+j*cos(a+j*.1)),Math.floor(y+j*sin(a+j*.1)));
          field[k]=v*(.62+.38*sin(j*.52));
        }
      }
    }
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const k=index(x,y),i=4*k;
      const l=field[index(x-1,y)],r=field[index(x+1,y)],u=field[index(x,y-1)],d=field[index(x,y+1)];
      const h=.5*field[k]+.125*(l+r+u+d);
      const tone=clamp(1-(pile?1.12:woven?.35:.26)*(1-h));
      grain[i]=grain[i+1]=grain[i+2]=255*tone;
      const nx=(l-r)*strength,ny=(u-d)*strength,len=127/Math.hypot(nx,ny,1);
      normals[i]=128+nx*len;normals[i+1]=128+ny*len;normals[i+2]=128+len;
      normals[i+3]=grain[i+3]=255;
    }
    function texture(data){
      const map=new T.DataTexture(data,n,n,T.RGBAFormat);
      map.wrapS=map.wrapT=T.RepeatWrapping;
      map.generateMipmaps=true;map.minFilter=T.LinearMipMapLinearFilter;map.magFilter=T.LinearFilter;
      map.needsUpdate=true;
      return map;
    }
    const map=texture(grain);
    // The dark spaces between carpet loops are just as matte as their tips.
    return new T.MeshStandardMaterial({map,normalMap:texture(normals),roughnessMap:pile?null:map,vertexColors:true,
      roughness,metalness});
  }
  const cloth=finish('cloth',1,.69),pile=finish('pile',1,1.08);
  const leather=finish('leather',.68,.32),metal=finish('metal',.48,.16,.58);
  const windowCenter=new T.Vector2();
  cloth.userData.fabric=pile.userData.fabric=true;

  // Combine the parts of each prop by finish. A caster, a stitch or a carpet
  // tuft adds vertices, without adding a separate draw call or scene node.
  function model(){
    const parts=new Map();
    function add(geo,mat,tint,at=[0,0,0],angles=[0,0,0]){
      if(!parts.has(mat))parts.set(mat,{p:[],n:[],c:[],uv:[],idx:[]});
      const {p,n,c,uv,idx}=parts.get(mat),base=p.length/3;
      geo.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...angles,'YXZ')));
      const {position,normal,uv:tex,shade}=geo.attributes;
      const dye=color(tint);
      for(let i=0;i<position.count;i++){
        p.push(position.getX(i)+at[0],position.getY(i)+at[1],position.getZ(i)+at[2]);
        n.push(normal.getX(i),normal.getY(i),normal.getZ(i));
        const v=shade?shade.getX(i):1;
        c.push(dye.r*v,dye.g*v,dye.b*v);
        uv.push(tex.getX(i),tex.getY(i));
      }
      const count=geo.index?geo.index.count:position.count;
      for(let i=0;i<count;i++)idx.push(base+(geo.index?geo.index.getX(i):i));
    }
    function build(){
      const group=new T.Group();
      for(const [mat,{p,n,c,uv,idx}] of parts){
        const geo=new T.BufferGeometry();
        for(const [name,list,size] of [['position',p,3],['normal',n,3],['color',c,3],['uv',uv,2]])
          geo.setAttribute(name,new T.Float32BufferAttribute(list,size));
        geo.setIndex(idx);
        group.add(reflected(new T.Mesh(geo,mat)));
      }
      return group;
    }
    return {add,build};
  }
  function place(group,x,z,angle){
    group.position.set(x,0,z);group.rotation.y=angle;scene.add(group);
  }
  function grid(cols,rows,sample){
    const geo=new T.BufferGeometry(),p=[],uv=[],shade=[],indices=[];
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const [x,y,z,u,v,value=1]=sample(i/cols,j/rows);
      p.push(x,y,z);uv.push(u,v);shade.push(value);
      if(i<cols && j<rows){
        const a=j*(cols+1)+i,b=a+cols+1;
        indices.push(a,a+1,b,b,a+1,b+1);
      }
    }
    geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geo.setAttribute('shade',new T.Float32BufferAttribute(shade,1));
    geo.setIndex(indices);geo.computeVertexNormals();
    return geo;
  }
  function cord(m,mat,tint,points,radius,closed=false,at,angles){
    const path=new T.CatmullRomCurve3(points.map(vec),closed);
    const count=points.length>12?points.length:points.length*(radius<.004?1:3);
    m.add(new T.TubeGeometry(path,count,radius,6,closed),mat,tint,at,angles);
  }
  function spindle(m,mat,tint,at,r,h,tilt=0,angle=0,r2=r){
    m.add(new T.CylinderGeometry(r,r2,h,20),mat,tint,at,[tilt,angle,0]);
  }
  const ring=(count,point)=>Array.from({length:count},(_,i)=>point(tau*i/count));
  // Rounded rectangular sections with smooth curvature through the corners.
  function outline(a,power){
    const x=sin(a),z=cos(a),r=pow(abs(x)**power+abs(z)**power,-1/power);
    return [r*x,r*z];
  }
  function cushion(m,mat,tint,at,size,{angles,edge,shape=4,soft=false,warp}={}){
    const [w,h,d]=size;
    function point(a,b){
      const [sx,sz]=outline(a,shape);
      const radius=pow(Math.max(0,cos(b)),soft?.79:.46);
      const x=sx*radius,z=sz*radius,y=sin(b);
      const p=[x*w/2,y*h/2,z*d/2];
      if(warp)warp(p,x,y,z);
      return p;
    }
    const geo=grid(soft?64:40,soft?24:16,(u,v)=>{
      const a=tau*u,b=(v-.5)*Math.PI,[x,y,z,ao=1]=point(a,b);
      // Unfold each face out to the welt. A flat projection collapses the
      // weave to stripes where the cloth turns down the side of the seat.
      const [sx,sz]=outline(a,shape);
      const roll=.45*h*(1-abs(sin(b)));
      const scale=mat===cloth?3.25:2.6;
      return [x,y,z,(x+roll*sx**3)*scale,(z+roll*sz**3)*scale,ao*(.56+.44*clamp(.64+sin(b)))];
    });
    m.add(geo,mat,tint,at,angles);
    if(edge)cord(m,mat,edge,ring(76,a=>point(a,0)),.0032,true,at,angles);
  }
  function pillowSet(m,base){
    cushion(m,cloth,'#99ad76',[0,base+.05,.14],[.809,.156,.527],{
      shape:7,edge:'#738855',warp(p,x,y,z){
        // Tuck the two rear corners between the bolsters and arm brackets.
        const rear=clamp(.5-.5*z);
        p[0]*=1-.16*rear**3;
        p[2]+=.068*x*x*rear**2;
        p[1]+=.005*sin(27*x+7*z)*z**6-.027*(1-x*x)*(1-z*z);
        p[3]=.54+.46*clamp((abs(x)**6+abs(z)**6)*1.8);
      }
    });
    // The pillowcase has two panels sewn around a pinched edge. Keep the
    // underside nearly level and pull the cloth towards the sleeping hollow.
    const at=[0,base,.112],angles=[0,-.053,0];
    function panel(x,z,top){
      const corner=(x*z)**4;
      const hollow=exp(-3*((x+.12)**2+1.35*(z-.06)**2));
      const fill=pow(Math.max(0,(1-x**4)*(1-z**4)),.46);
      const crease=.006*sin(32*z+4*x+1.4*sin(7*z))+.003*sin(69*z-9*x);
      const fold=crease*abs(x)**2+.005*sin(29*x+4*z)*z**4;
      const seam=.151+.037*corner+.015*x+.011*sin(4*x+z)-.016*z;
      const loft=top?.126-.143*hollow+.015*x:-.071-.018*corner;
      const rear=clamp(.5-.5*z);
      return [.389*x*(1+.042*corner+.013*sin(8*z)-.047*z**4-.09*rear**3),
        seam+fill*loft+fold,.302*z*(1+.07*corner+.024*sin(5*x))+.085*rear**2,x,z,
        top?.79+.21*fill-.39*hollow+fold*7:.31];
    }
    for(const top of [true,false]){
      const n=top?56:24;
      m.add(grid(n,n,(u,v)=>panel(-cos(u*Math.PI),(top?1:-1)*cos(v*Math.PI),top)),
        cloth,'#f1ead9',at,angles);
    }
    const seam=[];
    for(let i=0;i<4;i++)for(let j=0;j<24;j++){
      const u=j/12-1;
      seam.push(panel([u,1,-u,-1][i],[1,-u,-1,u][i],true).slice(0,3));
    }
    cord(m,cloth,'#d0bfa3',seam,.003,true,at,angles);
    for(let i=0;i<7;i++){
      const x=random()-.52,z=random()-.5,angle=random()*tau;
      const points=[0,.5,1].map(t=>{
        const p=panel(x+t*.065*cos(angle),z+.061*t*sin(angle)+.014*sin(t*Math.PI),true);
        p[1]+=.0013;
        return p.slice(0,3);
      });
      cord(m,cloth,['#b8a68f','#cca87d','#ffffff'][i%3],points,.00032,false,at,angles);
    }
  }
  function officeChair(early){
    const m=model(),shell=early?'#35353a':'#938f8d',mat=early?leather:cloth;
    const frame='#38383c',trim='#565457',thread=early?'#675d53':'#ada095';
    for(let i=0;i<5;i++){
      const a=tau*i/5,radial=(r,y)=>[sin(a)*r,y,cos(a)*r];
      cord(m,metal,trim,[radial(0,.165),radial(.11,.16),radial(.29,.119),radial(.377,.099)],.026);
      const [x,,z]=radial(.377,0),turn=a+.58;
      spindle(m,metal,frame,[x,.081,z],.024,.061);
      for(const side of [-1,1]){
        const wheel=(d)=>[x+side*d*cos(turn),.042,z-side*d*sin(turn)];
        spindle(m,leather,'#29292d',wheel(.017),.042,.024,Math.PI/2,turn+Math.PI/2);
        spindle(m,metal,'#727077',wheel(.03),.024,.004,Math.PI/2,turn+Math.PI/2);
        spindle(m,metal,'#333235',wheel(.033),.011,.005,Math.PI/2,turn+Math.PI/2);
      }
    }
    spindle(m,metal,frame,[0,.205,0],.055,.19,0,0,.075);
    spindle(m,metal,'#b9b8b2',[0,.316,0],.034,.099);
    spindle(m,metal,frame,[0,.351,0],.135,.064);
    cord(m,metal,frame,[[.04,.326,.02],[.23,.31,.04],[.34,.32,.043]],.012);
    cushion(m,leather,frame,[.342,.32,.043],[.131,.031,.054]);
    cushion(m,mat,shell,[0,.418,0],[.84,.148,.72],{edge:trim,shape:5});
    const rake=Math.PI/2-.13;
    const back={angles:[rake,0,0],warp(p,x,y,z){
      p[1]+=.062*x*x+.015*cos(5*z);
      p[0]*=.94+.06*z*z;
    }};
    cushion(m,mat,shell,[0,early?.79:.754,-.323],[.833,.144,early?.852:.724],{
      ...back,edge:early?trim:null
    });
    for(const sign of [-1,1]){
      const upper=sign>0;
      cushion(m,mat,shell,[0,early?.823+sign*.183:.785+sign*.155,-.233-sign*.031],[.616,.165,early?.392:.337],{
        angles:back.angles,shape:6,warp(p,x,y,z){
          p[1]+=.041*x*x+.012*sin(14*z+2*x)*x**4;
          p[2]+=.032*(1-x*x);
          p[3]=1-.33*abs(x)**4-.24*(upper?Math.max(0,z):Math.max(0,-z))**4;
        }
      });
    }
    for(const s of [-1,1]){
      cushion(m,mat,shell,[s*.337,early?.817:.767,-.203],[.177,.194,early?.767:.633],{
        angles:[rake,s*.19,s*.05],edge:thread,warp(p,x,y,z){p[1]+=.012*sin(5*z)+.004*sin(39*z)*x*x}
      });
      const x=s*.47;
      cord(m,leather,frame,[[s*.36,.399,-.226],[x,.452,-.19],[x,.636,-.193],[x,.683,-.135]],.032);
      if(early)cord(m,leather,frame,[[x,.68,.21],[x,.59,.235],[s*.419,.424,.201]],.031);
      cushion(m,mat,shell,[x,.696,.007],[.112,.087,.547],{
        shape:5,angles:[-.07,0,0],edge:trim,warp(p,x,y,z){p[1]+=.022*z*z}
      });
    }
    if(early){
      // White piping around the dark inset pad in the 2012 photograph.
      cushion(m,cloth,'#544640',[0,.514,.061],[.759,.101,.617],{
        edge:'#fff3db',shape:5,warp(p,x,y,z){p[1]+=.044*x*x-.021*(1-z*z)}
      });
      cushion(m,cloth,'#69564b',[0,.553,.079],[.555,.062,.508],{
        edge:'#eadbc6',soft:true,warp(p,x,y,z){p[1]+=.034*x*x-.027*(1-z*z)}
      });
      for(let i=0;i<3;i++){
        const x=-.153+i*.011;
        cord(m,leather,'#987d66',[[x,.441,.355],[x+.006,.418,.361],[x+.016,.392,.358]],.0014);
      }
    }else{
      // In photo 9 she sleeps across the full width of the padded headrest.
      cushion(m,cloth,shell,[0,1.169,-.276],[.866,.349,.352],{
        angles:back.angles,shape:5,edge:'#807975',warp(p,x,y,z){
          const gather=.006*sin(17*z+3*y)+.003*sin(28*z-4*y);
          p[0]*=1+.042*z+gather*x**4;
          p[1]+=.025*x*x+gather*x**4*(.2+.8*abs(y));
          p[2]+=.018*exp(-4*(x+.18)**2)*Math.max(0,-z)**3;
          p[3]=1-.2*Math.max(0,z)**3-.10*x**4;
        }
      });
      pillowSet(m,.485);
    }
    return m.build();
  }
  const chairs=new Map();
  function chair(x,z,angle,early=false){
    if(!chairs.has(early))chairs.set(early,officeChair(early));
    const instance=chairs.get(early).clone();
    if(!early)instance.scale.y=.945;
    place(instance,x,z,angle);
    batch(poolGeo,contact,x,.005,z,1.42,1,1.4);
    for(let i=0;i<5;i++){
      const a=angle+tau*i/5;
      batch(poolGeo,contact,x+.377*sin(a),.003,z+.377*cos(a),.19,1,.19);
    }
    bounceBox(leather,x,.44,z,.77,.16,.6,angle);
  }

  function basket(m,cx,base,cz,r,h){
    const tan='#f1d4aa';
    // Follow the carpet continuously under the lip and down into the bowl.
    const profile=[[.002,0,.46],[.82,0,.64],[.95,.04,.78],[.99,.15,.89],[1,.44,1],
      [1,.77,1],[.988,.92,1],[.956,.99,1],[.909,1,1],[.856,.95,.88],
      [.827,.84,.73],[.818,.49,.47],[.77,.22,.31],[.55,.19,.24],[.002,.19,.22]];
    function surface(a,radius,y){
      const waviness=.009*sin(5*a+.5)+.007*sin(11*a)+.005*cos(19*a+3*y);
      const lip=1-.19*pow(Math.max(cos(a-.24),0),6)+.038*sin(3*a);
      return [cx+r*radius*sin(a)*(1+waviness),base+h*y*lip,cz+r*radius*cos(a)*(1+waviness)];
    }
    m.add(grid(100,profile.length-1,(u,v)=>{
      const [radius,y,ao]=profile[Math.round(v*(profile.length-1))];
      return [...surface(u*tau,radius,y),u*6,v*2.1,ao];
    }),pile,tan);
    // Small tufts break the silhouette at the edge. Shorten the front nap
    // where her paws would brush the carpet on the way in.
    const fuzz=new T.BufferGeometry(),p=[],uv=[],index=[],shade=[];
    for(let i=0;i<2400;i++){
      const a=random()*tau,top=random()<.54;
      const [x,y,z]=surface(a,top?.863+.12*random():.991,top?.964:.12+random()*.81);
      const len=(.008+.02*random())*(1-.38*Math.max(0,cos(a))),w=.0038+random()*.004;
      const tilt=(random()-.5)*.017,k=p.length/3;
      const dx=cos(a)*w,dz=-sin(a)*w,reach=top?.005:len;
      p.push(x-dx,y,z-dz,x+dx,y,z+dz,x+reach*sin(a)+tilt,y+(top?len:.012),z+reach*cos(a));
      uv.push(0,0,.03,0,.015,.08);shade.push(.43,.53,.85+.6*random());
      index.push(k,k+1,k+2,k+2,k+1,k);
    }
    fuzz.setIndex(index);
    fuzz.setAttribute('position',new T.Float32BufferAttribute(p,3));
    fuzz.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    fuzz.setAttribute('shade',new T.Float32BufferAttribute(shade,1));
    // The nap takes its lighting from the rounded surface underneath.
    const normals=[];
    for(let i=0;i<p.length;i+=3){
      const v=new T.Vector3(p[i]-cx,(p[i+1]-base)*.97,p[i+2]-cz).normalize();
      normals.push(v.x,v.y,v.z);
    }
    fuzz.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    m.add(fuzz,pile,tan);
    cushion(m,pile,'#bfccd0',[cx,base+h*.41,cz],[1.65*r,.51*h,1.65*r],{
      shape:2,soft:true,warp(p,x,y,z){
        p[1]+=h*(.29*x*x-.27*exp(-3*(x*x+z*z))+.06*sin(10*x+5*z));
      }
    });
  }

  // The carpet wraps a rigid board. Keep the same pile scale on the top,
  // sides and rounded edges, with flat faces for the posts and the print.
  function platform(w,h,d,base){
    const nx=base?36:16,nz=base?26:16;
    const geo=new T.BoxGeometry(1,1,1,nx,6,nz);
    const {position,normal,uv}=geo.attributes,shade=new T.BufferAttribute(new Float32Array(position.count),1);
    const radius=.028,n=new T.Vector3(),p=new T.Vector3();
    // Reserve two segments per edge for the quarter-round.
    const core=(t,steps)=>Math.max(-1,Math.min(1,t*2*steps/(steps-4)));
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i);
      const a=core(p.x,nx),b=core(p.y,6),c=core(p.z,nz);
      n.set((p.x-.5*a)*nx+a*2,(p.y-.5*b)*6+b*2,(p.z-.5*c)*nz+c*2).normalize();
      p.set(a*(w/2-radius),b*(h/2-radius),c*(d/2-radius)).addScaledVector(n,radius);
      const u=normal.getX(i)?p.z:p.x,v=normal.getY(i)?p.z:p.y;
      uv.setXY(i,3*u,3*v);
      position.setXYZ(i,p.x,p.y,p.z);
      normal.setXYZ(i,n.x,n.y,n.z);
      let value=.74+.26*n.y;
      if(base && n.y>0){
        const mouse=exp(-((p.x+.06)**2/.009+(p.z-.205)**2/.003));
        const posts=exp(-((Math.min(abs(p.x-.24),abs(p.x+.329))**2+p.z**2)/.027));
        value*=1-.76*mouse-.78*posts;
      }
      shade.setX(i,value);
    }
    return geo.setAttribute('shade',shade);
  }

  function tower(x,z,angle){
    const m=model(),sand='#dbc39f';
    m.add(platform(1.22,.106,.775,true),pile,sand,[0,.053,0]);
    for(const [cx,top] of [[-.329,.66],[.24,.965]]){
      // Fraying stays in the rope surface, with a few flattened, lighter turns.
      const turns=Math.round((top-.1)/.015);
      m.add(grid(24,turns*4,(u,v)=>{
        const a=tau*u,wear=exp(-((v-.48)**2)/.021)*Math.max(0,cos(a));
        const scuff=wear*(.5+.28*sin(7*a+47*v)+.22*cos(11*a-21*v));
        const ridge=cos(tau*(turns*v-u)+.6*scuff);
        const r=.091+.0028*ridge*(1-.55*scuff)+.001*scuff*sin(9*a+149*v);
        return [cx+r*sin(a),.095+(top-.095)*v,r*cos(a),1.7*u,v*3,
          (.77+.22*ridge+.08*random()+.15*scuff)*(.56+.44*clamp(12*Math.min(v,1-v)))];
      }),cloth,'#daba8a');
      for(const y of [.118,top-.018])spindle(m,pile,sand,[cx,y,0],.104,.052);
    }
    m.add(platform(.54,.096,.586,false),pile,sand,[-.335,.695,0]);
    basket(m,.24,.949,0,.38,.285);
    // A small felt mouse, threadbare ears and a loose cotton tail.
    m.add(new T.SphereGeometry(1,20,12).scale(.077,.043,.04),cloth,'#ac9b87',[-.06,.143,.205]);
    for(const s of [-1,1]){
      m.add(new T.SphereGeometry(1,12,8).scale(.017,.02,.008),cloth,'#ce8c74',[-.092,.18,.205+s*.021]);
      m.add(new T.SphereGeometry(.006,8,6),leather,'#322327',[-.116,.151,.205+s*.026]);
    }
    cord(m,cloth,'#b58669',[[.008,.139,.205],[.073,.108,.214],[.144,.108,.298],[.221,.108,.283]],.004);
    place(m.build(),x,z,angle);
    bounceBox(cloth,x,.052,z,1.13,.091,.71,angle);
    bounceBox(pile,x+.24*cos(angle),1.027,z-.24*sin(angle),.55,.135,.55,angle);
  }

  function bedding(x,z,angle,bed){
    const m=model();
    if(bed)basket(m,0,.412,0,.32,.19);
    else{
      for(let i=0;i<3;i++){
        const at=[.014*sin(i*4),.452+i*.065,0],angles=[0,.034*(i-1),0];
        cushion(m,pile,i===1?'#98a4b0':'#bbb6aa',at,[.761,.084,.47],{
          shape:10,angles,edge:'#867a6d',warp(p,x,y,z){p[1]+=.008*sin(8*x+z)+.003*cos(z*16)}
        });
      }
    }
    place(m.build(),x,z,angle);
  }

  function windowSeat(x,z,angle){
    windowCenter.set(x,z);
    const m=model();
    cushion(m,cloth,'#f9eed6',[0,.5,0],[1.653,.204,.755],{
      shape:8,soft:true,edge:'#aa9271',warp(p,x,y,z){
        const hollow=exp(-5*((x+.3)**2+z*z*.52));
        p[1]-=.065*hollow*(.6+.4*y);
        p[1]+=.011*sin(31*x-2*z)*z**4+.008*sin(17*z+2*x)*x**4;
        p[3]=1-.28*hollow+.12*(1-z);
      }
    });
    // A folded throw follows the cushion over the rolled front and hangs
    // clear of the bench. Continue the hand-stitched stripes round the bend.
    function drape(u,v){
      const a=Math.min(1,Math.max(0,(v-.54)/.19))*Math.PI/2;
      const folds=.012*sin(21*u+v*2+sin(7*u))+.007*sin(42*u-3*v+1.6*sin(6*v+7*u))
        +.003*cos(79*u+v)+.005*sin(13*u+5*v);
      const radius=.125+folds;
      const z=-.31+Math.min(v,.54)*1.092+radius*sin(a)+.037*Math.max(0,v-.73);
      const y=.493+radius*cos(a)-Math.max(0,v-.73)*(.92+.08*sin(6*u))+.009*u;
      return [.08+.596*u+.062*v+.012*sin(7*v),y-.023*cos(3*u)*(1-v)**3,z-.02*cos(9*u)*(1-v)];
    }
    m.add(grid(54,44,(u,v)=>{
      const [x,y,z]=drape(u,1-v);
      const stripe=abs(u-.14)<.022||abs(u-.21)<.01||abs(u-.87)<.022;
      return [x,y,z,1.6*u,2.4*v,(stripe?.42:1)*(.78+.44*v)];
    }),cloth,'#9fb7c9');
    for(const u of [0,.1,.25,.93,1]){
      const line=Array.from({length:26},(_,i)=>drape(u,i/25));
      cord(m,cloth,'#eee0be',line,u===0||u===1?.005:.002);
    }
    for(let i=0;i<42;i++){
      const [x,y,z]=drape(i/41,1);
      cord(m,cloth,'#d4cebc',[[x,y,z],[x+.004,y-.02,z],[x+.002,y-.035-random()*.022,z+.008]],.0028);
    }
    place(m.build(),x,z,angle);
  }

  function foldedClothes(drawer){
    const m=model();
    for(const side of [-1,1]){
      const x=side*.306;
      cushion(m,cloth,side<0?'#4776af':'#868b63',[x,-.007,-.315],[.607,.128,.51],{
        shape:11,edge:'#484537',warp(p,x,y,z){p[1]+=.008*sin(17*x-z*2)*z*z}
      });
      const thread=side<0?'#d8ad59':'#c8be8d';
      for(const offset of [0,.009]){
        cord(m,cloth,thread,[[x-.239,.054,-.31],[x-.226,.052,-.111-offset],
          [x-.015,.049,-.092-offset],[x+.225,.052,-.114-offset],[x+.243,.054,-.30]],.0019);
      }
      spindle(m,metal,'#b3925a',[x+side*.213,.056,-.138],.019,.011);
    }
    drawer.add(m.build());
  }

  function pulls(){
    const m=model();
    for(const side of [-1,1]){
      const x=side*.414;
      for(const s of [-1,1]){
        const dx=x+s*.082;
        spindle(m,metal,'#896437',[dx,0,.025],.036,.014,Math.PI/2);
        spindle(m,metal,'#d1a459',[dx,0,.034],.026,.013,Math.PI/2,.0,.032);
        spindle(m,metal,'#a47741',[dx,0,.05],.012,.035,Math.PI/2);
      }
      cord(m,metal,'#d7a85b',[[x-.082,0,.055],[x-.079,-.022,.074],[x-.046,-.041,.078],
        [x,-.046,.079],[x+.046,-.041,.078],[x+.079,-.022,.074],[x+.082,0,.055]],.009);
      for(const s of [-1,1]){
        const dx=x+s*.082;
        m.add(new T.SphereGeometry(.016,12,8),metal,'#bf8f4a',[dx,0,.068]);
      }
    }
    return m.build();
  }
  return {chair,tower,bedding,windowSeat,windowCenter,foldedClothes,pulls,materials:[cloth,pile,leather,metal]};
}
