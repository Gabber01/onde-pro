'use strict';
// Count bytes read from the response streams. Rendering is a separate, untimed step.
const boot=(()=>{
 const get=id=>document.getElementById(id), ui=get('loading'), start=performance.now();
 const label=get('stage'), eta=get('estimate'), bar=get('bar'), stats=get('downloaded'), retry=get('retry');
 const sizes={'villa-v4.bin':12768097,'ground.bin':237638,'forest4k.jpg':4287039,'villa.png':3109953,'grass.jpg':175425,'ies.bin':1048304};
 const names={'villa-v4.bin':'Модель виллы','ground.bin':'Рельеф','forest4k.jpg':'Панорама леса','villa.png':'Материалы фасада','grass.jpg':'Ландшафт','ies.bin':'Фотометрия IES'};
 if(ownSite){delete sizes["villa-v4.bin"];delete sizes["ground.bin"];label.textContent="Открываю вашу модель"}else if(customSite){
  for(const f of estateSite?['villa-v4.bin','ground.bin']:['villa-v4.bin','ground.bin','forest4k.jpg'])delete sizes[f];
  sizes[placeId+'.mesh']=placeData.size;names[placeId+'.mesh']='Модель · '+siteInfo.name;
  if(!estateSite){sizes[placeId+'.jpg']=placeData.sky;names[placeId+'.jpg']='Панорама'}
 }
 if(!estateSite){sizes['station.mesh']=10073;names['station.mesh']='Базовая станция LoRa'}
 const files=Object.keys(sizes),total=Object.values(sizes).reduce((a,b)=>a+b,0);
 const loaded={},tasks={},pending=new Set(files),controller=new AbortController();
 let bytes=0,last=start,ended=false,finished=false,speed=0,prev=0,stamp=start,timer,warming=true;
 const mb=n=>(n/1e6).toFixed(1).replace('.',',');
 const time=s=>s<60?Math.ceil(s)+' с':Math.floor(s/60)+' мин '+Math.floor(s%60)+' с';
 function refresh(){
  if(ended)return;
  const now=performance.now(),elapsed=(now-start)/1000,idle=(now-last)/1000;
  if(now-stamp>650){
   const current=(bytes-prev)*1000/(now-stamp);
   // Discard the initial burst from cached textures before estimating time.
   if(warming)warming=false;
   else if(current>0)speed=speed?speed*.38+current*.62:current;
   else if(idle>2)speed=0;
   stamp=now;prev=bytes
  }
  const ratio=finished?100:Math.min(99,Math.floor(100*bytes/total));
  bar.value=ratio;get('pct').textContent=ratio+'%';
  stats.textContent=mb(bytes)+' из '+mb(total)+' МБ';
  get('elapsed').textContent='Прошло '+time(Math.floor(elapsed));
  if(finished){
   label.textContent='Запускаем 3D-сцену';
   eta.textContent=idle>10?'Подготовка занимает больше времени, чем обычно':'Подготавливаем материалы и свет';
  }else{
   const biggest=[...pending].sort((a,b)=>sizes[b]-(loaded[b]||0)-sizes[a]+(loaded[a]||0))[0];
   label.textContent=idle>7?'Ждём данные от сервера':names[biggest]||'Загрузка сцены';
   const left=(total-bytes)/Math.max(1,speed);
   eta.textContent=idle>7?'Проверьте соединение':elapsed<1.6||!speed?'Измеряем скорость…':mb(speed)+' МБ/с · '+(left<1?'меньше секунды':'ещё около '+time(left))
  }
  retry.hidden=idle<12;
  if(idle>60)fail(finished?'Не удалось запустить 3D. Проверьте поддержку WebGL 2.':'Сервер не передаёт данные. Проверьте соединение.')
 }
 function fail(message){
  if(ended)return;
  ended=true;clearInterval(timer);controller.abort();
  label.textContent='Загрузка остановлена';
  eta.textContent=message;retry.hidden=false;ui.classList.add('failed')
 }
 function done(){
  if(ended)return;
  ended=true;clearInterval(timer);ui.style.opacity=0;ui.style.pointerEvents='none';
  setTimeout(()=>ui.hidden=true,480)
 }
 async function read(name){
  const response=await fetch(/\.(mesh|bin)$/.test(name)?name+"?v=18":name,{signal:controller.signal});
  if(!response.ok)throw Error(name);
  const reader=response.body.getReader(),parts=[];
  for(;;){
   const {value,done}=await reader.read();
   if(done)break;
   last=performance.now();parts.push(value);bytes+=value.byteLength;
   loaded[name]=(loaded[name]||0)+value.byteLength
  }
  if(loaded[name]!==sizes[name])throw Error(name);
  pending.delete(name);finished=pending.size===0;
  const type=response.headers.get('Content-Type')||'application/octet-stream';
  refresh();return new Blob(parts,{type})
 }
 retry.onclick=()=>location.reload();
 window.addEventListener('error',e=>{if(!ended&&(!e.target||e.target===window||e.target.tagName==='SCRIPT'))fail('Проверьте интернет и поддержку WebGL 2 в браузере.')},true);
 timer=setInterval(refresh,200);
 refresh();
 for(const name of files)tasks[name]=read(name).catch(e=>{fail('Не удалось загрузить файл «'+names[name]+'». Повторите попытку.');throw e});
 for(const request of Object.values(tasks))request.catch(()=>{});
 return {blob(name){const p=tasks[name];delete tasks[name];return p},fail,done}
})();
