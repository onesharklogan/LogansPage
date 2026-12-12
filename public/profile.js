(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.HuntProfile=api;
})(globalThis,()=>{
 const SLOTS=['crown','chest','mantle'];
 const SMITH=Object.freeze({x:.73,y:.79,radius:.14});
 const PIT_TARGET=Object.freeze({x:.73,y:.78,radius:.14});
 const within=(place,x,y)=>Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&y>=0&&x<=1&&y<=1&&Math.hypot(x-place.x,y-place.y)<=place.radius+1e-8;
 const nearSmith=(x,y)=>within(SMITH,x,y);
 const nearPitTarget=(x,y)=>within(PIT_TARGET,x,y);
 const cost=(boss,materials={})=>({[boss+'-soul']:10,coins:100,...materials});
 const SETS={
  crow:{name:'Rookguard',title:'Crowned Carrion',tint:'#b6a5e1',rare:'crow-heart',description:'Light feathered armor bound with old silver and the weight of the flock.',pieces:{crown:{name:'Carrion Diadem',cost:cost('crow',{'crow-crown':2})},chest:{name:'Rookguard Coat',cost:cost('crow')},mantle:{name:'Ravenshade Mantle',cost:cost('crow',{'crow-talon':2,'crow-heart':1})}}},
  briar:{name:'Thornbound',title:'Briarback',tint:'#acc57e',rare:'briar-heart',description:'Defensive hunt gear, woven from hide and living thorns.',pieces:{crown:{name:'Crown of Thorns',cost:cost('briar',{'briar-crown':2})},chest:{name:'Barkwarden Coat',cost:cost('briar')},mantle:{name:'Rootstride Mantle',cost:cost('briar',{'briar-plate':2,'briar-heart':1})}}},
  bell:{name:'Bellforged',title:'Bellmaw',tint:'#e2ad6d',rare:'bell-pearl',description:'Aggressive hunt gear of beaten bronze and flexible wing bone.',pieces:{crown:{name:'Belfry Helm',cost:cost('bell',{'bell-crest':2})},chest:{name:'Westwind Coat',cost:cost('bell')},mantle:{name:'Gravestrike Mantle',cost:cost('bell',{'bell-wing':2,'bell-pearl':1})}}}
 };
 const MATERIALS={coins:'Coins','crow-soul':'Crow Soul','crow-plume':'Carrion Plume','crow-talon':'Hooked Talon','crow-crown':'Crown Fragment','crow-heart':'Carrion Heart','briar-soul':'Briarback Soul','bell-soul':'Bellmaw Soul','briar-hide':'Briar Hide','briar-crown':'Crown Tine','briar-plate':'Living Barkplate','briar-heart':'Briar Heart','bell-shell':'Bell Shell','bell-crest':'Bell Crest','bell-wing':'Wing Spar','bell-pearl':'Bell Pearl'};
 const capBag=(id,n)=>Math.min(id==='coins'?999999:9999,n);
 const fresh=()=>({v:2,bag:{},owned:{},gear:{},dry:{crow:0,briar:0,bell:0},wins:{crow:0,briar:0,bell:0},claimed:[]});
 function clean(raw){
  const p=fresh();if(!raw||typeof raw!=='object')return p;
  for(const id of Object.keys(MATERIALS))if(Number.isInteger(raw.bag?.[id])&&raw.bag[id]>0)p.bag[id]=capBag(id,raw.bag[id]);
  for(const set of Object.keys(SETS)){
   for(const slot of SLOTS)if(raw.owned?.[set+':'+slot]===true)p.owned[set+':'+slot]=true;
   if(Number.isInteger(raw.dry?.[set]))p.dry[set]=Math.max(0,Math.min(3,raw.dry[set]));
   if(Number.isInteger(raw.wins?.[set]))p.wins[set]=Math.max(0,Math.min(9999,raw.wins[set]));
  }
  // Version one had no wallet. Preserve all old state and credit past recorded wins at the new baseline once.
  if(raw.v===1){
   for(const boss of Object.keys(SETS))if(p.wins[boss]&&raw.bag?.[boss+'-soul']===undefined)p.bag[boss+'-soul']=capBag(boss+'-soul',5*p.wins[boss]);
   const wins=Object.values(p.wins).reduce((n,m)=>n+m,0);
   if(raw.bag?.coins===undefined&&wins)p.bag.coins=capBag('coins',50*wins);
  }
  for(const slot of SLOTS)if(p.owned[raw.gear?.[slot]+':'+slot])p.gear[slot]=raw.gear[slot];
  if(Array.isArray(raw.claimed))p.claimed=raw.claimed.filter(x=>typeof x==='string'&&x.length<=160).slice(-160);
  return p;
 }
 const canForge=(p,set,slot)=>Object.hasOwn(SETS,set)&&SLOTS.includes(slot)&&!p.owned[set+':'+slot]&&Object.entries(SETS[set].pieces[slot].cost).every(([id,n])=>(p.bag[id]||0)>=n);
 function forge(p,set,slot){if(!canForge(p,set,slot))return false;for(const [id,n] of Object.entries(SETS[set].pieces[slot].cost))p.bag[id]-=n;p.owned[set+':'+slot]=true;return true;}
 function equip(p,set,slot){if(!SLOTS.includes(slot)||!p.owned[set+':'+slot])return false;p.gear[slot]=set;return true;}
 function claim(p,state,playerId){
  const set=Object.hasOwn(SETS,state?.boss)?SETS[state.boss]:null, id=state?.id, who=state?.players?.find(x=>x.id===playerId);
  const token=String(id)+':'+playerId;
  if(!set||state.outcome!=='win'||!id||!who?.rewards?.length||p.claimed.includes(token))return [];
  const loot={};for(const x of who.rewards){if(x&&typeof x.id==='string'&&Object.hasOwn(MATERIALS,x.id)&&x.id!==state.boss+'-soul'&&x.id.startsWith(state.boss+'-')&&Number.isInteger(x.qty)&&x.qty>0&&x.qty<=20)loot[x.id]=(loot[x.id]||0)+x.qty;}
  if(!Object.keys(loot).length)return [];
  p.wins[state.boss]=Math.min(9999,p.wins[state.boss]+1);let pity=false;
  if(loot[set.rare])p.dry[state.boss]=0;
  else if(p.dry[state.boss]>=3){loot[set.rare]=1;p.dry[state.boss]=0;pity=true;}
  else p.dry[state.boss]++;
  loot[state.boss+'-soul']=5;
  const broken=new Set((Array.isArray(state.parts)?state.parts:[]).filter(q=>q?.broken&&typeof q.material==='string'&&q.material.startsWith(state.boss+'-')&&Object.hasOwn(MATERIALS,q.material)&&q.material!==state.boss+'-soul').map(q=>q.material));
  loot.coins=50+15*Math.min(broken.size,2);
  p.claimed.push(token);p.claimed=p.claimed.slice(-160);
  return Object.entries(loot).map(([id,qty])=>{p.bag[id]=capBag(id,(p.bag[id]||0)+qty);const part=Array.isArray(state.parts)?state.parts.find(q=>q?.material===id):null, guaranteed=pity&&id===set.rare;return {id,qty,pity:guaranteed,source:id==='coins'?'coins':id===state.boss+'-soul'?'soul':guaranteed?'guarantee':part?.broken?'break':id===set.rare||part?'bonus':'salvage'};});
 }
 function recipeLead(p,set,slot,boss){
  if(!Object.hasOwn(SETS,set)||!SLOTS.includes(slot)||p.owned[set+':'+slot])return null;
  const piece=SETS[set].pieces[slot], missing=Object.entries(piece.cost).filter(([id,q])=>(p.bag[id]||0)<q).map(([id,q])=>({id,qty:q-(p.bag[id]||0)}));
  const part=boss?.parts?.find(q=>missing.some(x=>x.id===q.material));
  return {name:piece.name,set,slot,missing,part:part?.id||null,partName:part?.name||null};
 }
 function activeSet(p){const a=p.gear.crown;return a&&SLOTS.every(s=>p.gear[s]===a)?a:null;}
 return {SLOTS,SETS,MATERIALS,SMITH,nearSmith,PIT_TARGET,nearPitTarget,fresh,clean,canForge,forge,equip,claim,recipeLead,activeSet};
});
