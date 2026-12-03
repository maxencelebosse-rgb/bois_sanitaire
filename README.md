# Bois — traitements et adjuvants (V59, structure éclatée)

Le monolithe `bois_sanitaire.html` (V59) est découpé en fichiers distincts. Contenu et rendu sont inchangés ; seule l'organisation change.

```
index.html              page principale (structure, onglets, textes d'introduction)
css/main.css            styles de la page principale
js/app.js               logique de la page (fiches, recherche, audit, renvois)
js/data.js              GÉNÉRÉ : « const D = … » à partir de data/data.json
data/data.json          SOURCE : fiches, unités de source, plan, groupes, zones d'ombre
data/graph.json         SOURCE (dérivée de data.json, voir PROMPTS_V60.md §0) : nœuds, liens, périodes, jalons
graph/graph.html        document de la cartographie/frise (affiché dans un iframe sandboxé)
graph/graph.css|js      styles et logique du réseau et de la chronologie
graph/graph-data.js     GÉNÉRÉ : « const DATA = … » à partir de data/graph.json
vendor/d3.min.js        d3 7.9.0 en local (V59 le chargeait depuis cdnjs : le graphe ne marchait pas hors ligne)
tools/build.py          régénère les .js de données ; produit le fichier unique hors ligne
tests/smoke.py          test de non-régression (Playwright + Chromium)
reference/              V59 d'origine, pour comparaison
dist/bois_sanitaire.html  fichier unique autonome (équivalent fonctionnel de V59, d3 inclus)
PROMPTS_V60.md          mini-prompts pour l'agent VS Code
```

## Utilisation

- **Éditer** : modifier `data/*.json`, `css/`, `js/app.js`, `graph/`. Ne jamais éditer `js/data.js` ni `graph/graph-data.js` (générés).
- **Régénérer** : `python tools/build.py data` (données) ou `python tools/build.py all` (données + fichier unique).
- **Tester** : `python tests/smoke.py --http --reference reference/bois_sanitaire_V59.html`
  (prérequis : `pip install playwright && playwright install chromium`).
- **Ouvrir** :
  - `dist/bois_sanitaire.html` : double-clic, hors ligne, sandbox du graphe intact.
  - `index.html` : en HTTP local (`python -m http.server`, ou Live Server de VS Code). En `file://`, le sandbox du graphe est assoupli (`allow-same-origin`) car Chromium refuse sinon de charger ses fichiers locaux ; le contenu étant 100 % local, c'est acceptable en développement.

## Limites connues

- Aucune donnée n'a été revalidée : ce découpage ne touche ni dates, ni seuils, ni sources.
- `data/graph.json` est dérivé de `data/data.json` (mêmes 91 périodes et 79 jalons) mais le script qui le produisait n'est pas dans le dépôt : tant qu'il n'est pas recréé (PROMPTS_V60.md §0), les deux fichiers peuvent diverger.
- d3 local = paquet npm 7.9.0 ; identité octet pour octet avec le fichier cdnjs non vérifiée.
- Testé : Chromium (Playwright), sans réseau. NON TESTÉ : Firefox, Safari, mobile, impression.
