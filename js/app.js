const $ = id => document.getElementById(id);
const norm = s => (s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const byId = {}; D.entities.forEach(e => byId[e.id] = e);
const unitById = {}; D.units.forEach(u => unitById[u.id] = u);
function stars(n){ return '★'.repeat(n)+'☆'.repeat(4-n); }
function el(tag, text, cls){ const x=document.createElement(tag); if(text!=null) x.textContent=text; if(cls) x.className=cls; return x; }
function show(view){
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.id === 'v-' + view));
  document.querySelectorAll('nav.tabs button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
  if(view==='graph')loadGraph();
}
document.querySelectorAll('nav.tabs button').forEach(b => b.addEventListener('click', () => show(b.dataset.view)));

/* ---------- Substances et familles ---------- */
let currentId = null;
function buildList(){
  const list = $('sub-list'); list.replaceChildren();
  const dOnly = $('sub-dfilter') && $('sub-dfilter').checked;
  const hideAlt = $('sub-alt-hide') && $('sub-alt-hide').checked;
  if(!hideAlt && Object.keys(D.chap).includes('B3')){
    list.append(el('h3', D.groups.B3));
    list.append(el('button','Bois modifié / conception constructive · À INSTRUIRE'));
  }
  Object.keys(D.groups).forEach(g => {
    if(hideAlt && g==='B3') return;
    const items = D.entities.filter(e => D.plan[e.id] === g && (!dOnly || e.level==='D')).sort((a,b)=>a.label.localeCompare(b.label,'fr'));
    const skeletons=(D.chap[g]||[]).filter(r=>r.status==='À INSTRUIRE');
    if(!items.length && (!skeletons.length || dOnly)) return;
    list.append(el('h3', D.groups[g]));
    items.forEach(e => {
      const b = el('button', e.label + ' · ' + score(e)); b.type='button';
      b.setAttribute('aria-pressed', String(e.id === currentId));
      b.addEventListener('click', () => { currentId = e.id; buildList(); showEntity(e.id); });
      list.append(b);
    });
    if(!dOnly) skeletons.forEach(r => {
      const b = el('button', r.label + ' · À INSTRUIRE'); b.type='button';
      b.classList.add('to-instruct');
      b.addEventListener('click', () => {
        const p=$('sub-panel'); p.replaceChildren();
        p.append(el('h2',r.label));
        p.append(el('p','À INSTRUIRE','warn'));
        p.append(el('p','Cette ligne est un squelette documentaire. Elle ne contient ni barre temporelle, ni jalon, ni fiche substance.','muted'));
      });
      list.append(b);
    });
  });
}
function showEntity(id){
  const e = byId[id]; const p = $('sub-panel'); p.replaceChildren();
  if(!e){ p.append(el('p','Entrée introuvable.')); return; }
  p.append(el('h2', e.label));
  p.append(el('p', D.groups[D.plan[e.id]] + ' · ' + e.category, 'muted'));
  renderCoverage(p,e);
  const hazard=el('section','','unit'); hazard.append(el('h3','Danger'));
  hazard.append(el('p',e.danger?.classification||'non renseigné','k')); if(e.danger?.source) hazard.append(el('p','Source : '+e.danger.source,'muted'));
  p.append(hazard);
  const exposure=el('section','','unit'); exposure.append(el('h3','Exposition'));
  exposure.append(el('p',(e.exposition?.voies||[]).length?(e.exposition.voies.join(', ')):'non renseigné','k'));
  if(e.exposition?.milieu) exposure.append(el('p','Milieu : '+e.exposition.milieu,'muted')); if(e.exposition?.source) exposure.append(el('p','Source : '+e.exposition.source,'muted'));
  p.append(exposure);
  if(e.contexte_fourni){
    const data=e.contexte_fourni;
    const block=details('Contexte complémentaire — usages, risques et réemploi');
    block.classList.add('context-fourni');
    block.append(el('p','Texte transmis dans « Substances et bois », reproduit sans réécriture. Ses références ne modifient pas la note ou le niveau de preuve de la fiche. Les conclusions réglementaires et de réemploi du complément ne valent pas décision pour une pièce ou un lot.','muted'));
    if(data.note)block.append(el('p',data.note,'warn'));
    const body=el('div','','context-body');body.innerHTML=data.html;block.append(body);p.append(block);
  }

  addContext(p,e.id);
  p.append(el('h3','Synthèse de ce que le dossier permet d\'établir'));
  p.append(el('p', e.summary));
  if(e.relations && e.relations.length){
    p.append(el('h3','Relations'));
    const row = el('div');
    e.relations.forEach(r => {
      const t = byId[r] ? byId[r].label : r;
      const b = el('button', t); b.type='button'; b.style.margin='2px';
      if(byId[r]) b.addEventListener('click', () => { currentId = r; buildList(); showEntity(r); });
      else b.disabled = true;
      row.append(b);
    });
    p.append(row);
  }
  renderAudit(p,e);
}
$('sub-dfilter').addEventListener('change', buildList);
$('sub-alt-hide').addEventListener('change', buildList);
buildList();

/* ---------- Recherche ---------- */
function runSearch(){
  const terms = norm($('q').value).split(/\s+/).filter(Boolean);
  const chapter=$('q-chapter').value;
  const level=$('q-level').value;
  const status=$('q-status-filter').value;
  const out = $('q-out'); out.replaceChildren();
  if(!terms.length){ $('q-status').textContent=''; return; }
  let hitsE = D.entities.filter(e => {
    const s = norm([e.label,...(e.aliases||[]),e.summary,e.category,...(e.relations||[])].join(' '));
    if(!terms.every(t => s.includes(t))) return false;
    if(chapter && D.plan[e.id]!==chapter) return false;
    if(level && e.level!==level) return false;
    if(status && e.status!==status) return false;
    return true;
  }).sort((a,b)=>a.label.localeCompare(b.label,'fr'));
  const hitsU = D.units.filter(u => { if(u.internal)return false;
    const s = norm([u.title,u.summary,u.section,u.kind].join(' '));
    return terms.every(t => s.includes(t));
  });
  $('q-status').textContent = hitsE.length + ' substance(s) ou famille(s) · ' + hitsU.length + ' unité(s) documentaire(s)';
  out.append(el('h3','Index alphabétique')); 
  hitsE.forEach(e => {
    const b = el('button', e.label + ' · ' + score(e)); b.type='button';
    b.addEventListener('click', () => { show('sub'); currentId=e.id; buildList(); showEntity(e.id); });
    out.append(b);
  });
  if(hitsU.length){
    out.append(el('h3','Unités documentaires'));
    hitsU.slice(0,60).forEach(u => {
      const d = el('div','', 'unit'); d.append(el('strong', u.title));
      d.append(el('div', (u.section||'') + ' · ' + (u.territory||''), 'k'));
      const b = el('button','Ouvrir la substance liée'); b.type='button';
      b.addEventListener('click', () => { const eid=(u.entities||[])[0]; if(eid){show('sub'); currentId=eid; buildList(); showEntity(eid);} });
      d.append(b); out.append(d);
    });
    if(hitsU.length>60) out.append(el('p', 'Affichage limité à 60 unités sur ' + hitsU.length + '.', 'muted'));
  }
}
Object.entries(D.chap_names||{}).forEach(([id,label])=>{const option=el('option',label);option.value=id;$('q-chapter').append(option);});
$('q').addEventListener('input', runSearch);
$('q-chapter').addEventListener('change', runSearch);
$('q-level').addEventListener('change', runSearch);
$('q-status-filter').addEventListener('change', runSearch);

/* ---------- Diagnostic ---------- */
const ENTCH = {A1:'A1 Imprégnation',A2:'A2 Revêtements',B1:'B1 Liants',B2:'B2 Additifs'};
const PROD_KW = {
  "Charpente":/charpente|solive|poutre|structure/i, "Ossature":/ossature/i, "Menuiserie":/menuiser|fenetre|fenêtre|porte|boiserie|boiseries/i,
  "Parquet":/parquet/i, "Mobilier":/meuble|mobilier/i, "Panneaux":/panneau/i, "Produits collés (lamellé-collé, BMA, BMR)":/coll|bma|bmr|lamell/i,
  "Bardage":/bardage|volet|lasure|menuiseries ext/i, "Terrasse":/terrasse|jeu|ponton/i, "Traverse ou poteau":/traverse|poteau|pieu|clôture|cloture|glissière|glissiere/i,
  "Finitions":/finition|lasure|vernis|peinture|huile/i };
function parseYears(s){ const m=(s||'').match(/(\d{4})(?:\s*[–-]\s*(\d{4}))?/); if(!m) return null; const a=+m[1], b=m[2]?+m[2]:a; return [Math.min(a,b),Math.max(a,b)]; }
function checkedIn(label){ const box=[...document.querySelectorAll('#v-diag .checks')].find(c=>c.querySelector('strong').textContent.startsWith(label)); return box?[...box.querySelectorAll('input:checked')].map(i=>i.parentElement.textContent.trim()):[]; }
function findEntityFor(rowLabel){
  const n=norm(rowLabel).replace(/[^a-z0-9 ]/g,' ').trim(); if(!n) return null;
  return D.entities.find(e=>{const l=norm(e.label).replace(/[^a-z0-9 ]/g,' ').trim(); return l && (l.includes(n) || n.includes(l));}) || null;
}
$('d-make').addEventListener('click', () => {
  const yrs = parseYears($('d-year').value);
  const prodSel = $('d-prod').value;
  const clsSel = $('d-class').value;
  const kw = PROD_KW[prodSel] || null;
  const clsRe = clsSel ? new RegExp('cl\\.?\\s*[^;·]*?\\b'+clsSel.replace('.','\\.')+'(?![0-9a-z])','i') : null;
  const criteria = {year: !!yrs, prod: !!prodSel, cls: !!clsSel};
  const rows=[];
  const diagnosticOrder=[["Préservation du bois","A1",0],["Préservation du bois","A1",1],["Préservation du bois","A1",2],["Préservation du bois","A1",3],["Préservation du bois","A1",4],["Préservation du bois","A1",5],["Préservation du bois","A1",6],["Préservation du bois","A1",7],["Préservation du bois","A1",8],["Préservation du bois","A1",9],["Préservation du bois","A1",10],["Adjuvants et autres formulations","B1",0],["Adjuvants et autres formulations","B1",1],["Adjuvants et autres formulations","B1",2],["Adjuvants et autres formulations","A2",0],["Adjuvants et autres formulations","A2",1],["Adjuvants et autres formulations","A2",2],["Adjuvants et autres formulations","B2",0],["Adjuvants et autres formulations","B2",1],["Adjuvants et autres formulations","B2",2],["Annexe II · Arrêté du 17 décembre 2004","A1",11],["Annexe II · Arrêté du 17 décembre 2004","A1",12],["Annexe II · Arrêté du 17 décembre 2004","A1",13],["Annexe II · Arrêté du 17 décembre 2004","A1",14],["Annexe II · Arrêté du 17 décembre 2004","A1",15],["Annexe II · Arrêté du 17 décembre 2004","A1",16],["Annexe II · Arrêté du 17 décembre 2004","A1",17],["Annexe II · Arrêté du 17 décembre 2004","A1",18],["Annexe II · Arrêté du 17 décembre 2004","A1",19],["Annexe II · Arrêté du 17 décembre 2004","A1",20],["Annexe II · Arrêté du 17 décembre 2004","A1",21],["Annexe II · Arrêté du 17 décembre 2004","A1",22],["Annexe II · Arrêté du 17 décembre 2004","B2",3],["Organochlorés cyclodiènes","A1",23],["Organochlorés cyclodiènes","A1",24],["Organochlorés cyclodiènes","A1",25],["Substances complémentaires","A1",26],["Substances complémentaires","A1",27],["Substances complémentaires","A1",28],["Substances complémentaires","A1",29],["Substances complémentaires","A1",30],["Substances complémentaires","A1",31]];
  diagnosticOrder.forEach(([page,chapter,index])=>{
    const r=D.chap[chapter][index];
    const ctx = r.label+' '+r.products;
    const st={year:'missing',prod:'missing',cls:'missing'};
    if(criteria.year){
      if(!r.bars.length) st.year='missing';
      else st.year = r.bars.some(b=>b.s<=yrs[1] && b.e>=yrs[0]) ? 'match' : 'contra';
    }
    if(criteria.prod){
      if(!r.products) st.prod='missing';
      else st.prod = kw.test(r.products) || kw.test(r.label) ? 'match' : 'contra';
    }
    if(criteria.cls){
      st.cls = clsRe.test(ctx) ? 'match' : (r.products ? 'missing' : 'missing');
      if(st.cls==='missing' && r.products && /cl\./i.test(r.products)) st.cls='contra';
    }
    const vals=Object.keys(criteria).filter(k=>criteria[k]).map(k=>st[k]);
    const m=vals.filter(v=>v==='match').length, c=vals.filter(v=>v==='contra').length;
    let level;
    if(!vals.length) level='liste';
    else if(m>0 && c===0) level='documentee';
    else if(m>0 && c>0) level='partielle';
    else if(c>0) level='verifier';
    else level='nonContredite';
    rows.push({page,label:r.label,products:r.products,st,level,chapter:r.chapter,entity:r.entity?byId[r.entity]:null});
  });
  const order={documentee:0,partielle:1,nonContredite:2,liste:2,verifier:3};
  rows.sort((a,b)=>order[a.level]-order[b.level]);
  const titles={documentee:'Correspondance documentée sur les critères renseignés',partielle:'Correspondance partielle',nonContredite:'Non contredite : critères absents ou non documentés dans la ligne',liste:'Tous les éléments (aucun critère renseigné)',verifier:'À vérifier : critères non retrouvés dans la ligne (non exclu)'};
  const out=$('d-out'); out.replaceChildren();
  const obs=checkedIn('Observations'), docs=checkedIn('Documents');
  const sum=[
    'Critères renseignés : ' + ([criteria.year&&('période '+$('d-year').value.trim()),criteria.prod&&('produit '+prodSel),criteria.cls&&('classe '+clsSel)].filter(Boolean).join(' · ') || 'aucun'),
    'Observations descriptives : ' + (obs.join(', ') || 'aucune saisie') + ' (non utilisées pour filtrer)',
    'Documents disponibles : ' + (docs.join(', ') || 'aucune saisie')
  ];
  out.append(el('div', sum.join('\n'), 'record'));
  out.append(el('p','Liste de pistes à caractériser, non un résultat analytique. Une donnée manquante n\'exclut rien ; une ligne « à vérifier » n\'est pas écartée.','warn'));
  ['documentee','partielle','nonContredite','liste','verifier'].forEach(lv=>{
    const list=rows.filter(r=>r.level===lv); if(!list.length) return;
    out.append(el('h3', titles[lv]+' ('+list.length+')'));
    list.forEach(r=>{
      const d=el('div','','unit');
      d.append(el('strong', r.label));
      d.append(el('div', (ENTCH[r.chapter]||'') + ' · ' + r.page + (r.products? ' · ' + r.products : ''), 'k'));
      if(criteria.year) d.append(el('span', 'période : ' + ({match:'cohérente',contra:'non retrouvée',missing:'non documentée'})[r.st.year], 'tag'));
      if(criteria.prod) d.append(el('span', 'produit : ' + ({match:'mentionné',contra:'non mentionné',missing:'non documenté'})[r.st.prod], 'tag'));
      if(criteria.cls) d.append(el('span', 'classe : ' + ({match:'indiquée',contra:'autre classe indiquée',missing:'non indiquée'})[r.st.cls], 'tag'));
      if(r.entity){ d.append(el('span', score(r.entity), 'tag')); const b=el('button','Ouvrir la fiche'); b.type='button'; b.addEventListener('click',()=>{show('sub');currentId=r.entity.id;buildList();showEntity(r.entity.id);}); d.append(b); }
      out.append(d);
    });
  });
  if(!rows.length) out.append(el('p','Aucune ligne de chronologie disponible.','muted'));
});
$('d-print').addEventListener('click', () => window.print());

/* ---------- Chronologies ---------- */

const criteria=[['periode','Période ou borne d’usage'],['usage','Usages ou contexte'],['mode','Mode d’application'],['visuel','Caractéristiques visuelles']];
const grades={A:['Source primaire relue','Conserver le passage, la version et le territoire ; réexaminer la conclusion si le périmètre change.'],B:['Source primaire identifiée','Vérifier que le passage s’applique à la substance, au produit, à la période et au territoire de la fiche.'],C:['Preuve indirecte ou à vérifier','Retrouver et relire la pièce primaire ; citer le passage exact et distinguer usage attesté, restriction et simple mention.'],D:['Documentation lacunaire','Chercher une preuve propre à la substance ou à la formulation, plutôt que généraliser une mention de famille.']};
function details(label){const d=el('details','','unit');d.append(el('summary',label));return d;}
function sourceRow(s){const d=el('div','','unit');if(/^https?:\/\//i.test(s.url)){const a=el('a',s.url);a.href=s.url;a.target='_blank';a.rel='noopener noreferrer';d.append(a);} if(s.extrait&&!/^En ligne\s*:/i.test(s.extrait))d.append(el('p',s.extrait));if(s.passage)d.append(el('p','Passage ajouté : '+s.passage));return d;}
function score(e){return e.na?'Non applicable':e.score===null?'Non notée':'★'.repeat(e.score)+'☆'.repeat(4-e.score)+' ('+e.score+'/4)';}
function annotated(s){const row=sourceRow(s);row.prepend(el('p',s.statut==='Contexte à lire'?'Contexte suggéré · sans point':s.statut,'k'));if(/rapport consolidé|rapport de vérification/i.test((s.passage||'')+' '+(s.extrait||''))&&s.url)row.append(el('p','Lien repris du rapport ; URL non rouverte individuellement pour cette édition.','muted'));return row;}
function appendUnits(host,e,key){const ids=Object.keys(e.unit_routes||{}).filter(i=>e.unit_routes[i]===key);if(!ids.length)return 0;const a=details((key==='hors'?'Autres pièces documentaires':'Pièces documentaires liées à la rubrique')+' · '+ids.length+' · sans point');for(const i of ids){const u=unitById[i],b=el('section','','unit');b.append(el('h4',u.title),el('p',[u.kind,u.territory].filter(Boolean).join(' · '),'k'));if(u.section==='regles')b.append(el('p','Repère réglementaire : ne prouve pas une période d’usage.','muted'));if(u.summary)b.append(el('p',u.summary));if(u.limit)b.append(el('p','Limite : '+u.limit,'muted'));b.append(renderRefs(u));a.append(b);}host.append(a);return ids.length;}

function renderCoverage(host,e){const d=el('section');d.append(el('h3','Couverture documentaire · '+score(e)));
 if(e.na)d.append(el('p',e.na));else for(const [k,name] of criteria){const hits=e.sources.filter(s=>s.criteres.includes(k)),ctx=e.sources.filter(s=>s.routes.includes(k));const a=details(name+' · '+(hits.length?'1 point':'aucun point attribué'));
 if(hits.length){a.append(el('h4','Passages retenus pour ce critère'));for(const s of hits)a.append(annotated(s));}
 if(ctx.length){const b=details('Contexte suggéré par le texte · '+ctx.length+' · sans point');b.append(el('p','Orientation de lecture, pas validation. Vérifier l’objet, le territoire et la portée du passage.','muted'));for(const s of ctx)b.append(annotated(s));a.append(b);}
 const added=appendUnits(a,e,k);
 if(!hits.length&&!ctx.length&&!added)a.append(el('p','Aucun passage rattaché à ce critère dans cette édition.','muted'));d.append(a);}
 for(const [key,label] of [['Lien sans passage','Liens à documenter'],['Contexte hors grille','Contexte sans critère identifié']]){const rows=e.sources.filter(s=>s.statut===key);if(!rows.length)continue;const a=details(label+' · '+rows.length);if(key==='Lien sans passage')a.append(el('p','Liens propres à cette fiche, sans extrait lisible à ce stade : un point ne leur est attribué qu’après lecture et délimitation du passage.','muted'));for(const s of rows)a.append(annotated(s));d.append(a);}
 if(e.na){const rows=e.sources.filter(s=>!['Lien sans passage','Contexte hors grille'].includes(s.statut));if(rows.length){const a=details('Références de l’entrée · '+rows.length);for(const s of rows)a.append(annotated(s));d.append(a);}}
 appendUnits(d,e,'hors');host.append(d);
}
function compare(host,id){const c={borates:['Périmètres différents','Ineris v3 : approbation par forme (tableau 3) et commercialisation en France en 2021 (tableaux 5 et 8). Aucun de ces résultats ne fixe une période d’usage commune.'],cypermethrine:['Écart arbitré dans le dossier','La décision 2026/1112 évoque 180 jours au considérant 5 ; le dossier retient la date explicite du 22 décembre 2026 à l’article 2 pour les articles visés.'], 'tetraborate-penta':['Écart clarifié','La ligne ECHA citée dans le rapport concerne le pentahydrate : approbation TP8 en renouvellement jusqu’au 28 février 2029. Ne pas étendre au décahydrate.']};if(!c[id])return;const a=details('Sources en regard · '+c[id][0]);a.append(el('p',c[id][1]));host.insertBefore(a,host.querySelector('h4'));}
function renderAudit(host,e){const a=el('section','','unit');const [label,next]=grades[e.level]||['Non renseigné','Préciser la source et sa portée.'];a.append(el('h3','Niveau de preuve et vérifications'),el('p',e.level+' · '+label,'k'),el('p',next),el('h4','Points à vérifier pour consolider la preuve'));
 if(e.proof_reason)a.insertBefore(el('p',e.proof_reason),a.querySelector('h4'));
 compare(a,e.id);
 const z=D.zones[e.id];if(z&&e.id!=='tetraborate-penta'){a.append(el('p',z.question));if(z.where)a.append(el('p','Où chercher : '+z.where,'muted'));}
 if(e.open_questions.length){const list=el('ul');for(const q of e.open_questions)list.append(el('li',q));a.append(list);}else if(!z)a.append(el('p','Aucun point spécifique consigné dans le classeur.'));
 a.append(el('p','Une relecture peut renforcer, nuancer ou invalider une conclusion. Aucun relèvement n’est automatique.','muted'));host.append(a);}
function renderRefs(u){const box=el('div');const liens=[];for(const r of u.refs_resolved||[]){let t=r.text.replace(/Objet source\s*:\s*[\w/.-]+/ig,'').trim();if(!t)continue;const m=t.match(/^En ligne\s*:\s*(https?:\/\/\S+)\s*$/i);if(m){if(!liens.includes(m[1]))liens.push(m[1]);continue;}const p=el('p','','muted');for(const x of t.split(/(https?:\/\/[^\s<>“”]+)/g)){if(/^https?:\/\//i.test(x)){const a=el('a',x);a.href=x;p.append(a);}else p.append(x);}box.append(p);}if(liens.length){const p=el('p','Sources en ligne : ','muted');liens.forEach((x,i)=>{if(i)p.append(' · ');const a=el('a',x);a.href=x;a.target='_blank';a.rel='noopener noreferrer';p.append(a);});box.append(p);}return box;}
function addContext(host,id){const targets=['lindane','ddt','pcp','propiconazole','tebuconazole','permethrine','cypermethrine'];const others=['creosotes','cca','azoles','pyrethrinoides','transversal'];const notes={creosotes:'Un HAP isolé ne confirme pas un traitement à la créosote.',pcp:'Le chlore total ne confirme pas le PCP.',cca:'Le profil cuivre–chrome–arsenic oriente vers un CCA sans identifier le produit commercial.',chrome:'Le chrome total ne renseigne pas sur son état d’oxydation.',cuivre:'Un signal cuivre seul ne distingue pas les formulations.',pbde:'Les PBDE ne sont pas un indice spécifique de traitement fongicide ou insecticide.'};if(notes[id])host.append(el('h3','Éclairage académique'),el('p',notes[id]));if(targets.includes(id)||others.includes(id)){const p=el('p',targets.includes(id)?'RESTWOOD : cible analytique, pas une preuve de présence dans un lot. ':'RESTWOOD : repère de démarche, pas une datation ni un critère d’acceptation. ');const a=el('a','Support d’inauguration (PDF)');a.href='https://www.restwood.fr/wp-content/uploads/2025/12/20251209_RESTWOOD_Inauguration_Support_principal_low.pdf';p.append(a);host.append(p);}}
(()=>{const out=$('markers-out'); if(!out)return; const markers=D.marqueurs||[]; out.replaceChildren(); if(!markers.length){out.append(el('p','Aucun marqueur documenté dans cette édition.','muted'));return;} markers.forEach(m=>{const d=el('div','','unit');d.append(el('strong',m.marqueur||''));d.append(el('p',[m.nature,m.method,m.source].filter(Boolean).join(' · '),'muted'));(m.candidates||[]).forEach(id=>{const e=byId[id];if(e){const b=el('button',e.label);b.type='button';b.onclick=()=>{show('sub');currentId=id;buildList();showEntity(id);};d.append(b,' ');}});out.append(d);});})();
const bib=document.querySelector('#lectures');for(const a of document.querySelectorAll('#v-intro a[href^="#bib-"]'))a.addEventListener('click',()=>{bib.open=true;});

const graphFrame=$('graph-frame');
function loadGraph(){if(graphFrame.hasAttribute('src'))return;
  /* Ouverture directe en file:// : un iframe sandboxé (origine opaque) ne peut pas charger ses fichiers locaux.
     On lève alors uniquement cette restriction (contenu 100 % local). Via http(s) ou dist/, le sandbox reste intact. */
  if(location.protocol==='file:')graphFrame.setAttribute('sandbox',graphFrame.getAttribute('sandbox')+' allow-same-origin');
  graphFrame.src='graph/graph.html';}
window.addEventListener('message',evt=>{if(evt.source!==graphFrame.contentWindow||evt.data?.type!=='bois:ouvrir-fiche'||typeof evt.data.id!=='string'||!Object.hasOwn(byId,evt.data.id))return;currentId=evt.data.id;show('sub');if($('sub-dfilter'))$('sub-dfilter').checked=false;buildList();showEntity(currentId);const panel=$('sub-panel');panel.tabIndex=-1;panel.focus();});

/* ---------- Zones d'ombre ---------- */
(()=>{
  const z=Object.entries(D.zones||{}); const select=$('zone-entity');
  z.forEach(([id,row])=>{if(!byId[id])return;const option=el('option',byId[id].label);option.value=id;select.append(option);});
  function renderZones(){const priority=$('zone-priority').value;const entity=$('zone-entity').value;const visible=z.filter(([id,row])=>(!priority||row.priority===priority)&&(!entity||id===entity));const out=$('zones-out');out.replaceChildren();out.append(el('p',visible.length+' zone(s) affichée(s) sur '+z.length+'. Cet ordre de lecture ne représente pas un niveau de risque.','muted'));visible.forEach(([id,row])=>{const d=el('div','','unit');d.append(el('strong',byId[id]?.label||id));d.append(el('p',row.question||'','muted'));d.append(el('span','Priorité : '+(row.priority||'non renseignée'),'tag'));if(row.where)d.append(el('p','Où : '+row.where,'muted'));const b=el('button','Ouvrir la fiche');b.type='button';b.onclick=()=>{currentId=id;show('sub');buildList();showEntity(id);};d.append(b);out.append(d);});}
  function csvCell(v){const s=String(v||'');return '"'+s.replaceAll('"','""')+'"';}
  $('zone-priority').addEventListener('change',renderZones);$('zone-entity').addEventListener('change',renderZones);
  $('zone-export').addEventListener('click',()=>{const priority=$('zone-priority').value;const entity=$('zone-entity').value;const rows=z.filter(([id,row])=>(!priority||row.priority===priority)&&(!entity||id===entity));const csv=['question,où,priorité',...rows.map(([id,row])=>[row.question,row.where,row.priority].map(csvCell).join(','))].join('\r\n');const blob=new Blob([csv],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob);const a=el('a','');a.href=url;a.download='zones-ombre.csv';document.body.append(a);a.click();a.remove();URL.revokeObjectURL(url);});
  renderZones();
})();
