'use strict';
// World-space hit tests use the same Blender faces as the rendered model.
// Foliage is intentionally transparent to the placement ray.
function sitePicker(pos,props,indices){
 const surfaces=[];
 for(let i=0;i<indices.length;i+=3){
  const a=indices[i],b=indices[i+1],c=indices[i+2],m=props[a*4+2];
  if(![0,1,2,3,4,5,6,7,13,14,15,16,17,18,19,20,23].includes(m))continue;
  const start=new pc.Vec3(...pos.subarray(a*3,a*3+3));
  const e1=new pc.Vec3(...pos.subarray(b*3,b*3+3)).sub(start);
  const e2=new pc.Vec3(...pos.subarray(c*3,c*3+3)).sub(start);
  const n=new pc.Vec3().cross(e1,e2).normalize();
  surfaces.push({start,e1,e2,n,m,order:i})
 }
 // Build one tree for both placement and line-of-sight tests. Keep the exact
 // triangles at the leaves so openings, narrow frames and ledges still work.
 function partition(faces){
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
  for(const {start:p,e1:u,e2:v} of faces){
   x0=Math.min(x0,p.x,p.x+u.x,p.x+v.x);x1=Math.max(x1,p.x,p.x+u.x,p.x+v.x);
   y0=Math.min(y0,p.y,p.y+u.y,p.y+v.y);y1=Math.max(y1,p.y,p.y+u.y,p.y+v.y);
   z0=Math.min(z0,p.z,p.z+u.z,p.z+v.z);z1=Math.max(z1,p.z,p.z+u.z,p.z+v.z)
  }
  const node={x0:x0-1e-6,y0:y0-1e-6,z0:z0-1e-6,x1:x1+1e-6,y1:y1+1e-6,z1:z1+1e-6};
  if(faces.length<=10){node.faces=faces;return node}
  const max=Math.max(x1-x0,y1-y0,z1-z0),axis=x1-x0===max?'x':y1-y0===max?'y':'z';
  const mid=faces.length>>1;
  for(const f of faces)f.key=3*f.start[axis]+f.e1[axis]+f.e2[axis];
  faces.sort((a,b)=>a.key-b.key);
  node.left=partition(faces.slice(0,mid));node.right=partition(faces.slice(mid));return node
 }
 const root=partition(surfaces);
 const s=new pc.Vec3(),h=new pc.Vec3(),q=new pc.Vec3(),stack=[];
 return (x,y,includeGarden=false,ray=null,limit=Infinity,origin=null)=>{
  const eye=origin||cam.getPosition(),dir=ray||cam.camera.screenToWorld(x,y,1).sub(eye).normalize();
  const ix=1/(dir.x||1e-30),iy=1/(dir.y||1e-30),iz=1/(dir.z||1e-30);
  let near=limit,face;
  stack.length=0;stack.push(root);
  while(stack.length){
   const b=stack.pop();
   const a0=(b.x0-eye.x)*ix,a1=(b.x1-eye.x)*ix;
   const b0=(b.y0-eye.y)*iy,b1=(b.y1-eye.y)*iy;
   const c0=(b.z0-eye.z)*iz,c1=(b.z1-eye.z)*iz;
   if(Math.max(.05,Math.min(a0,a1),Math.min(b0,b1),Math.min(c0,c1))>
      Math.min(near,Math.max(a0,a1),Math.max(b0,b1),Math.max(c0,c1)))continue;
   if(!b.faces){stack.push(b.left,b.right);continue}
   for(const f of b.faces){
    h.cross(dir,f.e2);
    const det=f.e1.dot(h);
    if(Math.abs(det)<1e-7)continue;
    s.sub2(eye,f.start);
    const u=s.dot(h)/det;if(u<0||u>1)continue;
    q.cross(s,f.e1);
    const v=dir.dot(q)/det;if(v<0||v+u>1)continue;
    const t=f.e2.dot(q)/det;
    if(t>.05&&(t<near||(!ray&&t===near&&face&&f.order<face.order))){
     if(ray&&!origin)return true;
     near=t;face=f
    }
   }
  }
  if(ray&&!origin)return false;
  if(includeGarden){
   // Aiming is a single click, so test the actual foliage instead of proxy spheres.
   const a=new pc.Vec3(),b=new pc.Vec3(),c=new pc.Vec3();
   function vertex(v,j){v.set(pos[j*3],pos[j*3+1],pos[j*3+2])}
   let hitPlant=false;
   for(let i=0;i<indices.length;i+=3){
    const j=indices[i],m=props[j*4+2];if(m<8||m>11)continue;
    vertex(a,j);vertex(b,indices[i+1]);vertex(c,indices[i+2]);
    b.sub(a);c.sub(a);h.cross(dir,c);
    const det=b.dot(h);if(Math.abs(det)<1e-8)continue;
    s.sub2(eye,a);
    const u=s.dot(h)/det;if(u<0||u>1)continue;
    q.cross(s,b);const v=dir.dot(q)/det;
    if(v<0||u+v>1)continue;
    const t=c.dot(q)/det;
    if(t>.05&&t<near){near=t;hitPlant=true}
   }
   if(hitPlant)return {pos:dir.mulScalar(near).add(eye),near}
  }
  if(!face)return null;
  const normal=face.n.clone();if(normal.dot(dir)>0)normal.mulScalar(-1);
  const p=dir.mulScalar(near).add(eye);
  return {pos:p,normal,m:face.m,near};
 }
}
function fixtureRenderer(house,pool){
 const map=new pc.Texture(device,{width:4,height:76,mipmaps:false,format:pc.PIXELFORMAT_RGBA32F,minFilter:pc.FILTER_NEAREST,magFilter:pc.FILTER_NEAREST});
 house.setParameter('layoutMap',map);pool.setParameter('layoutMap',map);
 const buffers=['originType','axisSpread','tintLength','mounting','gridIES','driveIES'].map(name=>{
  const a=new Float32Array(32*4);
  return {a,set:()=>house.setParameter(name+'[0]',a)}
 });
 const mat=material('fixture-shell',`
 uniform highp sampler2D layoutMap;
 varying vec3 P;
 varying vec4 D;
 uniform vec3 view_position;
 void main(){
  vec3 n=normalize(cross(dFdx(P),dFdy(P)));
  float edge=1.-abs(dot(n,normalize(view_position-P)));
  vec3 metal=vec3(.064,.073,.087)*(.94+.6*n.y)+vec3(.13)*pow(edge,3.);
  vec3 result=D.y>1.5?vec3(.084,.14,.255)+.13*abs(n.y):metal;
  if(D.w>.5){
   vec3 lum=texelFetch(layoutMap,ivec2(1,int(D.w+.5)-1),0).rgb;
   result=lum*D.x+vec3(.028);
   if(D.y>2.5)result=lum*.72+vec3(.108);
   else if(D.y>.5)result=lum*1.78+vec3(.057);
  }
  gl_FragColor=vec4(result,1.);
 }`);
 const mesh=new pc.Mesh(device),node=new pc.Entity('OndeLight');
 mat.setParameter('layoutMap',map);
 const parts=[],colors=[],faces=[];
 let bindings=[],emitter=0,boost=0;
 function shape(center,x,y,z,radius,height,depth,sides,emission,surface=0){
  const start=parts.length/3;
  for(let j=0;j<2;j++)for(let i=0;i<sides;i++){
   const a=(i+.5)*2*Math.PI/sides,k=sides===4?Math.SQRT2:1;
   const point=center.clone().addScaled(x,k*radius*Math.cos(a)).addScaled(z,k*depth*Math.sin(a)).addScaled(y,(j-.5)*height);
   parts.push(point.x,point.y,point.z);colors.push(boost,surface,0,emission?emitter:0);
  }
  for(let i=0;i<sides;i++){
   const a=start+i,b=start+(i+1)%sides;
   faces.push(a,b,b+sides,b+sides,a+sides,a);
   if(i>0&&i<sides-1)faces.push(start,a,b,start+sides,b+sides,a+sides);
  }
 }
 const vec=(...a)=>new pc.Vec3(...a);
 function build(list){
  parts.length=colors.length=faces.length=0;
  const rows=map.lock();let homes=0,waterCount=0,custom=0;
  // Water lamps occupy the first rows so the pool pass reads just those.
  const sorted=list.slice().sort((a,b)=>Number(b.card.scene===4)-Number(a.card.scene===4));
  bindings=sorted;
  let customRow=sorted.filter(entry=>entry.card.scene!==undefined).length;
  sorted.forEach(entry=>{
   const {d,card,kind,tint,grid,drive}=entry;
   const row=card.scene===undefined?customRow++:homes;
   entry.row=row*16+4;entry.offset=card.scene===undefined?custom*4:-1;
   emitter=row+1;boost=card.scene===undefined?2.85:2.7;
   const i=custom;
   const scene=card.scene;
   const n=vec(...d.n),angle=d.angle*Math.PI/180,tilt=d.tilt*Math.PI/180;
   const ground=n.y>.5;
   const up=ground?vec(0,0,-1):vec(0,-1,0);
   const tangent=vec().cross(n,up);
   let axis=up.clone().mulScalar(Math.cos(angle)).addScaled(tangent,Math.sin(angle));
   const across=vec().cross(n,axis).normalize();
   if(kind===2){
    const pitch=ground?Math.max(.017,tilt):tilt;
    if(ground)axis.mulScalar(Math.sin(pitch)).addScaled(n,Math.cos(pitch));
    else axis.mulScalar(Math.cos(pitch)).addScaled(n,Math.sin(pitch));
   }else if(ground&&kind!==4)axis.mulScalar(Math.sin(tilt)).addScaled(n,Math.cos(tilt));
   const front=vec().cross(axis,across).normalize();
   const size=clamp(card.span,.095,.34),half=kind===1||kind===5?card.span/2:0;
   const high=kind===4?(card.family==='BW'?1:.60):0;
   const center=vec(...d.p).addScaled(n,high|| (kind===2?Math.max(.16,size*.66):ground?.025:kind===1?.061:.099));
   d.center=[center.x,center.y,center.z];
   if(scene!==undefined){
    const x=vec(1,0,0),y=vec(0,1,0),z=vec(0,0,1);
    if(card.solar)center.y=d.p[1]+(scene===6?1.135:.57);
    if(scene===4||scene===5)center.set(...d.p);
    if(scene===2)center.y=d.p[1]+.22;
    if(scene===1&&d.mount)center.set(...d.mount);
    d.center=[center.x,center.y,center.z];
    const direction=scene===1?across:axis;
    rows.set([...d.center,scene===6?3:scene===7?2:scene,...tint,0,direction.x,direction.y,direction.z,0,...d.n,0],16*homes++);
    const lit=tint.map(v=>v*2.7);
    if(card.solar){solarBody(scene===6,center,x,y,z,axis,across,front,shape,lit)}else if(scene===4){
     waterCount++;shape(center,x,y,z,.03,.028,.122,4,lit)
    }else if(scene===5){
     shape(center,x,y,z,.058,.026,.058,12,lit)
    }else if(scene===2){
     shape(center.clone().addScaled(y,-.11),x,y,z,.098,.22,.098,12);
     shape(center,x,y,z,.094,.012,.094,12,lit)
    }else if(scene===3){
     shape(center.clone().addScaled(y,-.27),x,y,z,.047,.65,.051,4);
     shape(center.clone().addScaled(y,.045),x,y,z,.118,.048,.06,4);
     shape(center,x,y,z,.081,.034,.05,4,lit)
    }else{
     const halfWidth=scene===1?.455:.072,hh=scene===1?.032:.152,depth=scene===1?.039:.073;
     shape(center,across,axis,front,halfWidth,2*hh,depth,4);
     for(const sign of scene===1?[1]:[-1,1])shape(center.clone().addScaled(axis,hh*sign),across,axis,front,halfWidth*.94,.012,depth*.96,4,lit)
    }
    return;
   }
   custom++;
   rows.set(tint,entry.row);
   const both=/600-2/.test(card.family);
   buffers[0].a.set([...d.center,kind],4*i);
   buffers[1].a.set([axis.x,axis.y,axis.z,Math.tan(d.beam*Math.PI/360)],4*i);
   buffers[2].a.set([...tint,half],4*i);
   buffers[3].a.set([...d.n,both?1:0],4*i);
   buffers[4].a.set(grid?[grid.row,grid.w-1,grid.h-1,grid.step]:[0,0,0,0],4*i);
   buffers[5].a.set(drive,4*i);
   const led=tint.map(v=>v*2.85);
   if(kind===4){
    const pole=center.clone().addScaled(n,-high/2);
    shape(pole,across,n,axis,.048,high,.048,4);
    shape(center,across,n,axis,.079,.053,.118,4);
    for(const side of both?[1,-1]:[1])shape(center.clone().addScaled(n,-.035).addScaled(axis,.083*side),across,n,axis,.062,.021,.032,4,led);
   }else if(ground&&kind!==2){
    const rad=kind===5?.062:size/2;
    shape(center,across,n,up.clone().mulScalar(Math.cos(angle)).addScaled(tangent,Math.sin(angle)),half||rad,.059,rad,half?4:18);
    shape(center.clone().addScaled(n,.033),across,n,vec().cross(across,n),half?half*.9:rad*.76,.009,rad*.72,half?4:18,led);
   }else{
    if(kind===2)shape(vec(...d.p).addScaled(n,.065),across,n,vec().cross(across,n),.022,.13,.028,4);
    const rad=kind===1?.043:size*.43,h=kind===1?.071:kind===0?.258:.147;
    const sides=half||/Cubo|SPOT C|AL|CROSS/i.test(card.family)?4:16;
    shape(center,across,axis,front,half||rad,h,rad,sides);
    for(const side of kind===0||kind===7?[1,-1]:[1])shape(center.clone().addScaled(axis,(h/2+.006)*side),across,axis,front,half?half*.95:rad*.85,.012,rad*.84,sides,led);
   }
  });
  buffers.forEach(b=>b.set());
  map.unlock();house.setParameter('layoutCount',homes);pool.setParameter('poolCount',waterCount);
  house.setParameter('fixtureCount',custom);
  node.enabled=!!list.length;
  if(list.length){
   mesh.setPositions(parts);mesh.setUvs(0,colors,4);mesh.setIndices(faces);mesh.update();
   if(!node.render){
    const mi=new pc.MeshInstance(mesh,mat,node);mi.cull=false;
    node.addComponent('render',{meshInstances:[mi],layers:[0]});app.root.addChild(node)
   }
  }
  dirty=true;
 }
 // Reuse the existing GPU texture for both the emitted light and the luminous faces.
 // Each frame touches only RGB and IES intensities. No mesh uploads or scene traversal.
 const rgb=new Float32Array(3);
 build.paint=sample=>{
  const rows=map.lock(),tints=buffers[2].a,drives=buffers[5].a;
  for(const e of bindings){
   const {row,offset,card,grid,tint,drive}=e;
   const active=sample&&sample(e.d.uid,rgb);
   let r=tint[0],g=tint[1],b=tint[2];
   if(active){
    if(card.rgb){
     const level=e.gain;
     r=rgb[0]*level;g=rgb[1]*level;b=rgb[2]*level
    }else{
     const scale=Math.max(rgb[0],rgb[1],rgb[2]);
     r*=scale;g*=scale;b*=scale
    }
   }
   rows[row]=r;rows[row+1]=g;rows[row+2]=b;
   if(offset<0)continue;
   tints[offset]=r;tints[offset+1]=g;tints[offset+2]=b;
   if(active&&card.rgb&&grid){
    const peak=Math.max(.001,r,g,b),w=grid.white?Math.min(r,g,b):0;
    drives[offset]=(r-w)/peak;drives[offset+1]=(g-w)/peak;
    drives[offset+2]=(b-w)/peak;drives[offset+3]=w/peak
   }else drives.set(drive,offset)
  }
  map.unlock();buffers[2].set();buffers[5].set()
 };
 return build
}

function createStudio(house,products,vertices,props,indices,originals,pool){
 const pick=sitePicker(vertices,props,indices),build=fixtureRenderer(house,pool);
 const catalog=new Map(products.map(c=>[c.id,c]));
 const modes=['Фасад','Фасад · линия','Фасад и сад · прожектор','Сад · грунтовый','Сад · боллард','Сад · линия'];
 const templates=['Двустороннее бра','Линейный светильник','Подсветка дерева','Боллард',parkSite?'Подводный светильник':'Светильник бассейна','Светильник под свесом'].map((id,scene)=>{
  const kind=[0,1,3,4,8,9][scene],zone=[0,1,2,3,4,1][scene];
  const symbol=['M10 9h12v14H10z M10 5l-3-3m15 3 3-3M10 27l-3 3m15-3 3 3','M3 11h26v6H3z M7 21v5m9-5v5m9-5v5','M9 22h14v5H9z M8 17l-4-9m12 9V4m8 13 4-9','M12 10h8v19h-8z M7 5h18v5H7z M7 14l-3 4m21-4 3 4','M4 19q3-3 6 0t6 0t6 0t6 0M4 25q3-3 6 0t6 0t6 0t6 0M10 6h12v7H10z','M3 6h26M10 6v6h12V6M9 17l-4 9m11-9v9m7-9 4 9'][scene];
  const photo='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="'+symbol+'" fill="none" stroke="#ffd477" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/></svg>');
  const c={id,scene,kind,zone,photo,family:siteInfo.name,rgb:true,span:.15,lens:[],watt:18,power:'Эскиз',volts:siteInfo.name};
  catalog.set(id,c);return c
 });
 {
  const solar=solarCards();
  for(const c of solar)catalog.set(c.id,c);
  templates.push(...solar);products.unshift(...solar)
 }
 const key='onde.villa.layout.v2'+(customSite?'.'+placeId:''),limit=32;
 const undo=[],redo=[];
 function initial(index){
  const [t,x,y,z,r]=originals[index],side=r?-1:1;
  const p=[x,y,z],n=t===0||t===1?(customSite?[Math.sin(r),0,Math.cos(r)]:[0,0,side]):[0,1,0];
  if(t===0){p[0]-=.099*n[0];p[2]-=.099*n[2]}
  if(t===1)p[2]-=.061;
  if(t===2)p[1]-=.22;
  if(t===3)p[1]-=.60;
  return {id:templates[t].id,p,n,angle:t===7?Math.round(r*180/Math.PI):0,tilt:t===7?78:0,level:100,on:true,color:t===7?'#f469bc':null,beam:30,home:index}
 }
 function defaults(){return originals.map((_,i)=>initial(i))}
 const isHome=d=>Number.isInteger(d.home);
 const zoneOf=(d,c=catalog.get(d.id))=>c.zone??(c.kind===2&&d.n[1]>.5?2:[0,1,0,2,3,2][c.kind]);
 const area=d=>['Фасад',parkSite?'Навес и мост':'Карнизы',parkSite?'Холмы':'Сад','Дорожка',basinLabel][zoneOf(d)];
 const lampName=d=>d.id+(isHome(d)?' · '+(d.home+1):'');
 let aiming=false,project={base:true,items:defaults()},selection=-1,draft=null,preview=null,moveId=-1,filter=0,page=0,editStart;
 let replaceId=-1,group='Все',showRemoved=false;
 try{
  const old=JSON.parse(localStorage.getItem(key)||(customSite?null:localStorage.getItem('onde.villa.layout.v1')));
  if(old&&typeof old.base==='boolean'&&Array.isArray(old.items)&&old.items.filter(d=>!isHome(d)).length<=limit&&old.items.length<=76&&old.items.every(d=>catalog.has(d.id)&&[d.p,d.n].every(a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite))&&[d.angle,d.tilt,d.beam,d.level].every(Number.isFinite)&&(!d.color||/^#[a-f0-9]{6}$/i.test(d.color)))){
   if(!localStorage.getItem(key))old.items.push(...defaults());
   // Match the exact fixture and its historical position, preserving any moved lights.
   const anchors=parkSite?{
    38:[-7.56,1.3217,2.31],40:[13.44,.6863,8.31],
    7:[-1.9941,1.0477,2.87],9:[-1.5818,1.1517,5.862],11:[-3.3805,1.8516,8.854],
    13:[-5.8459,2.0308,11.846],15:[-6.8612,1.2418,14.838]
   }:placeId==='gallery'?{41:[11.47,.72,4.14]}:{};
   for(const d of old.items){
    const prev=anchors[d.home];
    if(!prev||!isHome(d)||d.id!==initial(d.home).id)continue;
    const [x,y,z]=prev,offset=originals[d.home][0]===2?.22:.60;
    if(Math.abs(d.p[0]-x)<.0001&&Math.abs(d.p[2]-z)<.0001&&Math.abs(d.p[1]+offset-y)<.0001)d.p=initial(d.home).p
   }
   project=old
  }
 }catch{}
 const icon=path=>'<svg viewBox="0 0 24 24"><path d="'+path+'"/></svg>';
 const xIcon=icon('M6 6l12 12M6 18 18 6');
 const baseControl=ownSite?'':'<label class="baseRow">Показать исходные приборы<input type="checkbox" class="base" role="switch"></label>';
 canvas.insertAdjacentHTML('afterend','<div id="tags"></div>');
 document.body.insertAdjacentHTML('beforeend',`
 <div id="kit">
 <button id="catalog">${icon('M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 17.5h7m-3.5-3.5v7')}Каталог</button><button id="installed">На участке <b id="total"></b></button>
 <div class="glass">
 <button title="Отменить" id="undo" aria-label="Отменить">${icon('M4 10l5-5M4 10l5 5M4 10h11a5 5 0 010 10h-4')}</button>
 <button title="Повторить" id="redo" aria-label="Повторить">${icon('M20 10l-5-5M20 10l-5 5M20 10H9a5 5 0 000 10h4')}</button>
</div></div>
 <div id="drawer" hidden><div class="cap">
 <div class="tabs r"><button id="pickTab">Светильники</button><button id="myTab">На участке</button><button aria-label="Закрыть каталог" class="x">${xIcon}</button></div>
 <div id="swapTitle" hidden></div><div id="searchBox"><input id="query" type="search" placeholder="Серия, артикул или мощность" aria-label="Найти светильник">
 <div class="r" id="filters"><button class="on">Все</button><button>Фасад</button><button>Сад</button><button>IES</button></div>
 <small id="matches"></small></div>
 <div id="projectActions" class="r" hidden><select id="zoneFilter" aria-label="Зона"></select><button id="bill">Список ↓</button><button id="clearMine">Убрать мои</button></div>
 <div id="inventory" hidden class="r"><button id="placed">Установлены</button><button id="removed">Снятые</button></div></div><small id="photoLoad" role="status" hidden></small><div id="models"></div>${baseControl}</div>
 <div id="inspector" hidden></div><div id="hoverName" hidden role="group" aria-label="Светильник"></div>
 <div id="placing" hidden>
  <div id="placeInfo"></div>
  <button id="rowToggle" hidden>В ряд</button>
  <div id="rowTools" hidden>
   <div class="rowInputs"><label>Группа<input type="text" id="rowName" maxlength="36"></label>
    <label>Шаг ${numberBox('rowStep','Шаг в метрах',.1,100,'м')}</label>
    <label id="heightLock" hidden><input type="checkbox" checked>Одна высота</label>
   </div>
   <div class="rowSummary"><span id="rowStatus" role="status"></span><button id="rowReset">Заново</button><button id="rowConfirm" disabled>Установить</button></div>
  </div>
  <button id="placeCancel">Отмена</button></div><div id="notice" role="status" hidden></div>`);
 const drawer=$('#drawer'),editor=$('#inspector'),tags=$('#tags'),hint=$('.hint'),placing=$('#placing');
 let eventTimer;
 function notify(msg,undoable=false){
  clearTimeout(eventTimer);const bar=$('#notice');bar.hidden=false;bar.textContent=msg;
  if(undoable){
   const back=document.createElement('button');back.textContent='Вернуть';back.onclick=()=>$('#undo').click();bar.append(back)
  }
  eventTimer=setTimeout(()=>bar.hidden=true,undoable?5000:2600)
 }
 function removeAt(i){
  const d=items().splice(i,1)[0];
  if(isHome(d)){
   (project.removed??={})[d.home]=d
  }else{
   const bin=project.bin??=[];bin.unshift(d);bin.length=Math.min(bin.length,32)
  }
 }
 const caption=$('#hoverName');
 const sections=['akcentnye-svetilniki','lineynye-svetilniki','gruntovye-svetilniki','svetilniki-bollard','podvodnye-svetilniki','akcentnye-svetilniki'];
 const sectionNames=['Акцентные','Линейные','Грунтовые','Болларды','Подводные','Акцентные'];
 function productLink(card,short=false){
  if(card.solar){
   const tag=document.createElement('small');tag.textContent=short?'LoRa':'LoRa SOLAR 65 · эскиз корпуса';return tag
  }
  const a=document.createElement('a');
  a.href=card.url||'https://ondelight.ru/catalog/'+sections[card.scene]+'/';
  a.target='_blank';a.rel='noopener noreferrer';a.className='productLink';
  a.textContent=short?'На сайт ↗':card.url?'Карточка ОНДЕ ↗':sectionNames[card.scene]+' в каталоге ОНДЕ ↗';
  a.title=card.url?'Открыть '+card.id+' на сайте ОНДЕ':'Раздел каталога ОНДЕ · '+sectionNames[card.scene];
  a.setAttribute('aria-label',a.title);a.draggable=false;
  return a
 }
 let hoverTimer,hovered=null;
 function hideCard(){clearTimeout(hoverTimer);caption.hidden=true;hovered=null}
 function leaveCard(){
  clearTimeout(hoverTimer);
  hoverTimer=setTimeout(()=>{
   if(!caption.matches(':hover')&&!caption.querySelector(':focus-visible')&&!hovered?.matches(':hover,:focus-visible'))hideCard()
  },210)
 }
 caption.onpointerenter=()=>clearTimeout(hoverTimer);
 caption.onpointerleave=caption.onfocusout=leaveCard;
 window.addEventListener('resize',hideCard);
 canvas.addEventListener('pointerdown',hideCard);
 canvas.addEventListener('wheel',hideCard,{passive:true});
 function hover(tag,i){
  const d=items()[i];if(!d||draft||drag||tag.hidden||touches.size||spin||selection===i&&!editor.hidden)return;
  clearTimeout(hoverTimer);
  if(hovered===tag&&!caption.hidden)return;
  hovered=tag;tag.hx=tag.sx;tag.hy=tag.sy;
  const r=tag.getBoundingClientRect(),card=tune(d);
  const title=document.createElement('b'),info=document.createElement('small');
  title.textContent=lampName(d);
  info.textContent=area(d)+' · '+(d.on?d.level+'%':'Выключен')+(card.ies?' · '+modeLabel(d):'');
  if(effects.picking){info.textContent=effects.tip(d);caption.replaceChildren(title,info)}
  else caption.replaceChildren(title,info,productLink(card));
  caption.hidden=false;
  const w=caption.offsetWidth,h=caption.offsetHeight;
  caption.style.left=clamp(r.left+r.width/2-w/2,6,innerWidth-w-6)+'px';
  caption.style.top=(r.top<h+12?r.bottom+3:r.top-h-3)+'px'
 }
 function items(){return project.items}
 function history(before){
  if(JSON.stringify(before)===JSON.stringify(project))return;
  undo.push(before);if(undo.length>60)undo.shift();redo.length=0;persist()
 }
 function persist(){
  try{localStorage.setItem(key,JSON.stringify(project))}catch{notify('Сохранение в этом браузере недоступно')}
  $('#undo').disabled=!undo.length;$('#redo').disabled=!redo.length;
 }
 function change(action){const before=structuredClone(project);action();history(before);render()}
 function travel(from,to){
  if(!from.length)return;
  const editing=effects.open;
  if(!editing)dismiss();
  to.push(project);project=from.pop();effects.sync();persist();render()
 }
 $('#undo').onclick=()=>travel(undo,redo);$('#redo').onclick=()=>travel(redo,undo);
 const tune=d=>catalog.get(d.id);
 const optics=c=>c.ies?Object.keys(c.ies.options).map(Number):c.lens;
 const angleName=a=>a===1060?'10×60°':a+'°';
 function cardMessage(c){return c.ies?'Угол без IES':'Эскиз без IES'}
 function modeLabel(d){
  const c=tune(d),grid=c.ies?.options[d.beam];
  if(c.solar)return 'LoRa · без IES';if(c.scene!==undefined)return 'Прибор сцены';
  if(!grid)return cardMessage(c);
  return !c.rgb?'IES · W':grid.white?'IES · RGBW':'IES · RGB';
 }
 function make(card){
  return {id:card.id,angle:0,tilt:card.solar&&card.kind===3?78:card.kind===3?8:card.kind===5?10:0,level:100,color:null,on:true,beam:optics(card).includes(30)?30:optics(card)[0]||(/CROSS|SPOT W/.test(card.family)?7:48)}
 }
 function typeOf(c){
  if(c.kind===0&&/CROSS/.test(c.family))return 7;
  if(c.kind===0&&/AL1|Mini Spot/.test(c.family))return 6;
  return c.kind
 }

 function rebuild(){
  const list=items().slice();
  if(series?.lamps.length)list.push(...series.lamps);
  else if(preview)list[moveId<0?list.length:moveId]=preview;
  build(list.filter(d=>!isHome(d)||project.base).map(d=>{
    const card=tune(d),kind=typeOf(card);
    const zone=zoneOf(d,card),s=saved[preset][zone];
    const hex=card.rgb?(d.color?.slice(1)||s[0]):'ffe2ad';
    const grid=card.ies?.options[d.beam];
    const level=!d.on||preset===3?0:d.level*.01*s[1]*.01;
    const rgb=[0,2,4].map(k=>parseInt(hex.slice(k,k+2),16)/255);
    const peak=Math.max(...rgb,.001);
    const white=grid?.white?Math.min(...rgb):0;
    const drive=card.rgb?[...rgb.map(c=>c-white),white]:[0,0,0,1];
    const intensity=level*(card.scene!==undefined?1:grid?1/peak:clamp(Math.pow(card.watt/18,.34),.57,2.2)/.85);
    const tint=rgb.map(c=>c*intensity);
    return {d,card,kind,tint,grid,drive,gain:grid?level:intensity}
  }));
  house.setParameter('showBase',project.base?1:0);
  visualList=list;effects?.invalidate();dirty=true
 }
 let visualList=[],lastSettings='';
 function marker(num){
  const t=document.createElement('button');t.className='tag';
  t.onpointerenter=e=>{if(e.pointerType!=='touch')hover(t,num)};
  t.onfocus=()=>{if(t.matches(':focus-visible'))hover(t,num)};
  t.onpointerleave=t.onblur=leaveCard;
  t.onkeydown=e=>{if(e.key==='Tab'&&!e.shiftKey&&!caption.hidden&&hovered===t&&!effects.picking){e.preventDefault();caption.querySelector('a')?.focus()}};
  t.onpointerdown=e=>{hideCard();if(e.button!==0)return;manual();if(!effects.picking)beginDrag(e,num,t,false)};
  t.onclick=e=>{if(effects.picking)effects.pick(num);else if(e.detail===0)inspect(num)};
  return t
 }
 let projected=null,point=new pc.Vec3(),ray=new pc.Vec3(),screen=new pc.Vec3();
 const positions=[];
 const finger=matchMedia('(pointer:coarse)');
 function tick(cameraChanged=true){
  if(pendingProbe){
   const next=pendingProbe;pendingProbe=null;
   if(next.draft===draft)probe(next.x,next.y)
  }
  const settings=preset+'-'+JSON.stringify(saved[preset].slice(0,roomIndex));
  if(lastSettings!==settings){lastSettings=settings;rebuild();if(selection>=0&&!editor.hidden)updateFields()}
  const changed=projected!==visualList;
  if(!changed&&!cameraChanged)return;
  projected=visualList;
  const eye=cam.getPosition(),forward=cam.forward,width=innerWidth,height=innerHeight;
  while(tags.childElementCount<visualList.length)tags.append(marker(tags.childElementCount));
  while(tags.childElementCount>visualList.length)tags.lastChild.remove();
  // Project the whole set before touching DOM styles. Avoid forcing a layout per lamp.
  visualList.forEach((d,i)=>{
   const xy=positions[i]??={};xy.hide=true;
   if(series&&i>=items().length)return;
   if(!project.base&&isHome(d))return;
   point.set(...d.center);ray.sub2(point,eye);
   if(ray.dot(forward)<=0||ray.x*d.n[0]+ray.y*d.n[1]+ray.z*d.n[2]>0)return;
   cam.camera.worldToScreen(point,screen);
   if(screen.x<0||screen.y<0||screen.x>width||screen.y>height)return;
   const length=ray.length();
   if(d!==preview&&length>.16&&pick(0,0,false,ray.mulScalar(1/length),length-.16))return;
   xy.hide=false;xy.x=screen.x;xy.y=screen.y
  });
  // Split overlapping hit boxes at their midpoint, preserving the outer edges.
  // A nearby original sconce must not steal the pointer from a placed model.
  const radius=finger.matches?17:13.5;
  for(let i=0;i<visualList.length;i++){
   const a=positions[i];if(a.hide)continue;
   a.left=a.right=a.top=a.bottom=0;
   for(let j=0;j<i;j++){
    const b=positions[j];if(b.hide)continue;
    const dx=b.x-a.x,dy=b.y-a.y;
    const overlap=radius-Math.max(Math.abs(dx),Math.abs(dy))*.5;
    if(overlap<=0||overlap>radius-.5)continue;
    if(Math.abs(dx)>Math.abs(dy)){
     const l=dx>0?a:b,r=dx>0?b:a;
     l.right=Math.max(l.right,overlap);r.left=Math.max(r.left,overlap)
    }else{
     const t=dy>0?a:b,u=dy>0?b:a;
     t.bottom=Math.max(t.bottom,overlap);u.top=Math.max(u.top,overlap)
    }
   }
  }
  if(hovered&&(spin||touches.size||hovered.hidden))hideCard();
  visualList.forEach((d,i)=>{
   const tag=tags.children[i],xy=positions[i],ghost=d===preview;
   if(tag.hidden!==xy.hide)tag.hidden=xy.hide;
   if(xy.hide){tag.item=null;return}
   const clip=xy.left||xy.right||xy.top||xy.bottom?
    'inset('+xy.top+'px '+xy.right+'px '+xy.bottom+'px '+xy.left+'px)':'';
   if(tag.clip!==clip){tag.clip=clip;tag.style.clipPath=clip}
   if(tag.sx!==xy.x||tag.sy!==xy.y){
    tag.sx=xy.x;tag.sy=xy.y;
    tag.style.transform='translate3d('+xy.x+'px,'+xy.y+'px,0) translate(-50%,-50%)'
   }
   if(changed||tag.item!==d){
    tag.item=d;
    tag.classList.toggle('preview',ghost);tag.classList.toggle('current',selection===i);
    const name=lampName(d);
    if(tag.getAttribute('aria-label')!==name)tag.setAttribute('aria-label',name);
    tag.classList.toggle('mine',!isHome(d));tag.classList.toggle('dim',!d.on)
   }
   if(hovered===tag&&(Math.abs(tag.sx-hovered.hx)>3||Math.abs(tag.sy-hovered.hy)>3))hideCard()
  });

 }
 function render(){
  $('#total').textContent=items().filter(d=>project.base||!isHome(d)).length;
  $('#undo').disabled=!undo.length;$('#redo').disabled=!redo.length;
  document.querySelectorAll('.base').forEach(b=>b.checked=project.base);
  hideCard();
  effects.sync();
  if(!drawer.hidden&&page)listModels();
  rebuild();tick();for(const t of tags.children)t.classList.remove('located')
 }
 function dismiss(){
  effects?.close();
  const needsRestore=!!preview||!!series;
  series=null;$('#rowTools').hidden=true;placing.classList.remove('rowMode');
  pendingProbe=null;
  replaceId=-1;$('#installed').classList.remove('active');aiming=false;selection=-1;moveId=-1;draft=preview=null;
  drawer.hidden=editor.hidden=placing.hidden=true;$('#catalog').classList.remove('on');
  tags.classList.remove('placing');canvas.classList.remove('cross','blocked');placing.classList.remove('blocked');$('#notice').hidden=true;
  hideCard();
  if(needsRestore)render();
  else for(const tag of tags.children)tag.classList.remove('located','current')
 }
 document.addEventListener('change',e=>{
  if(e.target.matches('.base'))change(()=>project.base=e.target.checked);
 });
 let photos;
 function getPhotos(){
  if(photos)return;
  const status=$('#photoLoad');
  status.hidden=false;status.textContent='Загружаем фотографии каталога…';
  photos=fetch('photos.bin').then(async r=>{
   if(!r.ok)throw Error('Photos unavailable');
   const parts=[],reader=r.body.getReader();let n=0;
   while(true){
    const {value,done}=await reader.read();if(done)break;
    parts.push(value);n+=value.byteLength;
    status.textContent='Фотографии каталога · '+Math.floor(n*100/7569116)+'%';
   }
   return new Blob(parts)
  }).then(blob=>{
   if(blob.size!==7569116)throw Error('Bad photo bundle');
   const urls=new Map();
   for(const card of products){
    if(!card.photoRange)continue;
    const [a,b]=card.photoRange;
    if(!urls.has(a))urls.set(a,URL.createObjectURL(blob.slice(a,b,'image/webp')));
    card.photo=urls.get(a);
   }
   document.querySelectorAll('img[data-photo]').forEach(img=>img.src=catalog.get(img.dataset.photo).photo);
  }).catch(()=>{photos=null;notify('Фото не загрузились. Откройте каталог ещё раз')}).finally(()=>status.hidden=true);
 }
 function openCatalog(){
  getPhotos();
  dismiss();if(!panel.hidden)$('#close').click();
  drawer.hidden=false;$('#catalog').classList.add('on');listModels()
 }
 function showPage(k){
  if(!drawer.hidden&&page===k&&replaceId<0){dismiss();return}
  page=k;showRemoved=false;group='Все';openCatalog()
 }
 $('#catalog').onclick=()=>showPage(0);$('#installed').onclick=()=>showPage(1);$('#drawer .x').onclick=dismiss;
 $('#pickTab').onclick=()=>{replaceId=-1;page=0;listModels()};$('#myTab').onclick=()=>{replaceId=-1;page=1;listModels()};
 $('#removed').onclick=()=>{showRemoved=true;listModels()};$('#placed').onclick=()=>{showRemoved=false;listModels()};
 $('#zoneFilter').onchange=e=>{group=e.target.value;listModels()};
 const normalize=str=>str.toLowerCase().replace(/[^a-zа-яё0-9]/g,'');
 function compatible(d,c){
  const src=tune(d);
  if(src.scene===4||src.scene===5)return false;
  return d.n[1]>.5?c.kind>=2:c.kind<3
 }
 function swapCard(card){
  const i=replaceId,old=items()[i];
  if(isHome(old)&&items().filter(o=>!isHome(o)).length>=limit){notify('Сначала уберите один из добавленных приборов');return}
  const d=make(card);
  Object.assign(d,{p:old.p.slice(),n:old.n.slice(),angle:old.angle,level:old.level,on:old.on,color:card.rgb?old.color:null});
  if(d.n[1]>.5&&card.kind===2)d.tilt=old.tilt||35;
  change(()=>{effects.replace(old,d);removeAt(i);items().splice(i,0,d)});
  inspect(i);notify('Установлен '+card.id,true)
 }
 function listModels(){
  const root=$('#models'),prevScroll=root.scrollTop;root.replaceChildren();
  const removed=defaults().filter(d=>!items().some(x=>x.home===d.home)).map(d=>project.removed?.[d.home]||d).concat(project.bin||[]);
  const count=items().filter(d=>!isHome(d)||project.base).length;
  $('#searchBox').hidden=!!page;$('#projectActions').hidden=$('#inventory').hidden=!page;
  $('#pickTab').classList.toggle('on',!page);$('#myTab').classList.toggle('on',!!page);
  $('#installed').classList.toggle('active',!!page);$('#catalog').classList.toggle('on',!page);
  $('#myTab').textContent='На участке · '+count;
  $('#swapTitle').hidden=replaceId<0;
  if(replaceId>=0)$('#swapTitle').textContent='Заменить · '+lampName(items()[replaceId]);
  $('#bill').disabled=!count;$('#clearMine').disabled=!items().some(d=>!isHome(d));
  $('#removed').textContent='Снятые · '+removed.length;
  $('#placed').classList.toggle('selected',!showRemoved);$('#removed').classList.toggle('selected',showRemoved);
  const search=normalize($('#query').value);
  if(page){
   const source=showRemoved?removed:items();
   const choices=['Все','Мои','Фасад',parkSite?'Навес и мост':'Карнизы',parkSite?'Холмы':'Сад','Дорожка',basinLabel];
   const isGroup=(label,d)=>label==='Все'||(label==='Мои'?!isHome(d):area(d)===label);
   $('#zoneFilter').replaceChildren(...choices.map(name=>new Option(name+' · '+source.filter(d=>isGroup(name,d)).length,name)));
   $('#zoneFilter').value=group;
   source.forEach((d,i)=>{
    if(!isGroup(group,d))return;
    const card=tune(d),row=document.createElement('div'),btn=document.createElement('button');
    row.className='inventoryRow';btn.className='model';
    btn.innerHTML='<img alt=""><span><b></b><small></small></span>';
    const img=btn.querySelector('img');img.src=card.photo;img.dataset.photo=card.id;
    btn.querySelector('b').textContent=lampName(d);
    const hidden=isHome(d)&&!project.base;
    btn.querySelector('small').textContent=area(d)+' · '+(isHome(d)?'Исходный':'Мой прибор')+(showRemoved?'':hidden?' · скрыт':!d.on?' · выкл':' · '+d.level+'%');
    const action=document.createElement('button');action.className='rowAction';
    if(showRemoved){
     action.textContent='Вернуть';
     action.onclick=btn.onclick=()=>{
      if(!isHome(d)&&items().filter(o=>!isHome(o)).length>=limit){notify('Достигнут предел в 32 добавленных прибора');return}
      change(()=>{if(isHome(d))project.base=true;else project.bin.splice(project.bin.indexOf(d),1);items().push(d)});
      notify('Возвращён · '+lampName(d),true)
     }
    }else{
     btn.onclick=()=>{if(hidden)change(()=>project.base=true);inspect(i);focusLamp(d)};
     action.textContent=d.on?'Выкл':'Вкл';action.classList.toggle('lit',d.on&&!hidden);
     action.setAttribute('aria-label',(d.on?'Погасить ':'Включить ')+lampName(d));
     action.onclick=()=>{activate();change(()=>{if(hidden)project.base=true;d.on=hidden||!d.on;d.level||=80})};
    }
    row.append(btn,productLink(card,true),action);
    if(!showRemoved){
     const del=document.createElement('button');del.className='rowDelete';del.innerHTML=xIcon;
     del.setAttribute('aria-label','Снять '+lampName(d));
     del.onclick=()=>{change(()=>removeAt(i));notify('Снято · '+lampName(d),true)};
     row.append(del);
     row.onpointerenter=()=>tags.children[i]?.classList.add('located');
     row.onpointerleave=()=>tags.children[i]?.classList.remove('located')
    }
    root.append(row)
   });
   if(!root.children.length)root.innerHTML='<p class="empty">'+(showRemoved?'Здесь появятся снятые приборы':'В этой группе нет приборов')+'</p>';
   root.scrollTop=prevScroll;return
  }
  const list=products.filter(c=>(replaceId<0||compatible(items()[replaceId],c))&&(!filter||(filter===1?c.kind<3:filter===2?c.kind>=2:!!c.ies))&&normalize(c.id+' '+c.family+' '+c.power+' '+modes[c.kind]).includes(search));
  $('#matches').textContent=list.length+' из '+products.length+(replaceId<0?' · Выберите или перетащите прибор':' · Замена на том же месте');
  if(!list.length)root.innerHTML='<p class="empty">Измените запрос или фильтр</p>';
  list.forEach(card=>{
   const btn=document.createElement('button');btn.className='model';
   btn.innerHTML='<img loading="lazy" draggable="false" alt="" src="'+card.photo+'"><span><b></b><small></small></span>';
   btn.title=replaceId<0?'Разместить на участке':'Заменить прибор';
   btn.querySelector('img').dataset.photo=card.id;
   btn.querySelector('b').textContent=card.id;
   btn.querySelector('small').textContent=modes[card.kind]+' · '+card.power;
   if(card.ies){const badge=document.createElement('strong');badge.className='ies';badge.textContent='IES';btn.querySelector('b').prepend(badge)}
   btn.onclick=()=>replaceId<0?start(make(card)):swapCard(card);
   if(replaceId<0)btn.onpointerdown=e=>{if(e.button===0&&e.pointerType==='mouse')beginDrag(e,card,btn,true)};
   const row=document.createElement('div');row.className='catalogRow';
   row.append(btn);
   if(replaceId<0){
    const line=document.createElement('button');line.className='rowStart';line.textContent='В ряд';
    line.setAttribute('aria-label','В ряд · '+card.id);
    line.onclick=()=>{if(start(make(card)))rowToggle.click()};
    row.append(line)
   }
   row.append(productLink(card,true));root.append(row)
  })
 }
 $('#query').oninput=listModels;
 const filters=[...document.querySelectorAll('#filters button')];
 filters.forEach((b,i)=>b.onclick=()=>{filter=i;filters.forEach(o=>o.classList.toggle('on',o===b));listModels()});
 $('#clearMine').onclick=()=>{change(()=>{for(let i=items().length-1;i>=0;i--)if(!isHome(items()[i]))removeAt(i)});notify('Добавленные приборы сняты',true)};
 $('#bill').onclick=()=>{
  const included=items().filter(d=>!isHome(d)||project.base);
  const lines=['OndeLight · Моя расстановка','Всего приборов — '+included.length,''];
  const counts=new Map();included.forEach(d=>counts.set(d.id,(counts.get(d.id)||0)+1));
  for(const [id,n] of counts)lines.push(id+' — '+n+' шт.   '+(catalog.get(id).url||'Демонстрационный прибор без артикула'));
  lines.push('','№ · Артикул · X / высота / Z, м · Поворот · Наклон · Оптика · Фотометрия · Яркость · Цвет');
  included.forEach((d,i)=>lines.push([i+1,d.id,d.p.map(v=>v.toFixed(2)).join(' / '),d.angle+'°',d.tilt+'° '+(d.n[1]>.5?'от вертикали':'от стены'),angleName(d.beam),modeLabel(d),d.on?d.level+'%':'Выкл',d.color||(tune(d).rgb?'по сцене':'белый')].join(' · ')));
  const a=document.createElement('a');a.href='data:text/plain;charset=utf-8,'+encodeURIComponent(lines.join('\n'));a.download='OndeLight-Villa.txt';a.click()
 };

 function updateFields(){
  const d=items()[selection];if(!d)return;
  const card=tune(d);
  for(const id of ['level','angle','tilt']){
   if(!$('#'+id))continue;
   writeNumber($('#'+id),d[id])
  }
  editor.querySelectorAll('[data-deg]').forEach(el=>el.classList.toggle('selected',+el.dataset.deg===d.angle));
  $('#lampOn').textContent=d.on?'Погасить':'Включить';$('#lampOn').classList.toggle('muted',!d.on);
  if($('#tone')){
   const activeHex=d.color||'#'+saved[preset][zoneOf(d,card)][0];
   $('#tone').value=activeHex;
   document.querySelectorAll('[data-hex]').forEach(b=>b.classList.toggle('picked',b.dataset.hex===activeHex));
  }
  if($('#optic'))$('#optic').value=d.beam;
  if($('#photoMode'))$('#photoMode').textContent=modeLabel(d)
 }
 function inspect(i){
  if(tune(items()[i]).scene===undefined)getPhotos();
  dismiss();if(!panel.hidden)$('#close').click();
  selection=i;
  const d=items()[i],card=tune(d);
  hideCard();
  const xy=cam.camera.worldToScreen(new pc.Vec3(...d.center));
  editor.classList.toggle('right',xy.x<innerWidth*.5);
  const adjustment=(id,name,min,max)=>'<label class="param"><span>'+name+'</span>'+numberBox(id,name,min,max,id==='level'?'%':'°')+'</label>';
  const options=optics(card).slice();
  if(!options.includes(d.beam))options.push(d.beam);
  const isGround=d.n[1]>.5;
  const swatches=['#ffb45b','#ffe4b0','#ffffff','#73bcff','#4be3b5','#ae69ff','#ff536e'];
  editor.innerHTML=`
  <div class="r"><h2>${area(d)}</h2><button id="locate" title="Приблизить прибор" aria-label="Приблизить прибор">${icon('M2 12h5m10 0h5M12 2v5m0 10v5M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0')}</button><button id="lampOn"></button><button class="x" aria-label="Закрыть настройки прибора">${xIcon}</button></div>
  <div class="head r"><img src="${card.photo}" alt=""><span><b>${card.id}</b><small>${card.scene!==undefined?'Демонстрационная модель':card.power+' · '+card.volts}</small>${productLink(card).outerHTML}</span></div>
  <div class="r fxFixture"><label for="fxOwner">Группа</label><select id="fxOwner" aria-label="Группа прибора"></select><button id="fxJump"></button></div>
  <div class="parameters">
  ${[3,4,5,6].includes(card.scene)?'':adjustment('angle','Поворот',-360,360)}
  ${card.kind===2?adjustment('tilt','Наклон',isGround?1:-15,85):[3,5].includes(card.kind)?adjustment('tilt','Наклон',0,85):''}
  ${adjustment('level','Яркость',0,100)}
  </div>
  ${[3,4,5,6].includes(card.scene)?'':'<div class="angles">'+[-90,0,90,180].map(v=>'<button data-deg="'+v+'" aria-label="Повернуть на '+v+'°">'+v+'°</button>').join('')+'</div>'}
  <div class="r optics">
  ${options.length>1?'<label class="r">Оптика<select id="optic" aria-label="Оптика">'+options.map(v=>'<option value="'+v+'">'+angleName(v)+(card.ies&&!card.ies.options[v]?' · эскиз':card.ies&&card.id.includes('RGBW')&&!card.ies.options[v]?.white?' · только RGB':'')+'</option>').join('')+'</select></label>':'<small>'+(card.optic||'Условная форма луча')+'</small>'}
  <small id="photoMode"></small>${card.ies?'<a href="'+card.ies.url+'" title="Архив производителя">IES ↓</a>':''}</div>
  ${card.rgb?'<div class="r"><button id="autoColor" title="Вернуть цвет текущей сцены">Сцена</button><div class="swatches">'+swatches.map((hex,j)=>'<button aria-label="'+['Янтарный','Тёплый белый','Белый','Голубой','Мятный','Фиолетовый','Розовый'][j]+'" data-hex="'+hex+'" style="background:'+hex+'"></button>').join('')+'<input type="color" id="tone" aria-label="Свой цвет"></div></div>':'<small>Белый свет · фиксированный цвет</small>'}
  <div class="ops r"><button id="aim" ${[3,4,5,6].includes(card.scene)?'hidden':''} title="Направить свет в выбранную точку">Навести</button><button id="reposition">Перенести</button><button id="duplicate">Ещё один</button></div><div class="r aux"><button id="swap" ${[4,5].includes(card.scene)?'hidden':''}>Заменить из каталога</button><button id="remove" aria-label="Удалить светильник" title="Удалить">${icon('M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7')} Снять</button></div>
  `;
  editor.querySelector('img').dataset.photo=card.id;
  editor.hidden=false;editor.scrollTop=0;
  $('#inspector .x').onclick=dismiss;
  $('#locate').onclick=()=>focusLamp(d);
  $('#lampOn').onclick=()=>{activate();change(()=>{d.on=!d.on;if(!d.level)d.level=80});updateFields()};
  $('#aim').onclick=()=>{
   start(structuredClone(d),i);aiming=true;
   $('#placing div').innerHTML='<strong>Куда направить свет?</strong><br>'+(card.kind===2?'Нажмите на фасад, дерево или дорожку':card.kind<3?'Выберите направление на стене':card.kind===4?'Укажите точку на земле':'Нажмите на дерево или фасад')
  };
  $('#reposition').onclick=()=>start(structuredClone(d),i);
  $('#duplicate').onclick=()=>{const copy=structuredClone(d);delete copy.home;delete copy.uid;start(copy)};
  $('#swap').onclick=()=>{page=0;openCatalog();replaceId=i;$('#query').value='';filters[0].click()};
  $('#remove').onclick=()=>{dismiss();change(()=>removeAt(i));notify('Снято · '+lampName(d),true)};
  const setColor=color=>{effects.baseColor(d);d.color=color;d.on=true;d.level||=80};
  if(card.rgb){
   $('#autoColor').onclick=()=>{activate();change(()=>setColor(null));updateFields()};
   document.querySelectorAll('[data-hex]').forEach(b=>b.onclick=()=>{activate();change(()=>setColor(b.dataset.hex));updateFields()})
  }
  editor.querySelectorAll('[data-deg]').forEach(el=>el.onclick=()=>{
   change(()=>d.angle=+el.dataset.deg);updateFields()
  });
  editor.querySelectorAll('.precise').forEach(b=>{
   let before=null,wasOn;
   bindNumber(b,()=>d[b.id],value=>{
    if(!before){before=structuredClone(project);wasOn=d.on}
    d[b.id]=value;
    if(b.id==='level'){activate();d.on=value>0}
    updateFields();rebuild()
   },cancel=>{
    if(!before)return;
    if(cancel){d[b.id]=before.items[i][b.id];d.on=wasOn;rebuild()}
    else history(before);
    before=null;updateFields()
   })
  });
  editor.querySelectorAll('input[type=color],select').forEach(b=>{
   b.oninput=()=>{
    editStart??=structuredClone(project);
    activate();
    if(b.id==='tone')setColor(b.value);
    else if(b.id==='optic')d.beam=+b.value;
    updateFields();rebuild()
   };
   b.onchange=()=>{if(editStart)history(editStart);editStart=null}
  });
  effects.inspector(d);updateFields();tags.children[i]?.classList.add('current');
  dirty=true
 }
 function activate(){if(preset===3)sceneBtns[0].click()}
 function start(d,move=-1){
  if(move<0&&items().filter(d=>!isHome(d)).length>=limit){notify('Можно добавить до 32 приборов к исходным');return false}
  dismiss();manual();activate();
  if(!panel.hidden)$('#close').click();
  draft=d;moveId=move;
  $('#rowToggle').hidden=move>=0||tune(d).scene!==undefined&&!tune(d).solar;
  $('#rowToggle').textContent='В ряд';
  placing.hidden=false;canvas.classList.add('cross');tags.classList.add('placing');
  const info=$('#placeInfo');
  info.innerHTML='<strong>'+d.id+'</strong><br>'+(tune(d).scene===4?'Выберите точку на воде':tune(d).scene===5?'Нажмите на край карниза':tune(d).kind===2?'Нажмите на стену, газон или дорожку':tune(d).kind<3?'Нажмите на стену или край перекрытия':'Нажмите на газон или дорожку');
  info.append(document.createElement('br'),productLink(tune(d)));
  return true
 }
 $('#placeCancel').onclick=dismiss;
 function canMount(hit,card,ground){
   if(!hit)return false;
   let valid;
   const {pos:p,normal:n,m}=hit;
   valid=card.scene===4?m===13:card.scene===5?(m===23||m===5)&&p.y>3.4&&p.y<7.9:ground?n.y>.93&&[3,6,7,14,15].includes(m)&&Math.abs(p.x)<14.7&&Math.abs(p.z)<16.7&&!(p.x>2.7&&p.x<9.2&&p.z>3.16&&p.z<13.04)
    :Math.abs(n.y)<.1&&[0,2,23].includes(m)&&p.y>.41&&p.y<7.8&&Math.abs(p.x)<12&&p.z>-10.25&&p.z<2.07;
   if(customSite){
    valid=card.scene===4?m===13:card.scene===5?[0,2,5,23].includes(m)&&p.y>2.4:
     ground?n.y>(parkSite?.66:.90)&&[3,6,7,14,15].includes(m):Math.abs(n.y)<.23&&[0,2,23].includes(m)&&p.y>.2;
   }
   if(ownSite)valid=ground?n.y>.7:Math.abs(n.y)<.32;
   return valid
 }
 let series=null;
 const rowToggle=$('#rowToggle'),rowStep=$('#rowStep'),rowName=$('#rowName');
 const confirmRow=$('#rowConfirm'),rowStatus=$('#rowStatus'),lock=$('#heightLock input');
 function resetRow(){
  series.a=series.b=null;series.lamps=[];preview=null;
  confirmRow.disabled=true;$('#heightLock').hidden=true;$('#rowReset').disabled=true;
  rowStatus.textContent='1 из 2 · '+(tune(draft).kind<2?'Укажите начало ряда на стене':tune(draft).kind===2?'Начните на стене или земле':'Укажите начало ряда на земле');
  pendingProbe=null;placing.classList.remove('blocked');canvas.classList.remove('blocked');
  rebuild()
 }
 rowToggle.onclick=()=>{
  if(series){
   resetRow();series=null;placing.classList.remove('rowMode');
   $('#rowTools').hidden=true;rowToggle.textContent='В ряд';return
  }
  if(limit-items().filter(d=>!isHome(d)).length<2){dismiss();notify('Для ряда нужно два свободных места');return}
  effects.stop();
  const card=tune(draft);
  series={step:card.kind===1||card.kind===5?Math.max(1.5,Math.ceil(card.span*10)/10):1.5};
  const stem=['Акценты','Линия','Прожекторы','Грунтовые','Болларды','Линия'][card.kind]||'Ряд';
  let num=1;
  while(effects.radioShow.groups.some(g=>g.name===stem+' '+num))num++;
  rowName.value=stem+' '+num;lock.checked=true;
  rowToggle.textContent='По одному';placing.classList.add('rowMode');
  $('#rowTools').hidden=false;writeNumber(rowStep,series.step);resetRow()
 };
 bindNumber(rowStep,()=>series?.step||1.5,v=>{if(series){series.step=v;rowPlan()}});
 lock.onchange=()=>rowPlan();
 $('#rowReset').onclick=resetRow;
 function rowPlan(){
  if(!series?.b)return;
  const {a,b,step,ground}=series,card=tune(draft);
  const up=ground?new pc.Vec3(0,1,0):new pc.Vec3(...a.n);
  const start=new pc.Vec3(...a.p),delta=new pc.Vec3(...b.p).sub(start);
  if(ground)delta.y=0;
  else if(lock.checked)delta.y=0;
  const length=delta.length(),slots=Math.floor((length+1e-6)/step)+1;
  const free=limit-items().filter(d=>!isHome(d)).length;
  const linear=card.kind===1||card.kind===5;
  const minStep=linear?card.span:card.kind===4?.18:.1;
  const fail=msg=>{
   series.lamps=[a];rowStatus.textContent=msg;confirmRow.disabled=true;rebuild()
  };
  if(step+.0001<minStep)return fail('Минимальный шаг для этой модели '+minStep.toFixed(2)+' м');
  if(slots<2)return fail('Длина '+length.toFixed(2)+' м · Уменьшите шаг или укажите конец дальше');
  if(slots>free)return fail('Мест '+free+' · Увеличьте шаг до '+(Math.ceil(length/(free-1)*100)/100)+' м');
  const lamps=[],reach=ground?1.35:.26;
  const dir=delta.normalize(),back=up.clone().mulScalar(-1);
  for(let i=0;i<slots;i++){
   const expected=start.clone().addScaled(dir,i*step);
   const origin=expected.clone().addScaled(up,reach);
   const hit=pick(0,0,false,back.clone(),reach*2,origin);
   if(!canMount(hit,card,ground)||hit.normal.dot(up)<(ground?.7:.96))continue;
   const p=hit.pos;
   if(!ground&&Math.abs(p.clone().sub(start).dot(up))>.15)continue;
   if(items().some(d=>(project.base||!isHome(d))&&Math.hypot(d.p[0]-p.x,d.p[1]-p.y,d.p[2]-p.z)<.1))continue;
   const d={...a,p:[p.x,p.y,p.z],n:ground?[0,1,0]:[hit.normal.x,hit.normal.y,hit.normal.z]};
   delete d.uid;delete d.center;
   if(linear){
    const ref=ground?new pc.Vec3(0,0,-1):new pc.Vec3(0,-1,0);
    const side=new pc.Vec3().cross(up,ref);
    d.angle=Math.round(Math.atan2(-dir.dot(ref),dir.dot(side))*180/Math.PI)
   }
   lamps.push(d)
  }
  series.lamps=lamps;confirmRow.disabled=lamps.length<2;
  rowStatus.textContent=length.toFixed(2).replace('.',',')+' м · Приборов '+lamps.length+(slots>lamps.length?' · Пропусков '+(slots-lamps.length):'');
  rebuild()
 }
 function rowPick(d,ground){
  if(!series.a){
   series.a=d;series.ground=ground;series.lamps=[d];
   $('#heightLock').hidden=ground;$('#rowReset').disabled=false;
   rowStatus.textContent='2 из 2 · Укажите конец ряда';rebuild();return
  }
  const a=series.a;
  const n=new pc.Vec3(...a.n),offset=new pc.Vec3(...d.p).sub(new pc.Vec3(...a.p));
  if(ground!==series.ground||(!ground&&(n.dot(new pc.Vec3(...d.n))<.96||Math.abs(n.dot(offset))>.15))){
   notify('Выберите конец ряда на той же поверхности');return
  }
  series.b=d;rowPlan()
 }
 confirmRow.onclick=()=>{
  if(!series||confirmRow.disabled)return;
  const name=rowName.value.trim()||'Ряд',lamps=series.lamps;
  if(effects.radioShow.groups.some(g=>g.name===name)){notify('Такая группа уже есть. Измените название');rowName.focus();return}
  if(rowStep.getAttribute('aria-invalid')==='true')return;
  series=null;preview=null;dismiss();
  change(()=>{items().push(...lamps);effects.addRow(name,lamps)});
  notify(name+' · Установлено '+lamps.length,true)
 };

 function probe(x,y,commit=false,drop=false){
  pendingProbe=null;
  if(!draft)return;
  if((aiming||series?.a)&&!commit)return;
  const card=tune(draft);
  const hit=pick(x,y,aiming&&[2,3,5].includes(card.kind));
  const ground=card.kind===2?(aiming?draft.n[1]>.5:hit?.normal?.y>(parkSite?.66:.93)):card.kind>=3;
  if(aiming){
   const a=items()[moveId];
   if(!hit){notify('Выберите точку на объекте');return}
   const to=hit.pos.clone().sub(new pc.Vec3(...a.center));
   const n=new pc.Vec3(...a.n),up=ground?new pc.Vec3(0,0,-1):new pc.Vec3(0,-1,0);
   const side=new pc.Vec3().cross(n,up);
   const u=to.dot(up),v=to.dot(side),height=to.dot(n);
   if(Math.hypot(u,v)<.02 || (ground&&card.kind!==4&&height<0)){notify('Выберите цель дальше от прибора и выше него');return}
   const id=moveId;
   change(()=>{
    a.angle=Math.round(Math.atan2(v,u)*180/Math.PI);
    if(!ground&&card.kind===2)a.tilt=clamp(Math.round(Math.atan2(height,Math.hypot(u,v))*180/Math.PI),-15,85);
    if(ground&&card.kind!==4)a.tilt=clamp(Math.round(Math.atan2(Math.hypot(u,v),height)*180/Math.PI),card.kind===2?1:0,85)
   });
   inspect(id);return
  }
  const valid=canMount(hit,card,ground);
  if(hit){
   const {pos:p,normal:n}=hit;
   if(valid){
    const loc=[p.x,p.y,p.z],normal=[n.x,n.y,n.z];
    preview={...draft,p:loc,n:customSite&&ground?[0,1,0]:normal};
    if(card.scene===4){preview.p[1]=.105;preview.n=[0,1,0]}
    if(card.scene===5){preview.p[1]=customSite?p.y-.04:p.y>5?7.37:3.67;preview.n=[0,1,0]}
    if(card.kind===2&&((draft.n?.[1]>.5)!==ground))preview.tilt=ground?56:0;
    if(ground&&(!draft.p||draft.n?.[1]<.5)&&[2,3,5].includes(tune(draft).kind))preview.angle=Math.round(Math.atan2(p.x,p.z+4)*180/Math.PI);
   }
  }
  canvas.classList.toggle('blocked',!valid);placing.classList.toggle('blocked',!valid);
  if(!valid){
   // Hold the last valid location across windows, sky and gaps in the mesh.
   if(!commit)return;
   if(drop)dismiss();
   notify(card.scene===4?'Нажмите на поверхность воды':card.scene===5?'Выберите торец карниза':ground?'Выберите землю или мощение за границей воды':card.kind===2?'Нужна стена, газон или дорожка':'Нужна сплошная стена или торец карниза. На стекло поставить нельзя.')
   return
  }
  if(commit&&valid&&series){
   const anchor=preview;preview=null;rowPick(anchor,ground);return
  }
  if(commit&&valid){
   const install=preview,k=moveId<0?items().length:moveId;
   preview=draft=null;moveId=-1;
   change(()=>{
    if(ownSite&&k===items().length)effects.includeNew(install);
    items()[k]=install
   });inspect(k);
   if(saved[preset][zoneOf(install,card)][1]===0)notify('Эта зона выключена в настройках света')
  }else rebuild()
 }
 let drag=null,pendingProbe=null;
 function queueProbe(e){pendingProbe={x:e.clientX,y:e.clientY,draft}}
 function beginDrag(e,ref,btn,isNew){
  if(drag||draft)return;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,ref,btn,isNew,started:false};
  btn.setPointerCapture(e.pointerId)
 }
 document.addEventListener('pointermove',e=>{
  if(drag&&drag.id===e.pointerId){
   if(!drag.started&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>6){
    const {isNew,ref}=drag;
    drag.started=true;
    if(!start(isNew?make(ref):structuredClone(items()[ref]),isNew?-1:ref)){drag=null;return}
   }
   if(drag.started)queueProbe(e)
  }else if(draft&&e.target===canvas&&!touches.size)queueProbe(e)
 });
 document.addEventListener('pointerup',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const {started,isNew,ref}=drag;drag=null;
  if(started){
   e.preventDefault();
   // Pointer capture dispatches a compatibility click to the source button after a drop.
   if(isNew){
    const stop=ev=>{ev.preventDefault();ev.stopImmediatePropagation()};
    document.addEventListener('click',stop,{capture:true,once:true});
    setTimeout(()=>document.removeEventListener('click',stop,true),80)
   }
   probe(e.clientX,e.clientY,true,true)
  }
  else if(!isNew)inspect(ref)
 },true);
 document.addEventListener('pointercancel',()=>{drag=null;press=null;if(draft)dismiss()});
 let press=null;
 canvas.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0){press=null;return}
  press={x:e.clientX,y:e.clientY};
  pendingProbe=null;
 },true);
 canvas.addEventListener('pointerup',e=>{
  if(press&&Math.hypot(press.x-e.clientX,press.y-e.clientY)<5){
   if(draft)probe(e.clientX,e.clientY,true);
   else if(!editor.hidden||!drawer.hidden)dismiss()
  }
  press=null
 },true);
 canvas.addEventListener('pointerleave',()=>{if(!drag)pendingProbe=null;if(!drag&&preview){preview=null;rebuild()}});
 window.addEventListener('keydown',e=>{
  if(e.target.matches('.precise'))return;
  if(e.key==='Escape'){if(effects.picking){effects.done();return}drag=null;dismiss()}
  if(e.target.matches('input[type=search],input[type=text],select'))return;
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='d'&&selection>=0){e.preventDefault();$('#duplicate').click()}
  if(e.key==='Delete'&&selection>=0)$('#remove').click();
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){e.preventDefault();$('#redo').click()}
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();$(e.shiftKey?'#redo':'#undo').click()}
 });
 const effects=createEffects({getProject:()=>project,items,build,tune,area,zoneOf,lampName,isHome,dismiss,hideCard,history,persist,notify,activate,icon,xIcon});
 const radio=createRadio({getList:()=>visualList,enabled:d=>!isHome(d)||project.base,tune,change,activate,effects,build,items});
 render();
 radio?.begin();
 return {effects,radio,get inspecting(){return !editor.hidden||effects.open},get adjusting(){return !!(drag?.started||pendingProbe||editStart)},tick,dismiss}
}
