// Formula-level simulation: equal-level items, assumed bonuses and click/fever rates.
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const ex=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const assert=require('node:assert/strict');
const items=Array.from({length:30},(_,i)=>[['drill','motor'][i]??String(i),'','',20]);
const m=new Function('dec','PLANETS','items',
  'const LEVEL_LIMIT=10000; let s={}; const actualBonus=()=>1e6,auxMultiplier=()=>100;'+
  ex('const equipmentPurchaseTiers=','const clockOn=')+
  ex('const EXPEDITION_LEVELS_PER_PLANET=','function expeditionBonus')+
  ex('function expeditionLoot','function boundedMiningGold')+
  ex('const priceAt=','const cost=it=>')+
  ex('const CHALLENGE_SECONDS=','function challengeAddWork')+
  'return {challengePowers,challengeDepth,equipmentPurchaseTiers,setState:v=>{s=v},averageEquipmentLevel,price:priceAt,expeditionLoot,expeditionRate,expeditionStep,scannerFactor,expeditionReplayFactor,expeditionUnitGold,expeditionResistance}'
)(x=>x,Array(50).fill(null),items);
m.setState({'29':100});
assert.equal(m.averageEquipmentLevel(),100/30);
for(const item of items)assert.equal(m.price(item,0),19);
assert.ok(m.price(items[29],1)>m.price(items[0],1));
for(const item of [items[0],items[29]]){
  for(let lv=1;lv<9999;lv++) assert.ok(m.price(item,lv+1)>m.price(item,lv),String(lv));
}
for(const step of [m.expeditionStep,m.scannerFactor]){
  for(let lv=1;lv<10000;lv++) assert.ok(step(lv+1)>step(lv),String(lv));
}
const maxed=Object.fromEntries(items.map(([key])=>[key,10000]));
m.setState(maxed);
const challenge=m.challengePowers();
assert.ok(m.challengeDepth(challenge.auto*20+challenge.manual*60)<9900);
assert.ok(m.challengeDepth(challenge.auto*20+challenge.manual*333)>9900);
for(let lv=8000;lv<9900;lv+=100){
  assert.ok(m.price(items[0],lv+100)/m.price(items[0],lv)>1.64);
}

for(const [name,bonus,discount,clicks,boost] of [['idle',1,0,0,1],['normal',5,.15,3,2],['active',30,.25,6,3]]){
let l=0,g=0,t=0,rows=[];const reward=(i,d)=>m.expeditionLoot(d*8,d,1,bonus,bonus,0,1,i)*m.scannerFactor(l)*1.05;
const buy=()=>{while(l<10000){let c=30*m.price(items[0],l)*(1-discount);if(g<c)break;g-=c;l++}};
const speed=i=>m.expeditionRate(i)*m.expeditionStep(l)*1.15*(.65*boost+.13*clicks*boost);
for(let i=0;i<50;i++){let sec=0;for(let d=0;d<10000;d+=100){sec+=100/Math.max(.000001,speed(i));g+=reward(i,100);buy()}t+=sec;if([0,4,9,19,29,39,49].includes(i))rows.push([i+1,l,Math.round(sec)])}
let initial=l,extra=0,runs=0,milestones=[];while(l<10000&&runs<100000){extra+=Math.max(1,10000/speed(49))+8;g+=reward(49,10000);buy();runs++;for(const k of [7000,8000,9000,9500,10000])if(l>=k&&!milestones.some(x=>x[0]===k))milestones.push([k,runs,extra/3600])}
console.log(JSON.stringify({name,rows,hours:t/3600,initial,extra:extra/3600,runs,milestones,maxFinalSeconds:10000/speed(49)}));if(initial<5500||initial>6600||!Number.isFinite(extra))throw Error('progression regression');
}
// Focused-play calibration can make individual neighbors faster.
// Compare the overall curve at the recommended levels for these milestones.
const pace=i=>m.expeditionResistance(i)/m.expeditionStep(i*120);
const milestones=[0,9,19,29,39,49];
for(let i=1;i<milestones.length;i++){
  assert.ok(pace(milestones[i])>pace(milestones[i-1]),'normalized resistance at planet '+(milestones[i]+1));
}
const finalGoldRate=m.expeditionUnitGold(49)/m.expeditionResistance(49);
for(let i=0;i<49;i++){
  assert.ok(Number.isFinite(pace(i))&&pace(i)>0,'valid resistance at planet '+(i+1));
  const replayGoldRate=m.expeditionUnitGold(i)*m.expeditionReplayFactor(i,49)/m.expeditionResistance(i);
  if(replayGoldRate/finalGoldRate>1.01)throw Error('replay exploit '+i);
}
