'use strict';
// Original schematic models based on the supplied product views.
function solarCards(){
 return ['Солнечный фонарь','Солнечный прожектор'].map((name,i)=>{
  const drawing=i?'<path d="M12 11L18 6H49L54 10V26H12Z"/><path d="M14 13H52V26H14Z" fill="#151923"/><g fill="#e58bd2">'+[19,28,37,46].map(x=>'<circle cx="'+x+'" cy="19" r="3.6"/>').join('')+'</g><path d="M31 27h4v24h-4z"/>':'<path d="M19 16l4-9h18l4 9zM30 28h4v22h7v3H23v-3h7z"/><path fill="#ffdb92" d="M22 17H42L38 29H26Z"/>';
  const photo='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 60" fill="#57687a">'+drawing+'</svg>');
  return {id:name+' LoRa',scene:6+i,kind:i?3:4,solar:true,zone:i?2:3,photo,family:'LoRa SOLAR 65',rgb:true,span:.34,lens:[],power:'Эскиз · SOLAR 65',volts:'Солнечная панель'}
 })
}
function solarBody(post,c,x,y,z,axis,across,front,shape,light){
 function piece(p,u,v,w,a,b,d,material,sides=4){shape(p,u,v,w,a,b,d,sides,material===1||material===3?light:null,material)}
 const off=(p,a,k)=>p.clone().addScaled(a,k);
 if(post){
  piece(off(c,y,-.58),x,y,z,.057,1.15,.057,0,12);
  piece(off(c,y,-1.09),x,y,z,.134,.083,.134,0,12);
  piece(off(c,y,-.18),x,y,z,.175,.055,.175,0);
  piece(c,x,y,z,.155,.315,.155,1);
  for(const i of [-1,1])for(const j of [-1,1])piece(off(off(c,x,i*.155),z,j*.155),x,y,z,.013,.33,.013,0);
  piece(off(c,y,.185),x,y,z,.253,.079,.253,0);
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)piece(off(off(off(c,y,.228),x,i*.089),z,j*.089),x,y,z,.042,.009,.042,2)
 }else{
  const foot=off(c,y,-.29);
  piece(foot,x,y,z,.036,.56,.036,0,12);
  piece(off(c,y,-.121),x,y,z,.069,.139,.069,0);
  piece(c,across,axis,front,.246,.24,.092,0);
  for(let i=-3;i<=3;i++)for(let j=-1;j<=1;j++)piece(off(off(off(c,front,.097),across,i*.064),axis,j*.066),across,front,axis,.03,.006,.031,2);
  for(let i=0;i<4;i++){
   const p=off(off(c,across,(i-1.5)*.112),axis,.128);
   piece(p,across,axis,front,.055,.035,.055,0,16);
   for(let j=0;j<7;j++){const radius=.046-.0053*j;piece(off(p,axis,.021+.0031*j),across,axis,front,radius,.0036,radius,j%2?3:1,24)}
  }
 }
}

// Diagram only. Links are projected from current fixture positions, not a range estimate.
function createRadio({getList,enabled,tune,change,activate,effects,build,items}){
 const sheet=document.createElement('canvas'),panel=document.createElement('div');
 sheet.id='links';sheet.setAttribute('aria-hidden','true');panel.id='network';
 panel.innerHTML=`<button id="radioOpen" aria-expanded="false" aria-label="Сеть LoRa"><svg viewBox="0 0 24 24"><path d="M12 12v9m-3 0h6M8 8a6 6 0 0 0 0 8m8-8a6 6 0 0 1 0 8M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/></svg>LoRa <b></b> ▾</button>
 <div id="radioPanel" hidden><div class="radioHead"><strong>Base Station 16</strong><button aria-label="Закрыть сеть LoRa">×</button></div>
 <label><input type="checkbox" checked>Показать линии связи</label>
 <select aria-label="Получатели LoRa"></select>
 <div class="radioActions"><button>Включить</button><button>Погасить</button></div>
 <button id="radioTest">Передать импульс</button>
 <small role="status"></small><small>Демо LoRa SOLAR 65. Схема показывает команды. Дальность связи не рассчитывается.</small></div>`;
 document.body.append(sheet,panel);
 const ctx=sheet.getContext('2d'),open=panel.firstChild,box=panel.querySelector('div'),check=box.querySelector('input'),select=box.querySelector('select'),info=box.querySelector('small');
 const [on,off]=box.querySelectorAll('.radioActions button'),test=box.querySelector('#radioTest');
 let fixtures=[],last=null,selected=[],pulse=null,started=0,refresh=true;
 function expand(show){
  open.setAttribute('aria-expanded',show);box.hidden=!show;
  if(show){refresh=true;updateTargets()}
 }
 open.onclick=()=>expand(box.hidden);box.querySelector('button').onclick=()=>expand(false);
 document.addEventListener('pointerdown',e=>{if(!panel.contains(e.target)&&!box.hidden)expand(false)});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')expand(false)});
 function updateTargets(){
  const v=select.value;
  selected=fixtures.filter(d=>!v||v==='all'||v===d.uid||v==='posts'&&tune(d).scene===6||v==='spots'&&tune(d).scene===7);
  on.disabled=off.disabled=test.disabled=!selected.length;
  info.textContent=selected.length?'Выбрано '+selected.length+' из '+fixtures.length+' · включено '+selected.filter(d=>d.on).length:'Добавьте солнечные приборы в каталоге';
  refresh=true
 }
 let membership=null;
 function relist(list){
  last=list;fixtures=list.filter(d=>enabled(d)&&tune(d).solar&&d.uid);
  const next=fixtures.map(d=>d.uid+':'+tune(d).scene+':'+items().indexOf(d)).join(',');
  if(next===membership){updateTargets();return}
  membership=next;
  const prev=select.value;
  select.replaceChildren(new Option('Все солнечные приборы','all'),new Option('Фонари','posts'),new Option('Прожекторы','spots'));
  for(const d of fixtures)select.add(new Option((tune(d).scene===6?'Фонарь':'Прожектор')+' · '+(items().indexOf(d)+1),d.uid));
  select.value=[...select.options].some(o=>o.value===prev)?prev:'all';
  open.querySelector('b').textContent=fixtures.length;updateTargets()
 }
 check.onchange=()=>{refresh=true};
 select.onchange=()=>{updateTargets();send()};
 function emit(ids){
  const now=performance.now();
  if(!pulse||now-started>45)pulse=new Set();
  for(const id of ids)pulse.add(id);
  started=now;refresh=true
 }
 function send(){
  check.checked=true;pulse=null;emit(selected.map(d=>d.uid));
  info.textContent='Импульс LoRa · получателей '+selected.length
 }
 test.onclick=send;
 function power(value){
  const targets=new Set(selected.map(d=>d.uid));
  if(value)activate();
  change(()=>{for(const d of items())if(targets.has(d.uid)){d.on=value;if(value&&!d.level)d.level=100;effects.override(d)}});
  send();info.textContent=(value?'Включено · ':'Погашено · ')+targets.size
 }
 on.onclick=()=>power(true);off.onclick=()=>power(false);
 build.pulse=emit;
 const pos=new pc.Vec3(),p=new pc.Vec3();
 function project(x,y,z){
  pos.set(x,y,z);cam.camera.worldToScreen(pos,p);
  return p.z>0&&Number.isFinite(p.x+p.y)?[p.x,p.y]:null
 }
 function draw(changed){
  const list=getList();
  if(list!==last){relist(list);refresh=true}
  const now=performance.now(),t=(now-started)/1080;
  if(!changed&&!refresh&&!pulse)return;
  refresh=false;
  if(pulse&&t>1.45)pulse=null;
  const w=innerWidth,h=innerHeight,dpr=Math.min(devicePixelRatio,1.6);
  if(sheet.width!==Math.round(w*dpr)||sheet.height!==Math.round(h*dpr)){
   sheet.width=Math.round(w*dpr);sheet.height=Math.round(h*dpr)
  }
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  if(!check.checked||(active===1||active===2)||cam.getPosition().distance(new pc.Vec3(.67,1.6,.42))<5)return;
  const start=project(.451,1.939,.3);
  if(!start||start[0]<-10||start[0]>w+10||start[1]<0||start[1]>h)return;
  const [x,y]=start;
  ctx.lineCap='round';
  function ring(x,y,r,alpha){
   ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.strokeStyle='rgba(87,231,255,'+alpha+')';ctx.lineWidth=1.7;ctx.stroke()
  }
  for(const d of fixtures){
   if(!d.center)continue;
   const to=project(...d.center);if(!to)continue;
   const [a,b]=to,dx=a-x,dy=b-y,len=Math.hypot(dx,dy);
   if(len<10||len>2*w+h)continue;
   const lit=pulse?.has(d.uid),reach=selected.includes(d),arc=Math.min(len*.35,h*.17),mx=(x+a)/2,my=(y+b)/2-arc;
   ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(mx,my,a,b);
   ctx.setLineDash([5,5]);ctx.lineWidth=lit?1.9:w<700?1:1.35;
   ctx.strokeStyle=lit?'#91faff':!reach?'#a0cbe438':d.on?'#44ddffe0':'#a4b5c998';ctx.stroke();ctx.setLineDash([]);
   if(lit){
    if(t<1){
     const px=x+dx*t,py=y+dy*t-2*arc*t*(1-t);
     ctx.beginPath();ctx.arc(px,py,3.2,0,Math.PI*2);ctx.shadowBlur=10;ctx.shadowColor='#42faff';ctx.fillStyle='white';ctx.fill();ctx.shadowBlur=0
    }else ring(a,b,4+33*(t-1),1-(t-1)*2.2)
   }
  }
  ring(x,y,5,1);if(pulse&&t<1)ring(x,y,9+t*21,1-t);
  ctx.font='600 '+(w<700?10:12)+'px Manrope, sans-serif';ctx.textAlign='center';
  const name=w<700?'База LoRa':'Базовая станция',width=Math.ceil(ctx.measureText(name).width)+18;
  ctx.beginPath();ctx.moveTo(x,y-6);ctx.lineTo(x,y-34);ctx.strokeStyle='#91eaff';ctx.stroke();
  ctx.fillStyle='#082938ee';ctx.fillRect(x-width/2,y-60,width,26);ctx.lineWidth=1;ctx.strokeRect(x-width/2,y-60,width,26);
  ctx.fillStyle='#edfeff';ctx.fillText(name,x,y-43)
 }
 return {draw,begin(){relist(getList());emit(fixtures.map(d=>d.uid))}}
}
