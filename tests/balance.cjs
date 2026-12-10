// Deterministic balanced-purchase model; not browser gameplay.
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const extract=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const price=new Function('dec','return '+extract('priceAt=',';const cost=it=>').slice(8))(x=>x);
const loot=new Function(extract('function expeditionLoot','function boundedMiningGold')+'return expeditionLoot')();
const scanner=new Function('dec',extract('const scannerPower=','const moduleSpec=')+'return scannerPower')(x=>x);
for(const bonus of [1,5,1000000]){let levels=Array(30).fill(0),gold=0,rows=[];levels[0]=1;for(let i=0;i<50;i++){for(let d=0;d<10000;d+=100){gold+=loot(800,100,1,bonus,bonus,0,1,i)*scanner(levels[2]);while(true){let k=levels.indexOf(Math.min(...levels)),c=price([],levels[k]);if(gold<c||levels[k]>=10000)break;gold-=c;levels[k]++}}if([0,4,9,19,29,39,49].includes(i))rows.push([i+1,Math.min(...levels),Math.max(...levels)])}console.log(JSON.stringify({bonus,rows}))}
