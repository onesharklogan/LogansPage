/* Emberwatch Hunts: deterministic, fixed-step real-time pit rules. */
(function(root,build){
 const E=typeof module==='object'&&module.exports?require('./hunt-engine.js'):root.HuntEngine;
 const api=build(E);
 if(typeof module==='object'&&module.exports)module.exports=api;else root.PitEngine=api;
})(globalThis,function(E){
 'use strict';
 const BOUNDS={left:.07,right:.94,back:.65,front:.92};
 const SPEED=.34,DASH_TIME=.34,DASH_SPEED=.94,INV=.40,DASH_CD=.76,SLASH=.12,SWING_CD=.39,DT=.02;
 const crow={id:'crow',name:'Crowned Crow',map:'Crow Chapel',hp:141,common:'crow-plume',rare:'crow-heart',rareName:'Crow Heart',
  parts:[{id:'crown',name:'Gold Crown',hp:44,material:'crow-crown',effect:'Weakens the king’s screech'},
   {id:'talon',name:'Yellow Talon',hp:38,material:'crow-talon',effect:'Weakens diving strikes'}]};
 const BOSSES=Object.freeze({...E?.BOSSES,crow});
 const KEYS=new Set(Object.keys(BOSSES)),GEAR=['mantle','chest','crown'],AX=.72;
 const mix=(a,b,t)=>a+(b-a)*t;
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 const finite=(x,alt)=>Number.isFinite(x)?x:alt;
 const xSafe=x=>clamp(x,BOUNDS.left,BOUNDS.right);
 const ySafe=y=>clamp(y,BOUNDS.back,BOUNDS.front);
 const norm=(x,y,fx=1,fy=0)=>{const n=Math.hypot(x,y);return n>.001?[x/n,y/n]:[fx,fy];};
 const gap=(a,b)=>Math.hypot(a.x-b.x,(a.y-b.y)/AX);
 const copy=o=>JSON.parse(JSON.stringify(o));
 const ended=p=>p.hp<=0;
 const alive=s=>s.players.filter(p=>p.hp>0);
 const intact=(s,id)=>s.parts.some(p=>p.id===id&&!p.broken);
 const seedOf=v=>{
  if(Number.isFinite(v))return (Math.trunc(v)>>>0)||912527;
  let n=2166136261;for(const c of String(v??''))n=Math.imul(n^c.codePointAt(0),16777619);
  return (n>>>0)||912527;
 };
 function roll(s){
  let n=s.rng>>>0;n^=n<<13;n^=n>>>17;n^=n<<5;s.rng=n>>>0;
  return s.rng/4294967296;
 }
 function emit(s,pose,extra={}){s.cue={seq:++s.seq,at:s.time,pose,...extra};}
 function tell(s,text){s.log.push(text);if(s.log.length>12)s.log.shift();}
 function moveToward(p,x,y,dist){
  const dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy/AX);
  if(d<=dist){p.x=xSafe(x);p.y=ySafe(y);return d;}
  p.x=xSafe(p.x+dx*dist/d);p.y=ySafe(p.y+dy*dist/d);return dist;
 }
 function hunter(v,i){
  const g=v?.gear,gear=Object.fromEntries(GEAR.filter(k=>g&&(g[k]==='briar'||g[k]==='bell'||g[k]==='crow')).map(k=>[k,g[k]]));
  const set=GEAR.every(k=>gear[k]&&gear[k]===gear.crown)?gear.crown:null;
  const x=xSafe(finite(v?.x,.20+i*.043)),y=ySafe(finite(v?.y,.74+i*.036));
  const maxHp=(v?.buddy?82:118)+GEAR.filter(k=>gear[k]==='briar').length*4+(set==='briar'?12:0);
  const sprite=['ash','witch','reed','moon','ashwarden','cinder','duelist','oracle',0,1,2,3].includes(v?.sprite)?v.sprite:(v?.buddy?'reed':'ash');
  return {id:String(v.id),name:String(v.name||'Hunter').slice(0,24),buddy:v.buddy===true,gear,set,sprite,x,y,hp:maxHp,maxHp,tx:x,ty:y,dir:1,faceX:1,faceY:0,
   dash:null,dashWait:0,inv:0,swing:null,swingWait:0,hit:0,thinking:0,pose:'idle',rewards:[],stats:{strikes:0,damage:0,evades:0,breaks:0}};
 }
 function quarryFor(d,humanCount,buddy){
  const hp=Math.round(d.hp*(1+(humanCount-1)*.56+(buddy?.16:0)));
  return {id:d.id,name:d.name,x:.72,y:.79,hp,maxHp:hp,dir:-1,pose:'idle',progress:0,cast:null,rest:1.05,hit:0,ordinal:0,stagger:0};
 }
 function create({boss='crow',players,buddy=false,seed=912527,id}={}){
  if(!KEYS.has(boss))throw Error('Unknown pit quarry.');
  if(!Array.isArray(players)||players.length<1||players.length>4||players.some(x=>x?.id===undefined||x?.id===null))throw Error('A pit needs one to four hunters.');
  const h=players.map(hunter);
  if(new Set(h.map(x=>x.id)).size!==h.length||h.every(x=>x.buddy))throw Error('Distinct human hunter IDs are required.');
  if(buddy&&!h.some(x=>x.buddy)&&h.length<4){let i=1;while(h.some(x=>x.id==='pit-buddy-'+i))i++;h.push(hunter({id:'pit-buddy-'+i,name:'Rook',buddy:true,sprite:'reed'},h.length));}
  const d=BOSSES[boss],humanCount=h.filter(x=>!x.buddy).length,ally=h.some(x=>x.buddy),rng=seedOf(seed);
  const parts=d.parts.map((p,i)=>{
   const hp=Math.round(p.hp*(1+(humanCount-1)*.32+(ally?.10:0)));
   return {...p,hp,maxHp:hp,broken:false,fx:0,xOff:i===0?-.025:.045,yOff:i===0?-.035:.025};
  });
  const flock=boss==='crow'?[.49,.65,.77,.86].map((x,i)=>{
   const hp=Math.round(24+(humanCount-1)*5);
   return {id:'raven-'+(i+1),name:'Cave Crow',kind:'crow',x,y:[.68,.85,.72,.88][i],hp,maxHp:hp,pose:'idle',progress:0,dir:-1,cast:null,rest:.18+i*.30,hit:0,skew:i/4};
  }):[];
  return {id:typeof id==='string'&&id?id:'pit-'+boss+'-'+rng.toString(36),boss,phase:flock.length?'flock':'boss',outcome:null,time:0,acc:0,seq:0,rng,parts,players:h,
   quarry:flock.length?null:quarryFor(d,humanCount,ally),enemies:flock,gate:null,cue:{seq:0,pose:'idle',at:0},log:[flock.length?'Four Cave Crows defend the chapel.':d.name+' squares up.']};
 }
 function focus(who,s,part,target){
  if(s.phase==='flock'){
   if(target!==undefined&&target!==null)return s.enemies.find(e=>e.id===target&&e.hp>0)??null;
   const pick=s.enemies.filter(e=>e.hp>0).sort((a,b)=>gap(who,a)-gap(who,b))[0];
   return pick??null;
  }
  const q=s.quarry;
  if(!q||q.hp<=0)return null;
  if(part&&part!=='body'){
   const weak=s.parts.find(x=>x.id===part&&!x.broken);
   if(weak)return {...q,x:xSafe(q.x+weak.xOff*q.dir),y:ySafe(q.y+weak.yOff)};
  }
  return q;
 }
 function command(s,id,cmd){
  if(!s||s.outcome||!cmd||typeof cmd!=='object')return false;
  const p=s.players.find(x=>x.id===String(id));
  if(!p||p.buddy||ended(p))return false;
  return apply(s,p,cmd);
 }
 function apply(s,p,cmd){
  switch(cmd.type){
   case 'move': {
    if(!Number.isFinite(cmd.x)||!Number.isFinite(cmd.y))return false;
    p.tx=xSafe(cmd.x);p.ty=ySafe(cmd.y);
    const [dx,dy]=norm(p.tx-p.x,(p.ty-p.y)/AX,p.faceX,p.faceY);
    if(!p.dash&&!p.swing){p.faceX=dx;p.faceY=dy;if(Math.abs(dx)>.04)p.dir=Math.sign(dx);}
    return true;
   }
   case 'swing': {
    if(p.dash||p.swingWait>1e-5||s.phase==='arrival')return false;
    const part=cmd.part??'body';
    if(typeof part!=='string'||(part!=='body'&&!s.parts.some(x=>x.id===part&&!x.broken)))return false;
    if(cmd.target!=null&&(typeof cmd.target!=='string'||!s.enemies.some(e=>e.id===cmd.target&&e.hp>0)))return false;
    const a=focus(p,s,part,cmd.target);
    if(a){
     [p.faceX,p.faceY]=norm(a.x-p.x,(a.y-p.y)/AX,p.faceX,p.faceY);
     if(Math.abs(p.faceX)>.04)p.dir=Math.sign(p.faceX);
    }
    p.swing={left:SLASH,part,target:s.phase==='flock'?a?.id:null};
    p.swingWait=SWING_CD-(p.set==='bell'?.035:0);
    emit(s,'swing',{hunter:p.id,part,target:p.swing.target});return true;
   }
   case 'dash':{
    if(p.dash||p.dashWait>1e-5)return false;
    if((cmd.dx!==undefined&&!Number.isFinite(cmd.dx))||(cmd.dy!==undefined&&!Number.isFinite(cmd.dy)))return false;
    const [dx,dy]=norm(clamp(cmd.dx??0,-1,1),clamp(cmd.dy??0,-1,1),p.faceX,p.faceY);
    if(Math.abs(dx)>.04)p.dir=Math.sign(dx);p.faceX=dx;p.faceY=dy;
    p.dash={dx,dy,left:DASH_TIME};p.dashWait=DASH_CD-(p.set==='crow'?.14:0);p.inv=INV;p.swing=null;p.tx=p.x;p.ty=p.y;
    emit(s,'dash',{hunter:p.id});return true;
   }
   default:return false;
  }
 }
 function swingHit(s,p){
  const a=p.swing;p.swing=null;
  if(!a)return;
  const range=.148+(p.set==='crow'?.012:0);
  const target=focus(p,s,a.part,a.target);
  if(!target||gap(p,target)>range)return;
  const dmg=(p.buddy?15:24)+GEAR.filter(k=>p.gear[k]==='bell').length+(p.set==='bell'?3:0);
  p.stats.strikes++;
  if(s.phase==='flock'){
   target.hp=Math.max(0,target.hp-dmg);target.hit=.21;p.stats.damage+=dmg;
   if(!target.hp){target.cast=null;target.pose='fallen';emit(s,'foe-fall',{target:target.id,hunter:p.id});}
   else emit(s,'hit',{hunter:p.id,target:target.id,damage:dmg});
   return;
  }
  const q=s.quarry,w=s.parts.find(x=>x.id===a.part&&!x.broken);
  let damage=dmg;
  if(w){
   w.hp=Math.max(0,w.hp-dmg);w.fx=.26;damage=Math.round(dmg*.75);
   if(!w.hp){
    w.broken=true;p.stats.breaks++;q.stagger=.44;q.cast=null;q.rest=.88;
    tell(s,w.name+' broke.');emit(s,'break',{hunter:p.id,part:w.id});
   }else emit(s,'hit',{hunter:p.id,part:w.id,damage});
  }else{
   if(s.boss==='briar'&&intact(s,'plate'))damage=Math.round(dmg*.61);
   emit(s,'hit',{hunter:p.id,part:'body',damage});
  }
  q.hp=Math.max(0,q.hp-damage);q.hit=.24;p.stats.damage+=damage;
  if(!q.hp)finish(s,'win');
 }
 function makeAttack(s,enemy,target,kind){
  const en=enemy.ordinal??0,xy={x:target.x,y:target.y};
  let plan;
  if(kind==='flock')plan={name:'Snap Peck',shape:'circle',x:xy.x,y:xy.y,rx:.064,ry:.053,duration:.59,damage:8};
  else if(s.boss==='crow'){
   const c=intact(s,'crown'),tal=intact(s,'talon');
   plan=en%3===0?{name:'Gilded Screech',shape:'circle',x:xy.x,y:xy.y,rx:c?.15:.115,ry:c?.112:.087,duration:1.10,damage:c?25:16}:
    en%3===1?{name:'Talon Dive',shape:'line',x:xy.x,y:xy.y,rx:.073,ry:.063,duration:.96,damage:tal?26:17,travel:true}:
     {name:'Wing Thrash',shape:'circle',x:enemy.x,y:enemy.y,rx:.145,ry:.109,duration:1.04,damage:23};
  }else if(s.boss==='briar'){
   const c=intact(s,'crown');
   plan=en%3===0?{name:'Thorn Rush',shape:'line',x:xy.x,y:xy.y,rx:.072,ry:.065,duration:1.05,damage:c?24:15,travel:true}:
    en%3===1?{name:'Root Rake',shape:'circle',x:xy.x,y:xy.y,rx:.111,ry:.085,duration:.96,damage:21}:
     {name:'Bramble Ring',shape:'circle',x:enemy.x,y:enemy.y,rx:.154,ry:.112,duration:1.10,damage:23};
  }else{
   const c=intact(s,'crest'),w=intact(s,'wing');
   plan=en%3===0?{name:'Funeral Toll',shape:'circle',x:xy.x,y:xy.y,rx:c?.16:.11,ry:c?.116:.09,duration:1.15,damage:c?28:17}:
    en%3===1&&w?{name:'Wing Sweep',shape:'circle',x:enemy.x,y:enemy.y,rx:.178,ry:.133,duration:1.08,damage:25}:
     {name:'Kiln Bite',shape:'line',x:xy.x,y:xy.y,rx:.070,ry:.058,duration:.91,damage:21,travel:true};
  }
  enemy.ordinal=en+1;
  // Line hazards extend slightly past the selected location, making perpendicular dashes useful.
  let tx=plan.x,ty=plan.y;
  if(plan.shape==='line'){const [dx,dy]=norm(tx-enemy.x,(ty-enemy.y)/AX);tx=xSafe(tx+dx*.053);ty=ySafe(ty+dy*.053*AX);}
  enemy.cast={...plan,ox:enemy.x,oy:enemy.y,tx,ty,targetId:target.id,remaining:plan.duration,progress:0};
  if(kind!=='flock'){tell(s,enemy.name+' readies '+plan.name+'.');emit(s,'telegraph',{name:plan.name});}
 }
 function inHazard(pos,c){
  if(c.shape==='circle')return ((pos.x-c.x)/c.rx)**2+((pos.y-c.y)/c.ry)**2<=1+1e-8;
  const dx=(c.tx-c.ox)/c.rx,dy=(c.ty-c.oy)/c.ry,px=(pos.x-c.ox)/c.rx,py=(pos.y-c.oy)/c.ry;
  const n=dx*dx+dy*dy,k=n?clamp((px*dx+py*dy)/n,0,1):0;
  return (px-dx*k)**2+(py-dy*k)**2<=1+1e-8;
 }
 function hitHazards(s,e,flock){
  const c=e.cast;e.cast=null;e.rest=flock?1.74:1.05;e.pose='strike';e.progress=1;e.impact=.24;
  if(c.travel){e.x=xSafe(c.tx);e.y=ySafe(c.ty);}
  for(const p of alive(s)){
   if(!inHazard(p,c))continue;
   if(p.inv>0){p.stats.evades++;emit(s,'evade',{hunter:p.id,target:e.id});continue;}
   const damage=Math.max(1,c.damage-(p.set==='briar'?4:0));
   p.hp=Math.max(0,p.hp-damage);p.hit=.25;
   emit(s,'hurt',{hunter:p.id,target:e.id,damage});
   if(!p.hp){p.pose='fallen';p.swing=null;p.dash=null;}
  }
  if(!alive(s).some(p=>!p.buddy))finish(s,'lose');
 }
 function enemyTick(s,e,dt,flock){
  if(e.hp<=0){e.pose='fallen';return;}
  e.hit=Math.max(0,e.hit-dt);e.stagger=Math.max(0,(e.stagger??0)-dt);e.impact=Math.max(0,(e.impact??0)-dt);
  if(e.stagger>0){e.pose='stagger';e.progress=1-e.stagger/.44;return;}
  if(e.cast){
   e.cast.remaining=Math.max(0,e.cast.remaining-dt);
   e.cast.progress=1-e.cast.remaining/e.cast.duration;e.pose='windup';e.progress=e.cast.progress;
   if(e.cast.remaining<1e-6)hitHazards(s,e,flock);
   return;
  }
  e.rest=Math.max(0,e.rest-dt);
  if(e.impact>0){e.pose='strike';e.progress=1-e.impact/.24;return;}
  const target=alive(s).sort((a,b)=>gap(a,e)-gap(b,e))[0];
  if(!target)return;
  const d=gap(e,target),space=flock?.081:.122;
  if(Math.abs(target.x-e.x)>.025)e.dir=Math.sign(target.x-e.x);
  if(e.rest<=1e-6&&d<(flock?.125:.30)){makeAttack(s,e,target,flock?'flock':'quarry');e.pose='windup';e.progress=0;}
  else if(d>space){
   moveToward(e,target.x,target.y,Math.min(d-space,(flock?.133:.108)*dt));e.pose='walk';e.progress=(s.time*2.2+(e.skew||0))%1;
  }else {e.pose='idle';e.progress=0;}
 }
 function buddyThink(s,p,dt){
  p.thinking-=dt;
  if(p.thinking>0||p.dash)return;
  p.thinking=.10;
  const target=focus(p,s,'body');
  if(!target)return;
  const casts=[s.quarry,...s.enemies].filter(e=>e?.hp>0&&e.cast).map(e=>e.cast);
  const risk=casts.find(c=>c.remaining<=.25&&inHazard(p,c));
  if(risk&&p.dashWait<=1e-5){
   const [dx,dy]=norm(p.x-risk.x,(p.y-risk.y)/AX,0,p.y>.78?-1:1);
   if(apply(s,p,{type:'dash',dx,dy}))return;
  }
  const part=s.phase==='boss'?(s.parts.find(x=>!x.broken)?.id??'body'):'body';
  if(gap(p,target)<.133&&p.swingWait<=1e-5){
   apply(s,p,{type:'swing',part,target:s.phase==='flock'?target.id:undefined});return;
  }
  const [dx,dy]=norm(p.x-target.x,(p.y-target.y)/AX,-1,0);
  apply(s,p,{type:'move',x:target.x+dx*.085,y:target.y+dy*.068});
 }
 function finish(s,outcome){
  if(s.outcome)return;s.outcome=outcome;
  if(s.quarry){s.quarry.cast=null;if(outcome==='win')s.quarry.pose='fallen';}
  for(const e of s.enemies)e.cast=null;
  if(outcome==='win'){
   const d=BOSSES[s.boss],broken=s.parts.filter(p=>p.broken);
   for(const p of s.players)if(!p.buddy){
    const loot=[{id:d.common,qty:2+(roll(s)<.35?1:0)}];
    for(const q of s.parts)if(q.broken||roll(s)<.14)loot.push({id:q.material,qty:1});
    if(roll(s)<.08+.07*broken.length)loot.push({id:d.rare,qty:1});
    p.rewards=loot;
   }
   tell(s,BOSSES[s.boss].name+' fell. Salvage is ready.');emit(s,'fallen');
  }else {tell(s,'The last hunter fell.');emit(s,'defeat');}
 }
 function tick(s,dt){
  s.time+=dt;
  for(const p of s.players){
   if(ended(p))continue;
   p.hit=Math.max(0,p.hit-dt);p.inv=Math.max(0,p.inv-dt);p.swingWait=Math.max(0,p.swingWait-dt);p.dashWait=Math.max(0,p.dashWait-dt);
   if(p.buddy)buddyThink(s,p,dt);
   if(p.dash){
    const d=p.dash,used=Math.min(dt,d.left);
    p.x=xSafe(p.x+d.dx*DASH_SPEED*used);p.y=ySafe(p.y+d.dy*DASH_SPEED*AX*used);
    d.left-=used;p.pose='dash';
    if(d.left<1e-6){p.dash=null;p.tx=p.x;p.ty=p.y;}
   }else if(p.swing){
    p.pose='swing';p.swing.left-=dt;
    if(p.swing.left<1e-6)swingHit(s,p);
   }else if(gap(p,{x:p.tx,y:p.ty})>.001){
    moveToward(p,p.tx,p.ty,SPEED*dt);p.pose='walk';
   }else p.pose=p.hit>0?'hurt':p.swingWait>SWING_CD*.23?'swing':'idle';
   if(s.outcome)return;
  }
  for(const p of s.parts)p.fx=Math.max(0,p.fx-dt);
  if(s.phase==='flock'){
   for(const e of s.enemies){enemyTick(s,e,dt,true);if(s.outcome)return;}
   if(!s.enemies.some(e=>e.hp>0)){s.phase='arrival';s.gate=.88;tell(s,'The flock scatters. The Crowned Crow descends.');emit(s,'arrival');}
  }else if(s.phase==='arrival'){
   s.gate-=dt;
   if(s.gate<=0){
    s.gate=null;s.phase='boss';s.quarry=quarryFor(BOSSES[s.boss],s.players.filter(p=>!p.buddy).length,s.players.some(p=>p.buddy));
    emit(s,'quarry-arrives');
   }
  }else enemyTick(s,s.quarry,dt,false);
 }
 function step(s,dtSec){
  if(!s||s.outcome||!Number.isFinite(dtSec)||dtSec<=0)return s;
  s.acc+=Math.min(dtSec,.25);
  while(s.acc+1e-8>=DT&&!s.outcome){s.acc=Math.max(0,s.acc-DT);tick(s,DT);}
  return s;
 }
 function removePlayer(s,id){
  if(!s||s.outcome)return false;
  const i=s.players.findIndex(p=>p.id===String(id)&&!p.buddy);
  if(i<0)return false;
  const [p]=s.players.splice(i,1);
  tell(s,p.name+' left the pit.');
  if(!alive(s).some(w=>!w.buddy))finish(s,'lose');
  return true;
 }
 function creature(e){
  if(!e)return null;
  return {id:e.id,name:e.name,kind:e.kind,x:e.x,y:e.y,hp:e.hp,maxHp:e.maxHp,dir:e.dir,pose:e.pose,progress:e.progress,hit:e.hit,cast:e.cast};
 }
 function snapshot(s){
  return copy({id:s.id,boss:s.boss,phase:s.phase,outcome:s.outcome,time:s.time,log:s.log,cue:s.cue,quarry:creature(s.quarry),enemies:s.enemies.map(creature),parts:s.parts,
   players:s.players.map(p=>({id:p.id,name:p.name,gear:p.gear,sprite:p.sprite,buddy:p.buddy,x:p.x,y:p.y,hp:p.hp,maxHp:p.maxHp,dir:p.dir,
    pose:p.pose,inv:p.inv,dashWait:p.dashWait,swingWait:p.swingWait,hit:p.hit,rewards:p.rewards,stats:p.stats}))});
 }
 return {BOSSES,BOUNDS,create,command,step,snapshot,removePlayer};
});
