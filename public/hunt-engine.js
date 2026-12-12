/* Emberwatch hunt rules. No DOM, network, persistence or ambient random state. */
(function(root, make){
  const api=make();
  if(typeof module==='object'&&module.exports) module.exports=api;
  else root.HuntEngine=api;
})(typeof window!=='undefined'?window:globalThis,function(){
 'use strict';
 const BOSSES={
  briar:{id:'briar',name:'Briarback',map:'Brackenfen',hp:184,speed:7,
   description:'An antlered briar-beast. Its bark deflects body blows, and its intact crown makes rushes vicious.',
   parts:[{id:'crown',name:'Thorn Crown',hp:44,effect:'Weakens Thorn Rush',material:'briar-crown'},{id:'plate',name:'Barkplate',hp:56,effect:'Removes body armor',material:'briar-plate'}],
   common:'briar-hide',rare:'briar-heart',rareName:'Briar Heart'},
  bell:{id:'bell',name:'Bellmaw',map:'Bellscar',hp:208,speed:7,
   description:'A bronze-winged bell beast. Shatter the hanging crown to quiet its toll and pin the wing to stop sweeping the party.',
   parts:[{id:'crest',name:'Bell Crest',hp:48,effect:'Weakens Funeral Toll',material:'bell-crest'},{id:'wing',name:'Cinder Wing',hp:57,effect:'Stops party-wide Wing Sweep',material:'bell-wing'}],
   common:'bell-shell',rare:'bell-pearl',rareName:'Bell Pearl'}
 };
 const SKILLS={
  quick:{id:'quick',name:'Quick Slash',damage:19,cast:2,recovery:2,cost:0,help:'Fast. Gain a gem on impact and a bonus gem if you interrupt the cast.'},
  heavy:{id:'heavy',name:'Breakstrike',damage:41,cast:4,recovery:3,cost:2,help:'Slow. Spends 2 gems, inflicts extra damage against breakable parts, and staggers on a break.'},
  brace:{id:'brace',name:'Brace',damage:0,cast:0,recovery:5,cost:0,help:'Block most damage from one attack and gain 1 gem if struck.'},
  step:{id:'step',name:'Phase Step',damage:0,cast:0,recovery:4,cost:0,help:'Evade the next direct attack and act sooner. Does not evade area attacks.'},
  pulse:{id:'pulse',name:'Gem Pulse',damage:0,cast:0,recovery:0,cost:1,help:'Spend 1 gem to delay the boss by 3 beats without ending your turn. Once per command.'}
 };
 const GEAR_SLOTS=['mantle','chest','crown'];
 const SEEDS=0x9e3779b9, LIMIT=96;
 const cap=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
 const clone=x=>JSON.parse(JSON.stringify(x));
 const live=s=>s.players.filter(p=>p.hp>0);
 const intact=(s,id)=>s.parts.some(p=>p.id===id&&!p.broken);
 const pBy=(s,id)=>s.players.find(p=>p.id===id);
 const gearSet=p=>GEAR_SLOTS.every(k=>p.gear[k]==='briar')?'briar':GEAR_SLOTS.every(k=>p.gear[k]==='bell')?'bell':null;
 const pieces=(p,set)=>GEAR_SLOTS.filter(k=>p.gear[k]===set).length;
 const isStrike=id=>id==='quick'||id==='heavy';
 function addLog(s,msg){s.log.push(msg);if(s.log.length>14)s.log.shift();}
 function cue(s,pose,extra={}){s.cue={seq:++s.sequence,pose,at:s.time,...extra};}
 function random(s){
  let a=s.rng>>>0;a^=a<<13;a^=a>>>17;a^=a<<5;s.rng=a>>>0;return s.rng/4294967296;
 }
 function normalizedGear(g){
  return Object.fromEntries(GEAR_SLOTS.filter(key=>g&&(g[key]==='briar'||g[key]==='bell')).map(k=>[k,g[k]]));
 }
 function makePlayer(v,i){
  const p={id:String(v.id),name:String(v.name||'Hunter').slice(0,24),buddy:!!v.buddy,gear:normalizedGear(v.gear),hp:0,maxHp:0,
   gems:2,next:i,ward:null,pulseUsed:false,pending:null,rewards:[],bonus:null,stats:{strikes:0,blocks:0,interrupts:0,breaks:0}};
  p.bonus=gearSet(p);
  p.maxHp=(p.buddy?84:112)+pieces(p,'briar')*4+(p.bonus==='briar'?14:0);p.hp=p.maxHp;
  return p;
 }
 function selectTarget(s,ordinal){
  const a=live(s);
  return a.length?a[(ordinal+Math.floor(random(s)*a.length))%a.length]:null;
 }
 function prepare(s,when){
  const serial=++s.intentCount, stance=(serial-1)%3, target=selectTarget(s,serial), steeled=s.staggerCount>=2;
  let attack;
  if(s.boss==='briar') {
   attack=stance===0?{name:'Thorn Rush',damage:intact(s,'crown')?28:19,part:'crown',cast:6}:
    stance===1?{name:'Root Rake',damage:24,part:'plate',cast:5}:
    {name:'Bramble Ring',damage:22,part:'crown',cast:6,area:true};
  } else {
   attack=stance===0?{name:'Funeral Toll',damage:intact(s,'crest')?33:21,part:'crest',cast:6}:
    stance===1?{name:'Wing Sweep',damage:intact(s,'wing')?27:18,part:'wing',cast:5,area:intact(s,'wing')}:
    {name:'Kiln Bite',damage:25,part:'crest',cast:5};
  }
  const fury=s.bossHp<=s.bossMaxHp*.35;
  s.intent={...attack,area:!!attack.area,targetId:target?.id||null,start:when,at:when+attack.cast-Math.max(0,fury?1:0),
    damage:attack.damage+(fury?4:0),steeled:steeled||fury&&stance===2};
  const toward=s.intent.area?'the whole party':target?.name;
  addLog(s,s.bossName+' prepares '+s.intent.name+' against '+toward+(s.intent.steeled?' (Steeled).':'.'));
 }
 function actualDamage(s,p,skill,part){
  let dmg=SKILLS[skill].damage+pieces(p,'bell')+(p.buddy?-5:0);
  if(p.bonus==='bell'&&skill==='heavy')dmg+=7;
  if(s.boss==='briar'&&!part&&intact(s,'plate'))dmg=Math.round(dmg*.61);
  return Math.max(1,dmg);
 }
 function partDamage(p,dmg,skill){return Math.max(1,Math.round(dmg*(skill==='heavy'?1.19:1)))+(p.bonus==='bell'?3:0);}
 function preview(s,skill,part='body'){
  const p=pBy(s,s.actorId),k=Object.hasOwn(SKILLS,skill)?SKILLS[skill]:null;
  if(!p||!k||s.outcome)return {available:false};
  const q=part==='body'?null:s.parts.find(x=>x.id===part);
  if(isStrike(skill)&&part!=='body'&&(!q||q.broken))return {available:false,reason:'Choose an intact part or the body.'};
  const times=k.cast-(skill==='heavy'&&p.bonus==='bell'?1:0), inBeats=s.intent.at-s.time;
  const hitting=Math.max(0,times), exposed=s.intent.area||s.intent.targetId===p.id;
  const until=s.intent.at-s.time;
  const interrupts=skill==='quick'&&!s.intent.steeled&&inBeats>=hitting&&s.time+hitting>=s.intent.start;
  const damage=isStrike(skill)?actualDamage(s,p,skill,q):0;
  const detail=skill==='pulse'?(s.intent.steeled?'Delays even a Steeled cast.':'Pushes the boss back 3 beats.'):
   skill==='brace'?'Blocks one hit, including a sweep.':
   skill==='step'?(s.intent.area?'Cannot evade this party-wide attack.':'Evades one direct hit.'):
   exposed&&until<hitting&&!(p.ward==='brace'||p.ward==='step'&&!s.intent.area)?'Boss can hit before this lands.':
   interrupts?'Can interrupt '+s.intent.name+'.':
   s.intent.steeled?'Steeled: can damage, cannot interrupt.':
   q?'Can wear down '+q.name+'.':'Damages the body.';
  return {available:p.gems>=k.cost&&!(skill==='pulse'&&p.pulseUsed),beats:hitting,cost:k.cost,damage,partDamage:q?partDamage(p,damage,skill):0,interrupts,detail};
 }
 function rewards(s){
  const b=BOSSES[s.boss], broken=s.parts.filter(x=>x.broken);
  for(const p of s.players) {
   if(p.buddy)continue;
   const loot=[{id:b.common,qty:2+(random(s)<.35?1:0)}];
   for(const q of s.parts)if(q.broken||random(s)<.14)loot.push({id:q.material,qty:1});
   if(random(s)<.08+.07*broken.length)loot.push({id:b.rare,qty:1});
   p.rewards=loot;
  }
 }
 function end(s,outcome){
  if(s.outcome)return;
  s.outcome=outcome;s.actorId=null;
  if(outcome==='win'){
   rewards(s);cue(s,'fallen');addLog(s,s.bossName+' falls. Salvage is ready.');
  }else addLog(s,live(s).length?'Hunt timed out. Return to town and regroup.':'The hunters fall back to town.');
 }
 function performStrike(s,p){
  const {skill,part}=p.pending;p.pending=null;
  const q=s.parts.find(x=>x.id===part&&!x.broken),n=actualDamage(s,p,skill,q);
  s.bossHp=Math.max(0,s.bossHp-n);p.stats.strikes++;
  if(skill==='quick')p.gems=cap(p.gems+1,0,5);
  cue(s,'hurt',{hunter:p.id,skill,damage:n,part:q?.id||'body'});
  addLog(s,p.name+' uses '+SKILLS[skill].name+' for '+n+' damage'+(q?' at the '+q.name:'')+'.');
  let partBreak=false;
  if(q){
   q.hp=Math.max(0,q.hp-partDamage(p,n,skill));
   if(q.hp===0){
    q.broken=partBreak=true;p.stats.breaks++;
    addLog(s,q.name+' breaks. '+q.effect+'. Its material is guaranteed on victory.');
   }
  }
  if(s.bossHp===0){end(s,'win');return;}
  if(skill==='quick'&&!s.intent.steeled&&s.time>=s.intent.start){
   s.staggerCount++;p.stats.interrupts++;p.gems=cap(p.gems+1,0,5);
   addLog(s,p.name+' interrupts '+s.intent.name+' and gains 1 gem.');
   prepare(s,s.time+(partBreak?2:1));
  }else if(partBreak&&!s.intent.steeled){
   s.intent.at+=2;addLog(s,'The break delays '+s.intent.name+' by 2 beats.');
  }
 }
 function performBoss(s){
  const it=s.intent, a=live(s), marked=pBy(s,it.targetId);
  const victims=it.area?a:marked?.hp>0?[marked]:a.slice(0,1);
  const weighted=it.part==='crown'&&!intact(s,'crown')&&it.name==='Thorn Rush'?Math.min(it.damage,19):
   it.part==='crest'&&!intact(s,'crest')&&it.name==='Funeral Toll'?Math.min(it.damage,21):it.damage;
  const droppedWing=it.name==='Wing Sweep'&&!intact(s,'wing');
  cue(s,'strike',{skill:it.name,targetId:victims[0]?.id||null,area:it.area&&!droppedWing});
  for(const p of (droppedWing?victims.filter(k=>k.id===(marked?.hp?marked.id:victims[0]?.id)):victims)){
   const damageBase=droppedWing?Math.min(weighted,18):weighted;
   if(p.ward==='step'&&(!it.area||droppedWing)){
    p.ward=null;p.stats.blocks++;
    addLog(s,p.name+' slips past '+it.name+'.');continue;
   }
   const blocked=p.ward==='brace';
   if(blocked){p.stats.blocks++;p.ward=null;p.gems=cap(p.gems+1,0,5);}
   else if(p.ward==='step')p.ward=null;
   const n=Math.max(1,blocked?Math.round(damageBase*(p.bonus==='briar'?.14:.25)):damageBase);
   p.hp=Math.max(0,p.hp-n);
   addLog(s,p.name+(blocked?' braces for ':' takes ')+n+' damage'+(blocked?' and gains 1 gem':'')+'.');
   if(!blocked&&p.pending){p.pending=null;addLog(s,p.name+' loses their wind-up.');}
   if(!p.hp){p.next=null;p.pending=null;addLog(s,p.name+' is down.');}
  }
  if(!live(s).length||live(s).every(p=>p.buddy)){end(s,'lose');return;}
  s.staggerCount=0;
  prepare(s,s.time+(weighted>=30?3:2));
 }
 function apply(s,p,{skill,part='body'}){
  const def=Object.hasOwn(SKILLS,skill)?SKILLS[skill]:null;if(!def)return {ok:false,error:'Choose a valid skill.'};
  if(s.outcome||s.actorId!==p.id||p.hp<=0)return {ok:false,error:'It is not your command.'};
  if(isStrike(skill)&&part!=='body'&&!s.parts.some(q=>q.id===part&&!q.broken))return {ok:false,error:'That part is no longer available.'};
  if(def.cost>p.gems)return {ok:false,error:'Not enough gems.'};
  if(skill==='pulse'&&p.pulseUsed)return {ok:false,error:'Pulse was already used this command.'};
  p.gems-=def.cost;
  if(skill==='pulse'){
   p.pulseUsed=true;s.intent.at+=3+(p.bonus==='bell'?1:0);
   addLog(s,p.name+' delays '+s.intent.name+'.');cue(s,'cast',{hunter:p.id,skill});return {ok:true};
  }
  if(isStrike(skill)){
   const elapsed=def.cast-(skill==='heavy'&&p.bonus==='bell'?1:0);
   p.pending={skill,part,at:s.time+elapsed};p.next=s.time+elapsed+def.recovery;
   cue(s,'cast',{hunter:p.id,skill,part});
  }else{
   p.ward=skill;p.next=s.time+def.recovery;cue(s,'cast',{hunter:p.id,skill});
   addLog(s,p.name+' readies '+def.name+'.');
  }
  s.turn++;s.actorId=null;
  if(s.turn>=LIMIT)end(s,'lose');
  return {ok:true};
 }
 function buddyMove(s,p){
  const when=s.intent.at-s.time, marked=s.intent.targetId===p.id||s.intent.area;
  if(marked&&when<2)return {skill:s.intent.area?'brace':'step'};
  const markedPart=s.focusPart&&s.parts.find(q=>q.id===s.focusPart&&!q.broken);
  const want=markedPart||s.parts.find(q=>!q.broken), part=want?.id||'body';
  if(markedPart){
   // Moth won't finish the quarry on a hit that leaves our marked part intact.
   const wouldSpoil=skill=>{const dmg=actualDamage(s,p,skill,markedPart);return dmg>=s.bossHp&&partDamage(p,dmg,skill)<markedPart.hp;};
   if(p.gems>=2&&when>=4&&!wouldSpoil('heavy'))return {skill:'heavy',part};
   if(wouldSpoil('quick'))return {skill:'brace'};
  }
  if(!markedPart&&p.gems>=2&&when>=4&&want)return {skill:'heavy',part};
  return {skill:'quick',part};
 }
 function advance(s){
  for(let steps=0;!s.outcome&&steps<256;steps++){
   const alive=live(s), candidates=[];
   for(let i=0;i<alive.length;i++){
    const p=alive[i];
    if(p.pending)candidates.push({at:p.pending.at,priority:0,p,idx:i,kind:'hit'});
    if(p.next!==null)candidates.push({at:p.next,priority:2,p,idx:i,kind:'ready'});
   }
   candidates.push({at:s.intent.at,priority:1,idx:0,kind:'enemy'});
   candidates.sort((a,b)=>a.at-b.at||a.priority-b.priority||a.idx-b.idx);
   const e=candidates[0];s.time=e.at;
   if(e.kind==='hit'){performStrike(s,e.p);continue;}
   if(e.kind==='enemy'){performBoss(s);continue;}
   s.actorId=e.p.id;e.p.pulseUsed=false;
   if(e.p.buddy){apply(s,e.p,buddyMove(s,e.p));continue;}
   return;
  }
  if(!s.outcome)end(s,'lose');
 }
 function seedOf(seed){
  if(Number.isFinite(seed))return (Math.floor(seed)>>>0)||SEEDS;
  let h=2166136261;for(const c of String(seed??'')){h^=c.codePointAt(0);h=Math.imul(h,16777619);}
  return (h>>>0)||SEEDS;
 }
 function createHunt({boss='briar',players,seed=0,focusPart}={}){
  if(!Object.hasOwn(BOSSES,boss))throw new Error('Unknown hunt.');
  if(!Array.isArray(players)||players.length<1||players.length>4||players.every(p=>p?.buddy))throw new Error('A hunt needs one to four hunters.');
  if(players.some(p=>!p||p.id===undefined||p.id===null))throw new Error('Hunter ID is required.');
  const a=players.map(makePlayer), ids=new Set(a.map(p=>p.id));if(ids.size!==a.length)throw new Error('Hunter IDs must be unique.');
  const b=BOSSES[boss],c=a.filter(p=>!p.buddy).length,buddy=a.some(p=>p.buddy);
  const factor=1+(c-1)*.72+(buddy?.27:0), parts=1+(c-1)*.46+(buddy?.15:0);
  const rng=seedOf(seed),bossHp=Math.round(b.hp*factor);
  const s={id:'hunt-'+boss+'-'+rng.toString(36),boss,bossName:b.name,bossHp,bossMaxHp:bossHp,time:0,turn:0,actorId:null,sequence:0,
   cue:{seq:0,pose:'idle',at:0},parts:b.parts.map(q=>({...q,hp:Math.round(q.hp*parts),maxHp:Math.round(q.hp*parts),broken:false})),
   outcome:null,players:a,focusPart:b.parts.some(q=>q.id===focusPart)?focusPart:null,log:[],intent:null,intentCount:0,staggerCount:0,rng};
  addLog(s,b.name+' steps into '+b.map+'.');prepare(s,0);advance(s);return s;
 }
 function act(s,playerId,move){
  if(!s||!move||typeof move.skill!=='string')return {ok:false,error:'Choose a valid command.'};
  const p=pBy(s,String(playerId));if(!p||p.buddy)return {ok:false,error:'Only the active hunter can act.'};
  const result=apply(s,p,move);if(result.ok&&!s.outcome&&move.skill!=='pulse')advance(s);
  return result;
 }
 function removePlayer(s,playerId){
  const id=String(playerId),p=pBy(s,id);
  if(!p||s.outcome||p.buddy)return false;
  s.players=s.players.filter(x=>x!==p);
  addLog(s,p.name+' withdraws from the hunt.');
  if(!live(s).some(x=>!x.buddy)){end(s,'lose');return true;}
  if(s.intent.targetId===id)s.intent.targetId=live(s)[0].id;
  if(s.actorId===id){s.actorId=null;advance(s);}
  return true;
 }
 function snapshot(s){
  const {rng,staggerCount,intentCount,sequence,...view}=s;
  return clone({...view,round:Math.floor(s.turn/Math.max(1,s.players.length))+1,
   intent:{...s.intent,eta:Math.max(0,s.intent.at-s.time)},
   players:s.players.map(p=>({...p,eta:Math.max(0,(p.pending?.at??p.next??s.time)-s.time)}))
  });
 }
 return {BOSSES,SKILLS,GEAR_SLOTS,createHunt,act,removePlayer,snapshot,preview};
});
