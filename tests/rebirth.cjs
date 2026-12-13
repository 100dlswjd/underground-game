// Rebirth mechanics: deterministic tests using the actual game definitions.
const assert=require('node:assert/strict');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const start=source.indexOf('const RB_STATS='),end=source.indexOf('let rbBusy=false;',start);
assert.ok(start>=0&&end>start);
const api=new Function('let s={rb:{levels:{},traits:[]}};'+source.slice(start,end)+
 'return {RB_STATS,RB_TRAITS,rbFresh,rbReward,rbCost,rbLevelCost,rbSpent,rbNormalize,rbAdvance,rbFactor,rbDuration,rbBalance,rbTitle,rbAchievementPct}')();
const {RB_STATS,RB_TRAITS,rbFresh,rbReward,rbCost,rbLevelCost,rbSpent,rbNormalize,rbAdvance,rbFactor,rbDuration,rbBalance,rbTitle,rbAchievementPct}=api;
assert.deepEqual([0,4,5,19,20,25,30,35,40,45,50].map(rbReward),[0,0,5,19,20,25,30,35,40,45,50]);
for(let i=5;i<50;i++)assert.ok(rbReward(i+1)>rbReward(i));
for(const d of RB_STATS){let sum=0;for(let lv=0;lv<100;lv++){assert.equal(rbLevelCost(d,lv),sum);sum+=rbCost(d,lv)}}
const prior=rbNormalize(undefined,50);assert.equal(prior.run,50);assert.equal(prior.earned,0);
const r=rbFresh();assert.equal(rbAdvance(r,1),false);assert.equal(rbAdvance(r,0),true);assert.equal(rbAdvance(r,0),false);assert.equal(r.run,1);
for(let i=1;i<50;i++)assert.equal(rbAdvance(r,i),true);
assert.equal(rbAdvance(r,49),false);assert.equal(rbReward(r.run),50);
// New stat prices and effects, including caps that remain unchanged.
assert.deepEqual(RB_STATS.map(d=>d[4]),Array(10).fill(10));
assert.deepEqual(RB_STATS.map(d=>d[3]),[3,2,2,2,1,2,2,.2,.5,2]);
assert.deepEqual([0,4,5,9,10,49,99].map(l=>rbCost(RB_STATS[0],l)),[10,10,20,20,30,100,200]);
assert.deepEqual([0,5,7,10,20,50,100].map(l=>rbLevelCost(RB_STATS[0],l)),[0,50,90,150,500,2750,10500]);
assert.deepEqual(RB_TRAITS.map(d=>d[3]),[20,30,50,75,100,200,300]);
r.earned=100;r.count=1;r.levels.gold=5;r.traits.push('legacy');
assert.equal(rbSpent(r),70);assert.equal(rbBalance({rb:r}),30);assert.equal(rbFactor('gold',{rb:r}),1.16);
assert.equal(rbFactor('auto',{rb:{levels:{auto:10}}}),1.2);
assert.equal(rbFactor('manual',{rb:{levels:{manual:10}}}),1.2);
assert.equal(rbFactor('reward',{rb:{levels:{reward:10}}}),1.2);
const reset={...r,run:0};const loaded=rbNormalize(JSON.parse(JSON.stringify(reset)),50);
assert.equal(loaded.run,0);assert.equal(loaded.count,1);assert.equal(rbBalance({rb:loaded}),30);assert.equal(loaded.levels.gold,5);
assert.equal(rbTitle(loaded),'초월자');assert.equal(rbDuration({rb:{levels:{duration:49}}}),9);
assert.equal(rbDuration({rb:{levels:{duration:50}}}),10);
// A real legacy save: 50P was invested in gold, 20P in a trait, 30P unspent.
// Migration releases exactly the 50P investment; it never mints new earned points.
const legacy={count:1,earned:100,run:12,levels:{gold:20},traits:['legacy'],lastRespec:1};
const migrated=rbNormalize(legacy,50);
assert.equal(migrated.count,1);assert.equal(migrated.earned,100);assert.equal(migrated.run,12);
assert.equal(migrated.lastRespec,1);assert.deepEqual(migrated.traits,['legacy']);
assert.equal(migrated.levels.gold||0,0);assert.equal(rbSpent(migrated),20);
assert.equal(rbBalance({rb:migrated}),80);assert.equal(migrated.costVersion,rbFresh().costVersion);
migrated.levels.gold=5;
const again=rbNormalize(JSON.parse(JSON.stringify(migrated)),50);
assert.equal(again.levels.gold,5);assert.equal(rbBalance({rb:again}),30);assert.equal(again.lastRespec,1);
const unused=rbNormalize({...legacy,lastRespec:-1},50);assert.equal(unused.lastRespec,-1);
assert.equal(rbNormalize({...rbFresh(),earned:1,levels:{gold:50}},0).levels.gold||0,0);
assert.equal(rbBalance({rb:{...loaded,levels:{},traits:[]}}),100);
const caps=rbNormalize({...rbFresh(),earned:1000000,levels:{duration:100,discount:200}},50);
assert.equal(caps.levels.duration,50);assert.equal(caps.levels.discount,100);
for(const points of [10,15,22,32,45,65,100,1000,10000]){
 let lv=0;while(rbLevelCost(RB_STATS[0],lv+1)<=points)lv++;
 assert.ok(rbLevelCost(RB_STATS[0],lv)<=points&&rbLevelCost(RB_STATS[0],lv+1)>points);
}
// Milestone rewards are additive, independent of point spending and retained after respec.
assert.deepEqual([0,1,4,5,10,25,50,100,250,500,1000,2000].map(count=>rbAchievementPct({rb:{count}})),[0,1,1,3,6,10,15,25,40,60,100,100]);
assert.equal(rbFactor('gold',{rb:{count:100,levels:{gold:20}}}),1.85);
assert.equal(rbFactor('auto',{rb:{count:100,levels:{auto:20}}}),1.65);
assert.equal(rbFactor('manual',{rb:{count:100,levels:{}}}),1.25);
assert.equal(rbFactor('relic',{rb:{count:100,levels:{relic:20}}}),1.2);
assert.equal(rbFactor('gold',{rb:{...loaded,levels:{},traits:[]}}),1.01);
// Exercise actual collection history helpers with representative equipment definitions.
const equipStart=source.indexOf('const EQUIPMENT_COLLECTION_GROUPS='),equipEnd=source.indexOf('function equipmentSnapshot()',equipStart);
assert.ok(equipStart>=0&&equipEnd>equipStart);
const items=Array.from({length:30},(_,i)=>['k'+i]);
const auxEquipment=Array.from({length:20},(_,i)=>['k'+(10+i),'',i<6?'동료':i<10?'지원':i<14?'행운':'특수']);
const achSeries=[['equipmentOwned','','','','',[5,10,15,20,30]],['companionsOwned','','','','',[1,2,3,4,6]],['supportOwned','','','','',[1,2,3,4]],['luckOwned','','','','',[1,2,3,4]],['specialOwned','','','','',[1,2,3,4,6]]];
const {equipmentCollectionIds,equipmentCollectedCount,syncEquipmentCollection}=new Function('items','auxEquipment','achSeries',source.slice(equipStart,equipEnd)+';return {equipmentCollectionIds,equipmentCollectedCount,syncEquipmentCollection}')(items,auxEquipment,achSeries);
const full=syncEquipmentCollection({k0:1,achHidden:['allEquipment']});
assert.equal(full.equipmentCollected.length,30);
assert.equal(equipmentCollectedCount(full),30);
const rankOnly=syncEquipmentCollection({k0:1,achRanks:{equipmentOwned:5}});
assert.equal(equipmentCollectedCount(rankOnly),30);
const partial=syncEquipmentCollection({k0:1,achRanks:{equipmentOwned:3}});
assert.equal(equipmentCollectedCount(partial),15);assert.deepEqual(partial.equipmentCollected,['k0']);
const first=syncEquipmentCollection({k0:1,k1:2,k2:1});
const reborn=syncEquipmentCollection({k0:1,equipmentCollected:first.equipmentCollected,equipmentCollectionFloor:first.equipmentCollectionFloor});
assert.equal(equipmentCollectedCount(reborn),3);
reborn.k3=1;syncEquipmentCollection(reborn);assert.equal(equipmentCollectedCount(reborn),4);
assert.equal(equipmentCollectedCount({k0:1}),1);
assert.equal(equipmentCollectedCount({achRanks:{companionsOwned:5}},'동료'),6);
assert.deepEqual(equipmentCollectionIds({equipmentCollected:['invalid','k1','k1'],k0:1}),['k0','k1']);
// Exercise the confirmation flow with changes while each dialog is open.
const confirmStart=source.indexOf('async function performRebirth()');
const confirmEnd=source.indexOf('function renderRebirth()',confirmStart);
assert.ok(confirmStart>=0&&confirmEnd>confirmStart);
const beforeReset=new Error('Reached confirmed settlement');
const confirmRebirth=new Function('beforeReset','chestCounts','answers',
 `let rbBusy=false,saveBlocked=false,rouletteBusy=false,chestBusy=false,transferBusy=false,flight=false;
 const s={rb:{count:0,run:5},chests:0},items=[],messages=[];
 const goldFmt=()=>0;
 function confirmTransfer(message){
   const step=messages.push(message)-1;
   s.chests=chestCounts[step];
   return Promise.resolve(answers[step]);
 }
 function stopUpgradeHold(){throw beforeReset}
 function renderRebirth(){}
 `+source.slice(start,end)+source.slice(confirmStart,confirmEnd)+
 `return performRebirth().then(()=>({messages,confirmed:false}),error=>{
   if(error!==beforeReset)throw error;
   return {messages,confirmed:true};
 });`);

async function checkConfirmation(){
 const canceled=await confirmRebirth(beforeReset,[1,1],[true,false]);
 assert.equal(canceled.confirmed,false);
 assert.match(canceled.messages[0],/5 P/);
 assert.match(canceled.messages[1],/정산 보상이 바뀌었습니다.*6 P/);
 const accepted=await confirmRebirth(beforeReset,[1,2,2],[true,true,true]);
 assert.equal(accepted.confirmed,true);
 assert.equal(accepted.messages.length,3);
 assert.match(accepted.messages[2],/정산 보상이 바뀌었습니다.*7 P/);
 console.log('Rebirth formulas, confirmation, migration, achievement rewards and equipment collection checks passed.');
}
checkConfirmation().catch(error=>{console.error(error);process.exitCode=1;});
