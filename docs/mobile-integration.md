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

## RétroMail

- Sur téléphone, le bouton « Dossiers » ouvre la même navigation que sur
  ordinateur, avec Archives, Brouillons et retour dans URBEX. Le tiroir se ferme
  après sélection et rend le focus au bouton. L'actualisation reste accessible.
- Les Archives permettent de consulter les messages archivés et de les remettre
  dans la boîte de réception.
- Les recherches restent effectuées côté serveur, après 400 ms sans saisie.
  Les chargements périmés sont annulés lors d'un changement de dossier, de
  recherche ou de message. Le retour à la liste annule également la lecture.
- Le lecteur affiche un chargement ou une erreur avec « Réessayer » ; réponse
  et transfert attendent le contenu complet, pièces jointes comprises.
- L'objet, l'expéditeur et les destinataires défilent avec le corps du message
  et les pièces jointes, en texte comme en HTML. Ouvrir un autre message remet
  la lecture en haut ; les adresses longues reviennent à la ligne.
- Sur ordinateur comme sur téléphone, « Répondre » et « Transférer » restent
  visibles ; le menu « Plus » regroupe réponse à tous, archivage, retour en
  réception, non lu, étoile et suppression. Les cibles font au moins 44 px
  de haut et les actions sont désactivées pendant le chargement ou une mutation.
- Le badge du dossier actif affiche le total des résultats, pas seulement les
  50 messages chargés. Suppressions et déplacements mettent ce total à jour ;
  une mutation terminée après un changement de vue ne modifie pas cette vue.
- Les liens HTML du lecteur ouvrent un nouvel onglet (`_blank`,
  `noopener noreferrer`). Le sandbox autorise ces ouvertures sans autoriser
  les scripts du message. Les URL HTTP(S) du texte brut deviennent cliquables.
- Les filtres Non lus, Étoilés et Avec pièces jointes s'appliquent côté IMAP
  avant la pagination et se combinent avec la recherche. Le filtre de pièces
  jointes parcourt les structures MIME par lots sans télécharger les corps.
  Déployer l'API et le frontend ensemble pour activer ces filtres.
- La sélection globale concerne uniquement les messages affichés. Les actions
  groupées marquent lu/non lu, archivent ou suppriment avec confirmation.
  Un bilan distingue les réussites des échecs ; un changement de dossier ou
  de filtre efface la sélection. Les étoiles et l'ouverture au clavier sont
  accessibles directement dans la liste.
- Le compositeur distingue « Fermer et conserver » de « Supprimer le brouillon ».
  Son indicateur confirme l'écriture locale effective, ou signale l'échec du
  stockage. Les écritures sont sérialisées pour conserver la dernière version.
  Les adresses invalides collées sont conservées en rouge, modifiables et
  bloquent l'envoi jusqu'à correction ; les doublons sont éliminés.

Vérifier avec des réponses API simulées : navigation et actualisation à 375 px,
archives aller-retour, recherche et lectures rapides avec réponses retardées,
erreur de lecture puis reprise, suppression pendant une lecture et changement
de dossier pendant une mutation. Aucun email réel ne doit être envoyé ou modifié
pendant ces contrôles.

Contrôles supplémentaires : lien HTML avec cible `_self`, URL texte, pièce jointe
au-delà des 50 premiers messages, sélection partiellement en échec, adresse
invalide au milieu d'un collage, réouverture et suppression d'un brouillon,
puis indisponibilité du stockage et reprise.
Tests des filtres côté API : `node --test tests/mailFilters.test.js`.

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