import {readFileSync} from 'node:fs';
const L=readFileSync(process.argv[2],'utf8').trim().split('\n').map(JSON.parse);
for(const side of [...new Set(L.map(l=>l.side))]) for(const set of [/^7[123]/,/^[56]/,/./]){
 const S=L.filter(l=>l.side===side&&set.test(l.save)); const days=S.reduce((a,l)=>a+l.ticks/1200,0);
 console.log(`\n== ${side} ${set} saves ${S.length}, hall-days ${days}, ms ${Math.round(S.reduce((a,l)=>a+l.ms,0))}, splices ${S.reduce((a,l)=>a+l.splices,0)} ms ${Math.round(S.reduce((a,l)=>a+l.splice,0))}`);
 for(const kind of ['dwarf','tame','hostile','wild']){const r={};for(const l of S)for(const[k,v]of Object.entries(l.rows[kind]??{}))r[k]=(r[k]??0)+v;
  const g=(r.hit??0)+(r.search??0);const f=(x,d=2)=>(x??0).toFixed(d);
  console.log(kind,`ways ${g} hits ${f(100*(r.hit??0)/g,1)}% | long(true) ${r.long??0} = ${f(100*(r.long??0)/g)}% of ways, steps ${f(r.longSteps,0)} | by regions hit ${r.hitLongByRegions??0} search ${r.searchLongByRegions??0}; regionsWrong ${r.regionsWrong??0} missed ${r.longMissedByRegions??0} | over>=3 ${r.over3??0} >=10 ${r.over10??0} | over ${f(r.over,0)} on hit steps ${r.hitSteps} | lost ${f(r.lost,0)} (10+: ${r.lost10??0}, ${f(r.lost10Steps,0)}) of steps ${r.steps} = ${f(100*(r.lost??0)/r.steps)}%, 10+ ${f(100*(r.lost10Steps??0)/r.steps)}%, a hall-day ${f((r.lost??0)/days,1)} of ${f(r.steps/days,0)} | fails ${r.fail_unreachable??0} ${r.fail_too_far??0} unknown ${r.lostUnknown??0} ${r.noBest??0}`);}
 const boot=(num,den)=>{const a=S.map(l=>[l.rows.dwarf?.[num]??0,den(l.rows.dwarf??{})]);const o=[];let q=1;const rnd=()=>(q=(q*48271)%2147483647)/2147483647;for(let b=0;b<10000;b++){let x=0,y=0;for(let i=0;i<a.length;i++){const z=a[Math.floor(rnd()*a.length)];x+=z[0];y+=z[1];}o.push(100*x/y);}o.sort((a,b)=>a-b);return `${o[250].toFixed(2)} to ${o[9750].toFixed(2)}`;};
 console.log('dwarf lost % of steps', boot('lost',r=>r.steps??0),'| ten and more', boot('lost10Steps',r=>r.steps??0),'| long by regions % of ways', boot('hitLongByRegions',r=>(r.hit??0)+(r.search??0)),'| long true', boot('long',r=>(r.hit??0)+(r.search??0)));
 console.log(S.flatMap(l=>l.worst.map(w=>[w[0],l.save,w[1]])).sort((a,b)=>b[0]-a[0]).slice(0,14).map(x=>x.join(' ')).join('\n'));
}
