'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {WebSocket}=require('ws');
const {createGameServer}=require('./server.cjs');

function waitUntil(fn,timeout=3500){
 const until=Date.now()+timeout;
 return new Promise((resolve,reject)=>{
  const poll=()=>{const v=fn();if(v){resolve(v);return;}if(Date.now()>until){reject(new Error('Timed out waiting for expected packet'));return;}setTimeout(poll,10);};
  poll();
 });
}
async function fixture(t,options={}){
 const errors=[];
 const app=createGameServer({...options,onError:e=>errors.push(e)});
 app.server.listen(0,'127.0.0.1');await once(app.server,'listening');
 const host='127.0.0.1:'+app.server.address().port,origin='http://'+host;
 t.after(async()=>{await app.close();assert.deepEqual(errors,[]);});
 async function dock(name,token){
  const ws=new WebSocket('ws://'+host+'/ws',{origin});
  const inbox=[];
  ws.on('message',s=>inbox.push(JSON.parse(s)));
  await once(ws,'open');
  function send(type,fields={}){ws.send(JSON.stringify({type,...fields}));}
  function expect(type,predicate=()=>true,min=0){return waitUntil(()=>inbox.find((x,i)=>i>=min&&x.type===type&&predicate(x)));}
  send('hello',{name,token});
  const welcome=await expect('welcome');
  return {ws,inbox,send,expect,...welcome};
 }
 return {origin,host,dock};
}
test('same-origin transport, input validation, party cap and authoritative hunt',async t=>{
 const {origin,host,dock}=await fixture(t);
 assert.deepEqual(await (await fetch(origin+'/healthz')).json(),{ok:true});
 assert.equal((await fetch(origin+'/server.cjs')).status,404);
 assert.equal((await fetch(origin+'/hunt-engine.js',{method:'HEAD'})).status,200);
 await new Promise((res,rej)=>{
  const foreign=new WebSocket('ws://'+host+'/ws',{origin:'https://another.invalid'});
  foreign.on('unexpected-response',(_,r)=>{assert.equal(r.statusCode,403);r.resume();foreign.terminate();res();});
  foreign.on('open',()=>{foreign.terminate();rej(Error('Foreign origin accepted'));});
  foreign.on('error',()=>{});
 });
 const a=await dock('Ash'),b=await dock('Witch'),c=await dock('Scout'),d=await dock('Beetle'),e=await dock('Stranger');
 a.send('move',{x:5,y:.2});await a.expect('error',x=>/coordinates/.test(x.message));
 const at=(await b.expect('town',x=>x.players.some(p=>p.id===a.id))).players.find(x=>x.id===a.id).sprite;
 const moveIndex=b.inbox.length;a.send('move',{x:.15,y:.78});
 await waitUntil(()=>b.inbox.slice(moveIndex).find(x=>x.type==='walk'&&x.at.some(([sprite,px,py])=>sprite===at&&px===150&&py===780)||x.type==='town'&&x.players.some(p=>p.id===a.id&&p.x===.15&&p.y===.78)));
 a.send('gear',{gear:{chest:'moon'}});await a.expect('error',x=>/gear/.test(x.message));
 const look={crown:'briar',chest:'bell',mantle:'bell'};
 a.send('gear',{gear:look});await a.expect('error',x=>/earned piece/.test(x.message));
 a.send('forge',{set:'briar',slot:'crown'});await a.expect('error',x=>/need the listed materials/.test(x.message));
 a.send('post',{boss:'bad'});await a.expect('error',x=>/Unknown hunt/.test(x.message));
 a.send('post',{boss:'briar'});
 const {party}=await a.expect('party',x=>x.party?.boss==='briar');
 assert.match(party.code,/^[\dA-F]{6}$/);
 await b.expect('town',x=>x.parties.some(p=>p.code===party.code&&p.count===1));
 for(const [i,x] of [b,c,d].entries()){
  x.send('join',{code:party.code.toLowerCase()});
  await a.expect('party',r=>r.party?.players.length===i+2);
 }
 assert.equal((await a.expect('party',x=>x.party?.players.length===4)).party.host,a.id);
 e.send('join',{code:party.code});await e.expect('error',x=>/party is full/.test(x.message));
 b.send('start');await b.expect('error',x=>/Only the host/.test(x.message));
 a.send('start');
 let state=(await a.expect('hunt')).state;
 assert.equal((await d.expect('hunt')).state.id,state.id);
 assert.equal(state.players.length,4);
 const self=state.players.find(p=>p.id===a.id);
 assert.deepEqual(self.gear,{});
 // Cosmetic publication cannot make the gear affect authoritative stats.
 assert.equal(self.gems,state.players.find(p=>p.id===b.id).gems);
 assert.equal(self.maxHp,state.players.find(p=>p.id===b.id).maxHp);
 await e.expect('town',x=>!x.parties.some(p=>p.code===party.code)&&!x.players.some(p=>p.id===a.id));
 const guest=state.actorId===a.id?b:a,owner=[a,b,c,d].find(x=>x.id===state.actorId);
 guest.send('act',{skill:'brace',actorId:state.actorId});await guest.expect('error',x=>/not your command/i.test(x.message));
 const n=a.inbox.length;owner.send('act',{skill:'brace'});
 const after=(await a.expect('hunt',x=>x.state.id===state.id&&x.state.turn>state.turn,n)).state;
 assert.ok(after.turn>state.turn);
 a.send('return');await a.expect('error',x=>/after the hunt/.test(x.message));
 assert.ok(!e.inbox.some(p=>p.type==='hunt'));
});
test('reconnect keeps stable identity and private hunt state',async t=>{
 const {dock}=await fixture(t,{graceMs:700,autoBraceMs:400});
 const a=await dock('Ash'),b=await dock('Witch');
 a.send('post',{boss:'bell'});
 const {party}=await a.expect('party',m=>m.party?.boss==='bell');
 b.send('join',{code:party.code});await a.expect('party',x=>x.party?.players.length===2);
 a.send('start');const state=(await a.expect('hunt')).state;
 const endWait=once(a.ws,'close');a.ws.close();await endWait;
 const resumed=await dock('Different name',a.token);
 assert.equal(resumed.id,a.id);
 const view=(await resumed.expect('hunt')).state;
 assert.equal(view.id,state.id);assert.equal(view.turn,state.turn);
 assert.equal(view.players.find(x=>x.id===a.id).name,'Ash');
});
test('disconnected active teammate is auto-braced and never blocks other hunters indefinitely',async t=>{
 const {dock}=await fixture(t,{graceMs:350,autoBraceMs:60});
 const a=await dock('Ash'),b=await dock('Witch');
 a.send('post',{boss:'briar'});
 const {party}=await a.expect('party',m=>m.party?.boss==='briar');
 b.send('join',{code:party.code});await a.expect('party',x=>x.party?.players.length===2);
 a.send('start');const state=(await a.expect('hunt')).state;
 const disconnected=state.actorId===a.id?a:b, remaining=disconnected===a?b:a;
 const endWait=once(disconnected.ws,'close');disconnected.ws.close();await endWait;
 const update=(await remaining.expect('hunt',x=>x.state.turn>state.turn)).state;
 assert.ok(update.turn>state.turn);
 await remaining.expect('party',x=>x.party?.players.length===1);
 const resumed=await dock(disconnected===a?'Ash':'Witch',disconnected.token);
 assert.equal(resumed.id,disconnected.id);
 assert.equal((await resumed.expect('party')).party,null);
});

test('winning hunt produces server-earned drops; result survives reconnect and cannot be replayed',async t=>{
 const {dock}=await fixture(t,{graceMs:3000});
 const a=await dock('Ash'), b=await dock('Witch');
 a.send('post',{boss:'briar'});
 const {party}=await a.expect('party',m=>m.party?.boss==='briar');
 b.send('join',{code:party.code});
 await a.expect('party',x=>x.party?.players.length===2);
 a.send('start');
 let state=(await a.expect('hunt')).state;
 for(let i=0;i<45&&!state.outcome;i++){
  const hunter=state.players.find(p=>p.id===state.actorId);
  const client=hunter.id===a.id?a:b, start=a.inbox.length;
  const eta=state.intent.eta,threat=state.intent.area||state.intent.targetId===hunter.id;
  const gear=state.parts.find(p=>p.id==='plate'&&!p.broken);
  const skill=eta<2&&threat?(state.intent.area?'brace':'step'):hunter.gems>=2&&eta>=4&&gear?'heavy':'quick';
  client.send('act',{skill,part:skill==='heavy'||skill==='quick'?gear?.id:undefined});
  state=(await a.expect('hunt',s=>s.state.id===state.id,start)).state;
 }
 assert.equal(state.outcome,'win');
 const drop=state.players.find(x=>x.id===a.id).rewards;
 const earned=(await a.expect('profile',x=>x.profile.wins.briar===1)).profile;
 assert.equal(earned.bag['briar-hide'],drop.find(x=>x.id==='briar-hide').qty);
 assert.ok(drop.length&&drop.some(x=>x.id==='briar-hide'&&x.qty>=2));
 const close=once(a.ws,'close');a.ws.close();await close;
 const resumed=await dock('Ash',a.token);
 const after=(await resumed.expect('hunt')).state;
 assert.equal(after.id,state.id);
 assert.deepEqual(after.players.find(x=>x.id===resumed.id).rewards,drop);
 assert.deepEqual((await resumed.expect('profile')).profile,earned);
 resumed.send('return');await resumed.expect('party',x=>x.party===null);
 resumed.send('act',{skill:'quick'});await resumed.expect('error',x=>/no active hunt/.test(x.message));
 b.send('return');await b.expect('party',x=>x.party===null);
});
test('online solo, optional AI, repeat salvage, forge, equip and real full-set bonus',async t=>{
 const {dock}=await fixture(t);
 const a=await dock('Forge Hunter');
 for(let run=0;run<4;run++){
  const n=a.inbox.length;a.send('solo',{boss:'briar',buddy:run%2===1});
  let state=(await a.expect('hunt',x=>x.state?.boss==='briar',n)).state;
  assert.equal(state.players.length,run%2+1);
  for(let i=0;i<65&&!state.outcome;i++){
   const actor=state.players.find(p=>p.id===state.actorId), eta=state.intent.eta;
   const q=state.parts.find(x=>!x.broken), part=q?.id||'body', target=state.intent.area||state.intent.targetId===actor.id;
   const skill=eta<2&&target?(state.intent.area?'brace':'step'):actor.gems>=2&&eta>=4&&(q||state.intent.steeled)?'heavy':actor.gems>=3&&eta===3&&q&&!actor.pulseUsed?'pulse':'quick';
   const count=a.inbox.length;a.send('act',{skill,part});
   state=(await a.expect('hunt',x=>x.state.id===state.id,count)).state;
  }
  assert.equal(state.outcome,'win');assert.ok(state.parts.every(x=>x.broken));
  await a.expect('profile',x=>x.profile.wins.briar===run+1);
  a.send('return');await a.expect('party',x=>x.party===null,a.inbox.length-1);
 }
 for(const slot of ['mantle','chest','crown']){
  a.send('forge',{set:'briar',slot});
  await a.expect('profile',x=>x.profile.gear[slot]==='briar');
 }
 const count=a.inbox.length;a.send('solo',{boss:'bell'});
 const state=(await a.expect('hunt',x=>x.state?.boss==='bell',count)).state;
 assert.equal(state.players[0].maxHp,138);assert.equal(state.players[0].bonus,'briar');
});
test('local online forge materials survive an actual server restart using a private hashed-key save',async t=>{
 const fs=require('node:fs');const os=require('node:os');const path=require('node:path');const crypto=require('node:crypto');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'emberwatch-save-test-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const errors=[];let app,host;
 async function start(){app=createGameServer({saveDir:dir,onError:e=>errors.push(e),onStoreError:e=>errors.push(e)});app.server.listen(0,'127.0.0.1');await once(app.server,'listening');host='127.0.0.1:'+app.server.address().port;}
 async function connect(token){
  const inbox=[],ws=new WebSocket('ws://'+host+'/ws',{origin:'http://'+host});
  ws.on('message',b=>inbox.push(JSON.parse(b)));await once(ws,'open');
  const send=(type,fields={})=>ws.send(JSON.stringify({type,...fields}));
  const expect=(type,p=()=>true,n=0)=>waitUntil(()=>inbox.find((x,i)=>i>=n&&x.type===type&&p(x)));
  send('hello',{name:'Lantern Scout',token});return {ws,send,expect,inbox,...await expect('welcome')};
 }
 try{
  await start();const a=await connect();a.send('solo',{boss:'bell',buddy:true});let state=(await a.expect('hunt')).state;
  for(let i=0;i<60&&!state.outcome;i++){
   const actor=state.players.find(x=>x.id===a.id), eta=state.intent.eta, q=state.parts.find(x=>!x.broken), marked=state.intent.area||state.intent.targetId===actor.id;
   const move=eta<2&&marked?(state.intent.area?'brace':'step'):actor.gems>=2&&eta>=4&&(q||state.intent.steeled)?'heavy':actor.gems>=3&&eta===3&&q&&!actor.pulseUsed?'pulse':'quick';
   const n=a.inbox.length;a.send('act',{skill:move,part:q?.id||'body'});state=(await a.expect('hunt',()=>true,n)).state;
  }
  assert.equal(state.outcome,'win');
  const before=(await a.expect('profile',x=>x.profile.wins.bell===1)).profile;
  const key=crypto.createHash('sha256').update(a.token).digest('hex')+'.json';
  assert.deepEqual(fs.readdirSync(dir),[key]);
  assert.ok(!fs.readFileSync(path.join(dir,key),'utf8').includes(a.token));
  const res=await fetch('http://'+host+'/'+key);assert.equal(res.status,404);
  await app.close();await start();
  const a2=await connect(a.token);assert.equal(a2.id,a.id);
  assert.deepEqual((await a2.expect('profile')).profile,before);
  assert.equal((await a2.expect('party')).party,null);
  assert.deepEqual(errors,[]);
 }finally{if(app?.server.listening)await app.close();}
});
