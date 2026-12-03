let X=null,XALL=null,R,mxK='F';
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const f=n=>Math.round(n).toLocaleString('en-US');
const pc=(v,d=1)=>(v*100).toFixed(d)+'%';
const cur=()=>(X&&X.meta.cur)||'';
const money=v=>cur()+(Math.abs(v)>=1e6?(v/1e6).toFixed(2)+'M':f(v));
const FU=LIB.FU,TR=LIB.TR,SEG=ENG.SEG,FC=['var(--te)','var(--co)','var(--seg)'],SC=['var(--te)','var(--co)','var(--seg)','var(--gr)'];
const sel={f:new Set(),t:new Set(),s:new Set()};
const ref=()=>{const v=+$('refY').value;return v>=1990&&v<=2100?v:(X?X.meta.ref:new Date().getFullYear())};

/* filtros */
const chipSet=(id,key,labels,cls)=>{$(id).innerHTML=labels.map((l,i)=>`<button class="chip" data-${key}="${i}" aria-pressed="true">${esc(l)}</button>`).join('')};
const sync=()=>{[['fF','f'],['fT','t'],['fS','s']].forEach(([id,k])=>$(id).querySelectorAll('button').forEach(c=>c.setAttribute('aria-pressed',!sel[k].size||sel[k].has(+c.dataset[k]))))};
[['fF','f',3],['fT','t',3],['fS','s',4]].forEach(([id,k,n])=>$(id).addEventListener('click',e=>{const c=e.target.closest('button');if(!c)return;const v=+c.dataset[k],s=sel[k];if(s.has(v))s.delete(v);else s.add(v);if(s.size===n)s.clear();sync();render()}));
document.querySelectorAll('[data-clear]').forEach(b=>b.addEventListener('click',()=>{sel[b.dataset.clear].clear();sync();render()}));
$('mxT').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;mxK=b.dataset.k;$('mxT').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));drawMx()});
$('refY').addEventListener('change',()=>{setup(false)});

const ring=(p,col,txt)=>{const r=34,c=2*Math.PI*r;return `<svg class="ring" viewBox="0 0 84 84"><circle cx="42" cy="42" r="${r}" fill="none" stroke="var(--gr)" stroke-width="10"/><circle cx="42" cy="42" r="${r}" fill="none" stroke="${col}" stroke-width="10" stroke-dasharray="${c*p} ${c}" transform="rotate(-90 42 42)"/><text x="42" y="48" text-anchor="middle">${txt}</text></svg>`};

/* precio por antigüedad */
const sL=$('sL'),tpL=$('tpL');
const drawL=()=>{if(!R||!R.n){sL.innerHTML='';return}const W=sL.clientWidth,H=sL.clientHeight,m={l:58,r:14,t:20,b:34};if(W<120||H<80)return;
 const ag=R.ages.filter(a=>a.n>=5),aa=ag.length?ag:R.ages,a0=aa[0].a,a1=aa.at(-1).a,na=a1-a0+1;
 const ky=1-R.hold,base=aa[0].p,fit=a=>base*Math.pow(ky,a-a0);
 const hi0=Math.max(...aa.map(a=>a.p),base);const st=Math.pow(10,Math.floor(Math.log10(hi0)));const hi=Math.ceil(hi0/(st/2))*(st/2);
 const bw=(W-m.l-m.r)/na,x=a=>m.l+(a-a0)*bw,y=v=>m.t+(1-v/hi)*(H-m.t-m.b);
 let g='';for(let v=0;v<=hi;v+=hi/4)g+=`<line x1="${m.l}" x2="${W-m.r}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${m.l-6}" y="${y(v)+4}" text-anchor="end">${cur()}${v>=1000?f(v/1000)+'k':f(v)}</text>`;
 const step=Math.ceil(na/Math.max(4,Math.floor((W-m.l)/34)));
 aa.forEach(a=>{const h=y(0)-y(a.p);g+=`<rect data-a="${a.a}" x="${x(a.a)+bw*.15}" y="${y(a.p)}" width="${bw*.7}" height="${h}" rx="2" fill="var(--te)"/>`;if((a.a-a0)%step===0)g+=`<text x="${x(a.a)+bw/2}" y="${H-16}" text-anchor="middle">${a.a}</text>`});
 g+=`<text x="${m.l+(W-m.l-m.r)/2}" y="${H-1}" text-anchor="middle">Años de antigüedad al vender</text>`;
 let pts='';for(let a=a0;a<=a1;a+=.25)pts+=`${x(a)+bw/2},${y(fit(a))} `;
 g+=`<polyline fill="none" stroke="var(--co)" stroke-width="2.5" points="${pts}"/>`;
 const la=Math.min(a1,a0+Math.max(2,Math.round(na*.3)));g+=`<text x="${x(la)+bw/2+10}" y="${y(fit(la))-12}" class="v">−${pc(R.hold)} de valor por año</text>`;
 sL.innerHTML=g;
};
const roL=new ResizeObserver(drawL);roL.observe(sL);
sL.addEventListener('pointermove',e=>{const r=e.target.closest('rect');if(!r){tpL.style.opacity=0;return}const a=R.ages.find(z=>z.a===+r.dataset.a);tpL.innerHTML=`<b>${a.a} años (modelo ${ref()-a.a})</b><br>${f(a.n)} unidades · prom. ${cur()}${f(a.p)}`;tpL.style.opacity=1;const W=sL.clientWidth,tw=tpL.offsetWidth;tpL.style.left=Math.min(W-tw,Math.max(0,+r.getAttribute('x')-tw/2))+'px';tpL.style.top=Math.max(0,+r.getAttribute('y')-52)+'px'});
sL.addEventListener('pointerleave',()=>tpL.style.opacity=0);

/* unidades por año de modelo */
const sG=$('sG'),tpG=$('tpG');
const drawG=()=>{if(!R||!R.n){sG.innerHTML='';return}const W=sG.clientWidth,H=sG.clientHeight,m={l:8,r:8,t:22,b:26};if(W<120||H<80)return;
 const yrs=R.yrs,cut=yrs.length>8?yrs[yrs.length-8]:yrs[0],grp=[];
 if(yrs.length>8){const s=[0,0,0];yrs.filter(y=>y<cut).forEach(y=>R.yf[y].forEach((v,i)=>s[i]+=v));grp.push({l:'≤'+(cut-1),v:s})}
 yrs.filter(y=>y>=cut).forEach(y=>grp.push({l:String(y),v:R.yf[y]}));
 const ser=[0,1,2].filter(i=>R.fu[i]>0),mx=Math.max(1,...grp.flatMap(g=>ser.map(i=>g.v[i])));
 const gw=(W-m.l-m.r)/grp.length,bw=Math.min(40,gw*.75/ser.length);let g=`<line x1="${m.l}" x2="${W-m.r}" y1="${H-m.b}" y2="${H-m.b}" stroke="var(--gr)"/>`;
 grp.forEach((gr,k)=>{const x0=m.l+k*gw+(gw-bw*ser.length-2*(ser.length-1))/2;g+=`<text x="${m.l+k*gw+gw/2}" y="${H-6}" text-anchor="middle" class="v">${gw<44&&gr.l.length>4?gr.l.slice(2):gr.l}</text>`;
  ser.forEach((i,j)=>{const v=gr.v[i],h=v/mx*(H-m.t-m.b),xx=x0+j*(bw+2);g+=`<rect data-t="${gr.l} · ${FU[i]}: ${f(v)} unidades" x="${xx}" y="${H-m.b-h}" width="${bw}" height="${h}" rx="2" fill="${FC[i]}"/>`;if(bw>=26&&v>0)g+=`<text x="${xx+bw/2}" y="${H-m.b-h-6}" text-anchor="middle" class="v">${f(v)}</text>`})});
 sG.innerHTML=g;$('gLeg').innerHTML=ser.map(i=>`<span><i style="background:${FC[i]}"></i>${FU[i]}</span>`).join('')};
const roG=new ResizeObserver(drawG);roG.observe(sG);
sG.addEventListener('pointermove',e=>{const r=e.target.closest('rect');if(!r){tpG.style.opacity=0;return}tpG.textContent=r.dataset.t;tpG.style.opacity=1;const W=sG.clientWidth,tw=tpG.offsetWidth;tpG.style.left=Math.min(W-tw,Math.max(0,+r.getAttribute('x')-tw/2))+'px';tpG.style.top=Math.max(0,+r.getAttribute('y')-36)+'px'});
sG.addEventListener('pointerleave',()=>tpG.style.opacity=0);

const drawMx=()=>{if(!R||!R.n)return;const P={F:[R.pF,FU],T:[R.pT,TR],S:[R.pS,SEG]}[mxK];
 $('mxB').innerHTML=P[1].map((l,i)=>{const a=P[0].m25[i],b=P[0].m26[i],d=(b-a)*100;if(a===0&&b===0)return '';return `<tr><td>${esc(l)}</td><td class="n">${pc(a)}</td><td class="n">${pc(b)}</td><td class="n ${d>0.05?'up':d<-0.05?'down':''}">${d>0?'+':''}${d.toFixed(1)} pp</td></tr>`}).join('');
 $('mxN').textContent=`Cohorte que entra al mercado en ${ref()+1} (modelo ${Math.max(...R.yrs)+1}): `+P[1].map((l,i)=>`${l} ${pc(P[0].nx[i],0)}`).join(' · ')};

const render=()=>{if(!X)return;const rf=ref();R=ENG.an(X,rf,{f:sel.f.size?sel.f:null,t:sel.t.size?sel.t:null,s:sel.s.size?sel.s:null});
 const cols=X.meta.cols,u=X.meta.unit||'km';
 if(!R.n){$('kpis').innerHTML='<div class="card kpi" style="grid-column:1/-1"><p class="empty">No hay ventas con esta combinación de filtros.</p></div>';['sRev','sAvg','sAge','tRev','tDep'].forEach(i=>$(i).textContent='–');sL.innerHTML=sG.innerHTML='';return}
 $('sRev').textContent=money(R.rev);$('sAvg').textContent=cur()+f(R.avg);$('sAge').textContent=R.age.toFixed(1);
 const df=R.fu[0]/R.n,au=(R.tr[1]+R.tr[2])/R.n;
 $('kpis').innerHTML=`<div class="card kpi"><svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true"><path d="M8 40l4-11c.8-2.2 2.4-3.4 4.6-3.4h30.8c2.2 0 3.8 1.2 4.6 3.4l4 11v8H8z" fill="none" stroke="var(--te)" stroke-width="3" stroke-linejoin="round"/><circle cx="19" cy="48" r="5" fill="var(--co)"/><circle cx="45" cy="48" r="5" fill="var(--co)"/></svg><div><div class="num">${f(R.n)}</div><div class="lab">Autos Vendidos</div></div></div>
 <div class="card kpi">${ring(df,'var(--te)',pc(df,0))}<div><div class="lab">Ventas <em>Diésel</em><small>Unidades con motor diésel</small></div><div class="num">${f(R.fu[0])}</div></div></div>
 <div class="card kpi">${ring(au,'var(--co)',cols.tr?pc(au,0):'–')}<div><div class="lab">Caja <em>Automática</em><small>Automática y semi-automática</small></div><div class="num">${cols.tr?f(R.tr[1]+R.tr[2]):'–'}</div></div></div>`;
 $('tRev').textContent=money(R.rev26);$('tRev2').textContent=`Ticket ${cur()}${f(R.tk26)} (${R.up>=0?'+':''}${pc(R.up)} por cambio de mezcla)`;
 $('tDep').textContent='−'+pc(R.hold);$('tDep2').textContent=cols.mi?`${pc(R.depAge)} por antigüedad + ${pc(R.depKm)} cada 10 mil ${u} (recorre ~${f(R.kpy)} ${u}/año)`:`${pc(R.depAge)} por año de antigüedad`;
 $('tKmH').textContent=`Unidades por ${u==='millas'?'millaje':'kilometraje'}`;$('tKmS').textContent=`Recorrido al venderse, en ${u}`;
 $('tKm').innerHTML=cols.mi?R.kb.map(k=>`<li><span>${k.l}</span><b>${f(k.v)}</b></li>`).join(''):'<li><span>El archivo no tiene columna de recorrido</span></li>';
 const tp=R.models.slice(0,10);$('top').innerHTML=tp.map((p,i)=>`<div class="${i===0?'hi':i===tp.length-1&&tp.length>1?'lo':''}"><i></i><span title="${esc(p.m)}">${esc(p.m)}</span><b>${f(p.n)} unid.</b></div>`).join('');
 $('tAvg').textContent=f(tp.reduce((a,p)=>a+p.n,0)/tp.length);
 $('gF').innerHTML=FU.map((l,i)=>{const a=R.pF.m25[i],b=R.pF.m26[i];if(!a&&!b)return '';return `<div class="gbar"><p>${l}: <b>${pc(a,0)}</b> → <b style="color:${b>=a?'var(--te)':'var(--co)'}">${pc(b,0)}</b></p><div><span class="tr"><i style="width:${a*100}%;background:${FC[i]};opacity:.45"></i></span><b style="font-size:13px;color:var(--mut)">${ref()}</b></div><div style="margin-top:3px"><span class="tr"><i style="width:${b*100}%;background:${FC[i]}"></i></span><b style="font-size:13px">${ref()+1}</b></div></div>`}).join('');
 const pm=Math.max(1,...R.pb.map(b=>b.v)),kf=v=>v>=1000?f(v/1000)+'k':f(v);
 $('hb').innerHTML=R.pb.map(b=>`<div><span>${b.b===Infinity?'Más de '+cur()+kf(b.a):b.a===0?'Hasta '+cur()+kf(b.b):cur()+kf(b.a)+'–'+kf(b.b)}</span><span class="tr"><i class="${b.v===pm?'c':''}" style="width:${b.v/pm*70}%"></i><b>${f(b.v)}</b></span></div>`).join('');
 $('sgTot').textContent=f(R.n)+' unidades';
 const sg=SEG.map((l,i)=>({l,i,v:R.sg[i],r:R.sgRev[i]})).filter(s=>s.v>0);
 $('sLeg').innerHTML=sg.map(s=>`<li><i style="background:${SC[s.i]}"></i><span style="flex:1">${esc(s.l)}</span><b>${pc(s.v/R.n)}</b></li>`).join('');
 let ac=0;const rr=70,c=2*Math.PI*rr;$('sD').innerHTML=`<circle cx="100" cy="100" r="${rr}" fill="none" stroke="var(--gr)" stroke-width="28"/>`+sg.map(s=>{const l=s.v/R.n*c,o=`<circle cx="100" cy="100" r="${rr}" fill="none" stroke="${SC[s.i]}" stroke-width="28" stroke-dasharray="${Math.max(0,l-(sg.length>1?2:0))} ${c}" stroke-dashoffset="${-ac}" transform="rotate(-90 100 100)"><title>${esc(s.l)}: ${f(s.v)}</title></circle>`;ac+=l;return o}).join('')+`<text x="100" y="96" text-anchor="middle" style="font:600 17px 'Fira Sans';fill:var(--co)">Ventas</text><text x="100" y="116" text-anchor="middle" style="font:600 13px 'Fira Sans';fill:var(--ink)">por segmento</text>`;
 $('sTb').innerHTML=sg.map(s=>`<tr><td>${esc(s.l)}</td><td class="n">${f(s.v)}</td><td class="n">${cur()}${f(s.r/s.v)}</td><td class="n">${pc(s.r/R.rev,0)}</td></tr>`).join('');
 const rv=[...R.models].sort((a,b)=>b.r-a.r).slice(0,6),rm=Math.max(1,...rv.map(m=>m.r));
 $('rv').innerHTML=rv.map((m,i)=>`<div><span>${esc(m.m)}</span><span class="tr"><i class="${i===0?'c':''}" style="width:${m.r/rm*62}%"></i><b>${money(m.r)}</b></span></div>`).join('');
 const big=R.models.filter(m=>m.n>=Math.max(10,R.n*.003)).sort((a,b)=>b.a-a.a)[0];$('rvN').textContent=big?`Mayor precio promedio: ${big.m} (${cur()}${f(big.a)} por unidad, ${f(big.n)} vendidos).`:'';
 drawMx();drawL();drawG();preds()};

/* predicciones */
const preds=()=>{const ry=ref()+1,u=X.meta.unit||'km',P=[];
 P.push([`Cada año en stock resta ~${pc(R.hold,0)} del valor`,`Un auto pierde ${pc(R.depAge)} de precio por año de antigüedad${X.meta.cols.mi?` y ${pc(R.depKm)} por cada 10 mil ${u}`:''}. Comprar con margen para ese descuento y rotar el inventario en menos de 90 días.`,'Comercial y operaciones']);
 const fd=R.pF.m26.map((v,i)=>v-R.pF.m25[i]),dn=fd.indexOf(Math.min(...fd)),upi=fd.indexOf(Math.max(...fd));
 P.push([`${FU[dn]} baja a ~${pc(R.pF.m26[dn],0)} de las ventas`,`Pasa de ${pc(R.pF.m25[dn])} a ${pc(R.pF.m26[dn])} en ${ry}; ${FU[upi].toLowerCase()} sube de ${pc(R.pF.m25[upi])} a ${pc(R.pF.m26[upi])}${upi!==2?` e híbridos/eléctricos llegan a ${pc(R.pF.m26[2])}`:''}. Ajustar las compras de stock a esta mezcla y preparar el taller.`,'Compras y taller']);
 if(X.meta.cols.tr)P.push([`Semi-automática llega a ~${pc(R.pT.m26[2],0)}`,`La caja manual cae de ${pc(R.pT.m25[0])} a ${pc(R.pT.m26[0])} y se vende ~${pc(R.manPen,0)} más barata que una semi-automática equivalente. Comprar manuales solo con descuento.`,'Compras']);
 P.push([`Ticket ${ry}: ~${cur()}${f(R.tk26)} (${R.up>=0?'+':''}${pc(R.up)})`,`Sube solo por la nueva mezcla de autos, con la misma antigüedad. Si se venden las mismas ${f(R.n)} unidades, los ingresos serían ~${money(R.rev26)} (vs ${money(R.rev)}).`,'Plan comercial']);
 const t5=R.models.slice(0,5),u5=t5.reduce((a,m)=>a+m.n,0)/R.n,r5=t5.reduce((a,m)=>a+m.r,0)/R.rev,ds=R.pS.m26[2]-R.pS.m25[2];
 P.push([`5 modelos seguirán siendo ~${pc(u5,0)} de las ventas`,`${t5.map(m=>m.m).join(', ')} suman ${pc(u5,0)} de las unidades y ${pc(r5,0)} de los ingresos: asegurar su stock.${Math.abs(ds)>=.005?` Los deportivos M/Z ${ds>0?'suben':'bajan'} de ${pc(R.pS.m25[2])} a ${pc(R.pS.m26[2])}.`:''}`,'Stock e inventario']);
 $('pH').textContent=`${P.length} predicciones para ${ry}`+(sel.f.size||sel.t.size||sel.s.size?' (según los filtros elegidos)':'');
 $('acts').innerHTML=P.map((p,i)=>`<div class="card"><span class="pn">${i+1}</span><b>${esc(p[0])}</b><p>${esc(p[1])}</p><small class="pt">${esc(p[2])}</small></div>`).join('')};

const setup=reset=>{if(!X)return;const M=X.meta;if(reset){sel.f.clear();sel.t.clear();sel.s.clear();$('refY').value=M.ref}
 chipSet('fF','f',FU);chipSet('fT','t',TR);chipSet('fS','s',['Sedán','SUV','Deportivo','Eléctrico']);sync();
 const ry=ref()+1;$('tRevH').textContent=`Ingresos ${ry}`;$('mxY').textContent=ry;$('lSub').textContent=`Antigüedad = ${ref()} menos el año de modelo · línea: valor que se pierde cada año`;
 const yrs=X.D.y,ymin=yrs.length?Math.min(...yrs):'–',ymax=yrs.length?Math.max(...yrs):'–';
 $('hSub').textContent=`${M.src} · ${f(M.n)} autos vendidos · años de modelo ${ymin}–${ymax} · Predicciones ${ry}`;
 $('ft1').innerHTML=`Fuente: <b>${esc(M.src)}</b>, ${f(M.n)} ventas, ${f(M.nm)} modelos. Montos en soles (S/) y recorrido en km. El histórico BMW se convirtió de libras a soles (S/ 4.55 por £) y de millas a km.`;
 render()};

/* ===== Datos desde Supabase ===== */
let DB=null;
const FX={m:'',s:'',v:'',h:''};
const msg=(t,err)=>{$('msg').textContent=t;$('msg').className='msg'+(err?' err':'')};

const opts=(arr,first)=>`<option value="">${first}</option>`+arr.map(o=>`<option value="${o.id}">${esc(o.n)}</option>`).join('');
function poblarFiltrosExtra(){
 const keep=[$('xMarca').value,$('xSuc').value,$('xVen').value];
 $('xMarca').innerHTML=opts(DB.marcas,'Todas');$('xSuc').innerHTML=opts(DB.sucursales,'Todas');$('xVen').innerHTML=opts(DB.vendedores,'Todos');
 [$('xMarca'),$('xSuc'),$('xVen')].forEach((s,i)=>{if([...s.options].some(o=>o.value===keep[i]))s.value=keep[i]});
}
function construirX(reset){
 const d=DB.D,mods=Object.fromEntries(DB.modelos.map(m=>[m.id,m])),mar=Object.fromEntries(DB.marcas.map(m=>[m.id,m.n]));
 const marcasVend=new Set(d.mid.map(id=>mods[id]&&mods[id].mc));const multi=marcasVend.size>1;
 const mIdx={},ML=[],SG=[],D={m:[],y:[],p:[],t:[],k:[],f:[],e:[]};let fmax=0;
 for(let i=0;i<d.p.length;i++){const mo=mods[d.mid[i]];if(!mo)continue;
  const fy=d.fv[i]?+d.fv[i].slice(0,4):0;if(fy>fmax)fmax=fy;
  if(FX.m&&mo.mc!=FX.m)continue;if(FX.s&&d.su[i]!=FX.s)continue;if(FX.v&&d.ve[i]!=FX.v)continue;
  if(FX.h==='h'&&!d.h[i])continue;if(FX.h==='n'&&d.h[i])continue;
  if(!(mo.id in mIdx)){mIdx[mo.id]=ML.length;ML.push(multi?`${mar[mo.mc]} ${mo.n}`:mo.n);SG.push(mo.sg-1)}
  D.m.push(mIdx[mo.id]);D.y.push(d.y[i]);D.p.push(+d.p[i]);D.t.push(d.t[i]);D.k.push(d.k[i]);D.f.push(d.f[i]);D.e.push(+d.e[i]||0)}
 const partes=[];if(FX.m)partes.push(mar[FX.m]);if(FX.s)partes.push($('xSuc').selectedOptions[0].text);if(FX.v)partes.push('Vendedor: '+$('xVen').selectedOptions[0].text);
 if(FX.h)partes.push(FX.h==='h'?'solo históricas':'solo registradas en la app');
 X={ML,SG,D,meta:{src:'Base de datos'+(partes.length?' ('+partes.join(', ')+')':''),n:D.p.length,nm:ML.length,cols:{md:true,yr:true,pr:true,tr:true,mi:true,fu:true,en:true},cur:'S/ ',unit:'km',ref:fmax||new Date().getFullYear()}};
 $('sStock').textContent=f(DB.stock||0);
 setup(reset);
}
async function cargarDashboard(reset){
 msg('Cargando datos…');
 const {data,error}=await sb.rpc('datos_dashboard');
 if(error){msg('No se pudieron cargar los datos: '+traducirError(error),true);return}
 DB=data;poblarFiltrosExtra();construirX(reset!==false);msg('');
}
[['xMarca','m'],['xSuc','s'],['xVen','v'],['xHis','h']].forEach(([id,k])=>$(id).addEventListener('change',e=>{FX[k]=e.target.value;construirX(false)}));
$('bRefrescar').addEventListener('click',()=>cargarDashboard(false));
