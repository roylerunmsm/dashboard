const LIB=(()=>{
function parseCSV(text){
 text=String(text).replace(/^﻿/,'');
 const nl=text.indexOf('\n'),first=nl>0?text.slice(0,nl):text,cnt=c=>first.split(c).length-1;
 const d=[';',',','\t'].sort((a,b)=>cnt(b)-cnt(a))[0];
 const rows=[];let row=[],f='',q=false;
 for(let i=0;i<text.length;i++){const c=text[i];
  if(q){if(c==='"'){if(text[i+1]==='"'){f+='"';i++}else q=false}else f+=c}
  else if(c==='"'&&f==='')q=true;
  else if(c===d){row.push(f);f=''}
  else if(c==='\n'){row.push(f.replace(/\r$/,''));rows.push(row);row=[];f=''}
  else f+=c}
 if(f!==''||row.length){row.push(f);rows.push(row)}
 if(!rows.length)return [];
 const h=rows.shift().map(s=>s.trim());
 return rows.filter(r=>r.length>1).map(r=>{const o={};h.forEach((k,i)=>{o[k]=r[i]});return o});
}
const num=v=>{if(typeof v==='number')return isFinite(v)?v:null;let s=String(v??'').trim();if(!s)return null;
 if(/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s))s=s.replace(/\./g,'').replace(',','.');else s=s.replace(/,(?=\d{3}\b)/g,'').replace(',','.');
 const n=parseFloat(s.replace(/[^0-9.\-]/g,''));return isNaN(n)?null:n};
function col(keys,c){const lk=keys.map(k=>String(k).toLowerCase().trim());for(const x of c){const i=lk.indexOf(x);if(i>=0)return keys[i]}for(const x of c){if(x.length<4)continue;const i=lk.findIndex(k=>k.includes(x));if(i>=0)return keys[i]}return null}
const FU=['Diésel','Gasolina','Híbrido/eléctrico'],TR=['Manual','Automática','Semi-automática'];
const fuOf=v=>{const s=String(v??'').toLowerCase();return /dies/.test(s)?0:/petrol|gasol|nafta|bencin/.test(s)?1:2};
const trOf=v=>{const s=String(v??'').toLowerCase();return /semi/.test(s)?2:/auto/.test(s)?1:0};
function build(rows,src){
 if(!rows||!rows.length)throw new Error('El archivo no tiene filas de datos.');
 const keys=[...new Set(rows.slice(0,50).flatMap(r=>Object.keys(r)))];
 const K={md:col(keys,['model','modelo','versión','version']),yr:col(keys,['year','año','ano','anio','año modelo','año de fabricación']),pr:col(keys,['price','precio','precio venta','valor','monto']),tr:col(keys,['transmission','transmisión','transmision','caja']),mi:col(keys,['mileage','kilometraje','km','millaje','recorrido']),fu:col(keys,['fueltype','fuel type','fuel','combustible']),en:col(keys,['enginesize','engine size','motor','cilindrada'])};
 if(!K.yr||!K.pr)throw new Error('No encontré las columnas de año y precio (por ejemplo "year" y "price", o "Año" y "Precio").');
 const ML=[],mi={},D={m:[],y:[],p:[],t:[],k:[],f:[],e:[]};
 for(const r of rows){const y=num(r[K.yr]),p=num(r[K.pr]);if(y==null||p==null||y<1950||y>2100||p<=0)continue;
  const m=K.md?String(r[K.md]??'').trim()||'Sin modelo':'General';if(!(m in mi)){mi[m]=ML.length;ML.push(m)}
  D.m.push(mi[m]);D.y.push(Math.round(y));D.p.push(Math.round(p));D.t.push(K.tr?trOf(r[K.tr]):0);D.k.push(K.mi?Math.max(0,Math.round(num(r[K.mi])||0)):0);D.f.push(K.fu?fuOf(r[K.fu]):0);D.e.push(K.en?(num(r[K.en])||0):0)}
 if(D.p.length<30)throw new Error('Solo encontré '+D.p.length+' ventas válidas (con año y precio). Se necesitan al menos 30.');
 return {ML,D,meta:{src:src||'Archivo',n:D.p.length,cols:Object.fromEntries(Object.entries(K).map(([k,v])=>[k,!!v]))}};
}
return {parseCSV,build,FU,TR,col,num,fuOf,trOf};
})();

const ENG=(()=>{
const SEG=['Sedán','SUV','Deportivo','Eléctrico'];
const segOf=m=>/^x\d/i.test(m)?1:/^[mz]\d/i.test(m)?2:/^i\d/i.test(m)?3:0;
function solve(A,b){const n=b.length;for(let i=0;i<n;i++){let p=i;for(let r=i+1;r<n;r++)if(Math.abs(A[r][i])>Math.abs(A[p][i]))p=r;[A[i],A[p]]=[A[p],A[i]];[b[i],b[p]]=[b[p],b[i]];const d=A[i][i]||1e-12;for(let r=0;r<n;r++){if(r===i)continue;const k=A[r][i]/d;if(!k)continue;for(let c=i;c<n;c++)A[r][c]-=k*A[i][c];b[r]-=k*b[i]}}return b.map((v,i)=>v/(A[i][i]||1e-12))}
const med=a=>{if(!a.length)return 0;const s=[...a].sort((x,y)=>x-y),h=s.length>>1;return s.length%2?s[h]:(s[h-1]+s[h])/2};
function an(X,ref,sel){
 const D=X.D,seg=X.SG||X.ML.map(segOf),N=D.p.length,idx=[];
 for(let i=0;i<N;i++){if(sel.f&&!sel.f.has(D.f[i]))continue;if(sel.t&&!sel.t.has(D.t[i]))continue;if(sel.s&&!sel.s.has(seg[D.m[i]]))continue;idx.push(i)}
 const n=idx.length,R={n};if(!n)return R;
 let rev=0,sa=0;const ps=[],ks=[];idx.forEach(i=>{rev+=D.p[i];sa+=ref-D.y[i];ps.push(D.p[i]);ks.push(D.k[i])});
 Object.assign(R,{rev,avg:rev/n,age:sa/n,kmMed:med(ks),pMed:med(ps)});
 const cnt=(fn,k)=>{const a=Array(k).fill(0);idx.forEach(i=>a[fn(i)]++);return a};
 R.fu=cnt(i=>D.f[i],3);R.tr=cnt(i=>D.t[i],3);R.sg=cnt(i=>seg[D.m[i]],4);
 R.sgRev=Array(4).fill(0);idx.forEach(i=>R.sgRev[seg[D.m[i]]]+=D.p[i]);
 const KB=[[0,1e4,'Hasta 10 mil'],[1e4,3e4,'10 a 30 mil'],[3e4,6e4,'30 a 60 mil'],[6e4,1e12,'Más de 60 mil']];R.kb=KB.map(([a,b,l])=>({l,v:idx.filter(i=>D.k[i]>=a&&D.k[i]<b).length}));
 const sp=[...ps].sort((a,b)=>a-b),q=t=>sp[Math.min(n-1,Math.floor(t*(n-1)))];
 /* rangos de precio redondeados a cuartiles */
 const rnd=v=>{const s=Math.pow(10,Math.floor(Math.log10(Math.max(v,10))));return Math.round(v/(s/2))*(s/2)};
 const cuts=[...new Set([q(.2),q(.4),q(.6),q(.8),q(.95)].map(rnd))].filter(v=>v>0);
 R.pb=[0,...cuts].map((a,j)=>{const b=cuts[j]??Infinity;return {a,b,v:idx.filter(i=>D.p[i]>=a&&D.p[i]<b).length}});
 /* modelos */
 const mc={};idx.forEach(i=>{const m=D.m[i];mc[m]=mc[m]||{n:0,r:0};mc[m].n++;mc[m].r+=D.p[i]});
 R.models=Object.entries(mc).map(([m,v])=>({m:X.ML[m],n:v.n,r:v.r,a:v.r/v.n})).sort((a,b)=>b.n-a.n);
 /* años de modelo */
 const yrs=[...new Set(idx.map(i=>D.y[i]))].sort((a,b)=>a-b);R.yrs=yrs;
 R.yf={};yrs.forEach(y=>R.yf[y]=[0,0,0]);idx.forEach(i=>R.yf[D.y[i]][D.f[i]]++);
 /* precio por antigüedad */
 const ag={};idx.forEach(i=>{const a=ref-D.y[i];ag[a]=ag[a]||{n:0,s:0};ag[a].n++;ag[a].s+=D.p[i]});
 R.ages=Object.entries(ag).map(([a,v])=>({a:+a,n:v.n,p:v.s/v.n})).sort((x,y)=>x.a-y.a);
 /* regresión log(precio) */
 const p999=sp[Math.floor(.999*(n-1))],hasK=X.meta.cols.mi,hasE=X.meta.cols.en;
 const F=i=>[1,ref-D.y[i],D.k[i]/1e4,D.e[i],D.t[i]===2?1:0,D.t[i]===1?1:0,D.f[i]===1?1:0,D.f[i]===2?1:0,seg[D.m[i]]===1?1:0,seg[D.m[i]]===2?1:0,seg[D.m[i]]===3?1:0];
 const P=11,A=Array.from({length:P},()=>Array(P).fill(0)),b=Array(P).fill(0);let used=0;
 idx.forEach(i=>{if(D.p[i]>p999)return;used++;const x=F(i),y=Math.log(D.p[i]);for(let r=0;r<P;r++){b[r]+=x[r]*y;for(let c=0;c<P;c++)A[r][c]+=x[r]*x[c]}});
 for(let r=1;r<P;r++)A[r][r]+=1e-3;
 const B=used>P+5?solve(A,b):Array(P).fill(0);R.B=B;
 R.depAge=1-Math.exp(B[1]);R.depKm=hasK?1-Math.exp(B[2]):0;
 /* recorrido anual: pendiente de km según antigüedad */
 let sx=0,sy=0,sxx=0,sxy=0;idx.forEach(i=>{const a=ref-D.y[i],k=D.k[i];sx+=a;sy+=k;sxx+=a*a;sxy+=a*k});const kpy=hasK?Math.max(0,(n*sxy-sx*sy)/Math.max(1e-9,n*sxx-sx*sx)):0;
 R.kpy=kpy;R.hold=1-Math.exp(B[1]+B[2]*kpy/1e4);
 R.manPen=1-Math.exp(-B[4]);
 /* proyección de mezcla por cohortes */
 const ages={};idx.forEach(i=>{const a=ref-D.y[i];ages[a]=(ages[a]||0)+1});
 const ymax=Math.max(...yrs);
 const proj=(fn,k)=>{const sh={},tot={};idx.forEach(i=>{const y=D.y[i];sh[y]=sh[y]||Array(k).fill(0);sh[y][fn(i)]++;tot[y]=(tot[y]||0)+1});
  Object.keys(sh).forEach(y=>sh[y]=sh[y].map(v=>v/tot[y]));
  const all=Array(k).fill(0);idx.forEach(i=>all[fn(i)]++);const allS=all.map(v=>v/n);
  const ly=yrs.filter(y=>y>ymax-5&&tot[y]>=10);let nxt=allS;
  if(ly.length>=3){nxt=Array.from({length:k},(_,c)=>{const xs=ly,ys=ly.map(y=>sh[y][c]),mx=xs.reduce((a,b)=>a+b)/xs.length,my=ys.reduce((a,b)=>a+b)/ys.length;let nu=0,de=0;xs.forEach((x,j)=>{nu+=(x-mx)*(ys[j]-my);de+=(x-mx)**2});const s=de?nu/de:0;return Math.max(0,Math.min(1,my+s*(ymax+1-mx)))});const t=nxt.reduce((a,b)=>a+b,0)||1;nxt=nxt.map(v=>v/t)}
  sh[ymax+1]=nxt;const m26=Array(k).fill(0);
  Object.entries(ages).forEach(([a,c])=>{const s=sh[ref+1-a]||allS;s.forEach((v,j)=>m26[j]+=v*c/n)});
  return {m25:allS,m26,nx:nxt}};
 R.pF=proj(i=>D.f[i],3);R.pT=proj(i=>D.t[i],3);R.pS=proj(i=>seg[D.m[i]],4);
 const dl=B[4]*(R.pT.m26[2]-R.pT.m25[2])+B[5]*(R.pT.m26[1]-R.pT.m25[1])+B[6]*(R.pF.m26[1]-R.pF.m25[1])+B[7]*(R.pF.m26[2]-R.pF.m25[2])+B[8]*(R.pS.m26[1]-R.pS.m25[1])+B[9]*(R.pS.m26[2]-R.pS.m25[2])+B[10]*(R.pS.m26[3]-R.pS.m25[3]);
 R.up=Math.exp(dl)-1;R.tk26=R.avg*(1+R.up);R.rev26=R.tk26*n;
 return R}
return {an,SEG,segOf};
})();

