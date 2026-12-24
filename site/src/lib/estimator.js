/* Build budget page: the cost model, the drawing and the controls.
   Prices are in src/content/build-budget.json, text is in src/content/estimator/<lang>.json. */
import D from '../content/build-budget.json';

const { finishes: FIN, underRoof: OUT, planning: PLAN, reserve: CONT, buildingPermit: PERMIT, lots: LOT, pools: POOL, florida: FL, floridaFeeRange: FEE_RANGE, impactFees2019: IMP, divisionPrice: DIV, states: ST, stages: STAGE, adjust: ADJ } = D;

/** Cost factor for a place. Central Florida is 1. */
export const factor = (s) => {
  if (s.st === 'FL') return FL[s.fl][0];
  const [, div, army, guides] = ST[s.st];
  const v = [army / ST.FL[2], guides];
  if (DIV[div]) v.push(DIV[div] / DIV.SA);
  return v.reduce((x, y) => x + y) / v.length;
};
// Smaller homes cost more per square foot. Our estimate, no published source.
const sizeAdj = (sf) => (3000 / sf) ** 0.1;
// Orange County impact fees by size, suburban lot.
const orange = (sf) => 3561 + (sf <= 1200 ? 9424 : sf <= 2000 ? 11983 : sf <= 3500 ? 14785 : 15462) + (sf < 2000 ? 8829 : sf < 2500 ? 9513 : sf < 3000 ? 11402 : sf < 4000 ? 12015 : 9584);
const rnd = (n) => { const p = n >= 1e5 ? 5000 : 1000; return Math.round(n / p) * p; };
const mid = (v) => (v[0] + v[1]) / 2;

/** Drawings and engineering together, a planning allowance read between the smallest and largest home. */
const planning = (sf, [a, b]) => a + ((b - a) * (sf - PLAN.sizes[0])) / (PLAN.sizes[1] - PLAN.sizes[0]);

/** lines: house, under roof, pool, lot, design and fees, reserve. Each is [low, high]. */
export function calc(s) {
  const k = factor(s) * ADJ, f = FIN[s.fin], a = sizeAdj(s.sf);
  const R = (l, h) => [rnd(l), rnd(h)], m = (v, q) => R(v[0] * q, v[1] * q);
  const rate = [f.lo * k * a, f.hi * k * a];
  const house = m(rate, s.sf), out = m(OUT, s.out * k), pool = m(POOL[s.pool], k), site = m(LOT[s.lot], k);
  const g = s.st === 'FL' ? FL[s.fl][1] : 0, fee = g === 'orange' ? orange(s.sf) : g;
  const imp = s.st === 'FL' ? [fee ?? FEE_RANGE[0], fee ?? FEE_RANGE[1]] : IMP[s.st] ? [IMP[s.st], IMP[s.st] * D.impactFeeGrowth] : D.impactFeesUnsurveyed;
  const soft = [0, 1].map((i) => rnd(imp[i] + PERMIT[i]) + rnd(planning(s.sf, i ? PLAN.high : PLAN.low)));
  const hard = [0, 1].map((i) => house[i] + out[i] + pool[i] + site[i]);
  const lines = [house, out, pool, site, soft, R(hard[0] * CONT[0], hard[1] * CONT[1])];
  return { rate, house, lines, total: [0, 1].map((i) => lines.reduce((t, l) => t + l[i], 0)) };
}

/** Number formats for a language: num, usd and rg (a low to high range). */
export function formats(pt) {
  const num = (n, d = 0) => n.toLocaleString(pt ? 'pt-BR' : 'en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const usd = (n) => { const m = n >= 999500, v = m ? num(n / 1e6, 2) : num(n / 1000); return pt ? `US$ ${v} ${m ? 'mi' : 'mil'}` : `$${v}${m ? 'M' : 'K'}`; };
  const rg = (v) => {
    const a = usd(v[0]), b = usd(v[1]);
    if (!pt) return `${a} to ${b}`;
    return `${a.split(' ')[2] === b.split(' ')[2] ? a.replace(/ mil?$/, '') : a} a ${b.replace('US$ ', '')}`;
  };
  return { num, usd, rg };
}

/** The home the page opens with. */
export const DEF = { sf: 3000, fin: 1, out: 750, st: 'FL', fl: 'orange', lot: 'typ', pool: 'none', bud: 1000000 };

export function initEstimator(root) {
  const $ = (i) => document.getElementById('bb-' + i);
  const L = JSON.parse(document.getElementById('bb-text').textContent), pt = root.dataset.lang === 'pt', { num, usd, rg } = formats(pt);
  const fill = (x, v) => x.replace(/\{(\w+)\}/g, (_, k) => v[k]);
  const area = (n) => pt ? `${num(n)} pés² (${num(n * 0.092903)} m²)` : `${num(n)} sq ft`;
  const fin = (i) => L.finishes[i][0], low = (x) => x.toLowerCase();
  let s = { ...DEF };
  const place = () => s.st === 'FL' ? L.places[s.fl] + (pt ? '' : ', Florida') : ST[s.st][0];

  // Tabs. On wide screens the controls stay beside every tab.
  const T = ['estimate', 'breakdown', 'budget'];
  const tab = (t) => {
    if (!T.includes(t)) t = T[0];
    $('ctl').dataset.tab = t;
    T.forEach((x) => { const b = $('t-' + x), on = x === t; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; $(x).hidden = !on; });
  };
  const go = (t) => { tab(t); if ($('art').getBoundingClientRect().bottom < 0) scrollTo({ top: $('art').getBoundingClientRect().bottom + scrollY - 72, behavior: 'instant' }); };
  T.forEach((x, i) => {
    $('t-' + x).onclick = () => go(x);
    $('t-' + x).onkeydown = (e) => { const n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i + 2 : -1; if (n >= 0) { go(T[n % 3]); $('t-' + T[n % 3]).focus(); } };
  });
  tab(T[0]);

  ['sf', 'fin', 'out', 'bud'].forEach((i) => ($(i).oninput = (e) => { s[i] = +e.target.value; draw(); }));
  ['st', 'fl'].forEach((i) => ($(i).onchange = (e) => { s[i] = e.target.value; draw(); }));
  ['lot', 'pool'].forEach((i) => ($(i).onclick = (e) => { const k = e.target.dataset.k; if (k) { s[i] = k; draw(); } }));
  $('reset').onclick = () => { s = { ...DEF }; draw(); $('msg').textContent = ''; };

  /** Largest home the budget covers at a finish, using the middle of the range. */
  function fits(f) {
    const t = (sf) => mid(calc({ ...s, sf, fin: f }).total);
    if (t(1000) > s.bud) return 0;
    let a = 600, b = 15000;
    for (let i = 0; i < 30; i++) { const m = (a + b) / 2; t(m) > s.bud ? (b = m) : (a = m); }
    return Math.floor(a / 50) * 50;
  }

  function art(){
   const W=$('art').clientWidth||360,H=Math.round(Math.max(190,Math.min(330,W*.3))),G=H-34,u=Math.min(W/150,(G-18)/40),f=s.fin,o=[];$('art').setAttribute('height',H);
   const R=(x,y,w,h,c)=>o.push(`<rect x="${(X+x*u).toFixed(1)}" y="${(G-(y+h)*u).toFixed(1)}" width="${(w*u).toFixed(1)}" height="${(h*u).toFixed(1)}" fill="${c}"/>`),P=(p,c)=>o.push(`<path d="M${p.map(([x,y])=>(X+x*u).toFixed(1)+' '+(G-y*u).toFixed(1)).join('L')}Z" fill="${c}"/>`);
   const wall=['#e6dcc9','#e9e0cf','#ece4d5','#eee7da'][f],shade=['#d2c5ae','#d6c9b3','#cdbea5','#cbbba1'][f],roof=['#9a8b78','#8a7a66','#75685a','#6b5f52'][f],glass='#8fb0b5',dark='#f6f1e7',wood='#8b6440';
   const two=s.sf>=2800,fw=30+(two?s.sf*.0085:s.sf*.0125),cars=s.out>=1100?3:s.out>=400?2:s.out>=200?1:0,gw=cars*11+(cars?3:0),lan=s.out>=600?14:0,tot=fw+gw+lan,X=W/2-tot*u/2,h1=f>1?11:9.5;
   o.push(`<rect y="${G}" width="${W}" height="${H-G}" fill="#b7b391"/>`);
   // Italian cypress: a slim spindle with a slightly uneven edge, the right side in shade
   const cyp=(x,h)=>{const w=h*.085,q=[[.045,.4],[.1,.78],[.17,.9],[.25,1],[.33,.94],[.42,.95],[.51,.82],[.6,.78],[.69,.62],[.78,.5],[.87,.3],[.94,.16]],at=(d,[t,k],i)=>[X+(x+d*w*(k+(i%2?.05:-.03)*d))*u,G-t*h*u],n=v=>v.map(c=>c.toFixed(1)).join(' '),
    side=(d)=>{const p=q.map((k,i)=>at(d,k,i));return p.map((c,i)=>i<p.length-1?`Q${n(c)} ${n([(c[0]+p[i+1][0])/2,(c[1]+p[i+1][1])/2])}`:`Q${n(c)} ${n([X+x*u,G-h*u])}`).join('')},foot=n([X+x*u,G-.035*h*u]);
    R(x-.35,0,.7,h*.06,'#7a6550');o.push(`<path d="M${foot}${side(-1)}L${foot}Z" fill="#6f7a5b"/><path d="M${foot}${side(1)}Q${n([X+(x-w*.35)*u,G-.5*h*u])} ${foot}Z" fill="#59644a"/>`)};
   [[-6.5,21],[-11.5,28],[-16,23.5],[tot+7,25],[tot+11.5,19]].forEach(([x,h])=>{const c=X+x*u,e=h*.1*u;if(c-e>0&&c+e<W)cyp(x,h)});
   const win=(x,y,w,h)=>{R(x,y,w,h,glass);R(x+w/2-.15,y,.3,h,dark)},gable=(x,w,y,p)=>{P([[x-1.5,y],[x+w/2,y+p],[x+w+1.5,y]],roof)},hip=(x,w,y,p)=>P([[x-1.5,y],[x+p*1.3,y+p],[x+w-p*1.3,y+p],[x+w+1.5,y]],roof),flat=(x,w,y)=>{R(x-2.5,y,w+5,1.5,roof);R(x-2.5,y-.35,w+5,.35,wood)};
   const g0=lan+fw;
   if(lan){R(0,0,lan,h1-1.5,'#b8a88f');win(8,0,5,7);R(.5,0,1,h1-1.5,shade);f>1?flat(1,lan-2,h1-1.5):P([[-1.5,h1-1.5],[4,h1+2.5],[lan,h1+2.5],[lan,h1-1.5]],roof)}
   if(cars){const gh=f>1?10:9;R(g0,0,gw,gh,shade);for(let i=0;i<cars;i++)R(g0+2+i*11,0,9,7.2,f>1?wood:'#efe9db');if(f<2)for(let i=0;i<cars;i++)[2.4,4.8].forEach(y=>R(g0+2+i*11,y,9,.2,shade));f>1?flat(g0,gw,gh):hip(g0,gw,gh,5)}
   R(lan,0,fw,h1,wall);const n=Math.max(2,Math.round(fw/13)),b=fw/(n+1),dx=lan+b*(Math.floor((n+1)/2)+.5);
   for(let i=0;i<=n;i++){const x=lan+b*(i+.5);if(Math.abs(x-dx)<.1)continue;f>1?win(x-b*.37,.6,b*.74,9):f?win(x-2.6,2.2,5.2,5.6):win(x-1.9,2.8,3.8,4.4)}
   if(two){const uw=fw*(f>1?.62:.72),ux=lan+(fw-uw)/2+(f>1?-fw*.08:0),h2=f>1?10:8.5;f>1?flat(lan,fw,h1):hip(lan,fw,h1,3.5);const y=h1+(f>1?1.5:2);R(ux,y,uw,h2,f>1?shade:wall);const m=Math.max(2,Math.round(uw/(f>1?12:10)));for(let i=0;i<m;i++){const c=ux+uw*(i+.5)/m;f>1?win(c-uw/m*.36,y+1,uw/m*.72,7.5):win(c-2,y+2,4,4.6)}f>1?flat(ux,uw,y+h2):hip(ux,uw,y+h2,6)}else f>1?flat(lan,fw,h1):hip(lan,fw,h1,7);
   if(f==1){gable(dx-6.5,13,h1,6);R(dx-6.5,0,13,h1+.1,wall);win(dx-5.3,2,2.4,6);win(dx+2.9,2,2.4,6)}
   if(f>1){const t=f>2?h1+(two?17:7):h1+(two?0:4);R(dx-5.5,0,11,t,'#8f8674');for(let y=2;y<t;y+=2)R(dx-5.5,y,11,.18,'#746c5d');if(!two||f>2)flat(dx-5.5,11,t)}
   R(dx-1.8,0,3.6,f>1?9:7,wood);R(dx+1,3.2,.35,.9,glass);
   if(f>2){win(lan+1,.6,4,9);R(lan+fw-1.5,0,1.5,h1+3,'#8f8674')}
   const px=lan+fw*.2;R(px-.55,0,1.1,4.7,'#4a4a4a');o.push(`<circle cx="${X+px*u}" cy="${G-5.3*u}" r="${.65*u}" fill="#4a4a4a"/>`);
   if(s.pool!='none'){const w=(s.pool=='cus'?46:30)*u,x=W/2-w/2;o.push(`<path d="M${x+8} ${G+9}H${x+w-8}L${x+w} ${G+25}H${x}Z" fill="#6fb3bd" stroke="#e6dfcf" stroke-width="2"/>`)}
   $('art').innerHTML=o.join('');
  }

  const bar = (n, v, max, on, txt) => `<div class="r${on ? ' on' : ''}"><span><span>${n}</span><b>${txt}</b></span><span class="t"><i style="left:${(v[0] / max) * 100}%;width:${Math.max(0.8, ((v[1] - v[0]) / max) * 100)}%"></i></span></div>`;

  function draw() {
    const c = calc(s), set = (i, t) => ($(i).textContent = t), tm = mid(c.total);
    ['sf', 'fin', 'out', 'bud', 'st', 'fl'].forEach((i) => ($(i).value = s[i]));
    ['lot', 'pool'].forEach((i) => $(i).querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === s[i]))));
    $('flw').hidden = s.st !== 'FL';
    set('v-sf', area(s.sf)); set('v-fin', fin(s.fin)); $('fin').setAttribute('aria-valuetext', fin(s.fin)); set('n-fin', L.finishes[s.fin][1]);
    set('v-out', s.out ? area(s.out) : L.none); set('n-lot', L.lots[s.lot][1]); set('v-bud', usd(s.bud));
    set('house', rg(c.house)); set('total', rg(c.total));
    const vars = { sf: area(s.sf), finish: low(fin(s.fin)), under: area(s.out), pool: L.pools[s.pool] };
    const rows = c.lines.map((v, i) => ({ v, i, p: (mid(v) / tm) * 100 })).filter((r) => r.v[1] > 0);
    set('sel', `${area(s.sf)}, ${fin(s.fin)}, ${place()}`);
    $('mix').innerHTML = rows.map((r) => `<i class="c${r.i}" style="width:${r.p}%"></i>`).join('');
    $('lines').innerHTML = rows.map((r) => `<div class="r"><span><span><i class="k c${r.i}"></i>${L.lines[r.i][0]}</span><b>${rg(r.v)}</b></span><span><small>${fill(L.lines[r.i][1], vars)}</small><small>${r.p < 1 ? L.under1 : Math.round(r.p) + '%'}</small></span></div>`).join('') + `<div class="r sum"><span><b>${L.whole}</b><b>${rg(c.total)}</b></span></div>`;
    const M = [], swap = (f) => fill(L.moves.finish, { a: pt ? low(fin(f)) : fin(f), b: low(fin(s.fin)) });
    if (s.fin < 3) M.push([swap(s.fin + 1), { fin: s.fin + 1 }]);
    if (s.fin) M.push([swap(s.fin - 1), { fin: s.fin - 1 }]);
    if (s.sf <= 7500) M.push([L.moves.more, { sf: s.sf + 500 }]);
    if (s.sf >= 1500) M.push([L.moves.less, { sf: s.sf - 500 }]);
    if (s.pool !== 'cus') M.push([s.pool === 'none' ? L.moves.addPool : L.moves.upPool, { pool: 'cus' }]);
    if (s.lot !== 'hard') M.push([L.moves.lot, { lot: 'hard' }]);
    const V = M.map(([n, o]) => [n, mid(calc({ ...s, ...o }).total) - tm]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])), vm = Math.abs(V[0][1]);
    $('moves').innerHTML = V.map(([n, v]) => bar(n, [0, Math.abs(v)], vm, false, fill(v < 0 ? L.saves : L.adds, { v: usd(Math.round(Math.abs(v) / 5000) * 5000) }))).join('');
    const F = FIN.map((_, i) => calc({ ...s, fin: i }).house);
    $('tiers').innerHTML = F.map((v, i) => bar(fin(i), v, F[3][1], i === s.fin, rg(v))).join('');
    const per = (n) => (pt ? 'US$ ' : '$') + num(Math.round(n / 5) * 5);
    set('rate', fill(L.rate, { a: per(c.rate[0]), b: per(c.rate[1]) }));
    const Q = FIN.map((_, i) => fits(i)), qm = Math.max(...Q, 1);
    $('rev').innerHTML = Q.map((q, i) => bar(fin(i), [0, q], qm, i === s.fin, q ? fill(L.about, { v: area(q) }) : fill(L.small, { v: area(1000) }))).join('');
    art();
  }

  $('copy').onclick = async () => {
    const c = calc(s), t = [L.copyHead, `${area(s.sf)}, ${fin(s.fin)}, ${place()}`, ...c.lines.flatMap((v, i) => (v[1] ? [`${L.lines[i][0]}: ${rg(v)}`] : [])), `${L.copyTotal}: ${rg(c.total)}`, 'Maneda Design Studios, ' + location.host + location.pathname].join('\n');
    try { await navigator.clipboard.writeText(t); $('msg').textContent = L.copied; } catch { $('msg').style.whiteSpace = 'pre-line'; $('msg').textContent = t; }
  };

  const sm = STAGE.reduce((t, x) => t + x, 0);
  $('stages').innerHTML = STAGE.map((v, i) => bar(L.stages[i], [0, v], STAGE[0], false, Math.round((v / sm) * 100) + '%')).join('');
  draw();
  let lw = $('art').clientWidth;
  new ResizeObserver(() => { const w = $('art').clientWidth; if (w !== lw) { lw = w; art(); } }).observe($('art'));
}
