// Faint tracks in the grain. Reuse one transparent stamp across the walk.
function addRiverTracks(T,painted,batch,plane){
  const map=painted(128,(ctx,n)=>{
    ctx.fillStyle='#0d0705';
    ctx.beginPath();
    ctx.moveTo(26,90);
    ctx.bezierCurveTo(26,76,46,56,57,60);
    ctx.quadraticCurveTo(64,64,71,60);
    ctx.bezierCurveTo(84,56,103,78,102,91);
    ctx.bezierCurveTo(100,113,83,100,75,104);
    ctx.quadraticCurveTo(64,111,53,104);
    ctx.bezierCurveTo(44,100,27,113,26,90);
    ctx.fill();
    for(const [x,y,a] of [[22,55,-.44],[49,33,-.17],[79,30,.17],[106,53,.44]]){
      ctx.beginPath();ctx.ellipse(x,y,12,17,a,0,Math.PI*2);ctx.fill();
    }
    ctx.globalCompositeOperation='destination-out';
    for(let i=0;i<105;i++){
      ctx.fillStyle='rgba(0,0,0,'+(.16+.45*Math.sin(i*7.4)**2)+')';
      ctx.fillRect((i*67)%n,(i*91)%n,2+(i*19)%38,1+i%2);
    }
  });
  const ink=new T.MeshBasicMaterial({map,transparent:true,opacity:.63,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const {bridges,bridgePoint,end,rooms,trail}=riverWalk;
  bridges.forEach((span,index)=>{
    if(span.length<4)return;
    const late=span.sz<=trail[0][1];
    if(late && index%2===0)return;
    const count=late?3:6;
    const heading=Math.atan2(span.sx-span.x,span.sz-span.z);
    for(let i=0;i<count;i++){
      const side=i%2?1:-1;
      const along=.42+(.22*i-.48)/span.length;
      const across=.38*Math.sin(index*1.8)+.056*side+.045*Math.sin(i*.71);
      const [x,z]=bridgePoint(span.start,span.finish,along,across);
      batch(plane,ink,x,.002,z,.1,1,.106,heading+.12*side+.07*Math.sin(i+index));
    }
  });
  // A short detour from the walkway leads to the tucked-away drawer.
  const room=rooms.find(r=>r.furnished);
  for(let i=0;i<10;i++){
    const side=i%2?1:-1;
    batch(plane,ink,room.x-.21-i*.215,.003,room.z+1.23-i*.36+.065*side,.13,1,.14,.52+.13*side);
  }
  for(const side of [-1,1]){
    batch(plane,ink,end[0]+side*.066,.002,end[1]-1.98+side*.013,.10,1,.106,-side*.11);
  }
}

// Twenty lights, one for each year together. Keep the middle of the sky clear.
function addRemembranceLights(positions,data,x,z,date=new Date()){
  const day=(date.getMonth()+1)*100+date.getDate();
  if(day!==214 && day!==723)return;
  for(let i=0;i<20;i++){
    const side=i%2?1:-1;
    positions.push(x+side*(9+3*Math.sin(i*1.7)**2),3+i*.43,z-20-5*Math.sin(i*2.1));
    data.push(.61+.17*Math.sin(i)**2,i*.31,-1);
  }
}
