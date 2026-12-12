'use strict';
const E=window.HuntEngine, P=window.HuntProfile, standalone=window.__HUNT_STANDALONE__===true;
const $=id=>document.getElementById(id);
const c=$('scene'), g=c.getContext('2d'), W=c.width,H=c.height;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const safeEsc=s=>String(s??'').replace(/[&<>"']/g,a=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[a]));
const read=(k,v)=>{try{return JSON.parse(localStorage.getItem(k))??v}catch{return v}};
const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
let profile=P.clean(read('emberwatch-hunt-profile-v1',null));
let goal=read('emberwatch-recipe-goal',null);
let onlineProfile=null;
let tab='board', socket=null, online=false, connecting=false, onlineWanted=false, reconnect=null;
const getSession=()=>{try{return sessionStorage.getItem('emberwatch-hunt-token')||null}catch{return null}};
let id=null, token=getSession(), town=[], parties=[], party=null;
let usingKeys=false,kit='worn',brokenCue=null,stageMarks={};
let hunt=null, netHunt=false, view=null, selected='body', loot=[], latestCue=null, intentClock=0;
let myPos={x:.44,y:.78}, want={...myPos}, lastMove=0, lastFrame=0, time=0, prevPartyKey='', pending=false;
const remotes=new Map(), playerSprites=new Map(),keys=new Set(), sprites={};
const boost={briar:'Per piece: +4 max HP. Full set: +14 more HP, and Brace takes 14% of a hit instead of 25%.',bell:'Per piece: +1 attack damage. Full set: Breakstrike lands a beat sooner, deals +7 damage, adds +3 part damage, and Gem Pulse delays one extra beat.'};
for (const id of ['town','briar','bell']){
 const a=new Image(),b=new Image();a.src=window.__HUNT_ART__?.[id]||'./art/'+id+'.webp';if(!standalone)b.src='./art/fallback-'+id+'.webp';sprites[id]=[a,b];
}
const localId='you';
let onlineName='';const name=()=>(online&&onlineName)||$('hunterName').value.trim()||'Ashwarden';
const activeProfile=()=>online&&onlineProfile?onlineProfile:profile;
const localProfilePersist=()=>save('emberwatch-hunt-profile-v1',profile);
const show=(msg)=>{$('notice').textContent=msg;};
const ownGear=()=>activeProfile().gear;
function lead(){
 if(!goal||!Object.hasOwn(E?.BOSSES||{},goal.set)||!P.SLOTS.includes(goal.slot))return null;
 return P.recipeLead(activeProfile(),goal.set,goal.slot,E.BOSSES[goal.set]);
}
function setGoal(set,slot){
 goal={set,slot};save('emberwatch-recipe-goal',goal);renderInventory();renderGoal();
}
function renderGoal(){
 const a=lead(), target=$('goalTown'), mission=$('goalBattle'), match=a&&view?.boss===a.set;
 target.hidden=!a;mission.hidden=!match;
 if(a){
  const task=a.missing.length?(a.part?'Break '+a.partName+' on '+E.BOSSES[a.set].name+' to guarantee its material.':'Hunt '+E.BOSSES[a.set].name+' for the remaining materials.'):'You have every material. Ready to forge.';
  target.innerHTML='<div><span class="eyebrow">Pinned recipe</span><b>'+safeEsc(a.name)+'</b><p>'+safeEsc(task)+'</p></div><button data-do="return-goal">View recipe</button>';
  if(match){
   const q=view.parts.find(q=>q.id===a.part);
   mission.textContent='Forge goal: '+a.name+(q?' · '+(q.broken?'Break secured: ':'Target ')+q.name:'');
  }
 }
}
function goGoal(){
 const a=lead();tabTo('forge');
 if(!a)return;
 const el=$('recipe-'+a.set+'-'+a.slot);
 el?.focus({preventScroll:true});el?.scrollIntoView({block:'nearest'});
}

const send=o=>{if(socket?.readyState!==1)return false;socket.send(JSON.stringify(o));return true;};
function short(s,n=20){return String(s??'').slice(0,n)}
function connection(){
 $('connection').textContent=online?'Online · Lanterncross':connecting?'Connecting…':'Offline · solo available';
 $('connection').dataset.online=String(online);
 $('pop').textContent=online?town.length+' in town':'Offline';
 $('onlineForm').querySelector('button').textContent=online?'Leave online town':connecting?'Connecting…':'Join town';
 $('onlineForm').querySelector('button').disabled=connecting;
 $('hunterName').disabled=online||connecting;
 $('joinForm').hidden=!online||!!party;
 $('resumeHunter').hidden=online||connecting||!read('emberwatch-remembered-hunter',null)?.token;
 $('rememberWrap').hidden=online||connecting;
}
function enterOnline(){
 if(online||connecting)return;
 onlineWanted=true;connecting=true;connection();clearTimeout(reconnect);
 const scheme=location.protocol==='https:'?'wss:':'ws:';
 if(standalone||!['http:','https:'].includes(location.protocol)){connecting=false;onlineWanted=false;connection();show('Start the local server to join a town. Solo is available offline.');return;}
 socket=new WebSocket(scheme+'//'+location.host+'/ws');
 const thisSocket=socket;
 thisSocket.addEventListener('open',()=>send({type:'hello',name:name(),token}));
 thisSocket.addEventListener('message',ev=>{if(socket!==thisSocket)return;try{message(JSON.parse(ev.data))}catch(e){console.error(e);show('Could not read a town update.');}});
 thisSocket.addEventListener('close',ev=>{
  if(socket!==thisSocket)return;
  online=connecting=false;connection();town=[];parties=[];party=null;remotes.clear();playerSprites.clear();pending=false;
  renderTown();if(netHunt)renderBattle();
  if(ev.code===4001){onlineWanted=false;show('This hunter was opened in another window. Its session moved there.');return;}
  if(onlineWanted){show('Connection lost. Trying to rejoin the town…');reconnect=setTimeout(enterOnline,1500);}else if(ev.code!==1008)show('Back to offline play.');
 });
}
function disconnect(){
 onlineWanted=false;clearTimeout(reconnect);socket?.close();
}
function message(m){
 if(m.type==='welcome'){
  const changedToken=token&&token!==m.token;if(id!==m.id)myPos.sent=null;id=m.id;token=m.token;onlineName=m.name||name();if($('rememberHunter').checked)save('emberwatch-remembered-hunter',{token,name:onlineName});try{sessionStorage.setItem('emberwatch-hunt-token',token)}catch{}
  online=true;connecting=false;connection();show(changedToken?'That saved hunter was unavailable. A new hunter entered Lanterncross.':'You’re in Lanterncross. Open a party from the hunt board.');
  prevPartyKey='';renderTown();return;
 }
 if(m.type==='profile'){onlineProfile=P.clean(m.profile);if(!view)renderTown();renderInventory();return;}
 if(m.type==='town'){
  town=Array.isArray(m.players)?m.players:[];parties=Array.isArray(m.parties)?m.parties:[];
  const now=performance.now(),present=new Set(town.map(x=>x.id));playerSprites.clear();for(const x of town)playerSprites.set(x.sprite,x.id);for(const k of remotes.keys())if(!present.has(k))remotes.delete(k);for(const q of town){if(q.id===id)continue;const a=remotes.get(q.id)||{x:q.x,y:q.y};Object.assign(a,{tx:q.x,ty:q.y,name:q.name,gear:q.gear,seen:now});remotes.set(q.id,a);}
  connection();
  renderParties();
  return;
 }
 if(m.type==='walk'){
  for(const q of m.at||[]){
   const r=remotes.get(playerSprites.get(q[0]));
   if(r){r.tx=q[1]/1000;r.ty=q[2]/1000;}
  }
  return;
 }
 if(m.type==='party'){party=m.party;renderTown();return;}
 if(m.type==='hunt'){pending=false;if(!m.state){if(netHunt)returnTown(false);return;}if(!netHunt&&view)return;netHunt=true;hunt=null;setView(m.state);return;}
 if(m.type==='error'){pending=false;show(m.message||'This could not be done.');if(view)renderBattle();if(connecting&&!online){onlineWanted=false;socket?.close();}}
 if(m.type==='notice')show(m.message);
}
function tabTo(next, focus=false){
 if(view||!['board','forge','pack'].includes(next))return;
 tab=next;for(const b of document.querySelectorAll('.tab')){const on=b.dataset.tab===tab;b.classList.toggle('is-current',on);b.setAttribute('aria-pressed',String(on));}
 for(const q of ['board','forge','pack'])$(q).hidden=q!==tab;
 if(tab==='forge'||tab==='pack')renderInventory();
 if(tab==='forge')paintKit();
 if(focus)$(tab+'Title').focus?.();
}
function renderTown(){
 connection();renderCards();renderParties();updateFlag();renderGoal();
}
function renderCards(){
 if(!E)return;
 $('huntcards').innerHTML=Object.entries(E.BOSSES).map(([id,b])=>{
  const p=P.SETS[id];
  return '<article class="hunt-card" style="--setTint:'+p.tint+'"><span class="eyebrow">'+safeEsc(b.map)+'</span><h3>'+safeEsc(b.name)+'</h3><p>'+safeEsc(b.description)+'</p><p>Break: '+b.parts.map(q=>safeEsc(q.name)).join(' / ')+' · Set: '+safeEsc(p.name)+'</p><div class="card-buttons"><button class="primary" data-do="solo" data-boss="'+id+'">Hunt solo</button><button data-do="buddy" data-boss="'+id+'">AI Buddy</button><button data-do="post" data-boss="'+id+'"'+(!online||party?' disabled':'')+'>Post co-op hunt</button></div></article>';
 }).join('');
}
function renderParties(){
 const key=JSON.stringify([online,id,party,parties]);if(key===prevPartyKey)return;prevPartyKey=key;connection();
 $('parties').replaceChildren();$('lobby').replaceChildren();$('lobby').hidden=!party;
 if(party){
  $('lobby').innerHTML='<div class="listrow"><div><h3>'+safeEsc(E.BOSSES[party.boss]?.name||'Hunt')+' party</h3><p>Code: <strong id="partyCode">'+safeEsc(party.code)+'</strong> · '+party.players.map(q=>safeEsc(q.name)).join(', ')+'</p></div><div class="card-buttons">'+(party.host===id?'<button data-do="start" class="primary">Start hunt</button>':'<span class="label">Waiting for host</span>')+'<button data-do="leave">Leave</button></div></div>';
  return;
 }
 if(!online)return;
 if(!parties.length)$('parties').innerHTML='<p style="margin-top:8px">No open parties. Post a hunt to invite other players.</p>';
 else $('parties').innerHTML=parties.map(p=>'<div class="listrow"><div><h3>'+safeEsc(E.BOSSES[p.boss]?.name||'Hunt')+'</h3><p>'+safeEsc(p.count)+' / 4 hunters'+(p.hostName?' · '+safeEsc(p.hostName):'')+'</p></div><button data-do="join" data-code="'+safeEsc(p.code)+'">Join hunt</button></div>').join('');
}
function updateFlag(){
 const current=P.activeSet(activeProfile());
 $('gearFlag').textContent=(online?'Online · ':'')+(current?P.SETS[current].name+' · Full boost active':Object.keys(ownGear()).length+' / 3 pieces worn');
}
function renderInventory(){
 const pp=activeProfile();
 $('recipes').innerHTML=Object.entries(P.SETS).map(([set,d])=>
  '<article class="set-card" style="--setTint:'+d.tint+'"><div class="panel-top"><div><h3>'+d.name+'</h3><p>'+d.description+'</p></div><span class="label">'+P.SLOTS.filter(s=>pp.gear[s]===set).length+' / 3 equipped</span></div><p class="boost">'+boost[set]+'</p>'+P.SLOTS.map(slot=>{
   const v=d.pieces[slot], owned=pp.owned[set+':'+slot], wear=pp.gear[slot]===set;
   const price=Object.entries(v.cost).map(([k,n])=>P.MATERIALS[k]+' '+(pp.bag[k]||0)+'/'+n).join(' · ');
   const tracked=goal?.set===set&&goal?.slot===slot;
   return '<div class="recipe" tabindex="-1" id="recipe-'+set+'-'+slot+'" data-tracked="'+tracked+'"><div><h3>'+v.name+'</h3><p>'+(owned?'Forged · '+slot:price)+'</p></div><div class="recipe-actions">'+(!owned?'<button data-do="pin" data-set="'+set+'" data-slot="'+slot+'" aria-pressed="'+tracked+'">'+(tracked?'Tracking':'Track recipe')+'</button>':'')+'<button data-do="'+(owned?'equip':'forge')+'" data-set="'+set+'" data-slot="'+slot+'"'+(wear||!owned&&!P.canForge(pp,set,slot)?' disabled':'')+'>'+(wear?'Equipped':owned?'Equip':'Forge &amp; equip')+'</button></div></div>';
  }).join('')+'</article>').join('');
 $('materials').innerHTML='<p>Break a part to guarantee its material. Rare drops rise from 8% to 15% to 22% as you break parts. After three wins in a row without that monster’s rare material, your next win guarantees one.</p><div class="materials">'+Object.entries(P.MATERIALS).map(([k,v])=>'<div class="material">'+v+' <b>×'+(pp.bag[k]||0)+'</b></div>').join('')+'</div>'+
  Object.entries(P.SETS).map(([set,d])=>'<p>'+d.title+': '+pp.wins[set]+' wins · '+pp.dry[set]+' / 3 dry hunts before rare guarantee</p>').join('');
 updateFlag();paintKit();
}
function localStart(boss,buddy){
 if(!E)return;
 if(party){show('Leave your current party before starting an offline hunt.');return;}
 netHunt=false;
 const task=lead(),focusPart=task?.set===boss?task.part:null;
 if(online){send({type:'solo',boss,buddy,focusPart});return;}
 const players=[{id:localId,name:name(),gear:profile.gear}];
 if(buddy)players.push({id:'buddy',name:'Moth, AI Buddy',buddy:true,gear:{}});
 const seed=crypto.getRandomValues(new Uint32Array(1))[0];hunt=E.createHunt({boss,players,seed,focusPart});
 show(buddy?'Moth joined you. You still choose your own actions.':'You’re hunting alone.');
 setView(E.snapshot(hunt));
}
function returnTown(notify=true){
 if(netHunt&&notify)send({type:'return'});
 view=hunt=null;netHunt=false;selected='body';loot=[];latestCue=null;pending=false;
 $('battleUI').hidden=true;$('townUI').hidden=false;$('movement').hidden=false;$('battleTag').hidden=true;
 $('stageTag').textContent='Shared town';$('stageTitle').textContent='Lanterncross';$('stageSub').textContent='The last hearth before the wilds.';
 c.setAttribute('aria-label','Lanterncross village');for(const b of document.querySelectorAll('.tab'))b.disabled=false;
 tabTo('board');renderTown();
}
function me(){return netHunt?id:localId;}
function setView(state){
 const old=view, newHunt=!old||old.id!==state.id;
 if(newHunt){const a=lead();selected=(a?.set===state.boss&&a.part)||state.parts[0]?.id||'body';loot=[];latestCue=null;brokenCue=null;}
 else{
  const broken=state.parts.find(q=>q.broken&&old.parts.some(o=>o.id===q.id&&!o.broken));
  if(broken)brokenCue={id:broken.id,name:broken.name,at:performance.now()};
 }
 if(!newHunt&&old?.intent?.name!==state.intent?.name)intentClock=time;
 if(state.cue?.seq!==latestCue?.seq)latestCue={...state.cue,received:performance.now()};
 view=state;
 if(view.parts.some(p=>p.id===selected&&p.broken))selected='body';
 if(view.outcome==='win'&&!netHunt&&!loot.length){
  loot=P.claim(profile,view,me());localProfilePersist();
 }
 if(view.outcome==='win'&&netHunt)loot=view.players.find(p=>p.id===me())?.rewards||[];
 $('townUI').hidden=true;$('battleUI').hidden=false;$('movement').hidden=true;$('battleTag').hidden=false;
 $('stageTag').textContent=view.players.some(p=>p.buddy)?'Solo + AI Buddy':netHunt?(view.players.length>1?'Co-op contract':'Online solo contract'):'Solo contract';
 $('stageTitle').textContent=E.BOSSES[view.boss].map;$('stageSub').textContent=view.bossName;
 c.setAttribute('aria-label',view.bossName+' at '+E.BOSSES[view.boss].map);
 for(const b of document.querySelectorAll('.tab'))b.disabled=true;
 renderBattle();renderGoal();
 if(newHunt)requestAnimationFrame(()=>{
  if(usingKeys)($('target-'+selected)||$('battleTitle')).focus();
  else $('battleTitle').scrollIntoView({block:'nearest'});
 });
 if(view.outcome&&!old?.outcome&&usingKeys)requestAnimationFrame(()=>$('huntResultHeading')?.focus());
}
function layoutProgress(eta){return Math.max(5,Math.min(96,88-(Number(eta)||0)*10));}
function renderBattle(){
 if(!view)return;
 const active=view.players.find(p=>p.id===view.actorId), p=view.players.find(p=>p.id===me()), b=view.intent||{};
 const you=active?.id===me(), canAct=you&&!view.outcome&&!pending&&(!netHunt||online);
 const focus=document.activeElement?.id;
 $('battleRound').textContent=view.outcome==='win'?'Hunt won':view.outcome==='lose'?'Hunt lost':'Turn '+(view.turn+1)+(you?' · Your move':active?' · '+active.name:'');
 $('battleTag').textContent=view.bossName+' · '+view.bossHp+' / '+view.bossMaxHp+' HP';
 const eta=Number(b.eta)||0;
 const targetName=b.area?'Area sweep · all hunters':view.players.find(p=>p.id===b.targetId)?.name||'—';
 $('timeline').innerHTML='<div class="track-row" data-boss="true"><b>'+safeEsc(b.name||'Monster')+(b.steeled?' · Steeled':'')+'<br><small>'+safeEsc(targetName)+'</small></b><div class="track-body" aria-hidden="true"><i style="left:'+layoutProgress(eta)+'%"></i></div><span class="track-time">'+(view.outcome?'Ended':eta+' beats · '+(b.damage||0)+' dmg')+'</span></div>'+
  view.players.map(v=>'<div class="track-row" data-focus="'+(view.actorId===v.id)+'"><b>'+safeEsc(v.name)+(v.id===me()?' (you)':'')+'</b><div class="track-body" aria-hidden="true"><i style="left:'+layoutProgress(v.eta)+'%"></i></div><span class="track-time">'+v.hp+'/'+v.maxHp+' HP · '+v.gems+' ◆</span></div>').join('');
 $('targets').innerHTML=[{id:'body',name:'Body',hp:view.bossHp,maxHp:view.bossMaxHp},...view.parts].map(q=>'<button id="target-'+q.id+'" data-do="target" data-part="'+q.id+'" aria-pressed="'+(selected===q.id)+'"'+(q.broken||view.outcome?' disabled':'')+'><b>'+safeEsc(q.name)+'</b><small>'+(q.broken?'Broken':q.hp+' / '+q.maxHp+(q.effect?' · '+safeEsc(q.effect):''))+'</small></button>').join('');
 $('actions').innerHTML=Object.entries(E.SKILLS).map(([key,s],index)=>{
  let q={};if(canAct){try{q=E.preview(hunt||view,key,selected)||{}}catch{}}
  const line=q.detail||q.reason||s.help||'';
  const tone=q.interrupts?'good':line.includes('before this')||line.includes('Cannot evade')?'warn':'neutral';
  return '<button id="skill-'+key+'" data-do="skill" data-skill="'+key+'" data-tone="'+tone+'"'+(!canAct||q.available===false?' disabled':'')+'><b>'+(index+1)+' · '+safeEsc(s.name)+'</b><small>'+(q.beats? q.beats+' beats · ':'')+(s.cost?s.cost+' ◆ · ':'')+safeEsc(line)+'</small></button>';
 }).join('');
 $('journal').innerHTML=view.log.slice(-10).reverse().map(l=>'<li>'+safeEsc(l)+'</li>').join('');
 $('results').hidden=!view.outcome;
 if(view.outcome){
  const labels={salvage:'Base salvage',bonus:'Bonus drop',break:'Part break',guarantee:'Rare guarantee'};
  const bench=lead();
  $('results').innerHTML=view.outcome==='win'?'<h3 id="huntResultHeading" tabindex="-1">Hunt cleared</h3><ul class="reward-list">'+loot.map(x=>'<li><b>'+safeEsc(P.MATERIALS[x.id]||x.id)+' ×'+x.qty+'</b><small>'+safeEsc(labels[x.source]||'Salvage')+'</small></li>').join('')+'</ul><button class="primary" data-do="return">Return to town</button> <button data-do="loot-forge">'+(bench?'Back to '+safeEsc(bench.name):'Go to forge')+'</button>':'<h3 id="huntResultHeading" tabindex="-1">The quarry escaped</h3><p>Break its dangerous part sooner, or Brace against its biggest cast.</p><button class="primary" data-do="return">Return to town</button>';
 } else if(!netHunt) $('results').innerHTML='';
 if(focus&&$(focus)&&!$(focus).disabled)$(focus).focus({preventScroll:true});
}
function command(skill){
 if(!view||view.outcome||view.actorId!==me()||pending)return;
 if(netHunt){if(send({type:'act',skill,part:selected})){pending=true;renderBattle();}return;}
 const result=E.act(hunt,localId,{skill,part:selected});if(!result?.ok){show(result?.error||'That skill is unavailable.');return;}
 setView(E.snapshot(hunt));
}
document.addEventListener('click',e=>{
 const el=e.target.closest('button');if(!el||el.disabled)return;
 if(el.dataset.tab){tabTo(el.dataset.tab);return;}
 let {do:a,boss,slot,set}=el.dataset;
 if(a==='solo'||a==='buddy')localStart(boss,a==='buddy');
 if(a==='post')send({type:'post',boss});
 if(a==='join')send({type:'join',code:el.dataset.code});
 if(['start','leave'].includes(a))send({type:a});
 if(a==='preview-kit'){kit=el.dataset.kit;paintKit();}
 if(a==='target'){selected=el.dataset.part;renderBattle();}
 if(a==='skill')command(el.dataset.skill);
 if(a==='return'||a==='loot-forge'){returnTown();if(a==='loot-forge')goGoal();else if(usingKeys)$('boardTitle').focus();}
 if(a==='return-goal')goGoal();
 if(a==='pin'){setGoal(set,slot);$('recipe-'+set+'-'+slot)?.querySelector('[data-do=pin]')?.focus({preventScroll:true});show(P.SETS[set].pieces[slot].name+' is tracked on the Hunt Board.');}
 if(a==='equip'||a==='forge'){
  if(online&&onlineProfile){send({type:a,set,slot});return;}
  if(P[a](profile,set,slot)){localProfilePersist();renderInventory();renderGoal();show(P.SETS[set].pieces[slot].name+(a==='forge'?' forged and equipped.':' equipped.'));}
 }
});
$('onlineForm').addEventListener('submit',e=>{e.preventDefault();if(online)disconnect();else{save('emberwatch-hunt-name',name());enterOnline();}});
$('resumeHunter').addEventListener('click',()=>{
 const saved=read('emberwatch-remembered-hunter',null);if(!saved?.token)return;
 token=saved.token;$('hunterName').value=saved.name||'';$('rememberHunter').checked=true;enterOnline();
});
$('joinForm').addEventListener('submit',e=>{e.preventDefault();const code=$('inviteInput').value.trim().toUpperCase();if(code)send({type:'join',code});});
$('hunterName').value=read('emberwatch-hunt-name','');
for(const q of ['board','forge','pack','battle'])$(q+'Title').tabIndex=-1;
const movement={ArrowLeft:[-1,0],a:[-1,0],ArrowRight:[1,0],d:[1,0],ArrowUp:[0,-1],w:[0,-1],ArrowDown:[0,1],s:[0,1]};
document.addEventListener('pointerdown',()=>{usingKeys=false;},true);
document.addEventListener('keydown',e=>{
 if(/^(Tab|Enter| |[1-5])$/.test(e.key))usingKeys=true;
 if(e.altKey||e.ctrlKey||e.metaKey||['INPUT','TEXTAREA'].includes(e.target.tagName))return;
 if(view&&/^[1-5]$/.test(e.key)){e.preventDefault();if(!e.repeat)command(Object.keys(E.SKILLS)[+e.key-1]);}
 if(!view&&movement[e.key]){e.preventDefault();keys.add(e.key);}
});
document.addEventListener('keyup',e=>keys.delete(e.key));window.addEventListener('blur',()=>keys.clear());
c.addEventListener('pointerdown',e=>{
 const r=c.getBoundingClientRect(), x=(e.clientX-r.left)/r.width, y=(e.clientY-r.top)/r.height;
 if(view){
  if(view.outcome)return;
  const pts=Object.entries(stageMarks).filter(([k])=>!view.parts.find(p=>p.id===k)?.broken)
   .map(([id,p])=>({id,d:Math.hypot((p.x/W-x)*r.width,(p.y/H-y)*r.height)})).sort((a,b)=>a.d-b.d);
  if(pts[0]?.d<=28){selected=pts[0].id;renderBattle();}
  return;
 }
 if(y>.57&&y<.69&&(Math.abs(x-.17)<.08||Math.abs(x-.79)<.10)){
  tabTo(x<.5?'forge':'board',true);return;
 }
 want={x:Math.max(.06,Math.min(.94,x)),y:Math.max(.67,Math.min(.91,y))};
});
const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
function tick(dt,now){
 if(view)return;
 if(keys.size){let x=0,y=0;for(const k of keys){x+=movement[k][0];y+=movement[k][1];}want={x:clamp(myPos.x+x*.043,.06,.94),y:clamp(myPos.y+y*.034,.67,.91)};}
 const dx=want.x-myPos.x,dy=want.y-myPos.y, step=Math.min(1,dt*5.2);
 myPos.walk=Math.hypot(dx,dy)>.003; if(Math.abs(dx)>.004)myPos.dir=dx<0?-1:1;
 myPos.x+=dx*step;myPos.y+=dy*step;
 if(online&&now-lastMove>100){
  lastMove=now;
  if(!myPos.sent||Math.hypot(myPos.x-myPos.sent.x,myPos.y-myPos.sent.y)>.003){
   send({type:'move',x:myPos.x,y:myPos.y});myPos.sent={x:myPos.x,y:myPos.y};
  }
 }
 for(const [k,r] of remotes){
  const d=r.tx-r.x,v=r.ty-r.y;r.walk=Math.hypot(d,v)>.003;if(Math.abs(d)>.002)r.dir=d<0?-1:1;r.x+=d*Math.min(1,dt*9);r.y+=v*Math.min(1,dt*9);
 }
}
function backdrop(id){
 const image=sprites[id].find(x=>x.complete&&x.naturalWidth>0);
 if(!image){g.fillStyle='#2d2328';g.fillRect(0,0,W,H);return;}
 const sr= W/H, ir=image.naturalWidth/image.naturalHeight;
 if(ir>sr){const sw=image.naturalHeight*sr;g.drawImage(image,(image.naturalWidth-sw)/2,0,sw,image.naturalHeight,0,0,W,H);}
 else {const sh=image.naturalWidth/sr;g.drawImage(image,0,image.naturalHeight-sh,image.naturalWidth,sh,0,0,W,H);}
 const fog=g.createLinearGradient(0,H*.55,0,H);
 fog.addColorStop(0,'rgba(29,20,34,0)');fog.addColorStop(1,'rgba(25,19,23,.36)');g.fillStyle=fog;g.fillRect(0,H*.55,W,H*.45);
}
function ell(x,y,rw,rh,fill){g.beginPath();g.ellipse(x,y,rw,rh,0,0,Math.PI*2);g.fillStyle=fill;g.fill();}
function actor(r,{x,y,size=1,own=false}){
 const rig=window.drawHunter?.(g,{x,y,scale:size,time,dir:r.dir||1,walk:!!r.walk,buddy:!!r.buddy,gear:r.gear||{},pose:r.pose||'idle',progress:r.progress,reduced:reduced.matches});
 if(!rig){ell(x,y,17*size,7*size,'#130e19aa');ell(x,y-29*size,13*size,29*size,r.buddy?'#98b6a3':'#ae938a');}
 const labelY=y-(r.hp===0?55:r.gear?.crown?113:102)*size;
 g.save();g.font='600 '+(own?13:12)+'px system-ui';g.textAlign='center';g.lineWidth=4;const n=short(r.name||'Hunter');g.strokeStyle='#161019';g.strokeText(n,x,labelY);g.fillStyle=own?'#ffe4ab':r.buddy?'#a0e7d0':'#eddfcc';g.fillText(n,x,labelY);g.restore();
}
function landmark(label,x,y,color){
 g.save();g.textAlign='center';g.font='700 13px system-ui';g.fillStyle='#201820e6';g.strokeStyle='#957356';g.lineWidth=1.2;const w=g.measureText(label).width+18;
 g.beginPath();g.roundRect(x-w/2,y-12,w,24,5);g.fill();g.stroke();g.fillStyle=color;g.fillText(label,x,y+5);g.restore();
}
function paintKit(){
 if(tab!=='forge'||$('townUI').hidden)return;
 const panel=$('kitCanvas'),p=panel.getContext('2d'),w=panel.width,h=panel.height;
 const wearing=kit==='worn'?ownGear():Object.fromEntries(P.SLOTS.map(slot=>[slot,kit]));
 const ink=kit==='worn'?'#c4a17e':P.SETS[kit].tint;
 const bg=p.createRadialGradient(w*.5,h*.42,10,w*.5,h*.62,110);
 bg.addColorStop(0,'#514032');bg.addColorStop(1,'#1f1b22');p.fillStyle=bg;p.fillRect(0,0,w,h);
 p.strokeStyle=ink+'55';p.lineWidth=1;for(const radius of [46,54]){p.beginPath();p.arc(w*.5,h*.51,radius,0,Math.PI*2);p.stroke();}
 window.drawHunter?.(p,{x:w*.50,y:h*.89,scale:1.1,time:0,dir:1,gear:wearing,reduced:true});
 $('kitName').textContent=kit==='worn'?'Your equipped pieces':P.SETS[kit].name+' · full set preview';
 $('kitCopy').textContent=kit==='worn'?'Previewing doesn’t change your equipped gear.':boost[kit];
 for(const b of document.querySelectorAll('[data-kit]'))b.setAttribute('aria-pressed',String(b.dataset.kit===kit));
}
function reticles(){
 if(!view||view.outcome)return;
 const targets=[{id:'body',name:'Body'},...view.parts];
 for(const t of targets){
  const loc=stageMarks[t.id];if(!loc||t.broken)continue;
  const active=selected===t.id, ux=loc.x,uy=loc.y, r=active?14:9;
  g.save();g.translate(ux,uy);g.strokeStyle=active?'#ffe0a2':'#c9b38d';g.lineWidth=active?2.3:1.5;
  g.beginPath();g.moveTo(0,-r);g.lineTo(r,0);g.lineTo(0,r);g.lineTo(-r,0);g.closePath();
  g.fillStyle=active?'#26170de0':'#12111bc7';g.fill();g.stroke();ell(0,0,active?3.5:2.2,active?3.5:2.2,active?'#ffd88f':'#d1bc9b');
  if(active){
   g.font='700 14px system-ui';g.textAlign='left';const w=g.measureText(t.name).width+14, x=Math.min(23,W-ux-w-5);
   g.fillStyle='#21151bdc';g.beginPath();g.roundRect(x,-29,w,22,4);g.fill();g.fillStyle='#ffdea4';g.fillText(t.name,x+7,-13);
  }
  g.restore();
 }
}
function carveBurst(now){
 if(!brokenCue)return;
 const age=(now-brokenCue.at)/800;
 if(age>1)return;
 const p=stageMarks[brokenCue.id]||{x:W*.72,y:H*.42},a=1-age;
 g.save();g.globalAlpha=Math.max(0,a);
 const lines=reduced.matches?4:12;
 for(let i=0;i<lines;i++){
  const theta=i*Math.PI*2/lines+.32,dist=reduced.matches?22:10+age*(44+(i%4)*9);
  const x=p.x+Math.cos(theta)*dist,y=p.y+Math.sin(theta)*dist;
  g.strokeStyle=i%3?'#f6c48c':'#fadfb0';g.lineWidth=2.2;g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(theta)*9,y+Math.sin(theta)*9);g.stroke();
 }
 g.restore();
}
function paint(){
 backdrop(view?.boss||'town');
 if(view){
  const target=view.intent?.targetId;const fxAge=(performance.now()-(latestCue?.received||0))/1000;
  let pose=view.outcome==='win'?'fallen':fxAge<.46&&['hurt','strike','fallen'].includes(latestCue?.pose)?latestCue.pose:(view.intent?.start>view.time?'idle':'cast');
  const progress=pose==='cast'?clamp((6-(view.intent?.eta||0))/6,.15,.95):clamp(fxAge/.46,0,1);
  const ground=H*.84;stageMarks={};
  if(window.drawBeast)window.drawBeast(g,{id:view.boss,x:W*.73,y:ground,scale:1.32,time,pose,progress,parts:view.parts.filter(q=>q.broken).map(q=>q.id),reduced:reduced.matches,onAnchor:(id,p)=>{stageMarks[id]=p;}});
  reticles();carveBurst(performance.now());
  view.players.forEach((r,i)=>{
   let x=W*(.23+(i%2)*.13),y=ground+((i>>1)*31)-i*10;
   if(r.id===target&&!view.outcome){ell(x,y+3,33,8,'#d4776559');}
   if(latestCue?.hunter===r.id&&pose==='hurt'&&!reduced.matches)x+=Math.sin(Math.PI*progress)*33;
   actor({...r,dir:1,walk:false,pose:!r.hp?'fallen':pose==='hurt'&&latestCue?.hunter===r.id?'strike':pose==='strike'&&(latestCue?.targetId===r.id||latestCue?.area)?'hurt':r.ward?'brace':'idle',progress},{x,y,size:i===0?1.34:1.18,own:r.id===me()});
  });
  if(fxAge<.8&&pose==='hurt'&&latestCue?.damage){
   const q=view.parts.find(q=>q.id===latestCue.part), col=q?.broken?'#f9d997':'#f8ad96', a=1-fxAge/.8;
   g.save();g.textAlign='center';g.font='24px FellDisplay,Georgia';g.lineWidth=5;g.globalAlpha=Math.max(.2,a);
   const hit=q?.broken?q.name+' broken':'−'+latestCue.damage;
   const y=ground-154-(reduced.matches?0:fxAge*28);g.strokeStyle='#1b1318';g.strokeText(hit,W*.73,y);g.fillStyle=col;g.fillText(hit,W*.73,y);g.restore();
  }
 }else{
  const rr=[...remotes.values()].map(r=>({...r,own:false}));rr.push({...myPos,name:name(),gear:ownGear(),own:true});
  rr.sort((a,b)=>a.y-b.y).forEach(r=>actor(r,{x:r.x*W,y:r.y*H,size:.76+(r.y-.65),own:r.own}));
  landmark('◆ Forge',W*.17,H*.63,'#f5be86');landmark('✦ Hunt Board',W*.79,H*.63,'#f5d3a1');
 }
}
let lastPaint=0;function frame(now){const dt=lastFrame?Math.min(.05,(now-lastFrame)/1000):0;lastFrame=now;time+=dt;tick(dt,now);if(now-lastPaint>=(reduced.matches?95:view?24:15)){paint();lastPaint=now;}requestAnimationFrame(frame);}
renderTown();renderInventory();requestAnimationFrame(frame);
if(standalone){$('connection').textContent='Solo edition';$('onlineForm').hidden=true;$('partyHint').textContent='This single-file edition supports solo and AI Buddy hunts. The server package includes online town and co-op.';}
if(!E)show('The hunt engine did not load. Reload after starting the server.');
