'use strict';
const sites={
 estate:{name:'Усадьба у пруда',desc:'Солнечные светильники · сеть LoRa',views:[[.264,.514,49.8,0,1.2,2.65],[.22,.63,1.47,.67,1.55,.42],[-2.79,.47,3.48,6.15,.76,1.],[-.79,.34,14.2,9.38,1.13,4.51]]},
 pines:{name:'Вилла в соснах',desc:'Лесной участок · дорожка и бассейн'},
 coast:{name:'Мыс Аврора',desc:'Консольная вилла · морская панорама',views:[[.48,.143,30.8,0,3.25,2.1],[.04,.07,21,-.5,3.74,-.1],[.87,.38,22,2.35,2.44,3],[-.53,.065,18.5,0,2.24,4.55]]},
 gallery:{name:'Каса Луна',desc:'Каменные аркады · сад с кипарисами',views:[[.23,.177,34.6,-.75,4.22,2.6],[-.3,.11,20,-2,3.38,.1],[-.82,.28,20,-3,2.3,5],[0,.08,17,-1.25,2.03,5]]},
 park:{name:'Парк «Волна»',desc:'Холмы · стеклянный павильон и мост',views:[[.24,.215,31.5,0,3.17,2.1],[.01,.096,21,-.25,3.92,-2.61],[-.51,.36,23,-2,2.25,4.44],[.72,.22,16.8,4.17,1.78,6.3]]}
};
const sceneParam=new URLSearchParams(location.search).get('scene');
const ownSite=!!userModels.active;
const placeId=ownSite?userModels.active.id:Object.hasOwn(sites,sceneParam)?sceneParam:'pines';
const estateSite=placeId==='estate';
const siteInfo=ownSite?{name:'Мой объект',views:userModels.views}:sites[placeId],customSite=placeId!=='pines',parkSite=placeId==='park';
const placeData=ownSite?{lamps:[]}:locations[placeId];
const basinLabel=estateSite?'Вода':parkSite?'Водоём':'Бассейн';
(()=>{
 const brand=document.querySelector('.brand'),choose=document.createElement('button');
 choose.id='place';choose.setAttribute('aria-label','Сменить объект · '+siteInfo.name);choose.title='Выбрать объект';
 choose.innerHTML='<b>'+siteInfo.name+'</b><svg viewBox="0 0 24 24"><path d="M5 9l7 7 7-7"/></svg>';
 if(ownSite){
  const title=userModels.active.name;
  choose.querySelector('b').textContent=title;choose.title=title;
  choose.setAttribute('aria-label','Сменить объект · '+title);
  document.querySelectorAll('#views button').forEach((b,i)=>b.textContent=['Общий вид','Фасад','Сбоку','Сверху'][i]);
  document.getElementById('orbit').title='Облёт объекта';document.getElementById('orbit').setAttribute('aria-label','Облёт объекта');
 }
 brand.querySelector('span').replaceWith(choose);
 const menu=document.createElement('div');menu.id='places';menu.hidden=true;
 menu.innerHTML='<strong>Выбор объекта</strong>';
 userModels.mount(menu);
 for(const [id,item] of Object.entries(sites)){
  const a=document.createElement('a');a.href='?v=18&scene='+id;
  if(id===placeId){a.setAttribute('aria-current','page');a.onclick=e=>{e.preventDefault();toggle(false)}}
  a.innerHTML='<b>'+item.name+'</b><small>'+item.desc+'</small>';menu.append(a)
 }
 const note=document.createElement('p');note.textContent='У каждого объекта своя расстановка и сценарии.';menu.append(note);
 document.body.append(menu);
 function toggle(open){
  menu.hidden=!open;choose.setAttribute('aria-expanded',open);
  if(open){
   const r=choose.getBoundingClientRect();
   menu.style.left=Math.max(6,Math.min(r.left,innerWidth-menu.offsetWidth-7))+'px';
   menu.style.top=(r.bottom+7)+'px';menu.style.maxHeight=(innerHeight-r.bottom-15)+'px'
  }
 }
 toggle(false);choose.onclick=()=>toggle(menu.hidden);
 document.addEventListener('pointerdown',e=>{if(!menu.hidden&&!menu.contains(e.target)&&!choose.contains(e.target))toggle(false)});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')toggle(false)});
 window.addEventListener('resize',()=>toggle(false));
 document.title=siteInfo.name+' · OndeLight';
 document.getElementById('view').setAttribute('aria-label',siteInfo.name+'. Вращайте мышью или пальцем, приближайте колесом или двумя пальцами');
 if(estateSite){
  const nav=document.querySelectorAll('#views button');
  nav[1].textContent='Станция';nav[2].textContent='Приборы';nav[3].textContent='Пруд';
  document.getElementById('orbit').setAttribute('aria-label','Облёт усадьбы');
  document.getElementById('orbit').title='Облёт усадьбы'
 }
 if(parkSite){
  const nav=document.querySelectorAll('#views button');
  nav[1].textContent='Павильон';nav[2].textContent='Холмы';nav[3].textContent='Мост';
  document.getElementById('orbit').setAttribute('aria-label','Облёт парка');
  document.getElementById('orbit').title='Облёт парка'
 }
})();
// Console centre on each deck, with its supporting surface height.
const stationBase=ownSite?userModels.station:{estate:[.67,.458,.42],pines:[4.7,.34,1.08],gallery:[.165,.541,1.45],coast:[2.92,.45,1.43],park:[-.42,.54,-.56]}[placeId];
async function loadPlaceMesh(name=placeId){
 const blob=await boot.blob(name+'.mesh');
 const data=await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 const [n,k]=new Uint32Array(data,0,2);
 if(data.byteLength!==8+10*n+2*k)throw Error('Ошибка загрузки геометрии');
 const raw=new ArrayBuffer(8+28*n+4*k);
 new Uint32Array(raw,0,2).set([n,k]);
 const points=new Float32Array(raw,8,3*n),attr=new Float32Array(raw,8+12*n,4*n),indices=new Uint32Array(raw,8+28*n,k);
 const unit=name==='estate'||name==='station'?.002:.001;
 const p=new Int16Array(data,8,3*n),a=new Uint8Array(data,8+6*n,4*n),d=new Int16Array(data,8+10*n,k);
 for(let i=0;i<n;i++){
  points[3*i]=p[i]*unit;points[3*i+1]=p[n+i]*unit;points[3*i+2]=p[2*n+i]*unit;
  attr[4*i]=a[i]/255;attr[4*i+1]=a[n+i]/255;attr[4*i+2]=a[2*n+i];attr[4*i+3]=a[3*n+i]/125
 }
 for(let i=0,cursor=0;i<k;i++)indices[i]=(cursor+=d[i]);
 return raw
}
