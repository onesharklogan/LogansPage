const {test}=require('node:test');
const assert=require('node:assert/strict');
const P=require('./public/profile.js');
function outcome(n,boss='briar',rarity=false){
 const prefix=boss+'-', loot=boss==='briar'?['hide','crown','plate']:['shell','crest','wing'];
 return {id:'hunt'+n,boss,outcome:'win',players:[{id:'ash',rewards:[...loot.map((l,i)=>({id:prefix+l,qty:i?1:2})),...(rarity?[{id:P.SETS[boss].rare,qty:1}]:[])]}]};
}
test('duplicate wins cannot credit twice; broken rewards fill recipes and fourth dry win grants rare',()=>{
 const p=P.fresh();for(let i=1;i<=4;i++){
  const s=outcome(i);let loot=P.claim(p,s,'ash');assert.equal(loot.length,i===4?4:3);assert.equal(loot.some(x=>x.pity),i===4);
  assert.deepEqual(P.claim(p,s,'ash'),[]);
 }
 assert.equal(p.wins.briar,4);assert.equal(p.dry.briar,0);
 for(const slot of P.SLOTS){assert.equal(P.forge(p,'briar',slot),true);assert.equal(P.forge(p,'briar',slot),false);}
 assert.equal(P.activeSet(p),'briar');assert.equal(p.bag['briar-hide'],0);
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
 p.bag={'briar-hide':8,'briar-crown':2,'briar-plate':2,'briar-heart':1,'bell-shell':2,'bell-crest':2};
 for(const s of P.SLOTS)assert.ok(P.forge(p,'briar',s));assert.equal(P.activeSet(p),'briar');
 assert.ok(P.forge(p,'bell','crown'));assert.equal(P.activeSet(p),null);
 assert.ok(P.equip(p,'briar','crown'));assert.equal(P.activeSet(p),'briar');
});
test('recipe lead chooses an actual missing break and receipt separates guaranteed and random sources',()=>{
 const E=require('./public/hunt-engine.js'),p=P.fresh();
 const a=P.recipeLead(p,'briar','chest',E.BOSSES.briar);
 assert.equal(a.part,'plate');assert.equal(a.partName,'Barkplate');
 const s=outcome(28,'briar',true);s.parts=[{material:'briar-crown',broken:false},{material:'briar-plate',broken:true}];
 const r=Object.fromEntries(P.claim(p,s,'ash').map(x=>[x.id,x.source]));
 assert.deepEqual(r,{'briar-hide':'salvage','briar-crown':'bonus','briar-plate':'break','briar-heart':'bonus'});
 p.bag['briar-plate']=2;
 assert.equal(P.recipeLead(p,'briar','chest',E.BOSSES.briar).part,null);
});
