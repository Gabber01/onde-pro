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
  surfaces.push({start,e1,e2,n,m})
 }
 const s=new pc.Vec3(),h=new pc.Vec3(),q=new pc.Vec3();
 return (x,y,includeGarden=false)=>{
  const eye=cam.getPosition(),dir=cam.camera.screenToWorld(x,y,1).sub(eye).normalize();
  let near=Infinity,face;
  for(const f of surfaces){
   h.cross(dir,f.e2);
   const det=f.e1.dot(h);
   if(Math.abs(det)<1e-7)continue;
   s.sub2(eye,f.start);
   const u=s.dot(h)/det;if(u<0||u>1)continue;
   q.cross(s,f.e1);
   const v=dir.dot(q)/det;if(v<0||v+u>1)continue;
   const t=f.e2.dot(q)/det;
   if(t>.05&&t<near){near=t;face=f}
  }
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
function fixtureRenderer(house){
 const buffers=['originType','axisSpread','tintLength','mounting','gridIES','driveIES'].map(name=>{
  const a=new Float32Array(32*4);
  return {a,set:()=>house.setParameter(name+'[0]',a)}
 });
 const mat=material('fixture-shell',`
 varying vec3 P;
 varying vec4 D;
 uniform vec3 view_position;
 void main(){
  vec3 n=normalize(cross(dFdx(P),dFdy(P)));
  float edge=1.-abs(dot(n,normalize(view_position-P)));
  vec3 metal=vec3(.064,.073,.087)*(.94+.6*n.y)+vec3(.13)*pow(edge,3.);
  gl_FragColor=vec4(D.w>.5?D.xyz+vec3(.028):metal,1.);
 }`);
 const mesh=new pc.Mesh(device),node=new pc.Entity('OndeLight');
 const parts=[],colors=[],faces=[];
 function shape(center,x,y,z,radius,height,depth,sides,emission){
  const start=parts.length/3, rgb=emission||[0,0,0];
  for(let j=0;j<2;j++)for(let i=0;i<sides;i++){
   const a=(i+.5)*2*Math.PI/sides,k=sides===4?Math.SQRT2:1;
   const point=center.clone().addScaled(x,k*radius*Math.cos(a)).addScaled(z,k*depth*Math.sin(a)).addScaled(y,(j-.5)*height);
   parts.push(point.x,point.y,point.z);colors.push(...rgb,emission?1:0);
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
  list.forEach(({d,card,kind,tint,grid,drive},i)=>{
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
  house.setParameter('fixtureCount',list.length);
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
 return build
}

function createStudio(house,products,vertices,props,indices){
 const pick=sitePicker(vertices,props,indices),build=fixtureRenderer(house);
 const catalog=new Map(products.map(c=>[c.id,c]));
 const modes=['Фасад','Фасад · линия','Фасад и сад · прожектор','Сад · грунтовый','Сад · боллард','Сад · линия'];
 const key='onde.villa.layout.v1',limit=32;
 const undo=[],redo=[];
 let aiming=false,project={base:true,items:[]},selection=-1,draft=null,preview=null,moveId=-1,showTags=true,filter=0,page=0,editStart;
 try{
  const old=JSON.parse(localStorage.getItem(key));
  if(old&&typeof old.base==='boolean'&&Array.isArray(old.items)&&old.items.length<=limit&&old.items.every(d=>catalog.has(d.id)&&[d.p,d.n].every(a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite))&&[d.angle,d.tilt,d.beam,d.level].every(Number.isFinite)&&(!d.color||/^#[a-f0-9]{6}$/i.test(d.color))))project=old
 }catch{}
 const icon=path=>'<svg viewBox="0 0 24 24"><path d="'+path+'"/></svg>';
 const xIcon=icon('M6 6l12 12M6 18 18 6');
 const baseControl='<label class="baseRow">Исходная подсветка участка<input type="checkbox" class="base" role="switch"></label>';
 canvas.insertAdjacentHTML('afterend','<div id="tags"></div>');
 document.body.insertAdjacentHTML('beforeend',`
 <div id="kit">
 <button id="catalog">${icon('M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 17.5h7m-3.5-3.5v7')}Каталог</button>
 <div class="glass">
 <button title="Отменить" id="undo" aria-label="Отменить">${icon('M4 10l5-5M4 10l5 5M4 10h11a5 5 0 010 10h-4')}</button>
 <button title="Повторить" id="redo" aria-label="Повторить">${icon('M20 10l-5-5M20 10l-5 5M20 10H9a5 5 0 000 10h4')}</button>
 <button id="markers" title="Показать или скрыть метки" aria-label="Метки приборов">${icon('M12 22S4 14 4 9a8 8 0 1116 0c0 5-8 13-8 13zM15 9a3 3 0 11-6 0 3 3 0 016 0z')}<span id="total">0</span></button></div></div>
 <div id="drawer" hidden><div class="cap">
 <div class="tabs r"><button id="pickTab">Светильники</button><button id="myTab">На участке</button><button aria-label="Закрыть каталог" class="x">${xIcon}</button></div>
 <div id="searchBox"><input id="query" type="search" placeholder="Серия, артикул или мощность" aria-label="Найти светильник">
 <div class="r" id="filters"><button class="on">Все</button><button>Фасад</button><button>Сад</button><button>IES</button></div>
 <small id="matches"></small></div>
 <div id="projectActions" class="r" hidden><button id="bill">Скачать список</button><button id="clearMine">Убрать мои</button></div>
 </div><div id="models"></div>${baseControl}</div>
 <div id="inspector" hidden></div>
 <div id="placing" hidden><div></div><button>Отмена</button></div><div id="notice" role="status" hidden></div>`);
 const drawer=$('#drawer'),editor=$('#inspector'),tags=$('#tags'),hint=$('.hint'),placing=$('#placing');
 let eventTimer;
 function notify(msg){
  clearTimeout(eventTimer);$('#notice').hidden=false;$('#notice').textContent=msg;
  eventTimer=setTimeout(()=>$('#notice').hidden=true,2400)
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
  dismiss();to.push(project);project=from.pop();persist();render()
 }
 $('#undo').onclick=()=>travel(undo,redo);$('#redo').onclick=()=>travel(redo,undo);
 const tune=d=>catalog.get(d.id);
 const optics=c=>c.ies?Object.keys(c.ies.options).map(Number):c.lens;
 const angleName=a=>a===1060?'10×60°':a+'°';
 function cardMessage(c){return c.ies?'Угол без IES':'Эскиз без IES'}
 function modeLabel(d){
  const c=tune(d),grid=c.ies?.options[d.beam];
  if(!grid)return cardMessage(c);
  return !c.rgb?'IES · W':grid.white?'IES · RGBW':'IES · RGB';
 }
 function make(card){
  return {id:card.id,angle:0,tilt:card.kind===3?8:card.kind===5?10:0,level:100,color:null,on:true,beam:optics(card).includes(30)?30:optics(card)[0]||(/CROSS|SPOT W/.test(card.family)?7:48)}
 }
 function typeOf(c){
  if(c.kind===0&&/CROSS/.test(c.family))return 7;
  if(c.kind===0&&/AL1|Mini Spot/.test(c.family))return 6;
  return c.kind
 }

 function rebuild(){
  const list=items().slice();
  if(preview)list[moveId<0?list.length:moveId]=preview;
  build(list.map(d=>{
    const card=tune(d),kind=typeOf(card);
    const zone=card.kind===2&&d.n[1]>.5?2:[0,1,0,2,3,2][card.kind],s=saved[preset][zone];
    const hex=card.rgb?(d.color?.slice(1)||s[0]):'ffe2ad';
    const grid=card.ies?.options[d.beam];
    const level=!d.on||preset===3?0:d.level*.01*s[1]*.01;
    const rgb=[0,2,4].map(k=>parseInt(hex.slice(k,k+2),16)/255);
    const peak=Math.max(...rgb,.001);
    const white=grid?.white?Math.min(...rgb):0;
    const drive=card.rgb?[...rgb.map(c=>c-white),white]:[0,0,0,1];
    const intensity=level*(grid?1/peak:clamp(Math.pow(card.watt/18,.34),.57,2.2)/.85);
    const tint=rgb.map(c=>c*intensity);
    return {d,card,kind,tint,grid,drive}
  }));
  house.setParameter('showBase',project.base?1:0);
  visualList=list;dirty=true
 }
 let visualList=[],lastSettings='';
 function marker(num){
  const t=document.createElement('button');t.className='tag';
  t.onpointerdown=e=>{if(e.button!==0)return;manual();beginDrag(e,num,t,false)};
  t.onclick=e=>{if(e.detail===0)inspect(num)};
  return t
 }
 function tick(){
  const settings=preset+'-'+JSON.stringify(saved[preset]);
  if(lastSettings!==settings){lastSettings=settings;rebuild();if(selection>=0&&!editor.hidden)updateFields()}
  const eye=cam.getPosition();
  while(tags.childElementCount<visualList.length)tags.append(marker(tags.childElementCount));
  while(tags.childElementCount>visualList.length)tags.lastChild.remove();
  visualList.forEach((d,i)=>{
   const tag=tags.children[i],p=new pc.Vec3(...d.center);
   const screen=cam.camera.worldToScreen(p);
   const delta=eye.clone().sub(p),normal=new pc.Vec3(...d.n);
   const ghost=d===preview;
   const hide=(!showTags&&!ghost)||delta.dot(normal)<0||screen.x<0||screen.y<0||screen.x>innerWidth||screen.y>innerHeight||cam.forward.dot(delta)>0;
   tag.hidden=hide;
   if(hide)return;
   if(!ghost && (tag.sx!==screen.x||tag.sy!==screen.y)){
    tag.sx=screen.x;tag.sy=screen.y;
    const obstruction=pick(screen.x,screen.y);
    tag.occluded=obstruction&&obstruction.near+.16<delta.length();
   }
   if(!ghost&&tag.occluded){tag.hidden=true;return}
   tag.style.transform='translate3d('+screen.x+'px,'+screen.y+'px,0) translate(-50%,-50%)';
   tag.classList.toggle('preview',ghost);tag.classList.toggle('current',selection===i);
   if(tag.textContent!==String(i+1))tag.textContent=i+1;
   if(tag.title!==d.id)tag.title=d.id
  })
 }
 function render(){
  $('#total').textContent=items().length;
  $('#markers').classList.toggle('on',!showTags);
  $('#undo').disabled=!undo.length;$('#redo').disabled=!redo.length;
  document.querySelectorAll('.base').forEach(b=>b.checked=project.base);
  if(!drawer.hidden&&page)listModels();
  rebuild();tick()
 }
 function dismiss(){
  aiming=false;selection=-1;moveId=-1;draft=preview=null;
  drawer.hidden=editor.hidden=placing.hidden=true;$('#catalog').classList.remove('on');
  tags.classList.remove('placing');canvas.classList.remove('cross');$('#notice').hidden=true;
  render()
 }
 $('#markers').onclick=()=>{showTags=!showTags;render()};
 document.addEventListener('change',e=>{
  if(e.target.matches('.base'))change(()=>project.base=e.target.checked);
 });
 let photos;
 function getPhotos(){
  if(photos)return;
  photos=fetch('photos.bin').then(r=>r.blob()).then(blob=>{
   if(blob.size!==7569116)throw Error('Bad photo bundle');
   const urls=new Map();
   for(const card of products){
    const [a,b]=card.photoRange;
    if(!urls.has(a))urls.set(a,URL.createObjectURL(blob.slice(a,b,'image/webp')));
    card.photo=urls.get(a);
   }
   document.querySelectorAll('img[data-photo]').forEach(img=>img.src=catalog.get(img.dataset.photo).photo);
  }).catch(()=>{photos=null;notify('Фото не загрузились. Откройте каталог ещё раз')});
 }
 function openCatalog(){
  getPhotos();
  if(!drawer.hidden){dismiss();return}
  dismiss();if(!panel.hidden)$('#close').click();
  drawer.hidden=false;$('#catalog').classList.add('on');listModels()
 }
 $('#catalog').onclick=openCatalog;$('#drawer .x').onclick=dismiss;
 $('#pickTab').onclick=()=>{page=0;listModels()};$('#myTab').onclick=()=>{page=1;listModels()};
 const normalize=str=>str.toLowerCase().replace(/[^a-zа-яё0-9]/g,'');
 function listModels(){
  const root=$('#models');root.replaceChildren();root.scrollTop=0;
  $('#searchBox').hidden=!!page;$('#projectActions').hidden=!page;
  $('#pickTab').classList.toggle('on',!page);$('#myTab').classList.toggle('on',!!page);
  $('#myTab').textContent='На участке · '+items().length;
  $('#bill').disabled=$('#clearMine').disabled=!items().length;
  const search=normalize($('#query').value);
  const list=page?items().map(tune):products.filter(c=>(!filter||(filter===1?c.kind<3:filter===2?c.kind>=2:!!c.ies))&&normalize(c.id+' '+c.family+' '+c.power+' '+modes[c.kind]).includes(search));
  $('#matches').textContent=list.length+' из '+products.length+' · Выберите или перетащите прибор';
  if(!list.length)root.innerHTML='<p style="padding:0 12px;color:#bbb">'+(page?'Вы пока не добавили светильники':'Измените запрос или фильтр')+'</p>';
  list.forEach((card,index)=>{
   const btn=document.createElement('button');btn.className='model';
   btn.innerHTML='<img loading="lazy" draggable="false" alt="" src="'+card.photo+'"><span><b></b><small></small></span><em>'+(page?'›':'+')+'</em>';
   btn.querySelector('img').dataset.photo=card.id;
   btn.querySelector('b').textContent=(page?'№ '+(index+1)+' · ':'')+card.id;
   btn.querySelector('small').textContent=modes[card.kind]+' · '+card.power;
   if(card.ies){const badge=document.createElement('strong');badge.className='ies';badge.textContent='IES';btn.querySelector('b').prepend(badge)}
   btn.onclick=()=>page?inspect(index):start(make(card));
   if(!page)btn.onpointerdown=e=>{if(e.button===0&&e.pointerType==='mouse')beginDrag(e,card,btn,true)};
   root.append(btn)
  })
 }
 $('#query').oninput=listModels;
 const filters=[...document.querySelectorAll('#filters button')];
 filters.forEach((b,i)=>b.onclick=()=>{filter=i;filters.forEach(o=>o.classList.toggle('on',o===b));listModels()});
 $('#clearMine').onclick=()=>change(()=>project.items=[]);
 $('#bill').onclick=()=>{
  const lines=['OndeLight · Моя расстановка','Всего приборов — '+items().length,''];
  const counts=new Map();items().forEach(d=>counts.set(d.id,(counts.get(d.id)||0)+1));
  for(const [id,n] of counts)lines.push(id+' — '+n+' шт.   '+catalog.get(id).url);
  lines.push('','№ · Артикул · X / высота / Z, м · Поворот · Наклон · Оптика · Фотометрия · Яркость · Цвет');
  items().forEach((d,i)=>lines.push([i+1,d.id,d.p.map(v=>v.toFixed(2)).join(' / '),d.angle+'°',d.tilt+'° '+(d.n[1]>.5?'от вертикали':'от стены'),angleName(d.beam),modeLabel(d),d.on?d.level+'%':'Выкл',d.color||(tune(d).rgb?'по сцене':'белый')].join(' · ')));
  const a=document.createElement('a');a.href='data:text/plain;charset=utf-8,'+encodeURIComponent(lines.join('\n'));a.download='OndeLight-Villa.txt';a.click()
 };

 function updateFields(){
  const d=items()[selection];if(!d)return;
  const card=tune(d);
  for(const id of ['level','angle','tilt']){
   if(!$('#'+id))continue;
   $('#'+id).value=d[id];$('#'+id+'Out').textContent=d[id]+(id==='level'?'%':'°')
  }
  $('#lampOn').textContent=d.on?'Погасить':'Включить';$('#lampOn').classList.toggle('muted',!d.on);
  if($('#tone')){
   const activeHex=d.color||'#'+saved[preset][card.kind===2&&d.n[1]>.5?2:[0,1,0,2,3,2][card.kind]][0];
   $('#tone').value=activeHex;
   document.querySelectorAll('[data-hex]').forEach(b=>b.classList.toggle('picked',b.dataset.hex===activeHex));
  }
  if($('#optic'))$('#optic').value=d.beam;
  if($('#photoMode'))$('#photoMode').textContent=modeLabel(d)
 }
 function inspect(i){
  getPhotos();
  dismiss();if(!panel.hidden)$('#close').click();
  selection=i;showTags=true;
  const d=items()[i],card=tune(d);
  const xy=cam.camera.worldToScreen(new pc.Vec3(...d.center));
  editor.classList.toggle('right',xy.x<innerWidth*.5);
  const adjustment=(id,name,min,max)=>'<label class="adjustment"><span class="r">'+name+'<output id="'+id+'Out"></output></span><input aria-label="'+name+'" type="range" id="'+id+'" min="'+min+'" max="'+max+'"></label>';
  const options=optics(card).slice();
  if(!options.includes(d.beam))options.push(d.beam);
  const isGround=d.n[1]>.5;
  const swatches=['#ffb45b','#ffe4b0','#ffffff','#73bcff','#4be3b5','#ae69ff','#ff536e'];
  editor.innerHTML=`
  <div class="r"><h2>Прибор № ${i+1}</h2><button id="lampOn"></button><button class="x" aria-label="Закрыть настройки прибора">${xIcon}</button></div>
  <div class="head r"><img src="${card.photo}" alt=""><span><b>${card.id}</b><small>${card.power} · ${card.volts} · ${modes[card.kind]}</small></span></div>
  ${card.rgb?'<div class="r"><button id="autoColor" title="Вернуть цвет текущей сцены">Сцена</button><div class="swatches">'+swatches.map((hex,j)=>'<button aria-label="'+['Янтарный','Тёплый белый','Белый','Голубой','Мятный','Фиолетовый','Розовый'][j]+'" data-hex="'+hex+'" style="background:'+hex+'"></button>').join('')+'<input type="color" id="tone" aria-label="Свой цвет"></div></div>':'<small>Белый свет · фиксированный цвет</small>'}
  ${adjustment('level','Яркость',0,100)}
  ${adjustment('angle',!isGround?'Поворот на стене':'Поворот',-180,180)}
  ${card.kind===2?adjustment('tilt',isGround?'От вертикали':'От стены',isGround?1:-15,85):[3,5].includes(card.kind)?adjustment('tilt','Наклон луча',0,85):''}
  ${options.length>1?'<label class="r">Оптика<select id="optic" aria-label="Оптика">'+options.map(v=>'<option value="'+v+'">'+angleName(v)+(card.ies&&!card.ies.options[v]?' · эскиз':card.ies&&card.id.includes('RGBW')&&!card.ies.options[v]?.white?' · только RGB':'')+'</option>').join('')+'</select></label>':'<small>'+(card.optic||'Условная форма луча')+'</small>'}
  <div class="ops r"><button id="aim" title="Направить свет в выбранную точку">Навести</button><button id="reposition">Перенести</button><button id="duplicate">Ещё один</button><button id="remove" aria-label="Удалить светильник" title="Удалить">${icon('M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7')}</button></div>
  <div class="r" style="margin-bottom:10px"><a href="${card.url}" rel="noopener" target="_blank">Карточка ОНДЕ ↗</a><small id="photoMode"></small>${card.ies?'<a href="'+card.ies.url+'" title="Архив производителя">Скачать IES</a>':''}</div>${baseControl}`;
  editor.querySelector('img').dataset.photo=card.id;
  editor.hidden=false;editor.scrollTop=0;
  $('#inspector .x').onclick=dismiss;
  $('#lampOn').onclick=()=>{activate();change(()=>{d.on=!d.on;if(!d.level)d.level=80});updateFields()};
  $('#aim').onclick=()=>{
   start(structuredClone(d),i);aiming=true;
   $('#placing div').innerHTML='<strong>Куда направить свет?</strong><br>'+(card.kind===2?'Нажмите на фасад, дерево или дорожку':card.kind<3?'Выберите направление на стене':card.kind===4?'Укажите точку на земле':'Нажмите на дерево или фасад')
  };
  $('#reposition').onclick=()=>start(structuredClone(d),i);
  $('#duplicate').onclick=()=>start(structuredClone(d));
  $('#remove').onclick=()=>{dismiss();change(()=>items().splice(i,1))};
  const setColor=color=>{d.color=color;d.on=true;d.level||=80};
  if(card.rgb){
   $('#autoColor').onclick=()=>{activate();change(()=>setColor(null));updateFields()};
   document.querySelectorAll('[data-hex]').forEach(b=>b.onclick=()=>{activate();change(()=>setColor(b.dataset.hex));updateFields()})
  }
  editor.querySelectorAll('input:not(.base),select').forEach(b=>{
   b.oninput=()=>{
    editStart??=structuredClone(project);
    activate();
    if(b.id==='tone')setColor(b.value);
    else if(b.id==='optic')d.beam=+b.value;
    else {d[b.id]=+b.value;if(b.id==='level')d.on=d.level>0}
    updateFields();rebuild()
   };
   b.onchange=()=>{if(editStart)history(editStart);editStart=null}
  });
  updateFields();render()
 }
 function activate(){if(preset===3)sceneBtns[0].click()}
 function start(d,move=-1){
  if(move<0&&items().length>=limit){notify('На участке уже 32 прибора');return false}
  dismiss();manual();activate();
  if(!panel.hidden)$('#close').click();
  draft=d;moveId=move;
  placing.hidden=false;canvas.classList.add('cross');tags.classList.add('placing');
  const info=$('#placing div');
  info.innerHTML='<strong>'+d.id+'</strong><br>'+(tune(d).kind===2?'Нажмите на стену, газон или дорожку':tune(d).kind<3?'Нажмите на стену или край перекрытия':'Нажмите на газон или дорожку');
  return true
 }
 $('#placing button').onclick=dismiss;
 function probe(x,y,commit=false){
  if(!draft)return;
  if(aiming&&!commit)return;
  const card=tune(draft);
  const hit=pick(x,y,aiming&&[2,3,5].includes(card.kind));
  const ground=card.kind===2?(aiming?draft.n[1]>.5:hit?.normal?.y>.93):card.kind>=3;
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
  let valid=false;
  if(hit){
   const {pos:p,normal:n,m}=hit;
   valid=ground?n.y>.93&&[3,6,7,14,15].includes(m)&&Math.abs(p.x)<14.7&&Math.abs(p.z)<16.7&&!(p.x>2.7&&p.x<9.2&&p.z>3.16&&p.z<13.04)
    :Math.abs(n.y)<.1&&[0,2,23].includes(m)&&p.y>.41&&p.y<7.8&&Math.abs(p.x)<12&&p.z>-10.25&&p.z<2.07;
   if(valid){
    const loc=[p.x,p.y,p.z],normal=[n.x,n.y,n.z];
    preview={...draft,p:loc,n:normal};
    if(card.kind===2&&((draft.n?.[1]>.5)!==ground))preview.tilt=ground?56:0;
    if(ground&&(!draft.p||draft.n?.[1]<.5)&&[2,3,5].includes(tune(draft).kind))preview.angle=Math.round(Math.atan2(p.x,p.z+4)*180/Math.PI);
   }
  }
  if(!valid){
   preview=null;
   if(commit)notify(ground?'Выберите землю или мощение за границей бассейна':card.kind===2?'Нужна стена, газон или дорожка':'Нужна сплошная стена или торец карниза. На стекло поставить нельзя.')
  }
  if(commit&&valid){
   const install=preview,k=moveId<0?items().length:moveId;
   preview=draft=null;moveId=-1;
   change(()=>{items()[k]=install});inspect(k);
   if(saved[preset][card.kind===2&&ground?2:[0,1,0,2,3,2][card.kind]][1]===0)notify('Эта зона выключена в настройках света')
  }else rebuild()
 }
 let drag=null;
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
   if(drag.started)probe(e.clientX,e.clientY)
  }else if(draft&&e.target===canvas&&!touches.size)probe(e.clientX,e.clientY)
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
   probe(e.clientX,e.clientY,true)
  }
  else if(!isNew)inspect(ref)
 },true);
 document.addEventListener('pointercancel',()=>{drag=null;press=null;if(draft)dismiss()});
 let press=null;
 canvas.addEventListener('pointerdown',e=>{
  if(!e.isPrimary){press=null;return}
  press={x:e.clientX,y:e.clientY};
  if(preview){preview=null;rebuild()}
 },true);
 canvas.addEventListener('pointerup',e=>{
  if(press&&Math.hypot(press.x-e.clientX,press.y-e.clientY)<5){
   if(draft)probe(e.clientX,e.clientY,true);
   else if(!editor.hidden||!drawer.hidden)dismiss()
  }
  press=null
 },true);
 canvas.addEventListener('pointerleave',()=>{if(!drag&&preview){preview=null;rebuild()}});
 window.addEventListener('keydown',e=>{
  if(e.key==='Escape'){drag=null;dismiss()}
  if(e.target.matches('input,select'))return;
  if(e.key==='Delete'&&selection>=0)$('#remove').click();
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();$(e.shiftKey?'#redo':'#undo').click()}
 });
 render();
 return {get base(){return project.base},dark:new Float32Array(3),tick,dismiss}
}

