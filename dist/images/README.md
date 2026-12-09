# Assets publics (Interne)

| Dossier | Contenu |
|---|---|
| `images/brand/` | Logo URBEX d'en-tête/pied de page (`urbex_header.png`, voir `src/config/brand.js`) et favicon `retronet.svg`. |
| `images/login/` | Visuels de la page de connexion. |
| `images/myrbe/` | Visuels des cartes MyRBE / Le Musée. |
| `images/ui/` | Images d'interface (bouton amendement). |
| `icons/` | Icônes PWA et logos des devis (`logo_devis*.png`, référencés par `src/lib/quoteTemplate.js` et dans des modèles enregistrés : ne pas déplacer). |
| `data/`, `css/`, `js/` | Données statiques et scripts mobiles. |

À la racine : `manifest.json`, `manifest.webmanifest`, `service-worker.js`, `sw.js`, `_redirects` (doivent y rester).

Images importées par le code (traitées par Vite) : `src/assets/brand/`, `src/assets/retromail/`, `src/assets/icons/` (icônes des flashs).

Documentation : `docs/` (finance, lemusee, pdf, divers). Scripts : `scripts/maintenance/` et `scripts/setup/`. Fichiers retirés : `_archive/` (ignoré par git, supprimable).
