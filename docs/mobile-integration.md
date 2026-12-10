# Intégration mobile

## Pages de gestion MyRBE (React / Chakra)

Le composant `src/components/Layout/MyRBELayout.jsx` reprend le design
d'Appels aux Projets : sidebar `gray.900` de 280 px, navigation active
`rbe.500`, en-tête blanc et contenu sur fond `gray.50`. Il utilise la police
Montserrat du thème URBEX, sans inversion CSS des couleurs.

- Les pages fournissent leurs groupes de navigation, la rubrique active,
  les actions d'en-tête et le contenu métier. Les liens de navigation peuvent
  utiliser `to` ; les rubriques locales utilisent `onSelect`.
- `WorkspaceLayout` adapte les pages à sections `render`, et `AgLayout` les
  espaces d'assemblée générale, vers cette même structure.
- Sur petit écran, la navigation s'ouvre dans un Drawer avec bouton de fermeture,
  fermeture après sélection et retour du focus au bouton de menu.
- La sidebar tient compte de `--urbex-header-height`. La page défile normalement ;
  seule la navigation latérale longue possède son propre défilement.
- Le contenu occupe toute la largeur disponible après la sidebar, sans plafond
  global de 1440 px. Les limites de largeur d'un formulaire restent locales.
- La règle `.urbex-main:has(.myrbe-layout) + footer` supprime uniquement la marge
  du footer des pages utilisant ce layout, y compris les routes historiques.
- Le Musée, RétroMail et les écrans de conduite/cartographie Inéo gardent leurs
  interfaces dédiées. L'accueil MyRBE conserve son rôle de lanceur.

Contrôles de régression : changer de rubrique, suivre un lien de navigation,
ouvrir/fermer le menu au clavier et sur mobile, vérifier les formulaires et
modales, puis mesurer l'absence de débordement horizontal et de bande vide avant
le footer à 375, 768, 1600 et 1920 px. Les données métier doivent être simulées
localement pour ces contrôles ; ne pas créer de dossiers de test en production.

## Exemples HTML génériques

1) Dans votre layout principal (ex: _layout.html, index.cshtml, base.twig, etc.), ajoutez la balise viewport:
```html
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
```

2) Liez la feuille de style et le script:
```html
<link rel="stylesheet" href="/public/css/mobile.css">
<script defer src="/public/js/mobile.js"></script>
```

3) Placez ce header et menu (adaptez les liens):
```html
<header class="app-header">
  <div class="header__bar container">
    <button class="menu-toggle" data-menu-toggle aria-controls="app-nav" aria-expanded="false" aria-label="Ouvrir le menu">☰</button>
    <div class="brand">RETROBUS Essonne</div>
    <!-- Placez ici des actions à droite si besoin -->
  </div>
</header>

<div class="nav-backdrop" data-backdrop hidden></div>
<nav id="app-nav" class="nav-mobile" data-nav aria-hidden="true">
  <nav aria-label="Navigation principale">
    <ul style="list-style:none; padding:0; margin:0; display:grid; gap:.5rem">
      <li><a class="btn btn--secondary" href="/">Accueil</a></li>
      <li><a class="btn btn--secondary" href="/actualites">Actualités</a></li>
      <li><a class="btn btn--secondary" href="/contact">Contact</a></li>
      <!-- ... -->
    </ul>
  </nav>
</nav>
```

4) Grille et responsive:
```html
<div class="container">
  <div class="grid grid--sm-2 grid--md-3">
    <!-- ...existing code... -->
  </div>
</div>
```

5) Tables et formulaires:
```html
<div class="table-responsive">
  <table class="table">
    <!-- ...existing code... -->
  </table>
</div>

<form class="form">
  <div class="form-row form-row--2">
    <!-- ...existing code... -->
  </div>
</form>
```

Astuce: utilisez .u-hide-mobile et .u-hide-desktop pour adapter l’affichage selon la taille d’écran.