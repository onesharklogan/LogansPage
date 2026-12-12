'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),E=require('./public/pit-engine.js');
const hero=(id='ash',gear={},v={})=>({id,name:'Hunter '+id,gear,...v});
const go=(s,total,dt=.02)=>{for(let t=0;t<Math.round(total/dt);t++)E.step(s,dt);return s;};
const distance=(p,q)=>Math.hypot(q.x-p.x,(q.y-p.y)/.72);
function threat(s,p){
 return [s.quarry,...s.enemies].filter(Boolean).flatMap(e=>e.cast?[e.cast]:[]).find(c=>{
  if(c.remaining>.18)return false;
  if(c.shape==='circle')return ((p.x-c.x)/c.rx)**2+((p.y-c.y)/c.ry)**2<=1.15;
  const dx=(c.tx-c.ox)/c.rx,dy=(c.ty-c.oy)/c.ry,px=(p.x-c.ox)/c.rx,py=(p.y-c.oy)/c.ry;
  const n=dx*dx+dy*dy,k=n?Math.max(0,Math.min(1,(px*dx+py*dy)/n)):0;
  return (px-dx*k)**2+(py-dy*k)**2<1.18;
 });
}
function play({boss='crow',seed=42,buddy=false}={}){
 const s=E.create({boss,players:[hero()],seed,buddy});
 for(let i=0;i<5500&&!s.outcome;i++){
  if(i%4===0){
   const state=E.snapshot(s),p=state.players[0],crow=state.enemies.filter(x=>x.hp>0).sort((a,b)=>distance(p,a)-distance(p,b))[0];
   const q=crow??state.quarry;
   if(q?.hp>0){
    const c=threat(state,p);
    if(c&&p.dashWait<.001){
     let dx=p.x>=.74?-1:1,dy=p.y>.785?-1:1;
     if(c.shape==='line'){const vx=c.tx-c.ox,vy=c.ty-c.oy;dx=-vy;dy=vx; if(p.y<.77&&dy<0||p.y>.82&&dy>0){dx=-dx;dy=-dy;}}
     E.command(s,p.id,{type:'dash',dx,dy});
    }else{
     const part=state.parts.find(x=>!x.broken)?.id??'body';
     const point=crow||part==='body'?q:{x:q.x+state.parts.find(x=>x.id===part).xOff*q.dir,y:q.y+state.parts.find(x=>x.id===part).yOff};
     if(distance(p,point)>.125)E.command(s,p.id,{type:'move',x:point.x,y:point.y});
     else E.command(s,p.id,{type:'swing',target:crow?.id,part:crow?'body':part});
    }
   }
  }
  E.step(s,.02);
 }
 return E.snapshot(s);
}

test('commands validate identity/coordinates and never teleport; fixed steps deterministic',()=>{
 const opt={players:[hero()],seed:'fixed'};
 const a=E.create(opt),b=E.create(opt);
 assert.equal(E.command(a,'untrusted',{type:'move',x:.9,y:.7}),false);
 assert.equal(E.command(a,'ash',{type:'move',x:NaN,y:.8}),false);
 assert.equal(E.command(a,'ash',{type:'dash',dx:Infinity}),false);
 const move={type:'move',x:.8,y:.84};
 assert.equal(E.command(a,'ash',move),true);
 assert.equal(a.players[0].x,.20);
 E.command(b,'ash',move);go(a,.24);go(b,.24,.08);
 assert.deepEqual(E.snapshot(a),E.snapshot(b));
 assert.ok(a.players[0].x>.20&&a.players[0].x<.30);
 E.command(a,'ash',{type:'move',x:12,y:-5});go(a,3);
 assert.equal(a.players[0].x,E.BOUNDS.right);
 assert.equal(a.players[0].y,E.BOUNDS.back);
});
test('click swing must reach foe; shift dash clears space and only its evade window blocks a real attack',()=>{
 const s=E.create({boss:'briar',players:[hero()],seed:7});
 let p=s.players[0],q=s.quarry;
 assert.equal(E.command(s,'ash',{type:'swing'}),true);go(s,.20);assert.equal(q.hp,q.maxHp);
 p.x=p.tx=q.x-.09;p.y=p.ty=q.y;go(s,.23);
 assert.equal(E.command(s,'ash',{type:'swing',part:'plate'}),true);go(s,.18);
 assert.ok(q.hp<q.maxHp);assert.ok(s.parts[1].hp<s.parts[1].maxHp);
 q.cast={name:'Wide test sweep',shape:'circle',x:p.x,y:p.y,rx:.40,ry:.27,duration:.04,remaining:.04,damage:30};
 assert.equal(E.command(s,'ash',{type:'dash',dx:1,dy:0}),true);
 assert.equal(E.command(s,'ash',{type:'dash',dx:1,dy:0}),false);
 go(s,.34);assert.ok(p.x>q.x);assert.equal(p.hp,p.maxHp);assert.equal(p.stats.evades,1);
 go(s,.12);
 q.cast={name:'Wide test sweep',shape:'circle',x:p.x,y:p.y,rx:.40,ry:.27,duration:.04,remaining:.04,damage:30};
 go(s,.06);assert.equal(p.hp,p.maxHp-30);
});
test('Cave Crow flock is compulsory; precise target; independent snapshots',()=>{
 const s=E.create({players:[hero()]});
 assert.equal(s.quarry,null);assert.equal(s.enemies.length,4);assert.equal(s.phase,'flock');
 const p=s.players[0],c=s.enemies[2];p.x=p.tx=c.x-.06;p.y=p.ty=c.y;
 assert.equal(E.command(s,p.id,{type:'swing',target:'not-a-crow'}),false);
 assert.equal(E.command(s,p.id,{type:'swing',target:c.id}),true);
 go(s,.14);assert.equal(c.hp,0);assert.equal(s.enemies[0].hp,s.enemies[0].maxHp);
 assert.equal(s.phase,'flock');assert.equal(s.quarry,null);
 s.enemies.forEach(x=>x.hp=0);go(s,1.02);assert.equal(s.phase,'boss');
 assert.equal(s.quarry.name,'Crowned Crow');
 const packet=E.snapshot(s);packet.quarry.hp=0;assert.ok(s.quarry.hp>0);
 assert.equal(E.removePlayer(s,'ash'),true);assert.equal(s.outcome,'lose');
});
test('live movement/dodge/swing policy conquers all three bosses, breaks parts and earns compatible salvage',()=>{
 for(const boss of ['crow','briar','bell'])for(const buddy of [false,true]){
  const s=play({boss,buddy});
  assert.equal(s.outcome,'win',boss+' '+buddy+' '+JSON.stringify(s));
  const p=s.players[0],drops=p.rewards.map(x=>x.id);
  assert.ok(p.hp>0);
  assert.equal(s.parts.every(a=>a.broken&&drops.includes(a.material)),true,boss+' '+buddy+' '+JSON.stringify(s.parts));
  assert.ok(p.stats.strikes>6);
  if(boss==='crow'){assert.ok(!s.enemies.some(c=>c.hp>0));assert.ok(drops.includes('crow-plume'));}
 }
});
