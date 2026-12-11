# TIKADO — site vitrine

Site statique (HTML/CSS/JS, sans dépendance ni étape de build) : ouvrir `index.html` ou servir le dossier avec n'importe quel hébergeur statique.

```bash
python3 -m http.server 8000
```

## Structure

- `index.html` — la page
- `css/style.css` — styles, palette et scènes 3D
- `js/catalog.js` — le catalogue (une ligne par article)
- `js/main.js` — défilé 3D, pile des univers, collection, galerie en profondeur, sélection
- `assets/products/` — photos produits (`thumb/` = vignettes 640 px)

## Ajouter ou modifier un article

1. Déposer la photo en WebP dans `assets/products/` (taille d’origine, sans agrandissement) et sa vignette dans `assets/products/thumb/`, sous le même nom, par exemple `robes-58.webp`.
2. Ajouter une ligne dans `js/catalog.js` : `{"id": "robes-58", "cat": "robes", "name": "Nom de l'article", "r": 0.75}` (`r` = largeur ÷ hauteur de la photo).

Univers disponibles : `robes`, `ensembles`, `tops`, `homme`, `sacs`, `lingerie`.

## À brancher avant l'ouverture

- Les prix : le site affiche « Prix à confirmer » pour chaque article.
- La sélection est mémorisée dans le navigateur du visiteur (`localStorage`) ; aucun serveur ne la reçoit pour l'instant.
- Coordonnées, conditions de vente et livraison dans le pied de page.
