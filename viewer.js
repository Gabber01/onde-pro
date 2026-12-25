async function unpack(path,size){
 if(!window.DecompressionStream)throw Error('Для 3D-просмотра обновите браузер');
 const r=await boot.blob(path);
 const data=await new Response(r.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 if(data.byteLength!==size)throw Error('Повторите загрузку страницы');
 if(path!=='villa-v4.bin')return data;
 const [n,k]=new Uint32Array(data,0,2);
 if(8+28*n+4*k!==size)throw Error('Ошибка загрузки модели');
 const packed=new Uint8Array(data),raw=new Uint8Array(size);
 raw.set(packed.subarray(0,8));
 let cursor=8;
 for(const [start,count,stride] of [[8,n,12],[8+12*n,n,16],[8+28*n,k,4]]){
  for(let j=0;j<stride;j++){
   let dst=start+j;
   for(let i=0;i<count;i++,dst+=stride)raw[dst]=packed[cursor++]
  }
 }
 return raw.buffer;
}
'use strict';
const $=q=>document.querySelector(q), canvas=$('#view'),panel=$('aside');
const zones=['wall','line','trees','path','water','room'],labels=['Фасад',parkSite?'Навес и мост':'Карнизы','Деревья','Дорожка',basinLabel,'Интерьер'];
const scenes=[
 [['ffae59',86],['ffcb85',68],['ffce7c',73],['ffbd68',76],['73e2ff',72],['ffb364',79]],
 [['a8cbff',65],['7fa9ff',72],['67d7cb',83],['a1d5ff',58],['478aff',94],['ffc784',45]],
 [['ff5b89',95],['9966ff',92],['5edaff',91],['ff995a',88],['905bff',94],['ffad6b',73]],
 Array.from({length:6},()=>['ffb766',0])];
const saved=structuredClone(scenes);
let preset=0,dirty=true;
const current=zones.map(()=>new Float32Array(3));
const sceneBtns=[...$('#scenes').querySelectorAll('button')].slice(0,4);
function numberBox(id,label,min,max,unit){
 return '<span class="entry"><input type="text" inputmode="decimal" class="precise" autocomplete="off" role="spinbutton" aria-label="'+label+'" id="'+id+'" aria-valuemin="'+min+'" aria-valuemax="'+max+'" title="От '+min+' до '+max+unit+'"><span aria-hidden="true">'+unit+'</span></span>'
}
function writeNumber(input,value){
 input.setAttribute('aria-valuenow',value);
 if(document.activeElement!==input)input.value=String(value).replace('.',',')
}
function bindNumber(input,read,apply,end=()=>{}){
 const min=+input.getAttribute('aria-valuemin'),max=+input.getAttribute('aria-valuemax');
 const parse=()=>{const str=input.value.trim().replace('−','-').replace(',','.').replace(/[°%]$/,'').trim();
  return /^[+-]?(?:[0-9]+[.]?[0-9]*|[.][0-9]+)$/.test(str)?Number(str):NaN};
 let cancel=false,old=0;
 input.onfocus=()=>{cancel=false;old=read();input.select()};
 input.oninput=()=>{
  const n=parse(),ok=Number.isFinite(n)&&n>=min&&n<=max;
  input.setAttribute('aria-invalid',!ok);
  if(ok&&n!==read())apply(n)
 };
 input.onblur=()=>{
  const n=parse();
  const value=cancel||!Number.isFinite(n)?old:Math.max(min,Math.min(max,n));
  if(value!==read())apply(value);
  end(cancel);input.removeAttribute('aria-invalid');writeNumber(input,read())
 };
 input.onkeydown=e=>{
  e.stopPropagation();
  if(e.key==='Escape'||e.key==='Enter'){e.preventDefault();cancel=e.key==='Escape';input.blur();return}
  if(e.key==='ArrowUp'||e.key==='ArrowDown'){
   e.preventDefault();
   const delta=(e.shiftKey?10:e.altKey?0.1:1)*(e.key==='ArrowUp'?1:-1);
   input.value=String(Math.min(max,Math.max(min,+(read()+delta).toFixed(3)))).replace('.',',');
   input.oninput();input.select()
  }
 }
}
// Room light has its own temporary layer during comparison. Preset values stay intact.
const roomIndex=zones.indexOf('room'),windowsButton=$('#windows');
const tones={warm:['ffb364','Тёплый'],neutral:['ffe7cf','Нейтральный'],cool:['98caff','Холодный']};
const lastRoom=scenes.map(scene=>scene[roomIndex][1]||75);
let roomPreview=null,previewLevel=0;
const zoneValue=k=>k===roomIndex&&roomPreview?roomPreview:saved[preset][k];
function previewRoom(off,restore=null,level=0){
 const base=saved[preset][roomIndex];
 roomPreview=off?[base[0],0]:restore;previewLevel=level||base[1]||lastRoom[preset];sync()
}
function roomLevel(value){
 const room=zoneValue(roomIndex);
 if(room[1]&&room[1]!==value){
  if(roomPreview)previewLevel=room[1];else lastRoom[preset]=room[1]
 }
 room[1]=value;sync()
}
function previousLevel(){return roomPreview?previewLevel:lastRoom[preset]}
function switchRoom(){roomLevel(zoneValue(roomIndex)[1]?0:previousLevel())}
windowsButton.hidden=ownSite;windowsButton.onclick=switchRoom;
function roomControls(row,compact){
 row.hidden=ownSite;
 if(ownSite)return;
 row.className='roomControls';
 if(compact){
  const power=document.createElement('button');
  power.id='roomPower';power.onclick=switchRoom;row.append(power)
 }
 const dim=document.createElement('button');
 dim.id=compact?'roomDim':'roomDimZone';dim.textContent='15 %';dim.title='Приглушить свет в окнах до 15 %';
 dim.onclick=()=>roomLevel(zoneValue(roomIndex)[1]===15?(previousLevel()===15?75:previousLevel()):15);
 row.append(dim);
 for(const [key,[hex,label]] of Object.entries(tones)){
  if(compact&&key==='neutral')continue;
  const btn=document.createElement('button');
  btn.textContent=label;btn.dataset.tone=key;btn.title=label+' свет в окнах';
  btn.onclick=()=>{const room=zoneValue(roomIndex);room[0]=hex;roomLevel(room[1]||previousLevel())};
  row.append(btn)
 }
 if(compact)sync()
}
zones.forEach((id,k)=>{
 const section=$('section'),b=document.createElement('article');
 b.innerHTML='<div class="zone"><button title="Включить или выключить" aria-label="Питание · '+labels[k]+'">'+$('#off svg').outerHTML+'</button><label for="'+id+'">'+labels[k]+'</label><input type=color aria-label="Цвет · '+labels[k]+'">'+numberBox(id,'Яркость · '+labels[k],0,100,'%')+'</div>';
 const [c,a]=b.querySelectorAll('input'),toggle=b.querySelector('button');
 let prev=75;
 bindNumber(a,()=>zoneValue(k)[1],value=>{if(k===roomIndex)return roomLevel(value);saved[preset][k][1]=value;sync()});
 c.oninput=()=>{zoneValue(k)[0]=c.value.slice(1);sync()};
 toggle.onclick=()=>{const s=saved[preset][k];if(s[1]){prev=s[1];s[1]=0}else{s[1]=prev}sync()};
 if(k===roomIndex){
  b.hidden=ownSite;toggle.onclick=switchRoom;
  const row=document.createElement('div');roomControls(row,false);b.append(row)
 }
 section.append(b);
});
function sync(){
 dirty=true;
 document.querySelectorAll('aside section article').forEach((b,k)=>{
  const [hex,value]=zoneValue(k);
  b.querySelector('input').value='#'+hex;
  writeNumber(b.querySelector('.precise'),value);
  b.querySelector('button').style.color=value?'#ffcc68':'#999';
 });
 const [tone,level]=zoneValue(roomIndex);
 const power=$('#roomPower');
 if(power)power.textContent='Окна · '+(level?Math.round(level)+' %':'Выкл');
 for(const button of [windowsButton,power])if(button){
  button.setAttribute('aria-pressed',!!level);
  button.title=level?'Погасить свет в окнах':'Включить свет в окнах';
  button.style.setProperty('--room','#'+tone)
 }
 for(const btn of document.querySelectorAll('.roomControls button[data-tone]')){
  btn.setAttribute('aria-pressed',!!level&&tone===tones[btn.dataset.tone][0])
 }
 for(const id of ['#roomDim','#roomDimZone'])$(id)?.setAttribute('aria-pressed',level===15);
 sceneBtns.forEach((b,k)=>b.classList.toggle('on',k===preset));
}
sceneBtns.forEach((b,k)=>b.onclick=()=>{
 studio?.effects.stop();
 if(k===3)saved[3]=structuredClone(scenes[3]);
 preset=k;sync()
});
$('#restore').onclick=()=>{studio?.effects.stop();saved[preset]=structuredClone(scenes[preset]);sync()};
$('#adjust').onclick=()=>{if(panel.hidden)studio?.dismiss();$('#adjust').classList.toggle('on',panel.hidden);panel.hidden=!panel.hidden};
$('#close').onclick=()=>$('#adjust').click();sync();
const app=new pc.Application(canvas,{graphicsDeviceOptions:{powerPreference:'high-performance',antialias:true,alpha:false,preserveDrawingBuffer:true}});
const device=app.graphicsDevice;
app.autoRender=false;
const vertexGLSL=`
attribute vec3 vertex_position;
attribute vec4 vertex_texCoord0;
uniform mat4 matrix_viewProjection;
varying vec3 P;
varying vec4 D;
void main(){
 P=vertex_position; D=vertex_texCoord0;
 gl_Position=matrix_viewProjection*vec4(P,1.);
}`;
function material(name,fragmentGLSL){
 const m=new pc.ShaderMaterial({uniqueName:name,attributes:{vertex_position:pc.SEMANTIC_POSITION,vertex_texCoord0:pc.SEMANTIC_TEXCOORD0},vertexGLSL,fragmentGLSL});
 m.cull=pc.CULLFACE_NONE;return m
}
function add(name,p,uv,i,mat,layer=0){
 const mesh=new pc.Mesh(device);mesh.setPositions(p);mesh.setUvs(0,uv,4);mesh.setIndices(i);mesh.update();
 const e=new pc.Entity(name);const item=new pc.MeshInstance(mesh,mat,e);
 e.addComponent('render',{meshInstances:[item],layers:[layer]});app.root.addChild(e);
}
async function tex(url,max){
 const img=new Image();img.src=URL.createObjectURL(await boot.blob(url));try{await img.decode()}finally{URL.revokeObjectURL(img.src)}
 let source=img;
 if(img.width>max){
  const small=document.createElement('canvas');small.width=max;small.height=Math.round(img.height*max/img.width);
  small.getContext('2d').drawImage(img,0,0,small.width,small.height);source=small;
 }
 const t=new pc.Texture(device,{format:pc.PIXELFORMAT_RGBA8,flipY:false,mipmaps:true,anisotropy:4});
 t.setSource(source);return t;
}
const waterLayer=new pc.Layer({name:'Pool'});
app.scene.layers.pushOpaque(waterLayer);
let studio;
const cam=new pc.Entity('Villa'),mirror=new pc.Entity('Reflection');
const rt=new pc.Texture(device,{width:896,height:512,format:pc.PIXELFORMAT_RGBA8,mipmaps:false,minFilter:pc.FILTER_LINEAR,magFilter:pc.FILTER_LINEAR});
const target=new pc.RenderTarget({colorBuffer:rt,depth:true});
cam.addComponent('camera',{layers:[0,waterLayer.id],priority:1,clearColor:new pc.Color(.12,.19,.28),nearClip:.05,farClip:ownSite?Math.max(1000,userModels.radius*10):195});
mirror.addComponent('camera',{layers:[0],priority:0,renderTarget:target,aspectRatioMode:pc.ASPECT_MANUAL,nearClip:.05,farClip:ownSite?Math.max(1000,userModels.radius*10):195});
app.root.addChild(cam);app.root.addChild(mirror);
app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
app.setCanvasResolution(pc.RESOLUTION_AUTO);
let renderScale=1;
function resize(){
 device.maxPixelRatio=renderScale*Math.min(1.8,devicePixelRatio,2200/innerWidth);
 app.resizeCanvas(innerWidth,innerHeight);
 mirror.camera.aspectRatio=innerWidth/innerHeight;
 cam.camera.fov=mirror.camera.fov=innerWidth<innerHeight?57:43;
 dirty=true
}
window.addEventListener('resize',resize);resize();
const waterShader=`
varying vec3 P;
uniform sampler2D reflection;
uniform vec2 pixels;
uniform float seconds;
uniform highp sampler2D layoutMap;
uniform int poolCount;
uniform vec3 water;
uniform vec3 view_position;
void main(){
 vec2 uv=gl_FragCoord.xy/pixels;
 float a=sin(34.*P.z+3.8*P.x+seconds*1.2)+sin(53.*P.z-7.*P.x+seconds)+.6*sin(86.*P.z+P.x*8.-seconds*2.);
 float b=sin(23.*P.x+13.*P.z-seconds*.81)+cos(37.*P.x-17.*P.z+seconds*1.5);
 vec2 q=vec2(uv.x,1.-uv.y)+vec2(b*.0015,a*.004);
 vec3 reflected=texture2D(reflection,clamp(q,.003,.997)).rgb;
 float facing=normalize(view_position-P).y;
 vec3 glow=vec3(0.);
 for(int i=0;i<36;++i){
  if(i>=poolCount)break;
  vec2 delta=P.xz-texelFetch(layoutMap,ivec2(0,i),0).xz;
  vec3 c=texelFetch(layoutMap,ivec2(1,i),0).rgb;
  glow+=c*(.024+.37*exp(-length(delta)*1.94)+.055*exp(-abs(delta.y)*.6-abs(delta.x)*4.));
 }
 glow*=1.+.08*a+.025*b;
 vec3 c=mix(reflected*.94,glow+vec3(.013,.039,.045),.18+.66*facing)+glow*.55;
 gl_FragColor=vec4(c,1.);
}`;
const views=siteInfo.views||[[.305,.146,26.2,0,2.66,1.8],[0,.041,18.1,0,3.37,.1],[-.405,.52,19.5,-1.8,1.18,4.23],[.095,.036,15.7,4.2,1.88,1.57]];
function frame(k){
 const v=views[k].slice();
 if(ownSite){v[2]*=Math.max(1,innerHeight/innerWidth*.77);return v}
 v[2]*=Math.max(.91,Math.min(1.47,1.51*innerHeight/innerWidth));
 if(estateSite&&k===0&&innerHeight>innerWidth)v[2]=Math.min(84,40*innerHeight/innerWidth);
 if(innerHeight>innerWidth && k===0){if(!customSite){v[1]=.21;v[3]=.55;v[4]=2.15}}
 return v
}
const state=frame(0),goal=frame(0);
let focusWeight=0,focused=false,raised=0;
function focusStation(){
 if(estateSite){buttons[1].click();return}
 const [x,y,z]=stationBase;
 manual();setSpin(false);focused=true;
 Object.assign(goal,[.22+Math.round((state[0]-.22)/(2*Math.PI))*2*Math.PI,.66,innerWidth<760?1.95:1.48,x,y+1.095,z]);
}
function focusLamp(d){
 manual();focused=true;
 const [x,y,z]=d.center;
 const wall=Math.abs(d.n[1])<.5;
 let az=wall?Math.atan2(d.n[0],d.n[2]):z< -8?Math.PI:Math.abs(x)>10?Math.sign(x)*1.35:.1;
 az+=Math.round((state[0]-az)/(2*Math.PI))*2*Math.PI;
 Object.assign(goal,[az,wall?.07:.39,innerWidth<760?9:10,x,Math.max(1,y),z]);
}
state[0]+=.34;state[2]+=2;state[1]+=.08;
let spin=false,active=0;
const buttons=[...document.querySelectorAll('#views button')];
window.addEventListener('resize',()=>{if(active>=0)buttons[active].click()});
function setSpin(value){spin=value;$('#orbit').classList.toggle('on',spin);dirty=true}
function indicate(k){active=k;buttons.forEach((b,i)=>b.classList.toggle('on',i===k))}
buttons.forEach((b,k)=>b.onclick=()=>{
 focused=estateSite&&k===1;setSpin(false);indicate(k);
 const end=frame(k);end[0]+=Math.round((state[0]-end[0])/(2*Math.PI))*2*Math.PI;
 Object.assign(goal,end);
});
$('#orbit').onclick=()=>{if(!spin){buttons[0].click();indicate(-1)}setSpin(!spin)};
if(!document.fullscreenEnabled)$('#full').hidden=true;
$('#full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
$('#snap').onclick=()=>{
 const a=document.createElement('a');a.href=canvas.toDataURL('image/png');a.download='OndeLight-'+placeId+'.png';a.click()
};
const touches=new Map();
function manual(){
 if(spin)setSpin(false);
 if(active>=0){indicate(-1);Object.assign(goal,state)}
 $('.hint').style.opacity=0;dirty=true
}
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
function zoom(k){manual();goal[2]=clamp(goal[2]*k,ownSite?.25:estateSite||focused?1.4:7,ownSite?Math.max(32,userModels.radius*4):estateSite?92:44)}
$('#plus').onclick=()=>zoom(.82);$('#minus').onclick=()=>zoom(1.22);
canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(clamp(e.deltaY,-150,150)*.0015))},{passive:false});
if(ownSite)canvas.oncontextmenu=e=>e.preventDefault();
canvas.onpointerdown=e=>{manual();canvas.setPointerCapture(e.pointerId);touches.set(e.pointerId,[e.clientX,e.clientY])};
const span=()=>{const [a,b]=touches.values();return Math.hypot(a[0]-b[0],a[1]-b[1])};
canvas.onpointermove=e=>{
 const old=touches.get(e.pointerId);if(!old)return;
 const before=touches.size===2?span():0;
 touches.set(e.pointerId,[e.clientX,e.clientY]);
 if(before){zoom(before/Math.max(1,span()));return}
 // A drag follows the same fraction of the viewport on large and small displays.
 if(ownSite&&(e.shiftKey||e.buttons===2||e.buttons===4)){
  const unit=2*state[2]*Math.tan(cam.camera.fov*Math.PI/360)/innerHeight;
  const move=cam.right.clone().mulScalar((old[0]-e.clientX)*unit).addScaled(cam.up,(e.clientY-old[1])*unit);
  for(let i=3;i<6;i++)state[i]=goal[i]=clamp(state[i]+[move.x,move.y,move.z][i-3],-userModels.radius,userModels.radius);
  dirty=true;return
 }
 const dx=(e.clientX-old[0])/clamp(innerWidth,720,3400),dy=(e.clientY-old[1])/clamp(innerHeight,550,1800);
 goal[0]-=dx*4.25;goal[1]=clamp(goal[1]+dy*1.95,-.065,1.38);
 state[0]=goal[0];state[1]=goal[1];
 dirty=true;
};
canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=e=>touches.delete(e.pointerId);
document.onkeydown=e=>{if(e.key==='Escape'&&!panel.hidden)$('#close').click();if(e.key==='Home')buttons[0].click()};
if(innerWidth<760||matchMedia('(pointer:coarse)').matches)$('.hint').textContent='Коснитесь прибора для настройки · Двумя пальцами меняйте масштаб';
async function load(){
 const [sourceModel,ao,source,forest,atlas,lawn,station]=await Promise.all([
 ownSite?userModels.load():customSite?loadPlaceMesh():unpack('villa-v4.bin',39789328),customSite?new Uint8Array(512*512).fill(255):unpack('ground.bin',262144),fetch('house.frag?v=18').then(r=>r.text()),tex(customSite&&!estateSite&&!ownSite?placeId+'.jpg':'forest4k.jpg',4096),tex('villa.png',2048),tex('grass.jpg',1024),estateSite?null:loadPlaceMesh('station')]);
 const model=ownSite?sourceModel.mesh:sourceModel;
 const code=(ownSite?'#define SITE 5\n':customSite?'#define SITE '+({coast:1,gallery:2,park:3,estate:4})[placeId]+'\n':'')+source;
 const [n,count]=new Uint32Array(model,0,2);
 const pixels=new pc.Texture(device,{width:512,height:512,format:pc.PIXELFORMAT_R8,mipmaps:true});
 pixels.lock().set(new Uint8Array(ao));pixels.unlock();
 const [extra,products]=await Promise.all([fetch('beam.glsl?v=10').then(r=>r.text()),fetch('catalog.json').then(r=>r.json())]);
 const [ies,raw]=await Promise.all([fetch('ies.json').then(r=>r.json()),unpack('ies.bin',6824344)]);
 if(raw.byteLength!==ies.width*ies.height*8)throw Error('Неполная таблица IES');
 const iesMap=new pc.Texture(device,{width:ies.width,height:ies.height,format:pc.PIXELFORMAT_RGBA16F,
  mipmaps:false,minFilter:pc.FILTER_LINEAR,magFilter:pc.FILTER_LINEAR,addressU:pc.ADDRESS_CLAMP_TO_EDGE,addressV:pc.ADDRESS_CLAMP_TO_EDGE});
 iesMap.lock().set(new Uint16Array(raw));iesMap.unlock();
 for(const card of products)card.ies=ies.models[card.id];
 const house=material('villa',code.replace('// EXTRA_LIGHTS',extra));
 if(ownSite){
  let mapped=lawn;
  if(sourceModel.image){
   const image=new Image(),url=URL.createObjectURL(sourceModel.image);
   try{
    image.src=url;await image.decode();
    mapped=new pc.Texture(device,{format:pc.PIXELFORMAT_RGBA8,flipY:false,mipmaps:true,anisotropy:4});mapped.setSource(image)
   }finally{URL.revokeObjectURL(url)}
  }
  house.setParameter('modelGround',Math.max(30,Math.max(...userModels.active.size)*2));
  house.setParameter('modelMap',mapped);house.setParameter('modelColumns',sourceModel.cols||1);
 }
 house.setParameter('iesMap',iesMap);
 house.setParameter('iesPixel',new Float32Array([1/ies.width,1/ies.height]));
 for(const [key,val] of Object.entries({atlas,forest,lawn,ground:pixels}))house.setParameter(key,val);
 house.setParameter('twilight',1.);
 const vertices=new Float32Array(model,8,n*3), props=new Float32Array(model,8+n*12,n*4), indices=new Uint32Array(model,8+n*28,count);
 // Separate the original fixture housings from the metalwork of the house.
 if(!customSite)for(let j=0;j<n;j++)if(props[j*4+2]===12&&j>=12248)props[j*4+2]=30;
 add('Blender scene',vertices,props,indices,house);
 if(station){
  const [nv,ni]=new Uint32Array(station,0,2),p=new Float32Array(station,8,3*nv);
  const [x,y,z]=stationBase;
  for(let i=0;i<p.length;i+=3){p[i]+=x-.67;p[i+1]+=y-.458;p[i+2]+=z-.42}
  add('Base Station 16',p,new Float32Array(station,8+12*nv,4*nv),new Uint32Array(station,8+28*nv,ni),house)
 }
 const originals=customSite?placeData.lamps:await fetch('lamps.json').then(r=>r.json());
 const sky=material('pine-sky',code.slice(0,code.indexOf('vec3 glazing'))+`
 void main(){vec3 d=normalize(P-view_position);vec3 c=panorama(d);
 gl_FragColor=vec4(c,1.);}`);
 sky.setParameter('forest',forest);sky.setParameter('twilight',1.0);
 const edge=ownSite?Math.max(120,userModels.radius*5):85;
 add('Sky',[-1,-1,-1,1,-1,-1,1,1,-1,-1,1,-1,-1,-1,1,1,-1,1,1,1,1,-1,1,1].map(u=>u*edge),new Float32Array(32),[0,1,2,0,2,3,4,5,6,4,6,7,0,1,5,0,5,4,2,3,7,2,7,6,0,3,7,0,7,4,1,2,6,1,6,5],sky);
 const pool=material('pool',waterShader);
 studio=createStudio(house,products,vertices,props,indices,originals,pool);pool.setParameter('reflection',rt);
 if(ownSite){
  mirror.camera.enabled=false;
 }else if(customSite){
  const waterIndices=[];
  for(let i=0;i<count;i+=3)if(props[indices[i]*4+2]===13)waterIndices.push(indices[i],indices[i+1],indices[i+2]);
  const waterVertices=[];
  for(const j of waterIndices)waterVertices.push(vertices[3*j],vertices[3*j+1],vertices[3*j+2]);
  add('Water',waterVertices,new Float32Array(waterIndices.length*4),waterIndices.map((_,i)=>i),pool,waterLayer.id)
 }else add('Pool',[2.96,.092,12.8,8.9,.092,12.8,8.9,.092,3.4,2.96,.092,3.4],new Float32Array(16),[0,1,2,0,2,3],pool,waterLayer.id);
 let elapsed=0,slow=0,quiet=0,mirrorPending=false;
 // Lower pixel cost only when input is missing frame deadlines. Restore full detail on release.
 function adapt(dt,busy){
  if(busy){
   quiet=0;
   slow=dt>.019?slow+1:Math.max(0,slow-1);
   if(slow>=4&&renderScale===1){renderScale=.74;resize()}
  }else{
   slow=0;quiet+=dt;
   if(quiet>.18&&renderScale!==1){renderScale=1;resize()}
  }
 }
 app.on('update',dt=>{
  elapsed+=dt;
  if(spin){goal[0]+=dt*.151;dirty=true}
  // Drag follows the pointer directly. Smooth only preset travel and wheel zoom.
  const motion=touches.size?1:1-Math.exp(-dt*(active>=0?6.8:21));
  let moving=false;
  for(let i=0;i<6;i++){
   if(Math.abs(goal[i]-state[i])<.0002)state[i]=goal[i];
   else state[i]+=(goal[i]-state[i])*motion;
   if(Math.abs(state[i]-goal[i])>.0002)moving=true;
  }
  const [az,el,r0,x0,y,z0]=state,cs=Math.cos(az),sn=Math.sin(az);
  const lift=innerWidth<=760&&innerHeight>540&&studio.inspecting?.155:0;
  focusWeight+=((focused?1:0)-focusWeight)*motion;
  raised+=(lift-raised)*motion;
  if(Math.abs(lift-raised)>.0001||Math.abs((focused?1:0)-focusWeight)>.001)moving=true;
  const shift=clamp((.88-cs)*1.13,0,1),s=shift*shift*(3-2*shift)*(1-focusWeight);
  const z=ownSite||estateSite?z0:z0*(1-s)+(customSite?0:-4.45)*s,x=ownSite||estateSite?x0:x0*(1-s);
  const r=ownSite||estateSite?r0:Math.max(r0,(8+8*s+3*Math.abs(sn))*(1-focusWeight));
  const h=Math.max(.65,y+r*Math.sin(el)),a=x+r*Math.cos(el)*sn,b=z+r*Math.cos(el)*cs;
  const lookY=y-2*r*raised*Math.tan(cam.camera.fov*Math.PI/360);
  cam.setPosition(a,h,b);cam.lookAt(x,lookY,z);
  mirror.setPosition(a,.184-h,b);mirror.lookAt(x,.184-lookY,z);
  const adjusting=studio.adjusting;
  adapt(dt,spin||touches.size>0||adjusting||moving||studio.effects.playing);
  const cameraChanged=dirty||moving;
  const blend=1-Math.exp(-dt*8);
  zones.forEach((zone,i)=>{
   const [hex,intensity]=zoneValue(i),c=current[i];
   const strength=roomPreview&&zone==='water'?0:intensity;
   for(let j=0;j<3;j++){
    const want=parseInt(hex.slice(j*2,j*2+2),16)*strength/25500;
    c[j]+=(want-c[j])*blend;
    if(Math.abs(c[j]-want)>.001)moving=true
   }
   house.setParameter(zone,c)
  });
  studio.tick(cameraChanged);studio.radio?.draw(cameraChanged);
  // Water ripples only alter UVs. Reuse the pool reflection until the camera or lighting changes.
  // The water can reuse its previous reflection during a fixture drag.
  // A final frame refreshes it even when the last pointer event didn't change the light.
  if(adjusting&&dirty)mirrorPending=true;
  if(mirrorPending&&!adjusting){dirty=true;mirrorPending=false}
  const fxFrame=studio.effects.update(dt);
  const refreshMirror=moving||dirty&&!adjusting||fxFrame===2&&!adjusting;
  if(!ownSite&&mirror.camera.enabled!==refreshMirror)mirror.camera.enabled=refreshMirror;
  pool.setParameter('pixels',[device.width,device.height]);pool.setParameter('seconds',elapsed);
  const visible=cam.camera.worldToScreen(new pc.Vec3(5.9,.1,8));
  if(fxFrame||dirty||moving||!ownSite&&(customSite||visible.z>0&&visible.x>-180&&visible.y<innerHeight+200&&visible.x<innerWidth+180) && Math.floor(elapsed*24)!==Math.floor((elapsed-dt)*24))app.renderNextFrame=true;
  dirty=moving;
 });
 if(placeId==='pines'&&new URLSearchParams(location.search).get('show')==='mirror')studio.effects.mirrorDemo();
 if(parkSite&&new URLSearchParams(location.search).get('show')==='walk')studio.effects.tour();
 if(ownSite)document.querySelector('.hint').textContent=innerWidth<760?'Выберите светильник в каталоге и коснитесь поверхности':'Выберите прибор в каталоге · Правая кнопка мыши перемещает вид';
 app.once('postrender',boot.done);
 app.start()
}
load().catch(e=>{
 if(ownSite){
  const retry=document.getElementById('retry');
  retry.textContent='Вернуться к выбору объекта';
  retry.onclick=()=>location.assign('?v=16&scene=pines')
 }
 boot.fail('Не удалось открыть сцену. '+e.message);console.error(e)});
