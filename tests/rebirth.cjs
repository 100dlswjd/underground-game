// Rebirth mechanics: deterministic tests using the actual game definitions.
const assert=require('node:assert/strict');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const start=source.indexOf('const RB_STATS='),end=source.indexOf('let rbBusy=false;',start);
assert.ok(start>=0&&end>start);
const api=new Function('let s={rb:{levels:{},traits:[]}};'+source.slice(start,end)+
 'return {RB_STATS,RB_TRAITS,rbFresh,rbReward,rbCost,rbLevelCost,rbSpent,rbNormalize,rbAdvance,rbFactor,rbDuration,rbBalance,rbTitle}')();
const {RB_STATS,RB_TRAITS,rbFresh,rbReward,rbCost,rbLevelCost,rbSpent,rbNormalize,rbAdvance,rbFactor,rbDuration,rbBalance,rbTitle}=api;
assert.deepEqual([0,19,20,25,30,35,40,45,50].map(rbReward),[0,0,10,15,22,32,45,65,100]);
for(let i=20;i<50;i++)assert.ok(rbReward(i+1)>rbReward(i));
for(const d of RB_STATS){let sum=0;for(let lv=0;lv<100;lv++){assert.equal(rbLevelCost(d,lv),sum);sum+=rbCost(d,lv)}}
const prior=rbNormalize(undefined,50);assert.equal(prior.run,50);assert.equal(prior.earned,0);
const r=rbFresh();assert.equal(rbAdvance(r,1),false);assert.equal(rbAdvance(r,0),true);assert.equal(rbAdvance(r,0),false);assert.equal(r.run,1);
for(let i=1;i<50;i++)assert.equal(rbAdvance(r,i),true);
assert.equal(rbAdvance(r,49),false);assert.equal(rbReward(r.run),100);
r.earned=100;r.count=1;r.levels.gold=20;r.traits.push('legacy');
assert.equal(rbSpent(r),70);assert.equal(rbBalance({rb:r}),30);assert.equal(rbFactor('gold',{rb:r}),2);
const reset={...r,run:0};const loaded=rbNormalize(JSON.parse(JSON.stringify(reset)),50);
assert.equal(loaded.run,0);assert.equal(loaded.count,1);assert.equal(rbBalance({rb:loaded}),30);
assert.equal(rbTitle(loaded),'초월자');assert.equal(rbDuration({rb:{levels:{duration:49}}}),9);
assert.equal(rbDuration({rb:{levels:{duration:50}}}),10);
assert.equal(rbNormalize({earned:1,levels:{gold:50}},0).levels.gold||0,0);
assert.equal(rbBalance({rb:{...loaded,levels:{},traits:[]}}),100);
console.log('Rebirth formula, point budget, migration and cycle progression checks passed.');
