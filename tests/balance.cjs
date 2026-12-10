// Formula-level simulation: equal-level items, assumed bonuses and click/fever rates.
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const ex=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const m=new Function('dec',ex('const expeditionTarget=','function expeditionBonus')+ex('function expeditionLoot','function boundedMiningGold')+'const price='+ex('priceAt=',';const cost=it=>').slice(8)+';return {price,expeditionLoot,expeditionRate,expeditionStep,scannerFactor,expeditionReplayFactor,expeditionUnitGold,expeditionResistance}')(x=>x);
for(const [name,bonus,discount,clicks,boost] of [['idle',1,0,0,1],['normal',5,.15,3,2],['active',30,.25,6,3]]){
let l=0,g=0,t=0,rows=[];const reward=(i,d)=>m.expeditionLoot(d*8,d,1,bonus,bonus,0,1,i)*m.scannerFactor(l)*1.05;
const buy=()=>{while(l<10000){let c=30*m.price([],l)*(1-discount);if(g<c)break;g-=c;l++}};
const speed=i=>m.expeditionRate(i)*m.expeditionStep(l)*1.15*(.65*boost+.13*clicks*boost);
for(let i=0;i<50;i++){let sec=0;for(let d=0;d<10000;d+=100){sec+=100/Math.max(.000001,speed(i));g+=reward(i,100);buy()}t+=sec;if([0,4,9,19,29,39,49].includes(i))rows.push([i+1,l,Math.round(sec)])}
let initial=l,extra=0,runs=0,milestones=[];while(l<10000&&runs<100000){extra+=Math.max(1,10000/speed(49))+8;g+=reward(49,10000);buy();runs++;for(const k of [7000,8000,9000,9500,10000])if(l>=k&&!milestones.some(x=>x[0]===k))milestones.push([k,runs,extra/3600])}
console.log(JSON.stringify({name,rows,hours:t/3600,initial,extra:extra/3600,runs,milestones,maxFinalSeconds:10000/speed(49)}));if(l!==10000||initial<5700||initial>6300)throw Error('progression regression');
}
for(let i=0;i<49;i++){if(m.expeditionResistance(i+1)<=m.expeditionResistance(i))throw Error('resistance');const ratio=m.expeditionUnitGold(i)*m.expeditionReplayFactor(i,49)/m.expeditionResistance(i)/(m.expeditionUnitGold(49)/m.expeditionResistance(49));if(ratio>1.01)throw Error('replay exploit '+i+' '+ratio)}
