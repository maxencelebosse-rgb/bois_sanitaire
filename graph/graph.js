if(typeof d3==='undefined'){document.getElementById('stage').textContent='La bibliothèque du réseau n’a pas pu être chargée. Les fiches et les liens « Produits et ouvrages » restent accessibles.';}else{
const REF = 2026.92; // 2 décembre 2026
const LEVEL = {A:'Source primaire relue',B:'Source primaire identifiée',C:'Preuve indirecte ou à vérifier',D:'Documentation lacunaire'};
const PAL = ['#17675f','#b85a16','#3b6fb6','#8a5a9e','#5f7f3a','#7a7a7a','#c62828'];
const fams = [...new Set(DATA.nodes.map(n=>n.famLabel))];
const famColor = Object.fromEntries(fams.map((f,i)=>[f,PAL[i%PAL.length]]));
const modesAll = [...new Set(DATA.nodes.flatMap(n=>n.modes))].sort();
const byId = Object.fromEntries(DATA.nodes.map(n=>[n.id,n]));
const $ = id => document.getElementById(id);
const el = (tag,text,cls) => { const x=document.createElement(tag); if(text!=null) x.textContent=text; if(cls) x.className=cls; return x; };
const fmtY = y => { const yy=Math.floor(y); const m=Math.round((y-yy)*12); return m>0? yy+' · '+['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'][Math.min(m,11)] : String(yy); };

let selected = null, view = 'net';
const state = { q:'', fam:'', mode:'', kind:'', year:2026, onlyYr:false, market:true, regulation:true, site:false };

// Remplissage des filtres
fams.forEach(f=>$('fam').append(el('option',f)));
modesAll.forEach(m=>$('mode').append(el('option',m)));
fams.forEach(f=>{ const c=el('span',null,'chip'); const d=el('span',null,'dot'); d.style.background=famColor[f]; c.append(d,f); $('famChips').append(c); });
$('legend').append(el('div','Lecture','muted'));
[['Substance (cercle plein)','sub'],['Classe ou famille (anneau)','classe']].forEach(([t,k])=>{const r=el('div',null,'row');const s=el('span',null,'dot');if(k==='classe'){s.style.border='2px solid #193b4b';s.style.background='#fff';}else s.style.background='#193b4b';r.append(s,t);$('legend').append(r);});
$('legend').append(el('div','Taille : niveau de preuve (plus grand = B, source primaire identifiée). Gris pointillé : plage provisoire ou approximative.','muted'));
$('legend').append(el('div','Fin non établie : bord droit pointillé et flèche →','muted'));
$('legend').append(el('div','Niveaux : A 100 % · B 85 % · C 70 % · D 55 % · ? 55 %','muted'));

// Filtres
function visible(n){
  if(state.fam && n.famLabel!==state.fam) return false;
  if(state.mode && !n.modes.includes(state.mode)) return false;
  if(state.kind){
    const hasKind=(n.periods||[]).some(p=>p.kind===state.kind)||(n.milestones||[]).some(m=>m.kind===state.kind);
    if(!hasKind) return false;
  }

  return true;
}
function covers(n,y){ return n.periods.some(p=>y>=p.s && y<=p.e); }
function inYr(n){ if(!state.onlyYr) return true; return covers(n,state.year); }
function dimmed(n){ return !(covers(n,state.year)) && state.year!=2026 ? true : false; }

// ---------- Réseau ----------
const svg = d3.select('#net');
const g = svg.append('g');
svg.call(d3.zoom().scaleExtent([.4,4]).on('zoom',e=>g.attr('transform',e.transform)));
let sim=null, nodeSel=null, linkSel=null, labelSel=null;
const nodesN = DATA.nodes.map(n=>({...n}));
const linksN = DATA.links.map(([a,b])=>({source:a,target:b}));
const rad = n => n.kind==='classe' ? 13 : ({B:11,A:11,C:8,D:6}[n.level]||8);
function famX(f){ const i=fams.indexOf(f); const a=2*Math.PI*i/fams.length; return Math.cos(a); }
function famY(f){ const i=fams.indexOf(f); const a=2*Math.PI*i/fams.length; return Math.sin(a); }

function buildNet(){
  const W=$('stage').clientWidth, H=$('stage').clientHeight;
  svg.attr('viewBox',[0,0,W,H]);
  g.selectAll('*').remove();
  linkSel = g.append('g').attr('stroke','#9fb3ba').attr('stroke-opacity',.55).selectAll('line').data(linksN).join('line').attr('stroke-width',1);
  const ng = g.append('g');
  nodeSel = ng.selectAll('g').data(nodesN).join('g').attr('class','node').attr('tabindex',0)
    .on('click',(e,d)=>select(d.id))
    .on('mouseenter',(e,d)=>hover(d)).on('mouseleave',()=>hover(null))
    .on('keydown',(e,d)=>{ if(e.key==='Enter') select(d.id); });
  nodeSel.append('circle')
    .attr('r',d=>rad(d))
    .attr('fill',d=>d.kind==='classe'?'#fff':famColor[d.famLabel])
    .attr('stroke',d=>d.kind==='classe'?'#193b4b':'#fff').attr('stroke-width',d=>d.kind==='classe'?2.2:1.5)
    .attr('stroke-dasharray',d=>(d.periods.some(p=>p.prov))?'3 2':null);
  labelSel = nodeSel.append('text').text(d=>d.label.length>30?d.label.slice(0,28)+'…':d.label)
    .attr('x',d=>rad(d)+4).attr('y',4).attr('font-size',d=>d.kind==='classe'?12:11)
    .attr('font-weight',d=>d.kind==='classe'?700:400).attr('fill','#193b4b');
  nodeSel.call(d3.drag().on('start',(e,d)=>{ if(!e.active) sim.alphaTarget(.3).restart(); d.fx=d.x; d.fy=d.y; })
    .on('drag',(e,d)=>{ d.fx=e.x; d.fy=e.y; }).on('end',(e,d)=>{ if(!e.active) sim.alphaTarget(0); d.fx=null; d.fy=null; }));
  sim = d3.forceSimulation(nodesN)
    .force('link', d3.forceLink(linksN).id(d=>d.id).distance(d=>d.source.kind==='classe'||d.target.kind==='classe'?70:50).strength(.35))
    .force('charge', d3.forceManyBody().strength(-170))
    .force('collide', d3.forceCollide(d=>rad(d)+10))
    .force('fx', d3.forceX(d=>famX(d.famLabel)*Math.min(W,H)*.33+W/2).strength(.09))
    .force('fy', d3.forceY(d=>famY(d.famLabel)*Math.min(W,H)*.33+H/2).strength(.09))
    .on('tick',()=>{
      linkSel.attr('x1',d=>d.source.x).attr('y1',d=>d.source.y).attr('x2',d=>d.target.x).attr('y2',d=>d.target.y);
      nodeSel.attr('transform',d=>`translate(${d.x},${d.y})`);
    });
  applyFilters();
}
function hover(d){
  if(!d){ applyFilters(); return; }
  const nb=new Set([d.id]); linksN.forEach(l=>{ if(l.source.id===d.id) nb.add(l.target.id); if(l.target.id===d.id) nb.add(l.source.id); });
  nodeSel.attr('opacity',n=>nb.has(n.id)?1:.12);
  linkSel.attr('stroke-opacity',l=>(l.source.id===d.id||l.target.id===d.id)?.9:.04);
}
function applyFilters(){
  if(!nodeSel) return;
  nodeSel.attr('display',n=>visible(n)?null:'none');
  nodeSel.attr('opacity',n=>{ if(!visible(n)) return 0; if(!inYr(n)) return .12; return 1; });
  linkSel.attr('display',l=>visible(l.source)&&visible(l.target)?null:'none').attr('stroke-opacity',.55);
}

// ---------- Chronologie ----------
function buildTl(){
  const box=$('tl'); box.replaceChildren();
  const W=Math.max(800,box.clientWidth||900);
  const rows=DATA.nodes.filter(n=>n.kind==='sub' && visible(n)).sort((a,b)=>fams.indexOf(a.famLabel)-fams.indexOf(b.famLabel)||a.label.localeCompare(b.label,'fr'));
  const left=230, rowH=22, top=34, H=top+rows.length*rowH+30;
  const x=d3.scaleLinear().domain([1930,2030]).range([left,W-16]);
  const s=d3.create('svg').attr('width',W).attr('height',H).attr('role','img').attr('aria-label','Chronologie des plages d’usage');
  const ax=s.append('g').attr('transform',`translate(0,${top-6})`);
  d3.range(1930,2031,10).forEach(y=>{ ax.append('line').attr('x1',x(y)).attr('x2',x(y)).attr('y1',0).attr('y2',rows.length*rowH+6).attr('stroke','#e2eaed');
    ax.append('text').attr('x',x(y)).attr('y',-4).attr('text-anchor','middle').attr('font-size',11).attr('fill','#526873').text(y); });
  rows.forEach((n,i)=>{
    const y0=top+i*rowH;
    const t=s.append('text').attr('x',6).attr('y',y0+14).attr('font-size',12).attr('fill','#193b4b').text(n.label.length>36?n.label.slice(0,34)+'…':n.label).style('cursor','pointer').attr('role','button').attr('tabindex',0).attr('aria-label','Ouvrir la fiche '+n.label).on('click',()=>select(n.id)).on('keydown',(e)=>{if(e.key==='Enter'||e.key===' ')select(n.id);});
    s.append('rect').attr('x',0).attr('y',y0+2).attr('width',4).attr('height',rowH-6).attr('fill',famColor[n.famLabel]);
    s.append('text').attr('x',218).attr('y',y0+14).attr('text-anchor','end').attr('font-size',10).attr('font-weight',700).attr('fill','#193b4b').text(n.level||'?').attr('title','Niveau de preuve : '+(n.level||'?'));
    if(state.market)n.periods.forEach(p=>{ const a=x(Math.max(1930,p.s)), b=x(Math.min(2030,p.e)); const openEnd=isOpenEnd(p); s.append('rect').attr('x',a).attr('y',y0+5).attr('width',Math.max(2,b-a)).attr('height',rowH-10).attr('rx',2)
      .attr('fill',famColor[n.famLabel]).attr('fill-opacity',p.prov?.25:(LEVEL_OPACITY[n.level]||LEVEL_OPACITY.D)).attr('stroke',famColor[n.famLabel]).attr('stroke-dasharray',openEnd?'5 3':(p.prov?'3 2':null)).style('cursor','pointer')
      .on('click',()=>select(n.id)).append('title').text(`${fmtY(p.s)} → ${p.open?'fin ouverte':fmtY(p.e)}${openEnd?' (fin non établie)':''}${p.start_certainty==='flou'?' (début flou)':''}${p.kind?' (nature : '+p.kind+')':''}${p.prov?' (plage provisoire ou approximative)':''}`); if(openEnd)s.append('text').attr('x',b+3).attr('y',y0+15).attr('fill','#193b4b').attr('aria-hidden','true').text('→'); if(p.start_certainty==='flou')s.append('line').attr('x1',a).attr('x2',a+Math.min(18,b-a)).attr('y1',y0+5).attr('y2',y0+5).attr('stroke','#193b4b').attr('stroke-width',4).attr('stroke-dasharray','7 3'); if(p.kind)s.append('text').attr('x',a).attr('y',y0+14).attr('font-size',9).attr('font-weight',700).attr('fill','#193b4b').text(KIND_ICON[p.kind]||'·'); });
    if(state.regulation)n.milestones.forEach(m=>{ const xx=x(Math.min(2030,Math.max(1930,m.y))); s.append('path').attr('d',`M${xx},${y0+11} l3,-4 l-3,-4 l-3,4z`).attr('fill','#193b4b').style('cursor','pointer').on('click',()=>select(n.id)).append('title').text(fmtY(m.y)+' · '+m.tip.slice(0,120)+(m.kind?' · Nature : '+m.kind:'')); if(m.kind)s.append('text').attr('x',xx+5).attr('y',y0+14).attr('font-size',9).attr('font-weight',700).attr('fill','#193b4b').text(KIND_ICON[m.kind]||'·'); });
    if(state.site)s.append('text').attr('x',W-20).attr('y',y0+14).attr('text-anchor','end').attr('font-size',10).attr('fill','#526873').text('Gisement : non documenté');
  });
  s.append('line').attr('x1',x(state.year)).attr('x2',x(state.year)).attr('y1',top-6).attr('y2',top+rows.length*rowH).attr('stroke','#c62828').attr('stroke-width',2);
  s.append('text').attr('x',x(state.year)+4).attr('y',H-8).attr('font-size',11).attr('fill','#c62828').text('Date choisie : '+state.year);
  s.append('line').attr('x1',x(REF)).attr('x2',x(REF)).attr('y1',top-6).attr('y2',top+rows.length*rowH).attr('stroke','#193b4b').attr('stroke-dasharray','4 3');
  s.append('text').attr('x',x(REF)+4).attr('y',H-8).attr('font-size',11).attr('fill','#193b4b').text('Aujourd’hui (2 déc. 2026)');
  box.append(s.node());
  box.append(el('p','Barres : plages d’usage documentées (pleines) ou provisoires (pâles). Losanges : jalons réglementaires ou documentaires. Une absence de barre ne signifie pas une absence d’usage.','muted'));
}

// ---------- Détail ----------
function select(id){
  selected=id; const n=byId[id]; const a=$('side'); a.replaceChildren(); if(!n) return;
  a.append(el('h2',n.label), el('div',n.famLabel+(n.block?' · bloc '+n.block:''),'muted'));
  a.append(el('p','Niveau : '+(n.level||'—')+(LEVEL[n.level]?' · '+LEVEL[n.level]:'')+(n.na?' · Non applicable':n.score==null?' · Non notée':' · '+'★'.repeat(n.score)+'☆'.repeat(4-n.score)+' ('+n.score+'/4)'),'muted'));
  if(n.kind==='classe') a.append(el('div','Classe ou famille transversale : sert de point de rattachement entre substances.','warn'));

  if(n.kind==='sub'){
    a.append(el('h3','Modes d’application (tags)')); n.modes.forEach(m=>a.append(el('span',m,'tag')));
    a.append(el('h3','Usages (tags)')); n.usages.forEach(m=>a.append(el('span',m,'tag')));
    if(n.products){ a.append(el('h3','Produits et ouvrages cités')); a.append(el('p',n.products.replace(/&gt;/g,'>').replace(/&lt;/g,'<'),'muted')); }
    if(n.product_anchors?.length){const list=el('ul');for(const ref of n.product_anchors){const li=el('li'),link=el('a',ref.text);if(/^https?:\/\//i.test(ref.href)){link.href=ref.href;link.target='_blank';link.rel='noopener noreferrer';}li.append(link);list.append(li);}a.append(list);}
    a.append(el('h3','Plages d’usage'));
    if(!n.periods.length) a.append(el('p','Aucune plage documentée dans l’édition.','muted'));
    n.periods.forEach(p=>{ const d=el('div',fmtY(p.s)+' → '+(p.open?'fin ouverte':fmtY(p.e))+(p.prov?' · provisoire':''),'ms'); if(p.tip) d.append(el('div',p.tip,'muted')); a.append(d); });
    a.append(el('h3','Jalons'));
    if(!n.milestones.length) a.append(el('p','Aucun jalon consigné.','muted'));
    n.milestones.forEach(m=>{ const d=el('div',null,'ms'); d.append(el('b',fmtY(m.y)+' · ')); d.append(m.tip); a.append(d); });
    a.append(el('h3','Actualité (calcul mécanique)'));
    if(n.future) a.append(el('p','Au moins une date postérieure au 2 décembre 2026 figure dans les plages ou jalons : vérifier l’état réglementaire actuel avant toute conclusion.'));
    else if(n.last) a.append(el('p','Dernière date documentée : '+fmtY(n.last)+'. Pas de date postérieure à aujourd’hui dans l’édition.'));
    else a.append(el('p','Aucune date exploitable dans l’édition.'));
  }


  a.append(el('div','Cette cartographie organise des éléments documentaires. Elle ne constitue ni un diagnostic, ni une datation d’une pièce, ni une validation réglementaire.','warn'));
  const b=el('button','Ouvrir la fiche complète');b.type='button';b.onclick=()=>parent.postMessage({type:'bois:ouvrir-fiche',id},'*');a.prepend(b);
  if(view==='net') hover(null);
}

// ---------- Contrôles ----------
$('q').addEventListener('input',e=>{ state.q=e.target.value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''); refresh(); });
$('fam').addEventListener('change',e=>{ state.fam=e.target.value; refresh(); });
$('mode').addEventListener('change',e=>{ state.mode=e.target.value; refresh(); });
$('yr').addEventListener('input',e=>{ state.year=+e.target.value; $('yrv').textContent=state.year; if(view==='tl') buildTl(); else applyFilters(); });
$('onlyYr').addEventListener('change',e=>{ state.onlyYr=e.target.checked; applyFilters(); });
$('kind').addEventListener('change',e=>{ state.kind=e.target.value; refresh(); });
$('bMarket').addEventListener('click',()=>{ state.market=!state.market; $('bMarket').setAttribute('aria-pressed',state.market); refresh(); });
$('bRegulation').addEventListener('click',()=>{ state.regulation=!state.regulation; $('bRegulation').setAttribute('aria-pressed',state.regulation); refresh(); });
$('bSite').addEventListener('click',()=>{ state.site=!state.site; $('bSite').setAttribute('aria-pressed',state.site); refresh(); });
function setView(v){ view=v; $('net').style.display=v==='net'?'block':'none'; $('tl').style.display=v==='tl'?'block':'none'; $('legend').style.display=v==='net'?'block':'none';
  $('bNet').setAttribute('aria-pressed',v==='net'); $('bTl').setAttribute('aria-pressed',v==='tl'); if(v==='tl') buildTl(); }
$('bNet').addEventListener('click',()=>setView('net'));
$('bTl').addEventListener('click',()=>setView('tl'));
function refresh(){ if(view==='tl') buildTl(); else applyFilters(); }
window.addEventListener('resize',()=>{ if(view==='net'){ buildNet(); } else buildTl(); });

buildNet();
$('side').append(el('p','Cliquer une substance pour voir ses plages d’usage, modes d’application, jalons et points à vérifier. Survoler un nœud met en évidence ses liens.','muted'));

const openEndPeriods = DATA.nodes.flatMap(n => (n.periods || []).map(p => ({id:n.id,label:n.label,p})).filter(({p}) => p.open===true || p.e===2025.9));
console.log('Frise — fins non établies ou borne d’affichage 2025.9 :', openEndPeriods.map(({id,label,p}) => ({id,label,s:p.s,e:p.e,open:p.open===true})));

const isOpenEnd = p => p.open===true || p.e===2025.9;

const KIND_ICON = {usage:'U',approbation:'A',dérogation:'D',interdiction:'I',autre:'·'};
const LEVEL_OPACITY = {A:1,B:.85,C:.7,D:.55};
}
