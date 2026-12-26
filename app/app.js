'use strict';
const $=id=>document.getElementById(id);
const icons={
 home:'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z',
 stack:'m2 7 10-5 10 5-10 5Z M2 12l10 5 10-5M2 17l10 5 10-5',
 calendar:'M4 5h16q1 0 1 1v14q0 1-1 1H4q-1 0-1-1V6q0-1 1-1 M7 3v4m10-4v4M3 10h18M7 14h2m3 0h1m3 0h1m-10 3h2m3 0h1',
 gear:'M10 2h4l.7 2.6 2.2 1.25 2.6-.7 2 3.5-2 1.9v2.9l2 1.9-2 3.5-2.6-.7-2.2 1.25L14 22h-4l-.7-2.6-2.2-1.25-2.6.7-2-3.5 2-1.9v-2.9l-2-1.9 2-3.5 2.6.7 2.2-1.25Z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0',
 power:'M12 2v10M6.6 5.2a9 9 0 1 0 10.8 0',
 expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
 x:'M5 5l14 14M19 5 5 19',
 evening:'M2 16h20M5 20h14M6.5 16a5.5 5.5 0 0 1 11 0M12 3v3M3.5 7.5l2 2m15-2-2 2M1.5 12l1 .3m19-0.3-1 .3',
 party:'M12 12C13 6 13 5 10 2M12 12q6-5 10-3M12 12q5 1 7 6M12 12q-2 4-1 9M12 12Q6 15 3 19M12 12Q7 7 2 9M17 2v5m-2.5-2.5h5M5 3v3M3.5 4.5h3M20 20h.1M3 13h.1M15 17h.1',
 waves:'M2 11q2-2 5 0t5 0q2-2 5 0t5 0M2 16q2-2 5 0t5 0q2-2 5 0t5 0M2 21q2-2 5 0t5 0q2-2 5 0t5 0M6 8V5a2 2 0 0 1 4 0M14 8V5a2 2 0 0 1 4 0M6 7h8',
 night:'M20.5 14.5A9 9 0 0 1 9.5 3.4 9 9 0 1 0 20.5 14.5ZM17 2v6m-3-3h6m1 4v2m-1-1h2',
 arrow:'m9 6 6 6-6 6',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2',
 plus:'M12 4v16M4 12h16',edit:'m4 16 13-13 4 4-13 13-5 1Z M14 6l4 4',
 check:'m4 12 5 5L20 6',minus:'M4 12h16'
};
const icon=name=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[name]+'"/></svg>';
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
const zones=[['Фасад','10 светильников'],['Сад','6 светильников'],['Дорожка','7 светильников'],['Бассейн','4 светильника']];
const initial=()=>({
  scenes:[
    {label:'Тёплый вечер',short:'Вечер',pic:'evening',levels:[85,65,80,55]},
    {label:'Приём гостей',short:'Гости',pic:'party',levels:[100,100,100,100]},
    {label:'У бассейна',short:'Бассейн',pic:'waves',levels:[15,30,45,100]},
    {label:'Ночной свет',short:'Ночь',pic:'night',levels:[0,0,22,0]}
  ],
  plan:[{time:'18:30',scene:0,on:true},{time:'23:00',scene:3,on:true},{time:'06:30',scene:-1,on:true}],
  current:0, levels:[85,65,80,55],memory:[85,65,80,55],prior:null
});
const key='onde.oliva.v1';
let state=initial();
try{state=JSON.parse(localStorage.getItem(key))||state}catch{}
const save=()=>{try{localStorage.setItem(key,JSON.stringify(state))}catch{}};
const light=lightingPreview($('photo'),$('lights'));
let tab='home';
const switcher=(label)=>'<button role="switch" aria-label="'+label+'" class="switch"><b></b></button>';
function numberField(i,v,max=100){
 return '<label class="value"><input type="number" aria-label="Яркость '+zones[i][0]+' в процентах" min="0" max="'+max+'" step="1" value="'+v+'" required inputmode="numeric">%</label>';
}
function init(){
 $('quick').innerHTML=state.scenes.map((s,i)=>'<button data-scene="'+i+'">'+icon(s.pic)+s.short+'</button>').join('');
 $('zones').innerHTML=zones.map(([name,n],i)=>'<div class="zone"><div class="thumb t'+i+'"></div><div class="name"><strong>'+name+'</strong><small>'+n+'</small></div>'+numberField(i,0)+switcher(name)+'<input class="track" type="range" aria-label="Регулятор '+name+'" min="0" max="100"></div>').join('');
 [...$('zones').children].forEach((row,i)=>{
   const input=row.querySelector('[type=number]');
   input.onfocus=()=>input.select();
   input.oninput=()=>{if(input.value!=='')adjust(i,Math.min(100,Math.max(0,Math.round(+input.value))))};
   input.onblur=()=>input.value=state.levels[i];
   input.onkeydown=e=>{if(e.key==='Enter')input.blur()};
   row.querySelector('.track').oninput=e=>adjust(i,+e.target.value);
   row.querySelector('.switch').onclick=()=>adjust(i,state.levels[i]?0:state.memory[i]||80);
 });
}
function adjust(i,v){
 state.levels[i]=v;if(v)state.memory[i]=v;
 state.current=state.scenes.findIndex(s=>s.levels.every((l,j)=>state.levels[j]===l));
 state.prior=null;
 render();
}
function apply(index){
 if(index===-1){
   if(state.levels.some(Boolean))state.prior={levels:[...state.levels],current:state.current};
   state.levels.fill(0);
 }else{
   state.levels=[...state.scenes[index].levels];
   state.levels.forEach((l,i)=>{if(l)state.memory[i]=l});
   state.prior=null;
 }
 state.current=index;render();
}
$('master').onclick=()=>{
 if(state.levels.some(Boolean))apply(-1);
 else if(state.prior){Object.assign(state,state.prior);state.prior=null;render()}
 else apply(0);
};
function timeNow(){
 const d=new Date();return [d.getHours(),d.getMinutes()].map(n=>String(n).padStart(2,'0')).join(':');
}
const sceneName=i=>i===-1?'Погасить всё':state.scenes[i].label;
function next(){
 const time=timeNow(),plan=state.plan.filter(e=>e.on),today=plan.find(e=>e.time>time),event=today||plan[0];
 $('next').innerHTML=icon('clock')+'<div><small>'+(event?(today?'Сегодня':'Завтра')+' в '+event.time:'Расписание')+'</small><strong>'+(event?sceneName(event.scene):'Добавить событие')+'</strong></div>'+icon('arrow');
}
function render(){
 const {levels,current,scenes}=state, n=levels.filter(Boolean).length;
 light(levels);
 $('sceneId').textContent=current>=0?'СЦЕНА A'+(current+1):n?'РУЧНОЕ УПРАВЛЕНИЕ':'ВСЕ ЗОНЫ';
 $('now').textContent=current>=0?sceneName(current):n?'Свой свет':'Свет выключен';
 $('count').textContent='Включено '+n+' из 4';
 $('master').lastElementChild.textContent=n?'Погасить всё':state.prior?'Вернуть свет':'Включить свет';
 [...$('quick').children].forEach((b,i)=>b.setAttribute('aria-pressed',i===current));
 [...$('zones').children].forEach((row,i)=>{
  const level=levels[i],input=row.querySelector('[type=number]'),track=row.querySelector('.track');
  row.classList.toggle('off',level===0);
  row.querySelector('.switch').setAttribute('aria-checked',level>0);
  if(document.activeElement!==input)input.value=level;
  track.value=level;track.style.setProperty('--level',level+'%');
 });
 next();save();
 if(tab==='scenes')sceneList();
 if(tab==='schedule')schedule();
}
function sceneList(){
 $('scenes').innerHTML='<div class="heading"><div><h2>Сценарии</h2><p>Выберите сцену или измените яркость зон.</p></div></div>'+state.scenes.map((s,i)=>`
 <div class="line ${state.current===i?'active':''}">
  <button class="start" data-scene="${i}" aria-pressed="${state.current===i}">${icon(s.pic)}<div><strong>${s.label}</strong><small>A${i+1} · ${s.levels.filter(Boolean).length} из 4 зон${state.current===i?' · Активна':''}</small></div></button>
  <button class="edit" aria-label="Изменить ${s.label}" data-edit="${i}">${icon('edit')}</button>
 </div>`).join('')+'<button class="plain" data-tab="home">К управлению зонами</button>';
 $('scenes').querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>editScene(+b.dataset.edit));
}
function schedule(){
 $('schedule').innerHTML='<div class="heading"><h2>Расписание</h2><button class="plain" id="add">'+icon('plus')+'Событие</button></div><p class="note">Ежедневно по времени устройства. В демо события срабатывают, пока открыта эта вкладка.</p>'+state.plan.map(e=>`
 <div class="line"><button class="start"><strong class="time">${e.time}</strong><span>${sceneName(e.scene)}</span>${icon('edit')}</button>${switcher('Событие '+e.time)}</div>`).join('')+(state.plan.length?'':'<p>Пока нет событий.</p>');
 $('add').onclick=()=>editTime(-1);
 $('schedule').querySelectorAll('.line').forEach((row,i)=>{
  const toggle=row.lastElementChild;
  toggle.setAttribute('aria-checked',state.plan[i].on);
  toggle.onclick=()=>{state.plan[i].on=!state.plan[i].on;toggle.setAttribute('aria-checked',state.plan[i].on);next();save()};
  row.firstElementChild.onclick=()=>editTime(i);
 });
}
function openTab(name){
 tab=name;
 for(const id of ['home','scenes','schedule'])$(id).hidden=tab!==id;
 document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tab===tab));
 $('panel').scrollTop=0;render();window.scrollTo(0,0);
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.tab)openTab(b.dataset.tab);
 if(b.dataset.scene!==undefined)apply(+b.dataset.scene);
});
function dialog(title,markup,label,submit){
 $('dlgTitle').textContent=title;
 $('fields').innerHTML=markup+'<p id="error" role="alert"></p><button class="primary">'+label+'</button>';
 $('editor').onsubmit=e=>{e.preventDefault();if(submit()===false)return;$('dlg').close();render()};
 $('editor').oninput=()=>$('error').textContent='';
 $('dlg').showModal();
}
$('close').onclick=()=>$('dlg').close();
function editScene(i){
 const s=state.scenes[i];
 dialog(s.label,zones.map(([name],j)=>'<div class="field">'+name+numberField(j,s.levels[j])+'</div>').join('')+'<button type="button" class="plain" id="use">Взять текущую яркость зон</button>','Сохранить и включить',()=>{
   const levels=[...$('fields').querySelectorAll('input')].map(input=>+input.value);
   if(!levels.some(Boolean)){$('error').textContent='Включите хотя бы одну зону.';return false}
   s.levels=levels;apply(i);
 });
 $('use').onclick=()=>$('fields').querySelectorAll('input').forEach((input,j)=>input.value=state.levels[j]);
}
function editTime(i){
 const event=state.plan[i]||{time:'20:00',scene:0,on:true};
 dialog(i<0?'Новое событие':'Событие','<label class="field">Время<input id="when" type="time" required value="'+event.time+'"></label><label class="field">Действие<select id="action">'+[0,1,2,3,-1].map(id=>'<option value="'+id+'" '+(event.scene===id?'selected':'')+'>'+sceneName(id)+'</option>').join('')+'</select></label>'+(i>=0?'<button class="plain" type="button" id="delete">Удалить событие</button>':''),'Сохранить',()=>{
  if(state.plan.some((e,k)=>e.time===$('when').value&&k!==i)){$('error').textContent='Это время уже занято.';return false}
  state.plan[i<0?state.plan.length:i]={time:$('when').value,scene:+$('action').value,on:event.on};
  state.plan.sort((a,b)=>a.time.localeCompare(b.time));
 });
 if(i>=0)$('delete').onclick=()=>{state.plan.splice(i,1);$('dlg').close();render()};
}
document.querySelector('.settings').onclick=()=>{
 dialog('Вилла Олива','<p class="note">Демонстрационный объект · 27 светильников</p><p class="note">Макет показывает изменение света на изображении. Станция не подключена. Сцены и расписание сохраняются в этом браузере.</p><button type="button" class="plain" id="reset">Сбросить настройки демо</button>','Закрыть',()=>{});
 $('reset').onclick=()=>{
   dialog('Сбросить настройки?','<p class="note">Сцены и расписание вернутся к исходным значениям.</p>','Сбросить',()=>{state=initial()});
 };
};
function fullscreen(on){
 document.body.classList.toggle('wide',on);
 const b=$('expand');b.innerHTML=icon(on?'x':'expand');
 b.title=on?'Вернуться к управлению':'На весь экран';b.setAttribute('aria-label',b.title);
}
$('expand').onclick=()=>fullscreen(!document.body.classList.contains('wide'));
document.addEventListener('keydown',e=>{if(e.key==='Escape')fullscreen(false)});
let last=timeNow();
setInterval(()=>{
 const time=timeNow();if(time===last)return;last=time;
 const event=state.plan.find(e=>e.on&&e.time===time);
 if(event)apply(event.scene);else next();
},1000);
init();fullscreen(false);openTab('home');
