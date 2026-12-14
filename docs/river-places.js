// Physical keepsakes use the gallery's existing materials and photo atlas.
function createRiverPlaces(T,{scene,reflected,batch,blockWalking,photoGeometry,atlasMap,
  beam,trim,contact,poolGeo,furniture,frameOak,frameBorder,uprightCedar,
  darkTimber,crossTimber,walnut,linen,wallCapTop}){
  const targets=[],pairs=new Map();
  const cardMaterial=new T.MeshBasicMaterial({map:atlasMap,color:0xcccccc,toneMapped:false});
  const proxy=new T.MeshBasicMaterial({visible:false});
  const hitBox=new T.BoxGeometry();
  const drawerPrints=[];
  const drawer=new T.Group();
  let slide=0;

  function target(object,action){
    object.userData.action=action;
    targets.push(object);
    return object;
  }
  function area(x,y,z,w,h,d,action){
    const box=target(new T.Mesh(hitBox,proxy),action);
    box.position.set(x,y,z);
    box.scale.set(w,h,d);
    scene.add(box);
  }
  function label(text,width,height){
    const canvas=document.createElement('canvas');
    canvas.width=512;canvas.height=128;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#172631';ctx.fillRect(0,0,512,128);
    ctx.strokeStyle='#b79a61';ctx.lineWidth=5;ctx.strokeRect(6,6,500,116);
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle='#ffdfad';ctx.font='italic 78px Georgia, serif';
    ctx.fillText(text,256,68,468);
    const map=new T.CanvasTexture(canvas);
    map.encoding=T.sRGBEncoding;
    return new T.Mesh(new T.PlaneGeometry(width,height),
      new T.MeshBasicMaterial({map,toneMapped:false}));
  }
  function yearLabel(year){
    const canvas=document.createElement('canvas');
    canvas.width=1024;canvas.height=192;
    const ctx=canvas.getContext('2d');
    ctx.translate(512,96);
    // A feathered backing keeps the date readable over water and pale bedding.
    ctx.save();
    ctx.scale(4.8,1);
    const shade=ctx.createRadialGradient(0,0,0,0,0,96);
    shade.addColorStop(0,'rgba(3,11,22,.68)');
    shade.addColorStop(.44,'rgba(3,11,22,.48)');
    shade.addColorStop(1,'rgba(3,11,22,0)');
    ctx.fillStyle=shade;ctx.fillRect(-96,-96,192,192);
    ctx.restore();
    ctx.textAlign='center';ctx.font='108px Georgia, serif';
    ctx.fillStyle='#efd6a6';ctx.shadowColor='#071421';ctx.shadowBlur=9;
    for(let i=0;i<year.length;i++)ctx.fillText(year[i],(i-1.5)*72,36);
    for(const side of [-1,1]){
      const rule=ctx.createLinearGradient(side*182,0,side*412,0);
      rule.addColorStop(0,'rgba(239,214,166,.85)');
      rule.addColorStop(1,'rgba(239,214,166,0)');
      ctx.fillStyle=rule;ctx.fillRect(side*182,-2,side*230,4);
    }
    const map=new T.CanvasTexture(canvas);
    map.encoding=T.sRGBEncoding;
    return new T.Mesh(new T.PlaneGeometry(1.44,.27),
      new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false}));
  }
  // The highlighted end is the current print. The whole brass plate is a
  // single touch target, with the same action available in the walk controls.
  function switchPlate(names,selected){
    const plate=label('',1.16,.26);
    const ctx=plate.material.map.image.getContext('2d');
    ctx.font='bold 57px Georgia, serif';
    ctx.fillStyle='#efcf95';
    ctx.fillRect(selected?312:20,20,180,88);
    for(let i=0;i<2;i++){
      ctx.fillStyle=i===selected?'#251b11':'#ffdfad';
      ctx.fillText(names[i],110+292*i,66,158);
    }
    ctx.fillStyle='#ffdfad';ctx.font='62px sans-serif';
    ctx.fillText('⇄',256,64,88);
    return plate;
  }
  // The mat shader uses coordinates relative to the print, even on its bevel.
  const matBoard=trim.clone(),boardPos=matBoard.attributes.position;
  const paperUV=new T.BufferAttribute(new Float32Array(boardPos.count*2),2);
  for(let i=0;i<boardPos.count;i++)paperUV.setXY(i,boardPos.getX(i)+.5,boardPos.getY(i)+.5);
  matBoard.setAttribute('pictureUV',paperUV);
  function print(parent,id,w,h,x,y,z,angle,tilt,chapter,border=0){
    const mount=new T.Group();
    if(border){
      // Stand the front bevel on the support, accounting for the lean.
      const profile=[[border-.002,-.014],[border,-.011],[border,.010],
        [border-.003,.014],[.016,.014],[.013,.010],[.013,.006],[.020,.006],[.020,-.014]];
      mount.add(reflected(new T.Mesh(frameBorder(w,h,profile,.00025),frameOak)));
      const rise=(h/2+border)*Math.cos(tilt)-.010*Math.sin(tilt)-.0004;
      y+=rise;
      // The back is visible from the bench. Seat the folding support on
      // the same plane as the bottom rail, regardless of the frame size.
      const panel=reflected(new T.Mesh(trim,walnut));
      panel.scale.set(w+.042,h+.042,.006);
      panel.position.z=-.010;
      const footZ=-.014-rise*.69;
      const footY=(-rise+Math.sin(tilt)*footZ+.002)/Math.cos(tilt);
      const support=reflected(new T.Mesh(trim,uprightCedar));
      support.position.set(0,footY*.5,(footZ-.014)*.5);
      support.rotation.x=Math.atan2(-.014-footZ,-footY);
      support.scale.set(w*.18,Math.hypot(footY,footZ+.014),.010);
      mount.add(panel,support);
    }
    mount.position.set(x,y,z);mount.rotation.set(tilt,angle,0,'YXZ');
    const back=reflected(new T.Mesh(matBoard,linen));
    back.scale.set(w+.045,h+.045,.014);
    const pic=target(new T.Mesh(photoGeometry(id,w,h),cardMaterial),{id,chapter});
    pic.position.z=.008;
    mount.add(back,reflected(pic));parent.add(mount);
    return mount;
  }
  function furnish(id,index,pic,w,h,side){
    const {x,z,y}=pic.position,angle=pic.rotation.y;
    const front=offset=>x-side*offset;
    const action={index};
    const piece=(geo,mat,offset,height,across,width,tall,depth)=>{
      batch(geo,mat,front(offset),height,z+side*across,width,tall,depth,angle);
    };
    const shadow=(offset,width,depth)=>piece(poolGeo,contact,offset,.007,0,width,1,depth);
    const badge=(text,offset,height,across,width)=>{
      const plate=label(text,width,width*.238);
      plate.position.set(front(offset),height,z+side*across);plate.rotation.y=angle;
      scene.add(plate);
    };
    if(id===18 || id===19 || id===21){
      const next=id===18?16:id===19?20:22;
      const uv=photoGeometry(next,w,h).attributes.uv;
      const pairedUV=new T.BufferAttribute(new Float32Array(uv.count*3),3);
      for(let i=0;i<uv.count;i++)pairedUV.setXYZ(i,uv.getX(i),uv.getY(i),0);
      pic.geometry.setAttribute('pairedUV',pairedUV);
      const names=id===18?['2012','Later']:id===19?['2014','2023']:['Asleep','Awake'];
      const plates=names.map((_,i)=>{
        const plate=target(switchPlate(names,i),{switchId:id});
        plate.position.set(front(.115),y-h/2-.15,z);
        plate.rotation.y=angle;
        plate.visible=i===0;
        scene.add(plate);
        return plate;
      });
      const actions=id===21?['Open drawer','Close drawer']:
        [id===18?'Show later photo':'Show 2023 photo','Show '+names[0]+' photo'];
      pairs.set(id,{id,next,pic,pairedUV,plates,actions,second:false,age:0,progress:0});
    }
    if(id===18){
      const cx=front(.78);
      blockWalking(cx,z,1.18,1.26);
      area(cx,.66,z,1.08,1.32,1.14,action);
      furniture.chair(cx,z,angle-.28,true);
    }else if(id===19){
      shadow(.73,1.65,1.29);
      blockWalking(front(.73),z,.91,1.31);
      furniture.tower(front(.73),z,angle);
      // Separate the tall post and the bowl so the small print on the
      // step remains selectable when approaching from the side.
      area(front(.73),1.085,z+.24,.73,.27,.755,action);
      area(front(.73),.535,z+.24,.2,.88,.2,action);
      area(front(.73),.40,z-.34,.59,.68,.54,action);
      print(scene,33,.32,.18,front(.87),.743,z-.34,angle,-.33,'discoveries',.027);
    }else if(id===21){
      // The upper drawer slides into the room. Reserve its full travel for walking.
      blockWalking(front(.84),z,1.34,1.72);shadow(.69,2.29,1.67);
      for(const a of [-.73,.73]){
        for(const b of [.33,.9])piece(beam,darkTimber,b,.112,a,.103,.224,.103);
        // Turn the side boards so the grain runs from the feet to the top.
        batch(trim,walnut,front(.62),.58,z+side*a,.86,.107,.78,angle,Math.PI/2);
      }
      piece(beam,darkTimber,.57,.435,0,1.44,.55,.69);
      piece(trim,walnut,.616,.171,0,1.598,.02,.842);
      piece(trim,walnut,.62,.146,0,1.63,.06,.83);
      piece(trim,walnut,.62,.991,0,1.64,.029,.83);
      piece(trim,walnut,.62,1.038,0,1.72,.079,.89);
      drawer.position.set(front(1.02),.85,z);drawer.rotation.y=angle;scene.add(drawer);
      function part(geo,mat,u,v,d,w,h,depth){
        const mesh=reflected(new T.Mesh(geo,mat));
        mesh.position.set(u,v,d);mesh.scale.set(w,h,depth);drawer.add(mesh);
        return mesh;
      }
      // Identical bevels, inset borders and brass hardware on all three fronts.
      const handles=furniture.pulls();
      for(const row of [.302,.576,.85]){
        const moving=row===.85;
        function face(geo,mat,u,d,w,h,depth,v=0){
          if(moving)return part(geo,mat,u,v,d,w,h,depth);
          piece(geo,mat,1.02+d,row+v,u,w,h,depth);
        }
        const panel=face(trim,walnut,0,-.045,1.35,.24,.09);
        if(moving)target(panel,{switchId:id});
        face(trim,darkTimber,0,.001,1.267,.187,.008);
        face(beam,walnut,0,.008,1.25,.174,.017);
        for(const sign of [-1,1]){
          face(trim,walnut,0,.018,1.22,.016,.015,sign*.077);
          face(trim,walnut,sign*.607,.018,.016,.145,.015);
        }
        if(moving)drawer.add(handles);
        else{
          const pull=handles.clone();
          pull.position.set(front(1.02),row,z);pull.rotation.y=angle;scene.add(pull);
        }
      }
      part(trim,darkTimber,0,-.1,-.34,1.32,.05,.57);
      for(const a of [-1,1]){
        part(trim,walnut,a*.64,0,-.34,.041,.224,.57);
      }
      furniture.foldedClothes(drawer);
      for(const a of [-1,1]){
        const card=print(drawer,a<0?23:34,.4,.225,.277*a,.08,-.262,.14*a,-1.46,'discoveries');
        drawerPrints.push(card);card.visible=false;
      }
      area(front(.69),.58,z,.8,1,1.58,{switchId:id});
    }else if(id===24){
      // Open panes above the sill show the actual river and the moving trees.
      const top=3.46,sill=wallCapTop+.038;
      for(const a of [-1.74,-.98,.98,1.74])
        piece(trim,darkTimber,-.09,(top+sill)/2,a,.073,top-sill,.106);
      for(const b of [2.31,3.05,top])piece(trim,walnut,-.09,b,0,3.54,.064,.112);
      piece(trim,walnut,.15,sill,0,3.59,.074,.59);
      for(const sign of [-1,1]){
        for(const d of [.527,1.112])piece(beam,uprightCedar,d,.182,sign*.719,.095,.364,.095);
        piece(trim,crossTimber,.82,.292,sign*.719,.069,.145,.64);
      }
      piece(trim,walnut,1.107,.297,0,1.43,.125,.063);
      piece(beam,walnut,.82,.37,0,1.69,.087,.756);
      furniture.windowSeat(front(.82),z,angle);
      blockWalking(front(.82),z,.81,1.69);
      shadow(.82,2.13,1.23);
      area(front(.71),.306,z,.96,.612,1.65,action);
      area(front(.01),1.96,z,.15,2.44,3.5,action);
      print(scene,25,.44,.33,front(.24),sill+.037,z+1.26,angle,-.18,'places',.030);
      badge('2019',.455,sill,0,.45);
    }
  }

  function byBench(x,z){
    // A small reading table at the far end of the bench, outside the portrait sightline.
    const tx=x-1.37,tz=z+.18;
    blockWalking(tx,tz,.85,.52);
    batch(poolGeo,contact,tx,.006,tz,1.09,1,.88);
    for(const a of [-.20,.30])for(const b of [-.17,.17])
      batch(beam,uprightCedar,tx+a,.293,tz+b,.059,.586,.059);
    batch(trim,walnut,tx,.604,tz,.87,.069,.52);
    const card=print(scene,32,.69,.5175,tx,.6385,tz,.42,-.16,'years',.045);
    const plaque=label('April 2026',.42,.1);
    plaque.position.set(tx,.596,tz+.265);scene.add(plaque);
    area(tx,.67,tz,.86,1.18,.5,{chapter:'years',id:32});
    return card;
  }
  function update(dt,camera,reduced,guided){
    camera.getWorldDirection(direction);
    for(const pair of pairs.values()){
      const {pic,id,pairedUV}=pair;
      const d=camera.position.distanceTo(pic.position);
      const facing=direction.dot(toPrint.subVectors(pic.position,camera.position).normalize());
      // Only the guide turns the photos automatically. Pausing leaves the
      // current choice in place, even when looking around the pavilion.
      if(guided && d<4.3 && facing>.91)pair.age+=dt;
      else pair.age=0;
      const away=d>9 || (guided && facing<0);
      if(away)pair.second=false;
      else if(pair.age>(id===21?1.65:2.2))pair.second=true;
      const reveal=pair.second;
      if(id===21){
        slide=reduced?Number(reveal):T.MathUtils.damp(slide,Number(reveal),6,dt);
        drawer.position.x=pic.position.x+1.02+.49*slide;
        for(const card of drawerPrints)card.visible=slide>.24;
      }
      const progress=reduced || away?Number(reveal):
        T.MathUtils.clamp(pair.progress+(reveal?dt:-dt)/.72,0,1);
      if(progress===pair.progress)continue;
      pair.progress=progress;
      pair.plates[0].visible=progress<.5;
      pair.plates[1].visible=progress>=.5;
      const blend=T.MathUtils.smootherstep(progress,0,1);
      for(let i=0;i<pairedUV.count;i++)pairedUV.setZ(i,blend);
      pairedUV.needsUpdate=true;
    }
  }
  const direction=new T.Vector3(),toPrint=new T.Vector3();
  function shown(id){
    const pair=pairs.get(id);
    return pair && pair.progress>=.5?pair.next:id;
  }
  function switchLabel(id){
    const pair=pairs.get(id);
    return pair?.actions[Number(pair.second)];
  }
  function switchPhoto(id){
    const pair=pairs.get(id);
    if(pair)pair.second=!pair.second;
  }
  return {furnish,byBench,update,shown,yearLabel,targets,switchLabel,switchPhoto,
    get drawerOpen(){return pairs.get(21).second}};
}
