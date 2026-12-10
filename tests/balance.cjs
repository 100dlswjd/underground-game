// node tests/balance.cjs — approximate deterministic economy test, not browser gameplay.
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const extract=(a,b)=>{let i=source.indexOf(a),j=source.indexOf(b,i);if(i<0||j<0)throw Error(a);return source.slice(i,j)};
const planets=new Function(extract('const PLANETS=',',LAST_PLANET=')+';return PLANETS')();
const priceAt=new Function('dec','decLog','auxByKey','const '+extract('priceAt=',';const cost=it=>')+';return priceAt')(x=>x,x=>10**x,{});
const scanner=new Function('dec','decLog',extract('const scannerPower=','const moduleSpec=')+'return scannerPower')(x=>x,x=>10**x);
const {expeditionResistance:R,expeditionPace:cap}=new Function(extract('const expeditionResistance=','const firstExploreLimited=')+'return {expeditionResistance,expeditionPace}')();
const biomes=new Function('PLANETS',extract('const biomes=','const softSpeed=')+'return biomes')(planets);
const keys=['drill','motor','scanner','gear','turbo','ai','quantum','piston','reactor','gravityDrive'];
function simulate(clicks,scale){
let v=Object.fromEntries(keys.map(k=>[k,0]));v.drill=1;let gold=0,rows=[];
for(let i=0;i<planets.length;i++){
let d=0,t=0;const b=biomes[i],bonus=1+scale*Math.log1p(i),gb=1+scale*i;
function power(w){let n=w.drill,m=n<=12?.5+(n-1)*.5/11:n<=24?1+(n-12)*.35/12:n<=30?1.35+(n-24)*.15/6:1.5*Math.exp(Math.min(100,(n-30)*.0153));let g=0,a=0;for(const [k,z] of [['gear',.009],['turbo',.010],['ai',.011],['quantum',.012],['piston',.007],['reactor',.008],['gravityDrive',.009]])if(w[k]){g+=(w[k]-1)*z;a+=.25}const auto=(w.motor?(1.7+w.motor*.046)*(1+a)*Math.exp(Math.min(100,g*.85))*.5*b.auto:0);return (clicks*Math.max(m*b.manual,auto/6)+auto)*bonus/R(i)}
let start=power(v);
while(d<9999.999&&t<86400){
for(let k=0;k<200;k++){let best=null,score=0,old=power(v);for(const key of keys){let c=priceAt([key],v[key]);if(c>gold)continue;let w={...v,[key]:v[key]+1};let gain=key==='scanner'?Math.log(scanner(w.scanner)/scanner(v.scanner))*.5:Math.log(power(w)/old);if(gain/c>score){best=key;score=gain/c}}if(!best)break;gold-=priceAt([best],v[best]);v[best]++}
let speed=Math.min(cap(i)*3,power(v)),dt=Math.min(100,(10000-d)/speed,86400-t,100/Math.max(speed,1e-100)),dist=speed*dt;d+=dist;t+=dt;gold+=dist*3*1.5**i*(1+Math.exp(-i/3))*Math.min(8,4.49*(1+(d/10000)**2))*1.3*scanner(v.scanner)*(1+Math.log1p(Math.log1p(gb-1)))/Math.min(b.manual,b.auto);
}
rows.push({planet:i+1,name:planets[i].name,seconds:t,depth:Math.round(d),start:+start.toPrecision(3),end:+power(v).toPrecision(3),scanner:v.scanner,drill:v.drill,motor:v.motor});if(d<9999.999)break;
}return rows}
const results=[['idle-assisted',.2,2],['normal',3,2],['active',6,2]].map(([name,c,b])=>({name,rows:simulate(c,b)}));console.log(JSON.stringify(results,null,2));