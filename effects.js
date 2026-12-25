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
 const clocks=new Map();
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
  compile();if(isOpen())draw();else transport()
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
  if(comparison&&!clocks.has(comparison.key))restoreMix();
  for(const g of show().groups){
   const timer=clock(g);
   if(!timer)continue;
   const colors=g.colors.map(hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255));
   const ids=ordered(g);
   timer.dynamic=!staticMode(g)&&g.level>0;
   if(!timer.paused&&timer.dynamic)animated=true;
   ids.forEach((id,i)=>tracks.set(id,{g,timer,colors,i,n:ids.length}))
  }
  force=true
 }
 // This loop uses precomputed group membership and RGB, without DOM or mesh updates.
 function sample(id,out){
  if(manualPower.has(id))return false;
  const track=tracks.get(id);if(!track){out.fill(0);return true}
  const {g,colors,i,n}=track;
  const rank=g.reverse?n-1-i:i;
  let p=(track.timer.time-(g.mode==='wave'?rank*g.gap:0))/g.period;
  p-=Math.floor(p);
  let gain=g.level*.01,k=0;
  if(g.mode==='breath'){
   // The cycle is one complete breath. Blend to the next hue near the trough.
   const beat=track.timer.time/g.period;
   gain*=.035+.965*(.5+.5*Math.cos(p*2*Math.PI));
   if(!g.oneColor)k=Math.floor(beat)%colors.length+Math.min(1,Math.max(0,(p-.31)/.38))
  }else if(g.mode==='chase'){
   const d=Math.abs(p*n-rank);
   gain*=.025+.975*Math.exp(-1.9*Math.min(d,n-d)**2)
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
   for(const c of clocks.values())if(!c.paused&&c.dynamic)c.time+=dt;
   acc+=dt;reflect+=dt;
   if(!force&&acc<1/30)return 0
  }else if(!force)return 0;
  const mirror=force||reflect>=1/12;
  if(mirror)reflect=0;
  acc%=1/30;force=false;
  build.paint(mixing?sample:null);
  const time=clock(group())?.time||0;
  if(isOpen()&&editing&&!picking&&Math.floor(time*10)!==lastClock){
   lastClock=Math.floor(time*10);paintStrip();
   $('#fxTime').textContent=String(Math.floor(time/60)).padStart(2,'0')+':'+String(Math.floor(time)%60).padStart(2,'0');
   $('#fxPosition').style.transform='scaleX('+(clock(group())?.dynamic?time/group().period%1:0)+')'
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
   <button id="fxSide" title="Перенести панель" aria-label="Перенести панель">${icon('M3 5h18v14H3zM10 5v14')}</button>
   <button id="fxClose" title="Свернуть" aria-label="Свернуть сценарии">${xIcon}</button>
  </div>
   <div id="fxMixer">
    <div class="fxLine fxChoose"><select aria-label="Сценарий" id="fxShow"></select>
     <button id="fxEdit" aria-label="Редактировать сценарий" title="Название и удаление">${edit}</button>
     <button id="fxNew" title="Новый сценарий" aria-label="Новый сценарий">${plus}Новый</button>
    </div>
    <div id="fxManage" hidden class="fxLine"><input id="fxName" type="text" maxlength="36" aria-label="Название сценария"><button id="fxDelete" class="fxRed">Удалить</button></div>
    <div class="fxLine fxAll"><button id="fxAll">${playIcon}Запустить все</button><button id="fxHold"></button><button id="fxBlack">Погасить все</button></div>
    <div id="fxRoom"></div>
    <div class="fxLine fxStatus"><span id="fxSummary" role="status"></span><button id="fxBase">Обычный свет</button><button id="fxAdd" aria-label="Создать группу">${plus}Группа</button></div>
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
 const running=()=>Array.from(clocks.values()).some(c=>!c.paused);
 function transport(){
  const c=clock(group()),any=running(),paused=clocks.size&&!any;
  play.innerHTML=(!c||c.paused?playIcon:pauseIcon)+(!c?'Пуск группы':c.paused?'Продолжить':'Пауза');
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
   const summary=(paused?'Пауза · ':'Только ')+selected.name;
   $('#fxSummary').textContent=summary;
   compareBar.firstChild.textContent=summary;compareBar.firstChild.title=summary
  }
  $('#fxBase').hidden=!mixing;
  $('#fxBase').textContent=selected?'Вернуть свет':'Обычный свет';
  $('#fxSolo').textContent=selected===group()?'Вернуть':'Только';
  $('#fxSolo').setAttribute('aria-pressed',selected===group());
  $('#fxAll').disabled=!show().groups.some(count);
  $('#fxSingle').hidden=$('#fxTrack').hidden=!editing||picking;
  $('#fxTime').hidden=staticMode(group());
  $('#fxRestart').hidden=staticMode(group());
  box.classList.toggle('editing',editing&&!picking);
  $('#fxBack').hidden=!picking;scroll.hidden=!editing&&!picking;
  box.querySelector('.fxHead strong').textContent=picking?'Приборы':'Сценарии';
  if(!mixer.hidden)refreshRows();
  lastClock=-1;force=true
 }
 // Transient clocks are independent of the saved scene and the editor selection.
 function startGroup(g,reset=false){
  if(!count(g))return;
  if(comparison&&comparison.key!==g.key)clearPreview();
  activate();mixing=true;for(const id of g.ids)manualPower.delete(id);build.pulse?.(g.ids);
  if(reset||!clock(g))clocks.set(g.key,{time:0,paused:false});
  else clock(g).paused=false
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
 function solo(g){
  if(!count(g))return;
  if(comparison?.key===g.key){returnLight();return}
  const before=comparison||{mixing,preset,clocks:structuredClone(clocks),manual:new Set(manualPower),room:roomPreview,level:previewLevel};
  activate();
  comparison=before;comparison.key=g.key;
  previewRoom(true);
  manualPower.clear();
  for(const id of clocks.keys())if(id!==g.key)clocks.delete(id);
  startGroup(g);changed()
 }
 function toggleGroup(g){
  if(clock(g))clocks.delete(g.key);else startGroup(g);
  changed()
 }
 function toggleActive(){
  if(!clocks.size){stop();return}
  const pause=running();
  for(const c of clocks.values())c.paused=pause;
  changed()
 }
 hold.onclick=mini.onclick=toggleActive;
 function runAll(){clearPreview();for(const g of show().groups)startGroup(g,true);changed()}
 $('#fxAll').onclick=runAll;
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
 $('#fxStop').onclick=()=>{clocks.delete(group().key);changed()};
 $('#fxRestart').onclick=()=>{startGroup(group(),true);changed()};
 $('#fxSolo').onclick=()=>solo(group());
 function view(detail){
  picking=false;editing=detail;manage.hidden=true;scroll.scrollTop=0;hideCard();draw()
 }
 $('#fxBack').onclick=done;$('#fxFold').onclick=()=>view(false);
 function refreshRows(){
  const groups=show().groups;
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
   const label=c?'Остановить':'Запустить';
   go.innerHTML=c?stopIcon:playIcon;
   go.title=label+' · '+g.name;go.setAttribute('aria-label',go.title);
   go.disabled=only.disabled=!size;
   go.onclick=()=>toggleGroup(g);
   name.firstChild.textContent=g.name+' · '+size;
   name.lastChild.textContent=editing?(c?.paused?'Пауза':modes[g.mode]):(c?(c.paused?'Пауза · ':'Вкл · '):mixing?'Выкл · ':'')+modes[g.mode];
   name.title=gear.title='Настроить · '+g.name;
   gear.setAttribute('aria-label',gear.title);
   name.onclick=gear.onclick=()=>{const expand=!editing||gi!==i;gi=i;view(expand)};
   const isolated=comparison?.key===g.key;
   only.setAttribute('aria-pressed',isolated);
   only.textContent=isolated?'Вернуть':'Только';
   only.title=isolated?'Вернуть свет после просмотра группы '+g.name:'Только '+g.name;only.setAttribute('aria-label',only.title);
   only.onclick=()=>solo(g)
  })
 }
 function close(){
  if(!isOpen())return;
  picking=false;box.hidden=true;document.body.classList.remove('fxOpen','fxPicking');hideCard();transport()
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
 $('#fxAdd').onclick=()=>newGroup(false);
 $('#fxDelete').onclick=()=>{
  if(shows().length<2)return;
  save(()=>{shows().splice(si,1);si=gi=0;clearPreview();clocks.clear();mixing=false});manage.hidden=true;
  notify('Сценарий удалён',true)
 };
 $('#fxDrop').onclick=()=>{
  save(()=>{
   const gs=show().groups;gs.splice(gi,1);gi=0;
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
  const g=group(),members=g.ids.map(id=>cache.get(id)).filter(Boolean);
  let msg='';
  if(!members.length)msg='Выберите приборы на объекте или в списке.';
  else if(!members.some(d=>d.on&&d.level>0&&saved[preset][zoneOf(d)][1]>0))msg='Приборы или их зоны выключены.';
  else if(g.mode==='gradient')msg=g.fixed?'Цвета закреплены за приборами.':members.length===1?'Один прибор меняет цвет и яркость.':g.bounce?'За один цикл свет проходит группу и возвращается.':'За один цикл свет проходит всю группу.';
  else if(g.mode==='breath')msg=g.oneColor?'Свет плавно гаснет и разгорается.':'Один цикл — один вдох. На спаде цвет меняется на следующий.';
  else if(g.mode==='solid')msg='Постоянная яркость и цвет.';
  else if(g.mode==='wave')msg='Шаг задаёт задержку между соседними приборами.';
  else if(g.mode==='chase')msg='Порядок включения совпадает с порядком выбора.';
  else if(g.mode==='fade')msg='Все приборы меняют цвет одновременно.';
  if(members.some(d=>!tune(d).rgb))msg+=' У белых моделей меняется только яркость.';
  $('#fxHint').textContent=msg
 }
 const single=g=>g.mode==='chase'||g.mode==='solid'||g.mode==='breath'&&g.oneColor;
 const staticMode=g=>g.mode==='solid'||g.mode==='gradient'&&g.fixed;
 for(const [key,label] of Object.entries(modes)){
  const b=document.createElement('button');b.textContent=label;b.dataset.mode=key;
  b.onclick=()=>{save(()=>{group().mode=key;if(key==='gradient')group().fixed=false});if(count(group())){startGroup(group(),true);changed()}};
  modesBox.append(b)
 }
 function editValue(input,prop){
  let previous=null;
  bindNumber(input,()=>group()[prop],v=>{
   previous??=structuredClone(getProject());group()[prop]=v;preview();writeNumber(input,v)
  },cancel=>{if(previous&&!cancel)history(previous);previous=null;compile()})
 }
 editValue($('#fxPeriod'),'period');editValue($('#fxGap'),'gap');editValue($('#fxLevel'),'level');
 $('#fxAxis').onchange=e=>{
  const v=e.target.value;
  save(()=>{group().axis=v.replace('-','');group().reverse=v.startsWith('-')});preview()
 };
 $('#fxFixed').onchange=e=>{save(()=>group().oneColor=e.target.checked);preview()};
 const flow=$('#fxMotion');
 for(const b of flow.children)b.onclick=()=>{
  const g=group();
  save(()=>{g.fixed=b.dataset.flow==='fixed';g.bounce=b.dataset.flow==='bounce'});
  if(count(g)){startGroup(g,true);changed()}
 };
 const strip=$('#fxStrip'),stripColor=new Float32Array(3);
 let chips=[];
 function makeStrip(g){
  chips=ordered(g).map((id,i)=>{
   const el=document.createElement('span'),d=cache.get(id);
   el.title=(i+1)+' · '+lampName(d);
   return {id,el,d}
  });
  strip.replaceChildren(...chips.map(c=>c.el));strip.hidden=!chips.length
 }
 function paintStrip(){
  for(const {id,el,d} of chips){
   sample(id,stripColor);
   const level=d.on?d.level*.01*saved[preset][zoneOf(d)][1]*.01:0;
   let [r,g,b]=stripColor;
   if(!tune(d).rgb){r=Math.max(r,g,b);g=r*.89;b=r*.68}
   el.style.backgroundColor='rgb('+Math.round(255*level*r)+','+Math.round(255*level*g)+','+Math.round(255*level*b)+')'
  }
 }
 function drawEffect(){
  const g=group(),mode=g.mode;
  if(editing)requestAnimationFrame(()=>{
   const row=rows.children[gi];if(!row||mixer.hidden||!editing)return;
   const r=row.getBoundingClientRect(),b=rows.getBoundingClientRect();
   if(r.left<b.left||r.right>b.right)rows.scrollLeft+=r.left-b.left;
   if(r.top<b.top||r.bottom>b.bottom)rows.scrollTop+=r.top-b.top
  });
  $('#fxOrder').hidden=!['wave','gradient','chase'].includes(mode);
  $('#fxAxis').value=(g.reverse?'-':'')+(g.axis||'ids');
  flow.hidden=mode!=='gradient';
  for(const b of flow.children)b.setAttribute('aria-pressed',b.dataset.flow===(g.fixed?'fixed':g.bounce?'bounce':'loop'));
  $('#fxFixed').parentElement.hidden=mode!=='breath';
  $('#fxFixed').checked=!!g.oneColor;
  $('#fxFixedText').textContent='Один цвет';
  makeStrip(g);
  for(const b of modesBox.children)b.setAttribute('aria-pressed',b.dataset.mode===mode);
  $('#fxGap').closest('label').hidden=mode!=='wave';
  $('#fxPeriod').closest('label').hidden=staticMode(g);
  writeNumber($('#fxPeriod'),g.period);writeNumber($('#fxGap'),g.gap);writeNumber($('#fxLevel'),g.level);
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
 return {tour,includeNew(d){
  const group=show().groups.find(g=>g.name===names[effectArea(d)]);
  if(group)group.ids.push(uid(d))
 },get radioShow(){return show()},override(d){if(comparison){clearPreview();transport()}if(mixing)manualPower.add(d.uid)},get open(){return isOpen()},get picking(){return picking},get playing(){return animated},
  invalidate(){if(mixing)force=true},sync,update,inspector,baseColor(d){if(mixing)stop()},replace,pick,tip,done,close,stop}
}
