const {test}=require('node:test');
const assert=require('node:assert/strict');
const P=require('./public/profile.js');
function outcome(n,boss='briar',rarity=false){
 const prefix=boss+'-', loot=boss==='briar'?['hide','crown','plate']:['shell','crest','wing'];
 return {id:'hunt'+n,boss,outcome:'win',players:[{id:'ash',rewards:[...loot.map((l,i)=>({id:prefix+l,qty:i?1:2})),...(rarity?[{id:P.SETS[boss].rare,qty:1}]:[])]}]};
}
test('duplicate wins cannot credit twice; broken rewards fill recipes and fourth dry win grants rare',()=>{
 const p=P.fresh();for(let i=1;i<=6;i++){
  const s=outcome(i);let loot=P.claim(p,s,'ash');assert.equal(loot.length,i===4?6:5);assert.equal(loot.some(x=>x.pity),i===4);
  assert.deepEqual(P.claim(p,s,'ash'),[]);
 }
 assert.equal(p.wins.briar,6);assert.equal(p.dry.briar,2);
 assert.equal(p.bag['briar-soul'],30);assert.equal(p.bag.coins,300);
 assert.deepEqual(P.SETS.briar.pieces.chest.cost,{'briar-soul':10,coins:100});
 assert.deepEqual(P.SETS.bell.pieces.chest.cost,{'bell-soul':10,coins:100});
 for(const slot of P.SLOTS){assert.equal(P.forge(p,'briar',slot),true);assert.equal(P.forge(p,'briar',slot),false);}
 assert.deepEqual(p.gear,{});assert.equal(P.activeSet(p),null);
 assert.equal(p.bag['briar-soul'],0);assert.equal(p.bag.coins,0);
 for(const slot of P.SLOTS)assert.equal(P.equip(p,'briar',slot),true);
 assert.equal(P.activeSet(p),'briar');assert.equal(p.bag['briar-hide'],12);
 assert.deepEqual(P.clean(JSON.parse(JSON.stringify(p))).gear,p.gear);
});
test('rare resets streak, separate monster counters, mixed set deactivates boost; invalid includes inherited names',()=>{
 const p=P.fresh();
 P.claim(p,outcome(1,'bell'),'ash');P.claim(p,outcome(2,'bell',true),'ash');
 assert.equal(p.dry.bell,0);
 P.claim(p,outcome(3),'ash');assert.equal(p.dry.briar,1);
 assert.equal(P.forge(p,'constructor','chest'),false);
 assert.equal(P.forge(p,'bell','bad'),false);
 assert.equal(P.equip(p,'bell','crown'),false);
 p.bag={coins:400,'briar-soul':30,'bell-soul':10,'briar-crown':2,'briar-plate':2,'briar-heart':1,'bell-crest':2};
 for(const s of P.SLOTS){assert.ok(P.forge(p,'briar',s));assert.ok(P.equip(p,'briar',s));}assert.equal(P.activeSet(p),'briar');
 assert.ok(P.forge(p,'bell','crown'));assert.equal(P.activeSet(p),'briar');assert.ok(P.equip(p,'bell','crown'));assert.equal(P.activeSet(p),null);
 assert.ok(P.equip(p,'briar','crown'));assert.equal(P.activeSet(p),'briar');
});
test('recipe lead chooses an actual missing break and receipt separates guaranteed and random sources',()=>{
 const E=require('./public/hunt-engine.js'),p=P.fresh();
 const a=P.recipeLead(p,'briar','mantle',E.BOSSES.briar);
 assert.equal(a.part,'plate');assert.equal(a.partName,'Barkplate');
 const s=outcome(28,'briar',true);s.parts=[{material:'briar-crown',broken:false},{material:'briar-plate',broken:true}];
 const r=Object.fromEntries(P.claim(p,s,'ash').map(x=>[x.id,x.source]));
 assert.deepEqual(r,{'briar-hide':'salvage','briar-crown':'bonus','briar-plate':'break','briar-heart':'bonus','briar-soul':'soul',coins:'coins'});
 p.bag['briar-plate']=2;
 assert.equal(P.recipeLead(p,'briar','mantle',E.BOSSES.briar).part,null);
});

test('wallet grants only on a win and pays bonus coins for distinct broken parts',()=>{
 const p=P.fresh(), s=outcome(10,'bell');
 assert.deepEqual(P.claim(p,{...s,outcome:'lose'},'ash'),[]);assert.deepEqual(p.bag,{});
 s.parts=[{material:'bell-crest',broken:true},{material:'bell-crest',broken:true},{material:'bell-wing',broken:true}];
 s.players[0].rewards.push({id:'coins',qty:500},{id:'bell-soul',qty:20});
 const r=P.claim(p,s,'ash');
 assert.equal(p.bag['bell-soul'],5);assert.equal(p.bag.coins,80);
 assert.equal(r.find(x=>x.id==='coins').qty,80);
 assert.deepEqual(P.claim(p,s,'ash'),[]);
 assert.equal(P.forge(p,'bell','chest'),false);
});
test('legacy inventory, equipment, hunt claims and wallet transition survive v1 migration',()=>{
 const seed={v:1,bag:{'bell-shell':9,'briar-heart':2},owned:{'bell:crown':true},gear:{crown:'bell'},wins:{briar:2,bell:4},dry:{briar:1,bell:2},claimed:['past:ash']};
 const p=P.clean(seed);assert.equal(p.v,2);
 assert.deepEqual(p.bag,{'bell-shell':9,'briar-heart':2,'briar-soul':10,'bell-soul':20,coins:300});
 for(const k of ['owned','gear','claimed'])assert.deepEqual(p[k],seed[k]);
 for(const k of ['wins','dry'])assert.deepEqual(p[k],{crow:0,...seed[k]});
 assert.deepEqual(P.clean(p),p);
 assert.ok(P.forge(p,'briar','chest'));assert.equal(p.bag.coins,200);assert.equal(P.clean(p).bag['briar-soul'],undefined);
 assert.deepEqual(p.gear,{crown:'bell'});
});
test('NPC reach is a bounded neighborhood, not a whole strip of town',()=>{
 const {x,y,radius}=P.SMITH;
 assert.ok(P.nearSmith(x,y));assert.ok(P.nearSmith(x-radius,y));assert.ok(!P.nearSmith(x,y-radius-.005));assert.ok(!P.nearSmith(x-.12,y-.12));
 assert.ok(!P.nearSmith(Infinity,y));assert.ok(!P.nearSmith(String(x),y));
});

test('two v2 Crow victories fund an unequipped Rookguard Coat independent of other stashes',()=>{
 const p=P.fresh();
 for(let n=1;n<=2;n++)P.claim(p,{id:'crow-'+n,boss:'crow',outcome:'win',players:[{id:'ash',rewards:[{id:'crow-plume',qty:2}]}]},'ash');
 assert.deepEqual(P.SETS.crow.pieces.chest.cost,{'crow-soul':10,coins:100});
 assert.ok(P.forge(p,'crow','chest'));assert.deepEqual(p.gear,{});
 assert.ok(P.equip(p,'crow','chest'));assert.equal(p.gear.chest,'crow');
 assert.deepEqual(P.clean(p).gear,{chest:'crow'});
 assert.equal(p.wins.briar,0);assert.equal(p.wins.bell,0);
});
