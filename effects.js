'use strict';
// Named scenarios keep their own ordered sets of fixture IDs. Playback is transient.
function createEffects({getProject,items,build,tune,area,zoneOf,lampName,isHome,dismiss,hideCard,history,persist,notify,activate,icon,xIcon}){
 const names=parkSite?['Фасад','Навес','Холмы','Дорожка',basinLabel,'Мост']:['Фасад','Карнизы','Сад','Дорожка',basinLabel];
 const modes={wave:'Волна',fade:'Смена цвета',breath:'Дыхание',chase:'Бегущий свет',solid:'Постоянный',gradient:'Градиент'};
 const palettes=[
  ['#ff9844','#ff3462','#855aff'],['#0ee6bb','#188aff','#ac56ff'],
  ['#ffd291','#ff714b','#aa334d'],['#62ceff','#c7ebff','#4471fc']
 ];
 const makeGroup=(name,mode='wave',palette=0,ids=[])=>({key:key(),name,ids,mode,colors:palettes[palette].slice(),period:9,level:100,gap:.45,reverse:false});
 const available=()=>items().filter(d=>getProject().base||!isHome(d));
 const uid=d=>d.uid??=(isHome(d)?'villa-'+d.home:key());
 const effectArea=d=>parkSite&&tune(d).scene===1&&zoneOf(d)===1?5:zoneOf(d);
 const alongZ=i=>i===3||i===4;
 const byZone=i=>available().filter(d=>effectArea(d)===i).sort((a,b)=>alongZ(i)?a.p[2]-b.p[2]:a.p[0]-b.p[0]).map(uid);
 function example(){
  const groups=names.map((name,i)=>makeGroup(name,['wave','fade','breath','chase','wave','wave'][i],[0,2,1,2,3,1][i],byZone(i)));
  groups.forEach((g,i)=>g.axis=alongZ(i)?'z':'x');groups[1].period=15;groups[2].period=6;groups[3].period=7;groups[4].period=11;
  return {name:'Вечерняя волна',groups}
 }
 function parkWalk(){
  const {groups}=example();
  Object.assign(groups[0],{mode:'solid',colors:['#ffd497','#ffa565'],level:68});
  Object.assign(groups[1],{mode:'fade',colors:['#ffbd82','#d9b4ff','#84e7ff'],period:18,level:78});
  Object.assign(groups[2],{mode:'solid',colors:['#ffe5ab','#9acc9b'],level:76});
  Object.assign(groups[3],{mode:'gradient',colors:['#ffbf58','#e83c87','#5444ff','#13e8ff'],period:6,reverse:true,bounce:true});
  Object.assign(groups[4],{mode:'gradient',colors:['#72fff4','#304aff','#8254ff'],period:8});
  Object.assign(groups[5],{mode:'gradient',colors:['#67f5ff','#5348ff','#ff9f60'],period:4,bounce:true});
  return {name:'Прогулка по парку',tour:true,groups}
 }
 let si=0,gi=0,picking=false,editing=false,mixing=false,acc=0,reflect=0,force=false;
 let onlySelected=false,animated=false;
 let comparison=null;
 const clocks=new Map(),timers=new Set();
 const patterns={sync:'Синхронно',mirror:'Зеркально',delay:'С задержкой',sequence:'По очереди',inward:'К центру',outward:'От центра'};
 const linkFor=g=>show().links?.find(l=>l.keys.includes(g.key));
 const program=g=>linkFor(g)?.effect||g;
 const linkedGroups=l=>l.keys.map(id=>show().groups.find(g=>g.key===id)).filter(Boolean);
 const soloSingle=()=>!!comparison&&!comparison.pair;
 const playSet=g=>soloSingle()&&comparison.key===g.key||!linkFor(g)?[g]:linkedGroups(linkFor(g)).filter(count);
 const groupLevel=g=>linkFor(g)?.levels[g.key]??g.level;
 function cleanLinks(s){
  if(!s.links)return;
  s.links=s.links.filter(l=>{
   l.keys=l.keys.filter(id=>s.groups.some(g=>g.key===id));
   return l.keys.length>=2
  })
 }
 function sharedEffect(g){
  const {mode,colors,period,gap,reverse,fixed,bounce,oneColor}=g;
  return {mode,colors:colors.slice(),period,gap,reverse,fixed,bounce,oneColor}
 }
 // Map each row onto the leader's scale once, including unequal lengths.
 function layout(pattern,index,total,i,size,span,reverse,delay){
  let x=size===1?0:i/(size-1);
  if(pattern==='mirror'&&index%2)x=1-x;
  if(pattern==='inward'||pattern==='outward'){
   const near=size%2===0?1/(size-1):0;
   const distance=size<=2?0:Math.max(0,(Math.abs(2*x-1)-near)/(1-near));
   x=pattern==='outward'?distance:1-distance
  }else if(reverse)x=1-x;
  return {rank:x*(span-1),lag:pattern==='delay'&&total>1?index*delay:0,
          slot:pattern==='sequence'&&total>1?index:0,slots:pattern==='sequence'?total:1}
 }
 const manualPower=new Set();
 const tracks=new Map();
 let cache=new Map(),lastClock=-1;
 const clock=g=>clocks.get(g.key);
 const key=()=>crypto.randomUUID?.()||Date.now()+'-'+Math.random();
 const shows=()=>getProject().shows;
 const show=()=>shows()[si],group=()=>show().groups[gi];
 const isOpen=()=>!box.hidden;
 const count=g=>g.ids.reduce((n,id)=>n+Number(cache.has(id)),0);
 function sync(){
  const p=getProject();
  items().forEach(uid);
  if(!p.shows?.length)p.shows=[example()];
  if(parkSite&&!p.hasTour){
   p.hasTour=true;
   p.shows.push(parkWalk());
   if(p.activeShow==null)p.activeShow=p.shows.length-1
  }
  for(const s of p.shows)for(const g of s.groups){
   g.key??=key();
   // Recognize the original zone order saved before the direction selector existed.
   if(!g.axis){
    const z=names.indexOf(g.name);
    g.axis=z>=0&&g.ids.join(',')===byZone(z).join(',')?(alongZ(z)?'z':'x'):'ids'
   }
  }
  si=Math.min(p.activeShow??0,shows().length-1);gi=Math.min(gi,show().groups.length-1);
  if(!linkPanel.hidden)leaveLinks();
  cleanLinks(show());compile();if(isOpen())draw();else transport()
 }
 function ordered(g){
  const ids=g.ids.filter(id=>cache.has(id));
  const axis=g.axis==='x'?0:g.axis==='z'?2:-1;
  if(axis>=0)ids.sort((a,b)=>cache.get(a).p[axis]-cache.get(b).p[axis]);
  return ids
 }
 function compile(){
  cache=new Map(available().map(d=>[uid(d),d]));
  tracks.clear();animated=false;
  for(const g of show().groups)g.key??=key();
  for(const id of clocks.keys()){
   if(!show().groups.some(g=>g.key===id&&count(g)))clocks.delete(id)
  }
  if(comparison){
   const source=show().groups.find(g=>g.key===comparison.key);
   if(!clocks.has(comparison.key)||comparison.pair&&(!source||!linkFor(source)))restoreMix()
  }
  timers.clear();
  // Reconcile timer references after undo, a restored comparison or a membership change.
  const seen=new Set();
  for(const first of show().groups){
   if(seen.has(first.key)||!count(first))continue;
   const members=soloSingle()?[first]:playSet(first);
   for(const g of members)seen.add(g.key);
   let timer=members.map(clock).find(Boolean);
   if(!timer)continue;
   if(timers.has(timer))timer={...timer};
   timers.add(timer);
   const effect=program(first),link=linkFor(first);
   const colors=effect.colors.map(hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255));
   const reference=link?linkedGroups(link).filter(count):members;
   const span=Math.max(2,count(reference[0]));
   timer.dynamic=!staticMode(first)&&members.some(g=>groupLevel(g)>0);
   if(!timer.paused&&timer.dynamic)animated=true;
   members.forEach((g,index)=>{
    clocks.set(g.key,timer);
    const ids=ordered(g),level=groupLevel(g);
    ids.forEach((id,i)=>{
     const motion=link?layout(link.pattern,reference.indexOf(g),soloSingle()?1:members.length,i,ids.length,span,effect.reverse,link.delay):null;
     tracks.set(id,{g:effect,timer,colors,i,n:link?span:ids.length,level,motion})
    })
   })
  }
  force=true
 }
 // This loop uses precomputed group membership and RGB, without DOM or mesh updates.
 function sample(id,out){
  if(manualPower.has(id))return false;
  const track=tracks.get(id);if(!track){out.fill(0);return true}
  const {g,colors,i,n,motion}=track;
  const rank=motion?motion.rank:g.reverse?n-1-i:i;
  let time=track.timer.time;
  if(motion){
   time-=motion.lag;
   const cycle=Math.floor(time/g.period);
   if(time<0||cycle%motion.slots!==motion.slot){out.fill(0);return true}
   if(motion.slots>1)time-=g.period*(cycle-Math.floor(cycle/motion.slots))
  }
  let p=(time-(g.mode==='wave'?rank*g.gap:0))/g.period;
  p-=Math.floor(p);
  let gain=(track.level??g.level)*.01,k=0;
  if(g.mode==='breath'){
   // The cycle is one complete breath. Blend to the next hue near the trough.
   const beat=time/g.period;
   gain*=.035+.965*(.5+.5*Math.cos(p*2*Math.PI));
   if(!g.oneColor)k=Math.floor(beat)%colors.length+Math.min(1,Math.max(0,(p-.31)/.38))
  }else if(g.mode==='chase'){
   const d=Math.abs(p*(motion?n-1:n)-rank);
   gain*=.025+.975*Math.exp(-1.9*(motion?d:Math.min(d,n-d))**2)
  }else if(g.mode==='gradient'){
   // Move a bright crest as well as the hue so a monochrome beam still travels.
   if(g.fixed)k=rank/Math.max(1,n-1)*(colors.length-1);
   else if(g.bounce&&n>1){
    const head=.5-.5*Math.cos(p*2*Math.PI),delta=rank/(n-1)-head;
    k=(1+delta*(n-1)/n)*colors.length;
    gain*=.23+.77*Math.exp(-12*delta*delta)
   }else{
    const phase=rank/n-p;
    k=(1+phase)*colors.length;
    gain*=.25+.75*(.5+.5*Math.cos(phase*2*Math.PI))**2
   }
  }else if(g.mode==='wave'||g.mode==='fade')k=p*colors.length;
  const index=Math.floor(k),a=colors[index%colors.length],b=colors[(index+1)%colors.length];
  let t=k-index;t=t*t*(3-2*t);
  for(let j=0;j<3;j++)out[j]=(a[j]+(b[j]-a[j])*t)*gain;
  return true
 }
 function update(dt){
  if(document.hidden||(!animated&&!force))return 0;
  if(animated){
   for(const c of timers)if(!c.paused&&c.dynamic)c.time+=dt;
   acc+=dt;reflect+=dt;
   if(!force&&acc<1/30)return 0
  }else if(!force)return 0;
  const mirror=force||reflect>=1/12;
  if(mirror)reflect=0;
  acc%=1/30;force=false;
  build.paint(mixing?sample:null);
  if(isOpen()&&!mixer.hidden&&!editing&&linkedChips.length){
   const frame=Math.floor(performance.now()/80);
   if(lastClock!==frame||!animated){paintStrip(linkedChips);lastClock=frame}
  }
  const time=clock(group())?.time||0;
  if(isOpen()&&editing&&!picking&&Math.floor(time*10)!==lastClock){
   lastClock=Math.floor(time*10);paintStrip();
   $('#fxTime').textContent=String(Math.floor(time/60)).padStart(2,'0')+':'+String(Math.floor(time)%60).padStart(2,'0');
   $('#fxPosition').style.transform='scaleX('+(clock(group())?.dynamic?time/program(group()).period%1:0)+')'
  }
  return mirror?2:1
 }
 const playIcon=icon('M7 4v16l13-8z'),pauseIcon=icon('M8 5v14M16 5v14');
 const plus=icon('M12 5v14M5 12h14');
 const edit=icon('M14 5l5 5M4 20l5-1L21 7l-5-5L4 14z');
 const arrow=icon('M4 12h16m-5-5 5 5-5 5');
 const launch=document.createElement('button');launch.id='fxLaunch';
 launch.innerHTML=icon('M2 12h3l3-8 4 16 4-14 3 6h3')+'Сценарии';
 $('#installed').after(launch);
 const mini=document.createElement('button');mini.id='fxMini';mini.hidden=true;launch.after(mini);
 const box=document.createElement('div');box.id='fxBox';box.hidden=true;box.setAttribute('aria-label','Световые сценарии');
 document.body.append(box);
 box.innerHTML=`
  <div class="fxHead"><strong>Сценарии</strong><button id="fxBack">К эффекту</button>
   <button id="fxLink">⇄ Связать группы</button>
   <button id="fxSide" title="Перенести панель" aria-label="Перенести панель">${icon('M3 5h18v14H3zM10 5v14')}</button>
   <button id="fxClose" title="Свернуть" aria-label="Свернуть сценарии">${xIcon}</button>
  </div>
   <div id="linkPanel" hidden>
    <div id="linkForm">
     <div id="linkChoices"></div>
     <label class="fxLine">Ведущая<select id="linkLead"></select></label>
     <label class="fxLine">Эффект<select id="linkMode"></select></label>
     <div id="linkPatterns"></div>
     <label class="fxLine" id="linkWait">Задержка между группами ${numberBox('linkDelay','Задержка между группами, секунды',0,300,'с')}</label>
     <div id="linkHint" role="status"></div>
    </div>
    <div class="fxLine" id="linkActions"><button id="unlink" class="fxRed">Разъединить</button><button id="linkCancel">Назад</button><button id="linkApply"></button></div>
   </div>
   <div id="fxMixer">
    <div class="fxLine fxChoose"><select aria-label="Сценарий" id="fxShow"></select>
     <button id="fxEdit" aria-label="Редактировать сценарий" title="Название и удаление">${edit}</button>
     <button id="fxNew" title="Новый сценарий" aria-label="Новый сценарий">${plus}Новый</button>
    </div>
    <div id="fxManage" hidden class="fxLine"><input id="fxName" type="text" maxlength="36" aria-label="Название сценария"><button id="fxCopy" title="Сохранить копию сценария">Копия</button><button id="fxDelete" class="fxRed">Удалить</button></div>
    <div class="fxLine fxAll"><button id="fxAll">${playIcon}Запустить все</button><button id="fxHold"></button><button id="fxBlack">Погасить все</button></div>
    <div id="fxRoom"></div>
    <div class="fxLine fxStatus"><span id="fxSummary" role="status"></span><button id="fxBase">Обычный свет</button><button id="fxAdd" aria-label="Создать группу">${plus}Группа</button></div>
    <div id="linkList"></div>
    <div id="fxRows"></div>
   </div>
   <div class="fxScroll">
   <div id="fxControls">
    <div class="fxLine fxCurrent"><strong></strong><button id="fxMembers">Приборы ${arrow}</button><button id="fxFold" title="Скрыть настройки" aria-label="Скрыть настройки">${icon('M5 9l7 7 7-7')}</button></div>
    <div id="fxSingle" class="fxTransport">
     <button id="fxPlay"></button><button id="fxStop" title="Остановить эту группу" aria-label="Остановить группу">${icon('M6 6h12v12H6z')}</button>
     <button id="fxRestart" title="С начала" aria-label="Запустить группу с начала">${icon('M5 9a8 8 0 1 1 0 6M5 4v5h5')}</button>
     <button id="fxSolo">Только</button><time id="fxTime">00:00</time>
    </div>
    <div id="fxTrack"><div id="fxPosition"></div></div>
    <button id="linkEdit" hidden></button>
    <div id="fxModes"></div>
    <div id="fxMotion" role="group" aria-label="Движение градиента">
     <button data-flow="loop">По кругу</button><button data-flow="bounce">Туда и обратно</button><button data-flow="fixed">Статично</button>
    </div>
    <div id="fxOrder" class="fxLine"><label for="fxAxis">Направление</label><select id="fxAxis">
     <option value="ids">По порядку выбора</option><option value="-ids">Обратно по списку</option>
     <option value="x">Слева направо →</option><option value="-x">Справа налево ←</option>
     <option value="z">${parkSite?"От павильона к реке":"От дома к саду"}</option><option value="-z">${parkSite?"От реки к павильону":"Из сада к дому"}</option>
    </select></div>
    <div id="fxStrip" aria-label="Цвет каждого прибора"></div>
    <div class="fxPalette"><label class="fxSwitch"><input type="checkbox" id="fxFixed"><span id="fxFixedText"></span></label><div id="fxColors"></div></div>
    <div class="fxLine" id="fxFields">
     <label>Цикл${numberBox('fxPeriod','Цикл, секунды',1,300,'с')}</label>
     <label>Шаг${numberBox('fxGap','Шаг, секунды',0,60,'с')}</label>
     <label>Яркость${numberBox('fxLevel','Яркость группы',0,100,'%')}</label>
    </div>
    <div class="fxLine fxBottom"><div id="fxHint"></div><button id="fxDrop" class="fxRed">Удалить группу</button></div>
   </div>
   <div id="fxPicker" hidden>
    <div class="fxLine"><input type="text" id="fxGroupName" aria-label="Название группы" maxlength="36"><button id="fxDone">Готово</button></div>
    <p>Нажимайте на светильники в нужном порядке или выберите зону целиком. Прибор перейдёт из прежней группы в эту.</p>
    <div id="fxZones"></div>
    <div class="fxLine fxTitle"><button id="fxCount" title="Показать выбранные в порядке добавления"></button><button id="fxClear">Очистить выбор</button></div>
    <div id="fxList"></div>
   </div>
  </div>`;
 roomControls($('#fxRoom'),true);
 const compareBar=document.createElement('div');
 compareBar.id='compareBar';compareBar.hidden=true;compareBar.className='glass';
 compareBar.innerHTML='<span></span><button>Вернуть свет</button>';
 compareBar.lastChild.onclick=returnLight;
 $('#scenes').before(compareBar);
 const modesBox=$('#fxModes'),list=$('#fxList'),scroll=box.querySelector('.fxScroll');
 const controls=$('#fxControls'),picker=$('#fxPicker'),manage=$('#fxManage');
 if(parkSite)box.classList.add('right');
 const play=$('#fxPlay'),chooseShow=$('#fxShow');
 const mixer=$('#fxMixer'),rows=$('#fxRows'),hold=$('#fxHold');
 const stopIcon=icon('M6 6h12v12H6z');
 const linkPanel=$('#linkPanel'),linkLead=$('#linkLead'),linkMode=$('#linkMode');
 let original=null,draftLink=null;
 const tips={
  sync:'Все группы начинают и заканчивают проход вместе.',
  mirror:'Вторая группа движется в обратную сторону. Направления чередуются.',
  delay:'Каждая следующая группа стартует позже предыдущей.',
  sequence:'Сначала работает ведущая группа, затем остальные по очереди. По одному циклу на группу.',
  inward:'В каждой группе свет идёт от обоих краёв к середине.',
  outward:'Свет расходится из середины каждой группы к краям.'
 };
 for(const [id,label] of Object.entries(patterns)){
  const b=document.createElement('button');b.textContent=label;b.dataset.pattern=id;
  b.onclick=()=>{draftLink.pattern=id;updateLinkForm()};
  $('#linkPatterns').append(b)
 }
 for(const [id,label] of Object.entries(modes))linkMode.add(new Option(label,id));
 bindNumber($('#linkDelay'),()=>draftLink.delay,v=>{draftLink.delay=v});
 function chooseLeader(g){
  draftLink.keys=[g.key,...draftLink.keys.filter(id=>id!==g.key)];
  draftLink.effect=original?.keys[0]===g.key?structuredClone(original.effect):sharedEffect(g)
 }
 linkLead.onchange=()=>{chooseLeader(show().groups.find(g=>g.key===linkLead.value));updateLinkForm()};
 linkMode.onchange=()=>{
  draftLink.effect.mode=linkMode.value;draftLink.effect.fixed=false;updateLinkForm()
 };
 function updateLinkForm(){
  const members=linkedGroups(draftLink),p=draftLink.pattern;
  for(const label of $('#linkChoices').children){
   const i=draftLink.keys.indexOf(label.dataset.group);
   label.firstChild.checked=i>=0;
   label.lastChild.textContent=label.firstChild.disabled?(linkFor(show().groups.find(g=>g.key===label.dataset.group))?'Занята':'Нет приборов'):i===0?'Ведущая':i>0?'№ '+(i+1):''
  }
  linkLead.replaceChildren(...members.map(g=>new Option(g.name,g.key)));
  linkLead.disabled=members.length<2;
  linkMode.value=draftLink.effect?.mode||'';
  linkMode.disabled=!members.length;
  for(const b of $('#linkPatterns').children)b.setAttribute('aria-pressed',b.dataset.pattern===p);
  $('#linkWait').hidden=p!=='delay';
  writeNumber($('#linkDelay'),draftLink.delay);
  const ok=members.length>=2&&members.every(count);
  $('#linkApply').disabled=!ok;
  const spatial=['wave','chase','gradient'].includes(linkMode.value);
  $('#linkHint').textContent=!ok?'Выберите минимум две группы с приборами. Первая задаёт эффект.':
   !spatial&&['mirror','inward','outward'].includes(p)?'У этого эффекта нет направления. Выберите «Бегущий свет» для движения.':tips[p]
 }
 function editLink(link){
  original=link;
  draftLink=link?structuredClone(link):{keys:[],levels:{},pattern:'sync',delay:1};
  const list=$('#linkChoices');list.replaceChildren();
  for(const g of show().groups){
   const label=document.createElement('label'),input=document.createElement('input');
   const title=document.createElement('span'),tag=document.createElement('small');
   label.dataset.group=g.key;input.type='checkbox';input.setAttribute('aria-label',g.name);
   input.disabled=!!(linkFor(g)&&linkFor(g)!==link)||!count(g)&&!draftLink.keys.includes(g.key);
   title.textContent=g.name+' · '+count(g);label.append(input,title,tag);list.append(label);
   input.onchange=()=>{
    if(input.checked){
     draftLink.levels[g.key]??=g.level;
     if(!draftLink.keys.length)chooseLeader(g);else draftLink.keys.push(g.key)
    }else{
     const lead=draftLink.keys[0]===g.key;
     draftLink.keys=draftLink.keys.filter(id=>id!==g.key);
     if(lead&&draftLink.keys.length)chooseLeader(linkedGroups(draftLink)[0])
    }
    updateLinkForm()
   }
  }
  box.classList.remove('editing');box.classList.add('linking');
  mixer.hidden=scroll.hidden=$('#fxLink').hidden=true;
  box.querySelector('strong').textContent='Синхронизация';
  $('#unlink').hidden=!link;$('#linkApply').textContent=link?'Применить':'Связать и запустить';
  linkPanel.hidden=false;$('#linkForm').scrollTop=0;
  updateLinkForm()
 }
 function leaveLinks(){
  linkPanel.hidden=true;box.classList.remove('linking');$('#fxLink').hidden=false;
  draftLink=original=null
 }
 function commitLink(remove){
  const old=original,next=draftLink;
  if(comparison)restoreMix();
  const previous=old?linkedGroups(old):[];
  const restart=previous.some(clock);
  for(const g of previous)clocks.delete(g.key);
  leaveLinks();
  save(()=>{
   const s=show();s.links=(s.links||[]).filter(l=>l!==old);
   if(!remove)s.links.push(next)
  },false);
  if(remove){
   if(restart)for(const g of previous)startGroup(g,true)
  }else{
   const leader=linkedGroups(next)[0];gi=show().groups.indexOf(leader);
   startGroup(leader,true)
  }
  compile();view(false);mixer.scrollTop=0
 }
 $('#linkCancel').onclick=()=>{leaveLinks();draw()};
 $('#linkApply').onclick=()=>commitLink(false);
 $('#unlink').onclick=()=>commitLink(true);
 $('#fxLink').onclick=()=>editLink(null);
 $('#linkEdit').onclick=()=>editLink(linkFor(group()));
 function renderLinks(){
  const list=$('#linkList');list.replaceChildren();
  for(const l of show().links||[]){
   const btn=document.createElement('button'),names=document.createElement('span');
   names.textContent=linkedGroups(l).map(g=>g.name).join(' + ');
   btn.title='Настроить связь · '+names.textContent;
   btn.setAttribute('aria-label',btn.title);
   btn.append('⇄ ',names,patterns[l.pattern]+' ›');btn.onclick=()=>editLink(l);
   const line=document.createElement('div'),only=document.createElement('button');
   const lead=linkedGroups(l).find(count),active=!!comparison?.pair&&comparison.key===lead?.key;
   only.textContent=active?'Вернуть':'Только';only.disabled=!lead;
   only.setAttribute('aria-pressed',active);
   only.setAttribute('aria-label',(active?'Вернуть свет после связи · ':'Только связь · ')+names.textContent);
   only.onclick=()=>solo(lead,true);line.append(btn,only);list.append(line)
  }
  $('#fxLink').disabled=show().groups.filter(g=>!linkFor(g)&&count(g)).length<2;
  $('#fxLink').title=$('#fxLink').disabled?'Нужны две свободные группы с приборами':'Настроить общий эффект'
 }
 const running=()=>Array.from(clocks.values()).some(c=>!c.paused);
 function transport(){
  if(!linkPanel.hidden)return;
  const c=clock(group()),any=running(),paused=clocks.size&&!any;
  play.innerHTML=(!c||c.paused?playIcon:pauseIcon)+(!c?(linkFor(group())&&!soloSingle()?'Пуск связи':'Пуск группы'):c.paused?'Продолжить':'Пауза');
  play.disabled=$('#fxRestart').disabled=$('#fxSolo').disabled=!count(group());
  if(staticMode(group())){
   play.innerHTML=(c?stopIcon:playIcon)+(c?'Погасить':'Включить');
  }
  $('#fxStop').hidden=staticMode(group());
  $('#fxStop').disabled=!c;
  hold.innerHTML=paused?playIcon:pauseIcon;
  hold.title=paused?'Продолжить активные группы':'Пауза активных групп';
  hold.setAttribute('aria-label',hold.title);hold.disabled=!clocks.size;
  mini.hidden=isOpen()||!mixing;mini.innerHTML=clocks.size?hold.innerHTML:icon('M12 3v3M12 18v3M3 12h3M18 12h3M16 12a4 4 0 1 0-8 0a4 4 0 0 0 8 0');
  mini.title=clocks.size?hold.title:'Вернуть обычный свет';mini.setAttribute('aria-label',mini.title);
  launch.classList.toggle('live',any);launch.setAttribute('aria-expanded',isOpen());
  $('#fxSummary').textContent=!mixing?'Обычный свет':!clocks.size?'Группы выкл.':(paused?'На паузе · ':'Работают · ')+Array.from(clocks.values()).filter(t=>paused||!t.paused).length+' из '+show().groups.length;
  const selected=comparison&&show().groups.find(g=>g.key===comparison.key);
  compareBar.hidden=!selected;
  if(selected){
   const title=comparison.pair?linkedGroups(linkFor(selected)).map(g=>g.name).join(' + '):selected.name;
   const summary=(paused?'Пауза · ':'Только ')+title;
   $('#fxSummary').textContent=summary;
   compareBar.firstChild.textContent=summary;compareBar.firstChild.title=summary
  }
  $('#fxBase').hidden=!mixing;
  $('#fxBase').textContent=selected?'Вернуть свет':'Обычный свет';
  $('#fxSolo').textContent=selected===group()&&!comparison.pair?'Вернуть':'Только';
  $('#fxSolo').setAttribute('aria-pressed',selected===group()&&!comparison.pair);
  $('#fxAll').disabled=!show().groups.some(count);
  $('#fxSingle').hidden=$('#fxTrack').hidden=!editing||picking;
  $('#fxTime').hidden=staticMode(group());
  $('#fxRestart').hidden=staticMode(group());
  box.classList.toggle('editing',editing&&!picking);
  $('#fxBack').hidden=!picking;scroll.hidden=!editing&&!picking;
  box.querySelector('.fxHead strong').textContent=picking?'Приборы':'Сценарии';
  if(!mixer.hidden){renderLinks();refreshRows()}
  lastClock=-1;force=true
 }
 // Transient clocks are independent of the saved scene and the editor selection.
 function startGroup(g,reset=false){
  if(!count(g))return;
  if(comparison&&comparison.key!==g.key&&!(comparison.pair&&linkFor(g)?.keys.includes(comparison.key)))clearPreview();
  activate();mixing=true;
  const timer=reset||!clock(g)?{time:0}:clock(g);
  timer.paused=false;
  for(const member of playSet(g)){
   for(const id of member.ids)manualPower.delete(id);
   build.pulse?.(member.ids);clocks.set(member.key,timer)
  }
 }
 function changed(){compile();transport()}
 // Snapshot playback only. Edits to fixtures and effects survive a comparison.
 function clearPreview(){
  comparison=null;
  if(roomPreview)previewRoom(false)
 }
 function restoreMix(){
  const before=comparison;
  if(!before)return;
  comparison=null;mixing=before.mixing;preset=before.preset;
  manualPower.clear();for(const id of before.manual)manualPower.add(id);
  clocks.clear();
  for(const g of show().groups){
   const timer=before.clocks.get(g.key);
   if(timer&&count(g))clocks.set(g.key,timer)
  }
  previewRoom(false,before.room,before.level)
 }
 function returnLight(){restoreMix();changed()}
 function stop(){clearPreview();manualPower.clear();mixing=false;clocks.clear();acc=0;changed()}
 function solo(g,pair=false){
  if(!count(g))return;
  if(comparison?.key===g.key&&comparison.pair===pair){returnLight();return}
  const before=comparison||{mixing,preset,clocks:structuredClone(clocks),manual:new Set(manualPower),room:roomPreview,level:previewLevel};
  activate();
  comparison=before;comparison.key=g.key;comparison.pair=pair;
  previewRoom(true);
  manualPower.clear();
  for(const id of clocks.keys())if(id!==g.key)clocks.delete(id);
  startGroup(g);changed()
 }
 function stopGroup(g){for(const m of playSet(g))clocks.delete(m.key)}
 function toggleGroup(g){
  if(clock(g))stopGroup(g);else startGroup(g);
  changed()
 }
 function toggleActive(){
  if(!clocks.size){stop();return}
  const pause=running();
  for(const c of clocks.values())c.paused=pause;
  changed()
 }
 hold.onclick=mini.onclick=toggleActive;
 function runAll(){
  clearPreview();clocks.clear();
  for(const g of show().groups)if(!clock(g))startGroup(g,true);
  changed()
 }
 $('#fxAll').onclick=runAll;
 function mirrorDemo(){
  let index=shows().findIndex(s=>s.mirrorDemo);
  if(index<0){
   const s=example(),a=s.groups[0],b=s.groups[3];
   if(!count(a)||!count(b)){notify('Для примера нужны приборы на фасаде и дорожке');return}
   s.name='Зеркало · 6 секунд';s.mirrorDemo=true;
   s.links=[{keys:[a.key,b.key],levels:{[a.key]:100,[b.key]:100},pattern:'mirror',delay:1,
    effect:{...sharedEffect(a),mode:'gradient',period:6,bounce:true,colors:['#ffd474','#ff582f','#576dff','#43e6ff']}}];
   index=shows().push(s)-1
  }
  si=index;gi=0;
  const l=show().links?.[0];
  if(l){
   roomLevel(15);startGroup(linkedGroups(l)[0],true);changed()
  }
  if(innerWidth>=980)open()
 }
 function tour(){
  const index=shows().findIndex(s=>s.tour);
  if(index<0)return;
  si=index;gi=0;getProject().activeShow=si;runAll()
 }
 $('#fxBlack').onclick=()=>{comparison=null;previewRoom(true);manualPower.clear();mixing=true;clocks.clear();changed()};
 $('#fxBase').onclick=()=>comparison?returnLight():stop();
 play.onclick=()=>{
  if(staticMode(group())){toggleGroup(group());return}
  const c=clock(group());
  if(c&&!c.paused)c.paused=true;else startGroup(group());
  changed()
 };
 $('#fxStop').onclick=()=>{stopGroup(group());changed()};
 $('#fxRestart').onclick=()=>{startGroup(group(),true);changed()};
 $('#fxSolo').onclick=()=>solo(group());
 function view(detail){
  picking=false;editing=detail;manage.hidden=true;scroll.scrollTop=0;hideCard();draw()
 }
 $('#fxBack').onclick=done;$('#fxFold').onclick=()=>view(false);
 function refreshRows(){
  const groups=show().groups;
  linkedChips=[];
  while(rows.children.length>groups.length)rows.lastChild.remove();
  groups.forEach((g,i)=>{
   let row=rows.children[i];
   if(!row){
    row=document.createElement('div');row.className='fxRow';
    row.innerHTML='<button class="fxGo"></button><button class="fxName"><span></span><small></small></button><button class="fxOnly">Только</button><button class="fxGear">'+edit+'</button>';
    rows.append(row)
   }
   const [go,name,only,gear]=row.children,c=clock(g),size=count(g);
   row.classList.toggle('active',!!c);row.classList.toggle('selected',editing&&i===gi);
   const together=linkFor(g)&&!soloSingle();
   const label=(c?'Остановить':'Запустить')+(together?' связь':'');
   go.innerHTML=c?stopIcon:playIcon;
   go.title=label+' · '+g.name;go.setAttribute('aria-label',go.title);
   go.disabled=only.disabled=!size;
   go.onclick=()=>toggleGroup(g);
   name.firstChild.textContent=g.name+' · '+size;
   name.lastChild.textContent=editing?(c?.paused?'Пауза':modes[program(g).mode]):(c?(c.paused?'Пауза · ':'Вкл · '):mixing?'Выкл · ':'')+modes[program(g).mode];
   if(together)name.lastChild.textContent='⇄ '+name.lastChild.textContent;
   if(together&&c&&!editing){
    const bar=document.createElement('span');bar.className='fxSignal';bar.setAttribute('aria-hidden','true');
    for(const id of ordered(g)){
     const el=document.createElement('b');bar.append(el);
     linkedChips.push({id,el,d:cache.get(id)})
    }
    name.lastChild.append(bar)
   }
   name.title=gear.title='Настроить · '+g.name;
   gear.setAttribute('aria-label',gear.title);
   name.onclick=gear.onclick=()=>{const expand=!editing||gi!==i;gi=i;view(expand)};
   const isolated=soloSingle()&&comparison.key===g.key;
   only.setAttribute('aria-pressed',isolated);
   only.textContent=isolated?'Вернуть':'Только';
   only.title=isolated?'Вернуть свет после просмотра группы '+g.name:'Только '+g.name;only.setAttribute('aria-label',only.title);
   only.onclick=()=>solo(g)
  })
 }
 function close(){
  if(!isOpen())return;
  leaveLinks();picking=false;box.hidden=true;document.body.classList.remove('fxOpen','fxPicking');hideCard();transport()
 }
 function open(){
  if(isOpen()){close();return}
  dismiss();if(!panel.hidden)$('#close').click();
  box.hidden=false;document.body.classList.add('fxOpen');manage.hidden=true;scroll.scrollTop=0;
  view(false)
 }
 launch.onclick=open;$('#fxClose').onclick=close;
 $('#fxSide').onclick=()=>box.classList.toggle('right');
 function save(fn,redraw=true){
  const previous=structuredClone(getProject());fn();getProject().activeShow=si;history(previous);compile();
  if(redraw)draw()
 }
 function preview(){
  if((!clock(group())||clock(group()).paused)&&count(group())){startGroup(group());changed()}
  force=true
 }
 function draw(){
  chooseShow.replaceChildren(...shows().map((s,i)=>new Option(s.name,i)));chooseShow.value=si;
  box.querySelector('.fxCurrent strong').textContent=group().name;$('#fxMembers').firstChild.textContent='Приборы · '+count(group())+' ';
  $('#fxName').value=show().name;$('#fxGroupName').value=group().name;
  $('#fxDelete').disabled=shows().length===1;
  mixer.hidden=picking;controls.hidden=picking||!editing;picker.hidden=!picking;
  document.body.classList.toggle('fxPicking',picking);
  if(picking)drawMembers();else if(editing)drawEffect();
  transport()
 }

 function titleInput(input,current){
  input.onfocus=()=>input.select();
  input.onkeydown=e=>{
   e.stopPropagation();
   if(e.key==='Escape'){input.value=current().name;input.blur()}
   if(e.key==='Enter')input.blur()
  };
  input.onchange=()=>{
   save(()=>{input.value=current().name=input.value.trim()||current().name},false);
   chooseShow.options[si].text=show().name
  }
 }
 titleInput($('#fxName'),show);titleInput($('#fxGroupName'),group);
 $('#fxEdit').onclick=()=>{manage.hidden=!manage.hidden;if(!manage.hidden)$('#fxName').focus()};
 chooseShow.onchange=()=>{si=+chooseShow.value;getProject().activeShow=si;persist();gi=0;manage.hidden=true;stop();draw()};

 function newGroup(newShow){
  save(()=>{
   if(newShow){
    shows().push({name:'Сценарий '+(shows().length+1),groups:[]});si=shows().length-1;clearPreview();clocks.clear();mixing=false
   }
   const gs=show().groups;
   gi=gs.length;gs.push(makeGroup('Группа '+(gi+1),'wave',gi%palettes.length))
  },false);
  manage.hidden=true;members();if(innerWidth>760)$('#fxGroupName').focus()
 }
 $('#fxNew').onclick=()=>newGroup(true);
 $('#fxCopy').onclick=()=>{
  const copy=structuredClone(show());delete copy.tour;delete copy.mirrorDemo;copy.name=(copy.name.slice(0,27)+' · копия');
  stop();
  save(()=>{shows().push(copy);si=shows().length-1;gi=0});
  $('#fxName').select()
 };
 $('#fxAdd').onclick=()=>newGroup(false);
 $('#fxDelete').onclick=()=>{
  if(shows().length<2)return;
  save(()=>{shows().splice(si,1);si=gi=0;clearPreview();clocks.clear();mixing=false});manage.hidden=true;
  notify('Сценарий удалён',true)
 };
 $('#fxDrop').onclick=()=>{
  save(()=>{
   const gs=show().groups;gs.splice(gi,1);gi=0;cleanLinks(show());
   if(!gs.length)gs.push(makeGroup('Группа 1'))
  });view(false);notify('Группа удалена, приборы остались на объекте',true)
 };
 function members(){
  editing=true;picking=true;onlySelected=false;scroll.scrollTop=0;hideCard();draw()
 }
 function done(){
  picking=false;scroll.scrollTop=0;hideCard();draw()
 }
 $('#fxMembers').onclick=members;$('#fxDone').onclick=done;
 function assign(ids,remove=false){
  const set=new Set(ids),dest=group();
  save(()=>{
   for(const g of show().groups)g.ids=g.ids.filter(id=>!set.has(id));
   if(!remove)dest.ids.push(...ids)
  });
  if(!remove&&(mixing||isOpen()))preview()
 }
 function pick(index,fromList=false){
  const d=items()[index];if(!d)return;
  const id=uid(d);hideCard();assign([id],group().ids.includes(id));
  if(!onlySelected&&!fromList)scroll.scrollTop=0
 }
 function tip(d){
  const owner=show().groups.find(g=>g.ids.includes(d.uid));
  return owner===group()?'Убрать из группы':owner?'Перенести из «'+owner.name+'»':'Добавить в группу'
 }
 $('#fxCount').onclick=()=>{onlySelected=!onlySelected;scroll.scrollTop=0;drawMembers()};
 $('#fxClear').onclick=()=>save(()=>group().ids=[]);
 function drawMembers(){
  const g=group(),pos=scroll.scrollTop;
  const zones=$('#fxZones');zones.replaceChildren();
  const included=g.ids.filter(id=>cache.has(id));
  names.forEach((name,i)=>{
   const ids=byZone(i);if(!ids.length)return;
   const all=ids.every(id=>g.ids.includes(id));
   const b=document.createElement('button');
   b.textContent=name+' · '+ids.length;b.setAttribute('aria-pressed',all);
   b.onclick=()=>assign(ids,all);zones.append(b)
  });
  if(!included.length)onlySelected=false;
  $('#fxCount').textContent=(onlySelected?'Ко всем · ':'Выбрано · ')+included.length;
  $('#fxCount').setAttribute('aria-pressed',onlySelected);
  $('#fxCount').disabled=!included.length;
  $('#fxClear').disabled=!g.ids.length;
  const rows=onlySelected?included.map(id=>({d:cache.get(id),i:items().indexOf(cache.get(id))})):
   items().map((d,i)=>({d,i})).filter(({d})=>cache.has(d.uid));
  list.replaceChildren(...rows.map(({d,i})=>{
   const b=document.createElement('button'),rank=included.indexOf(d.uid);
   const number=document.createElement('span'),label=document.createElement('span'),zone=document.createElement('small');
   number.textContent=rank<0?'':rank+1;label.textContent=lampName(d)+(isHome(d)?'':' · '+(i+1));
   const other=show().groups.find(o=>o!==g&&o.ids.includes(d.uid));
   zone.textContent=!d.on?'Выкл':other?other.name:area(d);
   b.append(number,label,zone);b.setAttribute('aria-pressed',rank>=0);b.onclick=()=>pick(i,true);
   return b
  }));
  scroll.scrollTop=pos
 }
 function updateHint(){
  const g=program(group()),members=group().ids.map(id=>cache.get(id)).filter(Boolean);
  let msg='';
  if(!members.length)msg='Выберите приборы на объекте или в списке.';
  else if(!members.some(d=>d.on&&d.level>0&&saved[preset][zoneOf(d)][1]>0))msg='Приборы или их зоны выключены.';
  else if(g.mode==='gradient')msg=g.fixed?'Цвета закреплены за приборами.':members.length===1?'Один прибор меняет цвет и яркость.':g.bounce?'За один цикл свет проходит группу и возвращается.':'За один цикл свет проходит всю группу.';
  else if(g.mode==='breath')msg=g.oneColor?'Свет плавно гаснет и разгорается.':'Один цикл — один вдох. На спаде цвет меняется на следующий.';
  else if(g.mode==='solid')msg='Постоянная яркость и цвет.';
  else if(g.mode==='wave')msg='Шаг задаёт задержку между соседними приборами.';
  else if(g.mode==='chase')msg='Порядок включения совпадает с порядком выбора.';
  else if(g.mode==='fade')msg='Все приборы меняют цвет одновременно.';
  const link=linkFor(group());
  if(link&&members.length&&members.some(d=>d.on&&d.level>0&&saved[preset][zoneOf(d)][1]>0)){
   if(['wave','gradient','chase'].includes(g.mode))msg=tips[link.pattern];
   msg+=' Яркость регулируется отдельно для этой группы.'
  }
  if(members.some(d=>!tune(d).rgb))msg+=' У белых моделей меняется только яркость.';
  $('#fxHint').textContent=msg
 }
 const single=g=>g.mode==='chase'||g.mode==='solid'||g.mode==='breath'&&g.oneColor;
 const staticMode=g=>{
  const p=program(g),l=linkFor(g);
  return !(l&&!soloSingle()&&(l.pattern==='sequence'||l.pattern==='delay'))&&(p.mode==='solid'||p.mode==='gradient'&&p.fixed)
 };
 for(const [key,label] of Object.entries(modes)){
  const b=document.createElement('button');b.textContent=label;b.dataset.mode=key;
  b.onclick=()=>{save(()=>{program(group()).mode=key;if(key==='gradient')program(group()).fixed=false});if(count(group())){startGroup(group(),true);changed()}};
  modesBox.append(b)
 }
 function editValue(input,prop){
  let previous=null;
  const value=()=>prop==='level'?groupLevel(group()):program(group())[prop];
  bindNumber(input,value,v=>{
   previous??=structuredClone(getProject());
   if(prop==='level'&&linkFor(group()))linkFor(group()).levels[group().key]=v;
   else program(group())[prop]=v;
   compile();preview();writeNumber(input,v)
  },cancel=>{if(previous&&!cancel)history(previous);previous=null;compile()})
 }
 editValue($('#fxPeriod'),'period');editValue($('#fxGap'),'gap');editValue($('#fxLevel'),'level');
 $('#fxAxis').onchange=e=>{
  const v=e.target.value,flip=mirrored(group());
  save(()=>{group().axis=v.replace('-','');program(group()).reverse=v.startsWith('-')!==flip});preview()
 };
 $('#fxFixed').onchange=e=>{save(()=>program(group()).oneColor=e.target.checked);preview()};
 const flow=$('#fxMotion');
 for(const b of flow.children)b.onclick=()=>{
  const g=program(group());
  save(()=>{g.fixed=b.dataset.flow==='fixed';g.bounce=b.dataset.flow==='bounce'});
  if(count(g)){startGroup(g,true);changed()}
 };
 const strip=$('#fxStrip'),stripColor=new Float32Array(3);
 let chips=[],linkedChips=[];
 function makeStrip(g){
  chips=ordered(g).map((id,i)=>{
   const el=document.createElement('span'),d=cache.get(id);
   el.title=(i+1)+' · '+lampName(d);
   return {id,el,d}
  });
  strip.replaceChildren(...chips.map(c=>c.el));strip.hidden=!chips.length
 }
 function paintStrip(list=chips){
  for(const {id,el,d} of list){
   if(!sample(id,stripColor))stripColor.fill(0);
   const level=d.on?d.level*.01*saved[preset][zoneOf(d)][1]*.01:0;
   let [r,g,b]=stripColor;
   if(!tune(d).rgb){r=Math.max(r,g,b);g=r*.89;b=r*.68}
   el.style.backgroundColor='rgb('+Math.round(255*level*r)+','+Math.round(255*level*g)+','+Math.round(255*level*b)+')'
  }
 }
 function mirrored(g){
  const l=linkFor(g);
  return l?.pattern==='mirror'&&linkedGroups(l).filter(count).indexOf(g)%2===1
 }
 function drawEffect(){
  const g=program(group()),mode=g.mode,link=linkFor(group());
  $('#linkEdit').hidden=!link;
  if(link)$('#linkEdit').textContent='⇄ '+patterns[link.pattern]+' · Общий эффект для '+link.keys.length+' групп ›';
  if(editing)requestAnimationFrame(()=>{
   const row=rows.children[gi];if(!row||mixer.hidden||!editing)return;
   const r=row.getBoundingClientRect(),b=rows.getBoundingClientRect();
   if(r.left<b.left||r.right>b.right)rows.scrollLeft+=r.left-b.left;
   if(r.top<b.top||r.bottom>b.bottom)rows.scrollTop+=r.top-b.top
  });
  $('#fxOrder').hidden=!['wave','gradient','chase'].includes(mode);
  const symmetric=['inward','outward'].includes(link?.pattern);
  for(const option of $('#fxAxis').options)option.disabled=symmetric&&option.value.startsWith('-');
  $('#fxAxis').value=(!symmetric&&!!g.reverse!==mirrored(group())?'-':'')+(group().axis||'ids');
  flow.hidden=mode!=='gradient';
  for(const b of flow.children)b.setAttribute('aria-pressed',b.dataset.flow===(g.fixed?'fixed':g.bounce?'bounce':'loop'));
  $('#fxFixed').parentElement.hidden=mode!=='breath';
  $('#fxFixed').checked=!!g.oneColor;
  $('#fxFixedText').textContent='Один цвет';
  makeStrip(group());
  for(const b of modesBox.children)b.setAttribute('aria-pressed',b.dataset.mode===mode);
  $('#fxGap').closest('label').hidden=mode!=='wave';
  $('#fxPeriod').closest('label').hidden=staticMode(group());
  writeNumber($('#fxPeriod'),g.period);writeNumber($('#fxGap'),g.gap);writeNumber($('#fxLevel'),groupLevel(group()));
  const colors=$('#fxColors');colors.replaceChildren();
  const n=single(g)?1:g.colors.length;
  const caption=document.createElement('span');caption.textContent=n===1?'Цвет':'Цвета';if($('#fxFixed').parentElement.hidden)colors.append(caption);
  for(let i=0;i<n;i++){
   const c=document.createElement('input');c.type='color';c.value=g.colors[i];c.setAttribute('aria-label','Цвет '+(i+1));
   let old=null;
   c.oninput=()=>{old??=structuredClone(getProject());g.colors[i]=c.value;compile();preview()};
   c.onchange=()=>{if(old)history(old);old=null};
   colors.append(c)
  }
  if(n>1){
   const add=document.createElement('button'),remove=document.createElement('button');
   add.textContent='+';add.setAttribute('aria-label','Добавить цвет');add.disabled=n>=6;
   remove.textContent='−';remove.setAttribute('aria-label','Убрать последний цвет');remove.disabled=n<=2;
   add.onclick=()=>{save(()=>g.colors.push(['#ffcb70','#74edfa','#c466ff'][n%3]));preview()};
   remove.onclick=()=>{save(()=>g.colors.pop());preview()};
   colors.append(remove,add)
  }
  updateHint()
 }
 // The fixture inspector can reassign a single lamp without opening the picker.
 function inspector(d){
  const select=$('#fxOwner'),jump=$('#fxJump'),groups=show().groups;
  const owner=()=>groups.findIndex(g=>g.ids.includes(d.uid));
  select.replaceChildren(new Option('Без группы',-1),...groups.map((g,i)=>new Option(g.name,i)),new Option('+ Создать группу','new'));
  select.value=owner();select.title=show().name;
  select.onchange=()=>{
   if(select.value==='new'){
    open();newGroup(false);assign([uid(d)]);return
   }
   const target=Number(select.value);
   if(target>=0)gi=target;
   assign([uid(d)],target<0);
   jump.textContent=target<0?'Сценарии →':'К эффекту →'
  };
  jump.textContent=owner()<0?'Сценарии →':'К эффекту →';
  jump.onclick=()=>{
   if(owner()>=0)gi=owner();
   open();if(owner()>=0)view(true)
  }
 }
 function replace(old,next){
  for(const s of shows())for(const g of s.groups){
   const i=g.ids.indexOf(old.uid);if(i!==-1)g.ids[i]=uid(next)
  }
 }
 return {tour,mirrorDemo,addRow(name,lamps){
   const g=makeGroup(name,'solid',0,lamps.map(uid));
   g.axis='ids';g.colors[0]='#ffdda3';
   show().groups.push(g);gi=show().groups.length-1
 },includeNew(d){
  const group=show().groups.find(g=>g.name===names[effectArea(d)]);
  if(group)group.ids.push(uid(d))
 },get radioShow(){return show()},override(d){if(comparison){clearPreview();transport()}if(mixing)manualPower.add(d.uid)},get open(){return isOpen()},get picking(){return picking},get playing(){return animated},
  invalidate(){if(mixing)force=true},sync,update,inspector,baseColor(d){if(mixing)stop()},replace,pick,tip,done,close,stop}
}
