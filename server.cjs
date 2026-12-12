'use strict';
const { createServer } = require('node:http');
const path = require('node:path');
const fs = require('node:fs/promises');
const disk = require('node:fs');
const crypto = require('node:crypto');
const { WebSocketServer, WebSocket } = require('ws');

const ROOM_CAP = 4;
const BOSSES = new Set(['briar', 'bell']);
const PIT_BOSSES = new Set(['briar','bell','crow']);
const profiles=require('./public/profile.js');
const TYPES = new Map(Object.entries({
 '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.cjs':'text/javascript; charset=utf-8',
 '.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.webp':'image/webp',
 '.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff',
 '.ico':'image/x-icon','.mp3':'audio/mpeg','.ogg':'audio/ogg','.wav':'audio/wav','.txt':'text/plain; charset=utf-8',
}));
const word=/^[a-z][a-z0-9_-]{0,31}$/i;
const idValid=/^[a-f0-9]{48}$/;
function normalizeName(value){
 if(typeof value!=='string')return '';
 const name=value.normalize('NFC').trim().replace(/\s+/gu,' ');
 return name.length>=1&&name.length<=24&&/^[\p{L}\p{M}\p{N} _.'’\-]+$/u.test(name)?name:'';
}
function send(ws,message){
 if(!ws||ws.readyState!==WebSocket.OPEN)return;
 if(ws.bufferedAmount>64*1024){ws.close(1013,'Slow connection');return;}
 ws.send(JSON.stringify(message));
}
function verifyOrigin(req, explicit){
 const value=req.headers.origin;
 if(typeof value!=='string'||value==='null')return false;
 let origin;
 try{origin=new URL(value);}catch{return false;}
 if(origin.origin!==value||!['https:','http:'].includes(origin.protocol))return false;
 if(explicit)return explicit.has(origin.origin);
 const host=req.headers.host;
 if(typeof host!=='string'||origin.host.toLowerCase()!==host.toLowerCase())return false;
 const isLoopback=/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host);
 return isLoopback||origin.protocol==='https:';
}
function error(ws,message){send(ws,{type:'error',message});}
function leaveReason(session){return session.party?.hunt&&!session.party.hunt.outcome?'Return to town after the hunt ends.':null;}
function createGameServer(options={}){
 const engine=options.engine??require('./public/hunt-engine.js');
 const PitEngine=options.pitEngine??require('./public/pit-engine.js');
 const publicRoot=path.resolve(options.publicDir??path.join(__dirname,'public'));
 const originConfig=options.origin??process.env.EMBERWATCH_ORIGIN;
 const explicitOrigins=originConfig?new Set(String(originConfig).split(',').map(s=>new URL(s.trim()).origin)):null;
 const graceMs=options.graceMs??60_000, autoBraceMs=options.autoBraceMs??8000;
 const maxSessions=options.maxSessions??128, maxParties=options.maxParties??48;
 const sessions=new Map(),parties=new Map();
 let storeDir=options.saveDir?path.resolve(options.saveDir):null;
 if(storeDir){
  if(storeDir===publicRoot||storeDir.startsWith(publicRoot+path.sep))throw new Error('Profile directory must be outside public assets.');
  disk.mkdirSync(storeDir,{recursive:true,mode:0o700});
  storeDir=disk.realpathSync(storeDir);
  const realPublic=disk.realpathSync(publicRoot);
  if(storeDir===realPublic||storeDir.startsWith(realPublic+path.sep))throw new Error('Profile directory must be outside public assets.');
 }
 const profilePath=token=>path.join(storeDir,crypto.createHash('sha256').update(token).digest('hex')+'.json');
 function storeProfile(s){
  if(!storeDir)return;
  const file=profilePath(s.token),tmp=file+'.'+crypto.randomBytes(6).toString('hex')+'.tmp';
  try{
   disk.writeFileSync(tmp,JSON.stringify({v:1,id:s.id,name:s.name,profile:profiles.clean(s.profile)}),{flag:'wx',mode:0o600});
   disk.renameSync(tmp,file);
  }catch(e){try{disk.unlinkSync(tmp);}catch{};options.onStoreError?.(e);if(s.ws)error(s.ws,'Progress is in memory, but the server could not write its save file.');}
 }
 function loadProfile(token){
  if(!storeDir)return null;
  try{
   const file=profilePath(token),st=disk.lstatSync(file);if(!st.isFile()||st.size>64*1024)return null;
   const x=JSON.parse(disk.readFileSync(file,'utf8'));
   if(x?.v!==1||typeof x.id!=='string'||!/^[0-9a-f-]{36}$/.test(x.id)||!normalizeName(x.name))return null;
   const profile=profiles.clean(x.profile);
   return {id:x.id,token,name:x.name,x:.44,y:.78,gear:profile.gear,profile,party:null,ws:null,expiry:null,offlineSince:null};
  }catch(e){if(e.code!=='ENOENT')options.onStoreError?.(e);return null;}
 }
 let townDirty=true, nextSprite=0;const walkDirty=new Map();
 const server=createServer(async (req,res)=>{
  let pathname;
  try{pathname=decodeURIComponent(new URL(req.url,'http://local.invalid').pathname);}catch{res.writeHead(400).end();return;}
  const base={'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'};
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405,{...base,Allow:'GET, HEAD'}).end();return;}
  if(pathname==='/healthz'){
   const bytes='{"ok":true}';res.writeHead(200,{...base,'Content-Type':'application/json','Cache-Control':'no-store','Content-Length':Buffer.byteLength(bytes)});
   res.end(req.method==='HEAD'?undefined:bytes);return;
  }
  if(pathname==='/')pathname='/index.html';
  if(!pathname.startsWith('/')||pathname.includes('\\')||pathname.includes('\0')||pathname.split('/').some(s=>s.startsWith('.'))){res.writeHead(404,base).end();return;}
  const type=TYPES.get(path.extname(pathname).toLowerCase());
  if(!type){res.writeHead(404,base).end();return;}
  const filename=path.resolve(publicRoot,'.'+pathname);
  if(!filename.startsWith(publicRoot+path.sep)){res.writeHead(404,base).end();return;}
  try{
   const resolved=await fs.realpath(filename);
   if(!resolved.startsWith(publicRoot+path.sep)){res.writeHead(404,base).end();return;}
   const stat=await fs.stat(resolved);
   if(!stat.isFile()){res.writeHead(404,base).end();return;}
   const headers={...base,'Content-Type':type,'Content-Length':stat.size,
    'Cache-Control':/\.(?:html|js|css)$/i.test(pathname)?'no-cache':'public, max-age=300'};
   if(req.method==='HEAD'){res.writeHead(200,headers).end();return;}
   const buffer=await fs.readFile(resolved);
   res.writeHead(200,{...headers,'Content-Length':buffer.length});res.end(buffer);
  }catch{res.writeHead(404,base).end();}
 });
 const wss=new WebSocketServer({noServer:true,maxPayload:2048,perMessageDeflate:{threshold:1024,serverNoContextTakeover:true,clientNoContextTakeover:true,zlibDeflateOptions:{level:3},concurrencyLimit:6}});
 server.on('upgrade',(req,socket,head)=>{
  if(req.url!=='/ws'||!verifyOrigin(req,explicitOrigins)||wss.clients.size>=maxSessions+12){
   socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');return;
  }
  wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req));
 });
 function publicParty(p){return {code:p.code,boss:p.boss,host:p.host,players:[...p.members.values()].map(s=>({id:s.id,name:s.name}))};}
 function emitParty(p){const data={type:'party',party:publicParty(p)};for(const s of p.members.values())send(s.ws,data);}
 const inTown=s=>!s.party?.hunt&&!s.party?.pit;
 function pitRoster(p){
  return [...p.members.values()].map(({id,name,gear,sprite},i)=>({id,name,gear,sprite,x:.20+i*.06,y:.79}));
 }
 function emitPit(p){
  if(!p.pit)return;
  const view=PitEngine.snapshot(p.pit.state);
  const packet={type:'pit',pit:{...view,code:p.code,boss:p.boss,host:p.host,buddy:p.pit.buddy,
   players:view.players.map(h=>({...h,sprite:p.members.get(h.id)?.sprite??0,rewards:p.pit.receipts.get(h.id)??h.rewards}))}};
  for(const s of p.members.values())send(s.ws,packet);
 }
 function enterPit(p,{buddy=false,focusPart=null}={}){
  const useBuddy=buddy===true&&p.members.size===1;
  const state=PitEngine.create({boss:p.boss,players:pitRoster(p),buddy:useBuddy,
   focusPart,seed:crypto.randomInt(2147483647),id:'pit-'+crypto.randomUUID()});
  p.pit={state,buddy:useBuddy,focusPart,receipts:new Map(),stamp:performance.now(),nextSend:0,terminalSent:false};
  for(const s of p.members.values())walkDirty.delete(s.sprite);
  emitPit(p);townDirty=true;
 }
 function rewardPit(p){
  if(p.paid||p.pit.state.outcome!=='win')return;
  p.paid=true;
  const view=PitEngine.snapshot(p.pit.state);
  for(const h of view.players){
   const s=p.members.get(h.id);if(!s)continue;
   const earned=profiles.claim(s.profile,view,h.id);
   p.pit.receipts.set(h.id,earned);
   storeProfile(s);emitProfile(s);
  }
 }
 function advancePits(){
  const now=performance.now();
  for(const p of parties.values()){
   const pit=p.pit;
   if(!pit||pit.terminalSent)continue;
   const dt=Math.max(0,Math.min(.15,(now-pit.stamp)/1000));pit.stamp=now;
   if(![...p.members.values()].some(s=>s.ws))continue;
   try{
    if(!pit.state.outcome)PitEngine.step(pit.state,dt);
    if(pit.state.outcome||now>=pit.nextSend){
     pit.nextSend=now+78;pit.terminalSent=!!pit.state.outcome;
     rewardPit(p);emitPit(p);
    }
   }catch(e){options.onError?.(e);}
  }
 }
 function startHunt(p,{buddy=false,focusPart=null}={}){
  const actors=[...p.members.values()].map(s=>({id:s.id,name:s.name,gear:s.profile.gear}));
  if(buddy&&actors.length===1)actors.push({id:'moth',name:'Moth, AI Buddy',gear:{},buddy:true});
  const hunt=engine.createHunt({boss:p.boss,seed:crypto.randomInt(2147483647),players:actors,focusPart});
  hunt.id='hunt-'+crypto.randomUUID();
  if(p.pit){
   p.pit=null;
   for(const s of p.members.values())send(s.ws,{type:'pit',pit:null});
  }
  p.hunt=hunt;emitHunt(p);townDirty=true;
 }
 function nowTown(){
  return {type:'town',players:[...sessions.values()].filter(s=>s.ws&&inTown(s)).map(({id,name,x,y,gear,sprite})=>({id,name,x,y,gear,sprite})),
   parties:[...parties.values()].filter(p=>!p.hunt&&!p.pit&&p.members.get(p.host)?.ws).map(p=>({code:p.code,boss:p.boss,host:p.host,count:p.members.size}))};
 }
 function flushTown(){
  if(!townDirty&&!walkDirty.size)return;
  const data=townDirty?nowTown():{type:'walk',at:[...walkDirty.values()]};
  townDirty=false;walkDirty.clear();
  for(const s of sessions.values())if(inTown(s))send(s.ws,data);
 }
 function offlineTurn(p){
  clearTimeout(p.ghost);p.ghost=null;
  const actor=p.hunt?.actorId, offline=p.members.get(actor);
  if(!actor||p.hunt.outcome||!offline||offline.ws||![...p.members.values()].some(m=>m.ws))return;
  p.ghost=setTimeout(()=>{
   p.ghost=null;
   if(p.hunt.outcome||p.hunt.actorId!==actor||offline.ws||![...p.members.values()].some(m=>m.ws))return;
   try{
    const accepted=engine.act(p.hunt,actor,{skill:'brace',part:null});
    if(accepted?.ok){reward(p);emitHunt(p);}
   }catch(e){options.onError?.(e);}
  },autoBraceMs);
  p.ghost.unref();
 }
 function emitHunt(p){
  const state=engine.snapshot(p.hunt);
  const packet={type:'hunt',state};for(const member of p.members.values())send(member.ws,packet);
  offlineTurn(p);
 }
 function emitProfile(s){send(s.ws,{type:'profile',profile:profiles.clean(s.profile)});}
 function reward(p){
  if(p.paid||p.hunt.outcome!=='win')return;
  p.paid=true;
  for(const hunter of p.hunt.players??[]){
   const s=p.members.get(hunter.id);
   if(!s||!Array.isArray(hunter.rewards))continue;
   hunter.rewards=profiles.claim(s.profile,p.hunt,hunter.id);
   storeProfile(s);emitProfile(s);
  }
 }
 function detach(s,emit=true){
  const p=s.party;
  if(!p)return;
  if(p.pit?.state.outcome==='win')rewardPit(p);
  s.party=null;p.members.delete(s.id);
  if(p.pit||p.hunt){s.x=.44;s.y=.78;}
  if(p.pit&&!p.pit.state.outcome&&typeof PitEngine.removePlayer==='function')PitEngine.removePlayer(p.pit.state,s.id);
  if(emit){
   send(s.ws,{type:'party',party:null});
   if(p.pit)send(s.ws,{type:'pit',pit:null});
  }
  if(!p.members.size){clearTimeout(p.ghost);parties.delete(p.code);}
  else{
   if(s.id===p.host)p.host=[...p.members.values()].find(v=>v.ws)?.id??p.members.keys().next().value;
   emitParty(p);if(p.pit)emitPit(p);
  }
  townDirty=true;
 }
 function expire(s){
  if(s.ws)return;
  const p=s.party;
  if(p?.hunt&&!p.hunt.outcome){
   if(typeof engine.removePlayer==='function'){
    engine.removePlayer(p.hunt,s.id);detach(s,false);reward(p);if(p.members.size)emitHunt(p);
   }else{
    p.hunt.outcome='lose';
    for(const m of p.members.values())error(m.ws,s.name+' did not reconnect; the hunt has ended.');
    detach(s,false);if(p.members.size)emitHunt(p);
   }
  }else detach(s,false);
  s.offlineSince=Date.now();townDirty=true;
 }
 function scheduleExpiry(s){
  clearTimeout(s.expiry);s.expiry=setTimeout(()=>expire(s),graceMs);s.expiry.unref();
 }
 function makeCode(){
  let code;do {code=crypto.randomBytes(4).toString('hex').slice(0,6).toUpperCase();}while(parties.has(code));return code;
 }
 function bind(ws,s){
  clearTimeout(s.expiry);s.offlineSince=null;if(!s.sprite)s.sprite=++nextSprite;
  const old=s.ws;s.ws=ws;ws.session=s;
  if(old&&old!==ws){old.close(4001,'Session resumed elsewhere');}
  send(ws,{type:'welcome',id:s.id,name:s.name,token:s.token,x:s.x,y:s.y});emitProfile(s);
  if(s.party)emitParty(s.party);else send(ws,{type:'party',party:null});
  if(s.party?.hunt)emitHunt(s.party);else if(s.party?.pit)emitPit(s.party);else send(ws,nowTown());
  townDirty=true;
 }
 function onHello(ws,m){
  if(ws.session){error(ws,'Already signed in.');return;}
  const resumeKey=typeof m.token==='string'&&idValid.test(m.token)?m.token:null;
  let s=resumeKey?sessions.get(resumeKey):null;
  if(s){bind(ws,s);return;}
  const name=normalizeName(m.name);
  if(sessions.size>=maxSessions){
   const evict=[...sessions.values()].filter(x=>x.offlineSince&&x.offlineSince<Date.now()-24*3600*1000).sort((a,b)=>a.offlineSince-b.offlineSince)[0];
   if(evict)sessions.delete(evict.token);else{error(ws,'The outpost is full. Try again soon.');return;}
  }
  if(resumeKey)s=loadProfile(resumeKey);
  if(s){sessions.set(s.token,s);bind(ws,s);return;}
  if(!name){error(ws,'Use a hunter name of 1–24 letters, numbers or simple punctuation.');return;}
  const token=crypto.randomBytes(24).toString('hex'),profile=profiles.fresh();
  const slot=nextSprite%8;
  s={id:crypto.randomUUID(),token,name,x:.34+.034*slot,y:.765+.028*(slot%2),gear:profile.gear,profile,party:null,ws:null,expiry:null,offlineSince:null};
  sessions.set(token,s);bind(ws,s);

 }
 function message(ws,m){
  if(!m||typeof m!=='object'||Array.isArray(m)||typeof m.type!=='string'){error(ws,'Invalid message.');return;}
  if(m.type==='hello'){onHello(ws,m);return;}
  const s=ws.session;if(!s||s.ws!==ws){error(ws,'Connect with hello first.');return;}
  const p=s.party;
  switch(m.type){
   case 'rename': {
    if(!inTown(s)){error(ws,'Change your hunter name in TOWN.');return;}
    const name=normalizeName(m.name);
    if(!name){error(ws,'Use a hunter name of 1–24 letters, numbers or simple punctuation.');return;}
    if(name!==s.name){s.name=name;storeProfile(s);townDirty=true;if(p)emitParty(p);}
    send(ws,{type:'renamed',name:s.name});return;
   }
   case 'move':
    if(p?.hunt)return;
    if(typeof m.x!=='number'||typeof m.y!=='number'||!Number.isFinite(m.x)||!Number.isFinite(m.y)||m.x<0||m.x>1||m.y<0||m.y>1){
     error(ws,'Town coordinates must be between 0 and 1.');return;
    }
    if(p?.pit){
     if(!p.pit.state.outcome)PitEngine.command(p.pit.state,s.id,{type:'move',x:m.x,y:m.y});return;
    }
    s.x=Math.round(m.x*1000)/1000;s.y=Math.round(m.y*1000)/1000;
    walkDirty.set(s.sprite,[s.sprite,Math.round(s.x*1000),Math.round(s.y*1000)]);return;
   case 'swing':
   case 'dash': {
    if(!p?.pit||p.pit.state.outcome){error(ws,'There is no active fighting pit.');return;}
    const input=m.type==='dash'?{type:'dash',dx:m.dx,dy:m.dy}:{type:'swing',part:m.part,target:m.target};
    if(m.type==='dash'&&(!Number.isFinite(input.dx)||!Number.isFinite(input.dy)||Math.abs(input.dx)>1||Math.abs(input.dy)>1)){
     error(ws,'Choose a valid dash direction.');return;
    }
    if(m.type==='swing'&&(!(m.part==null||typeof m.part==='string'&&word.test(m.part))||!(m.target==null||typeof m.target==='string'&&word.test(m.target)))){
     error(ws,'Choose a valid target.');return;
    }
    PitEngine.command(p.pit.state,s.id,input);return;
   }
   case 'gear':
    error(ws,'Forge or equip an earned piece to change gear.');return;
   case 'forge':
   case 'equip':
    if(p?.hunt||p?.pit){error(ws,'Gear can only be changed in town.');return;}
    if(m.type==='forge'&&!profiles.nearSmith(s.x,s.y)){error(ws,'Walk to the blacksmith to forge gear.');return;}
    if(typeof m.set!=='string'||!Object.hasOwn(profiles.SETS,m.set)||!profiles.SLOTS.includes(m.slot)||!profiles[m.type](s.profile,m.set,m.slot)){
     error(ws,m.type==='forge'?'You need the listed materials to forge that piece.':'You have not forged that piece.');return;
    }
    storeProfile(s);emitProfile(s);send(ws,{type:'notice',message:profiles.SETS[m.set].pieces[m.slot].name+(m.type==='forge'?' forged. Open your inventory to equip it.':' equipped.')});
    townDirty=true;return;
   case 'solo': {
    if(p){error(ws,'Leave your current party first.');return;}
    if(typeof m.boss!=='string'||!(m.roam===true?PIT_BOSSES:BOSSES).has(m.boss)){error(ws,'Unknown hunt.');return;}
    if(parties.size>=maxParties){error(ws,'The board is full. Try again soon.');return;}
    const code=makeCode(),group={code,boss:m.boss,host:s.id,members:new Map([[s.id,s]]),hunt:null,pit:null,paid:false};
    const config={buddy:m.buddy===true,focusPart:typeof m.focusPart==='string'?m.focusPart:null};
    try{
     parties.set(code,group);s.party=group;
     if(m.roam===true){emitParty(group);enterPit(group,config);}
     else startHunt(group,config);
    }catch(e){detach(s,false);error(ws,'Could not start that hunt.');options.onError?.(e);}
    return;
   }
   case 'post': {
    if(p){error(ws,'Leave your current party first.');return;}
    if(typeof m.boss!=='string'||!PIT_BOSSES.has(m.boss)){error(ws,'Unknown hunt.');return;}
    if(parties.size>=maxParties){error(ws,'The board is full. Try again soon.');return;}
    const code=makeCode(),group={code,boss:m.boss,host:s.id,members:new Map([[s.id,s]]),hunt:null,paid:false};
    parties.set(code,group);s.party=group;emitParty(group);townDirty=true;return;
   }
   case 'join': {
    if(typeof m.code!=='string'||!/^\s*[0-9A-F]{6}\s*$/i.test(m.code)){error(ws,'Enter a six-character invite code.');return;}
    const g=parties.get(m.code.trim().toUpperCase());
    if(s.party&&g===p){emitParty(g);return;}
    if(p){error(ws,'Leave your current party first.');return;}
    if(!g||g.hunt||g.pit){error(ws,'That hunt is no longer open.');return;}
    if(g.members.size>=ROOM_CAP){error(ws,'That party is full (4 hunters).');return;}
    g.members.set(s.id,s);s.party=g;emitParty(g);townDirty=true;return;
   }
   case 'leave':
    if(leaveReason(s)){error(ws,leaveReason(s));return;}
    detach(s);send(ws,nowTown());return;
   case 'start':
    if(!p||p.host!==s.id){error(ws,'Only the host can start this hunt.');return;}
    if(p.hunt||p.pit){error(ws,'That hunt has already started.');return;}
    if(m.roam!==true&&!BOSSES.has(p.boss)){error(ws,'This hunt requires the fighting pit.');return;}
    if([...p.members.values()].some(m=>!m.ws)){error(ws,'Wait for disconnected hunters to rejoin before starting.');return;}
    try{
     const config={buddy:m.buddy===true,focusPart:typeof m.focusPart==='string'?m.focusPart:null};
     if(m.roam===true)enterPit(p,config);
     else startHunt(p,config);
    }catch(e){error(ws,'Could not start that hunt.');options.onError?.(e);}
    return;
   case 'act':
    if(!p?.hunt||p.hunt.outcome){error(ws,'There is no active hunt.');return;}
    if(typeof m.skill!=='string'||!word.test(m.skill)||!(m.part==null||(typeof m.part==='string'&&word.test(m.part)))){
     error(ws,'Invalid hunt command.');return;
    }
    try{
     const result=engine.act(p.hunt,s.id,{skill:m.skill,part:m.part??undefined});
     if(result?.ok!==true){error(ws,typeof result?.error==='string'?result.error:'That action is not available.');return;}
     reward(p);emitHunt(p);
    }catch(e){error(ws,'Could not resolve that action.');options.onError?.(e);}
    return;
   case 'return':
    if(!p||!p.hunt){detach(s);send(ws,nowTown());return;}
    if(leaveReason(s)){error(ws,leaveReason(s));return;}
    reward(p);detach(s);send(ws,nowTown());return;
   default:error(ws,'Unknown message type.');
  }
 }
 wss.on('connection',ws=>{
  ws.alive=true;let received=0,intervalAt=Date.now();
  const handshake=setTimeout(()=>{if(!ws.session)ws.close(1008,'Hello required');},5000);handshake.unref();
  ws.on('pong',()=>{ws.alive=true;});
  ws.on('error',()=>{});
  ws.on('message',(bytes,binary)=>{
   const now=Date.now();
   if(now-intervalAt>=1000){intervalAt=now;received=0;}
   if(++received>42){if(received===43)error(ws,'Too many messages. Slow down.');if(received>70)ws.close(1008,'Rate limit');return;}
   if(binary){error(ws,'Send JSON text only.');return;}
   let msg;
   try{msg=JSON.parse(bytes.toString('utf8'));}catch{error(ws,'Invalid JSON.');return;}
   message(ws,msg);
   if(ws.session)clearTimeout(handshake);
  });
  ws.on('close',()=>{
   clearTimeout(handshake);
   const session=ws.session;if(!session||session.ws!==ws)return;
   session.ws=null;scheduleExpiry(session);
   if(session.party){emitParty(session.party);if(session.party.pit)emitPit(session.party);offlineTurn(session.party);}
   townDirty=true;
  });
 });
 const lobbyTimer=setInterval(flushTown,100);lobbyTimer.unref();
 const pitTimer=setInterval(advancePits,40);pitTimer.unref();
 const heartbeat=setInterval(()=>{
  for(const ws of wss.clients){
   if(!ws.alive){ws.terminate();continue;}
   ws.alive=false;ws.ping();
  }
 },20_000);heartbeat.unref();
 server.on('close',()=>{clearInterval(heartbeat);clearInterval(lobbyTimer);clearInterval(pitTimer);for(const p of parties.values())clearTimeout(p.ghost);for(const s of sessions.values())clearTimeout(s.expiry);});
 async function close(){
  clearInterval(heartbeat);clearInterval(lobbyTimer);clearInterval(pitTimer);
  for(const ws of wss.clients)ws.terminate();
  await new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()));
 }
 return {server,wss,close};
}
if(require.main===module){
 const localSave=process.env.EMBERWATCH_SAVE_DIR;
 const {server}=createGameServer({saveDir:localSave===undefined?path.join(__dirname,'.emberwatch-save'):localSave||null,
  onError:e=>console.error('Hunt engine command failed:',e?.message),onStoreError:e=>console.error('Profile store failed:',e?.message)});
 const port=Number(process.env.PORT??3030);
 const host=process.env.HOST||(process.env.RENDER?'0.0.0.0':'127.0.0.1');
 server.listen(port,host,()=>console.log('Emberwatch Hunt listening on '+host+':'+port));
}
module.exports={createGameServer};
