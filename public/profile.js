(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.HuntProfile=api;
})(globalThis,()=>{
 const SLOTS=['crown','chest','mantle'];
 const SETS={
  briar:{name:'Thornbound',title:'Briarback',tint:'#acc57e',rare:'briar-heart',description:'Defensive hunt gear, woven from hide and living thorns.',pieces:{crown:{name:'Crown of Thorns',cost:{'briar-hide':2,'briar-crown':2}},chest:{name:'Barkwarden Coat',cost:{'briar-hide':3,'briar-plate':2}},mantle:{name:'Rootstride Mantle',cost:{'briar-hide':3,'briar-heart':1}}}},
  bell:{name:'Bellforged',title:'Bellmaw',tint:'#e2ad6d',rare:'bell-pearl',description:'Aggressive hunt gear of beaten bronze and flexible wing bone.',pieces:{crown:{name:'Belfry Helm',cost:{'bell-shell':2,'bell-crest':2}},chest:{name:'Westwind Coat',cost:{'bell-shell':3,'bell-wing':2}},mantle:{name:'Gravestrike Mantle',cost:{'bell-shell':3,'bell-pearl':1}}}}
 };
 const MATERIALS={'briar-hide':'Briar Hide','briar-crown':'Crown Tine','briar-plate':'Living Barkplate','briar-heart':'Briar Heart','bell-shell':'Bell Shell','bell-crest':'Bell Crest','bell-wing':'Wing Spar','bell-pearl':'Bell Pearl'};
 const fresh=()=>({v:1,bag:{},owned:{},gear:{},dry:{briar:0,bell:0},wins:{briar:0,bell:0},claimed:[]});
 function clean(raw){
  const p=fresh();if(!raw||typeof raw!=='object')return p;
  for(const id of Object.keys(MATERIALS))if(Number.isInteger(raw.bag?.[id])&&raw.bag[id]>0)p.bag[id]=Math.min(9999,raw.bag[id]);
  for(const set of Object.keys(SETS)){
   for(const slot of SLOTS)if(raw.owned?.[set+':'+slot]===true)p.owned[set+':'+slot]=true;
   if(Number.isInteger(raw.dry?.[set]))p.dry[set]=Math.max(0,Math.min(3,raw.dry[set]));
   if(Number.isInteger(raw.wins?.[set]))p.wins[set]=Math.max(0,Math.min(9999,raw.wins[set]));
  }
  for(const slot of SLOTS)if(p.owned[raw.gear?.[slot]+':'+slot])p.gear[slot]=raw.gear[slot];
  if(Array.isArray(raw.claimed))p.claimed=raw.claimed.filter(x=>typeof x==='string'&&x.length<=160).slice(-160);
  return p;
 }
 const canForge=(p,set,slot)=>Object.hasOwn(SETS,set)&&SLOTS.includes(slot)&&!p.owned[set+':'+slot]&&Object.entries(SETS[set].pieces[slot].cost).every(([id,n])=>(p.bag[id]||0)>=n);
 function forge(p,set,slot){if(!canForge(p,set,slot))return false;for(const [id,n] of Object.entries(SETS[set].pieces[slot].cost))p.bag[id]-=n;p.owned[set+':'+slot]=true;p.gear[slot]=set;return true;}
 function equip(p,set,slot){if(!SLOTS.includes(slot)||!p.owned[set+':'+slot])return false;p.gear[slot]=set;return true;}
 function claim(p,state,playerId){
  const set=SETS[state?.boss], id=state?.id, who=state?.players?.find(x=>x.id===playerId);
  const token=String(id)+':'+playerId;
  if(!set||state.outcome!=='win'||!id||!who?.rewards?.length||p.claimed.includes(token))return [];
  const loot={};for(const x of who.rewards){if(MATERIALS[x.id]&&x.id.startsWith(state.boss+'-')&&Number.isInteger(x.qty)&&x.qty>0&&x.qty<=20)loot[x.id]=(loot[x.id]||0)+x.qty;}
  if(!Object.keys(loot).length)return [];
  p.wins[state.boss]=Math.min(9999,p.wins[state.boss]+1);let pity=false;
  if(loot[set.rare])p.dry[state.boss]=0;
  else if(p.dry[state.boss]>=3){loot[set.rare]=1;p.dry[state.boss]=0;pity=true;}
  else p.dry[state.boss]++;
  p.claimed.push(token);p.claimed=p.claimed.slice(-160);
  return Object.entries(loot).map(([id,qty])=>{p.bag[id]=Math.min(9999,(p.bag[id]||0)+qty);const part=state.parts?.find(q=>q.material===id), guaranteed=pity&&id===set.rare;return {id,qty,pity:guaranteed,source:guaranteed?'guarantee':part?.broken?'break':id===set.rare||part?'bonus':'salvage'};});
 }
 function recipeLead(p,set,slot,boss){
  if(!Object.hasOwn(SETS,set)||!SLOTS.includes(slot)||p.owned[set+':'+slot])return null;
  const piece=SETS[set].pieces[slot], missing=Object.entries(piece.cost).filter(([id,q])=>(p.bag[id]||0)<q).map(([id,q])=>({id,qty:q-(p.bag[id]||0)}));
  const part=boss?.parts?.find(q=>missing.some(x=>x.id===q.material));
  return {name:piece.name,set,slot,missing,part:part?.id||null,partName:part?.name||null};
 }
 function activeSet(p){const a=p.gear.crown;return a&&SLOTS.every(s=>p.gear[s]===a)?a:null;}
 return {SLOTS,SETS,MATERIALS,fresh,clean,canForge,forge,equip,claim,recipeLead,activeSet};
});
