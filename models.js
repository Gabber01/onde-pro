'use strict';
// Store processed geometry in this browser. Scene URLs contain only a random local ID.
const userModels=(()=>{
 const indexKey='onde.models.v1';
 function list(){try{return JSON.parse(localStorage.getItem(indexKey)||'[]').filter(o=>/^own-[a-f0-9-]{36}$/.test(o.id)&&typeof o.name==='string'&&o.size.length===3&&o.size.every(x=>x>=0&&x<=501))}catch{return []}}
 let library=list();
 const query=new URLSearchParams(location.search).get('scene'),active=library.find(o=>o.id===query);
 const url=id=>'?v=18&scene='+encodeURIComponent(id);
 function store(action,id,data){
  return new Promise((resolve,reject)=>{
   const req=indexedDB.open('OndeLightModels',1);
   req.onupgradeneeded=()=>req.result.createObjectStore('objects');
   req.onerror=()=>reject(req.error);
   req.onsuccess=()=>{
    const db=req.result,tx=db.transaction('objects',action==='get'?'readonly':'readwrite'),os=tx.objectStore('objects');
    const job=action==='put'?os.put(data,id):os[action](id);
    tx.oncomplete=()=>{db.close();resolve(job.result)};
    tx.onabort=()=>{db.close();reject(tx.error)}
   }
  })
 }
 const dialog=document.createElement('dialog');
 dialog.id='modelDialog';dialog.setAttribute('aria-labelledby','modelTitle');
 dialog.innerHTML='<div class="modelHead"><h2 id="modelTitle">Загрузить модель</h2><button type="button" aria-label="Закрыть импорт">×</button></div>'+
 '<div id="modelFirst"><button type="button" id="modelBrowse"><svg viewBox="0 0 24 24"><path d="M12 16V3M6 9l6-6 6 6M3 15v6h18v-6"/></svg><b>Выбрать файлы</b><span>или перетащить их в это окно</span></button>'+
 '<input hidden type="file" multiple id="modelFiles">'+
 '<p>GLB, glTF, SKP, IFC, OBJ, FBX, DAE, 3DS, STL, PLY, OFF, 3MF, 3D DXF, STEP, IGES, BREP или ZIP</p>'+
 '<p>Материалы и текстуры выберите вместе с моделью или соберите в ZIP. Для Blender используйте GLB, для Revit — IFC. Чертежи без поверхностей не подойдут.</p>'+
 '<small>До 96 МБ и 420 000 треугольников. Обработка и хранение только в этом браузере.</small></div>'+
 '<div id="modelReady" hidden><strong id="modelName"></strong><canvas id="modelPreview" width="770" height="320"></canvas>'+
 '<div class="modelFields"><label>Размер по длинной стороне, м<input inputmode="decimal" id="modelScale" autocomplete="off"></label>'+
 '<label>Ось вверх<select id="modelAxis"><option>Y</option><option>Z</option><option>X</option><option>-Y</option><option>-Z</option><option>-X</option></select></label></div>'+
 '<p id="modelSize"></p><small id="modelInfo"></small><div class="modelActions"><button id="modelAgain">Другой файл</button><button id="modelGo">Открыть объект</button></div></div>'+
 '<p id="modelProgress" role="status" hidden></p><div id="modelAlert" role="alert" hidden></div>';
 document.body.append(dialog);
 const get=id=>dialog.querySelector('#'+id),first=get('modelFirst'),ready=get('modelReady'),progress=get('modelProgress'),alert=get('modelAlert'),files=get('modelFiles'),axis=get('modelAxis'),scale=get('modelScale'),go=get('modelGo');
 let worker=null,model=null,saving=false;
 function view(hint='',error=''){
  progress.hidden=!hint;progress.textContent=hint;alert.hidden=!error;alert.textContent=error;
  first.hidden=!!model||!!hint;ready.hidden=!model||!!hint
 }
 function reset(){
  worker?.terminate();worker=null;model=null;files.value='';view()
 }
 dialog.querySelector('button').onclick=()=>{if(!saving)dialog.close()};
 dialog.oncancel=e=>{if(saving)e.preventDefault()};
 dialog.onclose=reset;
 get('modelAgain').onclick=reset;
 const topButton=document.createElement('button');
 topButton.title='Загрузить модель';topButton.id='quickModel';topButton.setAttribute('aria-label',topButton.title);
 topButton.innerHTML='<svg viewBox="0 0 24 24"><path d="M12 16V3M6 9l6-6 6 6M3 15v6h18v-6"/></svg><span>Загрузить модель</span>';
 topButton.onclick=open;document.querySelector('.control').prepend(topButton);

 get('modelBrowse').onclick=()=>files.click();
 files.onchange=()=>{if(files.files.length)read([...files.files])};
 function open(){
  document.getElementById('places').hidden=true;document.getElementById('place').setAttribute('aria-expanded','false');
  if(!dialog.open)dialog.showModal()
 }
 for(const event of ['dragover','drop'])document.addEventListener(event,e=>{
  if(!e.dataTransfer?.types.includes('Files'))return;
  e.preventDefault();if(event==='drop'&&!saving){open();read([...e.dataTransfer.files])}
 });
 dialog.onkeydown=e=>e.stopPropagation();
 function read(selection){
  reset();view('Открываю модель…');
  const fail=msg=>{reset();view('',msg)};
  try{
   const w=worker=new Worker('model-worker.js?v=16');
   w.onerror=()=>worker===w&&fail('Не удалось загрузить модуль чтения. Проверьте соединение и повторите попытку.');
   w.onmessage=({data:d})=>{
    if(worker!==w)return;
    if(d.text){view(d.text);return}
    if(d.error){fail(d.error);return}
    worker.terminate();worker=null;model=d.model;
    const name=model.name,type=name.split('.').pop().toLowerCase(),length=Math.max(...model.dims);
    axis.value=['stl','ply','brep'].includes(type)?'Z':'Y';
    let size=length;
    if(type==='fbx'&&length>180)size/=100;
    if(size>500)size/=1000;
    if(size>500||size<.5)size=20;
    scale.value=Number(size.toPrecision(6));
    get('modelName').textContent=name;
    get('modelInfo').textContent=(size!==length?'Масштаб подобран автоматически. Проверьте размер. ':'Проверьте размеры и ориентацию. ')+(model.missing?'Часть текстур недоступна. Показаны цвета материалов. ':'')+'Объект сохранится в этом браузере.';
    view();preview()
   };
   worker.postMessage(selection)
  }catch{fail('Не удалось запустить обработку файла.')}
 }
 function convert(p,i,up){
  const x=p[i],y=p[i+1],z=p[i+2],a=up.endsWith('Z')?[x,z,-y]:up.endsWith('X')?[-y,x,z]:[x,y,z];
  if(up.startsWith('-')){a[1]*=-1;a[2]*=-1}return a
 }
 function measure(){
  const value=Number(scale.value.trim().replace(',','.')),factor=value/Math.max(...model.dims);
  const size=convert(model.dims,0,axis.value).map(x=>Math.abs(x)*factor);
  go.disabled=!(value>=.2&&value<=500&&size[1]>.0001);
  get('modelSize').textContent=go.disabled?'Укажите размер от 0,2 до 500 м и проверьте ось вверх.':'Ширина × высота × глубина · '+size.map(x=>x.toLocaleString('ru',{maximumFractionDigits:3})).join(' × ')+' м';
  return {factor,size}
 }
 function preview(){
  measure();
  const {points:p,indices:f,dims}=model,ctx=get('modelPreview').getContext('2d'),s=224/Math.max(...dims);
  ctx.fillStyle='#0b1219';ctx.fillRect(0,0,770,320);
  const faces=[],stride=Math.max(1,Math.ceil(f.length/90000))*3;
  for(let j=0;j<f.length;j+=stride){
   let depth=0;const triangle=[];
   for(let k=0;k<3;k++){
    const [x,y,z]=convert(p,3*f[j+k],axis.value),d=x*.43+z*.903;
    depth+=d*.94+y*.342;triangle.push(385+s*(x*.903-z*.43),160+s*(d*.342-y*.94))
   }
   faces.push([depth,triangle])
  }
  faces.sort((a,b)=>a[0]-b[0]);
  ctx.lineWidth=.75;
  for(const [depth,[x,y,u,v,a,b]] of faces){
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.lineTo(a,b);ctx.closePath();
   ctx.fillStyle='hsl(209,17%,'+(52+depth*s*.067)+'%)';ctx.fill();ctx.strokeStyle='#ccedff52';ctx.stroke()
  }
 }
 axis.onchange=preview;scale.oninput=measure;
 go.onclick=async()=>{
  if(!model||saving)return;
  const {factor,size}=measure();if(go.disabled)return;
  const unique=crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(18)),x=>x.toString(16).padStart(2,'0')).join('');
  const meta={name:model.name,id:'own-'+unique,size};
  saving=true;view('Готовлю объект для расстановки света…');
  try{
   const {points:p,indices:f,attr}=model,n=p.length/3+4,k=f.length+6;
   const mesh=new ArrayBuffer(8+28*n+4*k),v=new Float32Array(mesh,8,3*n),a=new Float32Array(mesh,8+12*n,n*4),idx=new Uint32Array(mesh,8+28*n,k);
   new Uint32Array(mesh,0,2).set([n,k]);a.set(attr);idx.set(f);
   for(let i=0;i<p.length;i+=3){
    const [x,y,z]=convert(p,i,axis.value);
    v[i]=x*factor;v[i+1]=y*factor+size[1]/2;v[i+2]=z*factor
   }
   const w=Math.max(30,Math.max(...size)*2);
   v.set([-w,-.012,-w,-w,-.012,w,w,-.012,w,w,-.012,-w],p.length);
   for(let j=n-4;j<n;j++)a.set([0,0,6,1],j*4);
   idx.set([n-4,n-3,n-2,n-4,n-2,n-1],f.length);
   await store('put',meta.id,{mesh,image:model.image,cols:model.cols});
   library=list();library.unshift(meta);localStorage.setItem(indexKey,JSON.stringify(library));
   location.assign(url(meta.id))
  }catch{saving=false;view('','Не получилось сохранить модель. Проверьте свободное место и разрешение браузера на хранение данных.')}
 };
 function mount(menu){
  const add=document.createElement('button');add.id='modelAdd';add.textContent='＋ Загрузить модель';add.onclick=open;menu.append(add);
  for(const item of library){
   const row=document.createElement('div'),a=document.createElement('a'),del=document.createElement('button');
   row.className='modelRow';a.textContent=item.name;a.href=url(item.id);
   if(active===item)a.setAttribute('aria-current','page');
   del.textContent='×';del.title='Удалить '+item.name;del.setAttribute('aria-label',del.title);
   del.onclick=async()=>{
    if(!confirm('Удалить «'+item.name+'» и его расстановку из этого браузера?'))return;
    await store('delete',item.id);localStorage.removeItem('onde.villa.layout.v2.'+item.id);
    library=list().filter(o=>o.id!==item.id);localStorage.setItem(indexKey,JSON.stringify(library));row.remove();
    if(item===active)location.assign(url('pines'))
   };
   row.append(a,del);menu.append(row)
  }
 }
 if(query?.startsWith('own-')&&!active)queueMicrotask(()=>{open();view('','Модель сохранена в другом браузере или удалена. Откройте исходный файл на этом устройстве.')});
 const [width,height,depth]=active?.size||[1,1,1];
 const radius=Math.max(3,Math.hypot(width,depth,height)*1.37);
 const views=[[.39,.32,radius,0,height*.46,0],[0,.07,Math.max(width,height)*1.55+depth*.52,0,height*.48,0],[1.57,.15,Math.max(height,depth)*1.55+width*.52,0,height*.48,0],[.01,1.36,radius*1.08,0,height*.5,0]];
 const station=[-width*.32,0,depth*.5+1.8];
 return {mount,active,views,station,radius,load:async()=>{const obj=await store('get',active.id);if(!obj)throw Error('Файл отсутствует в этом браузере.');return obj}}
})();
