// Sparse shoreline lights and windblown leaves share the water's clock.
// Keep a separate random sequence so scenery and baked lighting never move.
function createRiverWildlife(T,scene,reflected,shore,waterLevel,random){
  const positions=[],seeds=[];
  for(const side of [-1,1]){
    for(let z=-228;z<22;z+=6+random()*9){
      const count=4+Math.floor(random()*7);
      for(let j=0;j<count;j++){
        const at=z+random()*5,offset=random()*2.6-.7;
        const base=Math.max(waterLevel,shore.ground(at,side,offset));
        positions.push(riverShore.bankX(at,side)+side*offset,base+.45+random()*.84,at);
        seeds.push(random()*62,random());
      }
    }
  }
  const swarm=new T.BufferGeometry();
  swarm.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  swarm.setAttribute('seed',new T.Float32BufferAttribute(seeds,2));
  const time={value:0},height={value:1};
  const fireflies=new T.Points(swarm,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{time,height},
    vertexShader:`uniform float time,height;
      attribute vec2 seed;
      varying float light;
      void main(){
        float beat=time*(.73+.53*seed.y)+seed.x;
        vec3 p=position+vec3(.47*sin(beat*.67),.21*sin(beat*1.33),.46*cos(beat*.49));
        vec4 eye=viewMatrix*vec4(p,1.);
        float d=length(eye.xyz);
        light=pow(max(0.,sin(beat)),3.)*(1.-smoothstep(23.,45.,d))*.87;
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(.29*height/max(d,.1),5.,55.);
      }`,
    fragmentShader:`varying float light;
      void main(){
        vec2 delta=gl_PointCoord-.5;
        float r=dot(delta,delta);
        gl_FragColor=vec4(1.,.91,.34,light*(exp(-235.*r)+.13*exp(-24.*r)));
      }`
  }));
  fireflies.onBeforeRender=renderer=>{height.value=renderer.getRenderTarget()?.height || renderer.domElement.height};
  scene.add(reflected(fireflies));

  // A folded blade with a lighter central vein. Its local Y axis points up.
  const blade=new T.BufferGeometry();
  const vertices=[],tints=[],indices=[];
  for(let i=0;i<=8;i++){
    const u=i/8,width=.038*Math.sin(Math.PI*u)**.72;
    for(const v of [-1,0,1]){
      vertices.push(v*width,.014*u*u+Math.abs(v)*width*.31,(u-.5)*.146);
      const vein=v===0?1:.48;
      tints.push(.81*vein,.34*vein,.081*vein);
    }
    if(i)for(const a of [3*i-3,3*i-2])indices.push(a,a+3,a+1,a+1,a+3,a+4);
  }
  blade.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  blade.setAttribute('color',new T.Float32BufferAttribute(tints,3));
  blade.setIndex(indices);
  const drops=[];
  for(let z=-218;z<14;z+=3+random()*3){
    const side=random()<.5?-1:1;
    const x=riverShore.bankX(z,side)-side*(2.6+random()*8);
    if(!riverShore.clearDecks(x,z,1.6))continue;
    drops.push({x,z,phase:random()*24,span:16+random()*9,spin:random()*6.28});
  }
  const leaves=new T.InstancedMesh(blade,new T.MeshBasicMaterial({
    vertexColors:true,side:T.DoubleSide,color:0x987256
  }),drops.length);
  leaves.frustumCulled=false;
  scene.add(reflected(leaves));
  const leaf=new T.Object3D();
  const rings=Array.from({length:4},()=>new T.Vector3(0,0,-1));
  function update(clock,eye,still){
    time.value=still?0:clock;
    leaves.visible=fireflies.visible=!still;
    for(const ring of rings)ring.z=-1;
    if(still)return;
    let visible=0,impacts=0;
    for(const {x,z,phase,span,spin} of drops){
      const age=(clock+phase)%span;
      if(age>10 || Math.abs(z-eye.z)>36)continue;
      const t=Math.min(age/5,1),drift=1-t;
      const afloat=Math.max(0,age-5);
      const scale=Math.min(1,age,10-age);
      const wave=age*3+spin;
      leaf.position.set(x+drift*Math.sin(wave)*.66+.06*afloat,
        waterLevel+.018+drift*(4.3+.32*Math.sin(wave*1.3)),z+drift*Math.cos(wave*.68)*.86);
      leaf.rotation.set(.7*drift*Math.sin(wave),spin+age*.75,drift*1.3*Math.cos(wave));
      leaf.scale.setScalar(scale);
      leaf.updateMatrix();
      leaves.setMatrixAt(visible++,leaf.matrix);
      if(afloat>0 && afloat<3.2 && impacts<rings.length)rings[impacts++].set(x,z,afloat);
    }
    leaves.count=visible;
    if(visible)leaves.instanceMatrix.needsUpdate=true;
  }
  return {rings,update};
}
