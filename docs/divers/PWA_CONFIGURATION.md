# 📱 Configuration PWA - URBEX (Interne)

## ✅ Configuration Complète

Le site interne RétroBus Essonne est maintenant configuré comme une **Progressive Web App (PWA)** compatible Android et iPhone.

---

## 📋 Fichiers Créés/Modifiés

### 1. **manifest.json** ✅
- **Emplacement** : `public/manifest.json`
- **Configuration** :
  - Nom : "URBEX"
  - Nom court : "URBEX"
  - Display : standalone (mode app)
  - Start URL : "/"
  - Theme color : `#d30c4c` (rouge RBE)
  - Background color : `#0f172a` (bleu foncé)

`index.html` utilise `manifest.json`. Le fichier historique `manifest.webmanifest`
conserve la même configuration pour éviter deux identités différentes.
Les valeurs `start_url` et `scope` sont inchangées.

### 2. **Icônes PWA** ✅
- **Emplacement** : `public/icons/`
- **Fichiers** :
  - `urbex-192.png` (192x192px, Android et favicon)
  - `urbex-512.png` (512x512px, visuel original fourni)
  - `urbex-maskable-512.png` (512x512px, Android avec recadrage)
  - `urbex-180.png` (180x180px, écran d'accueil iOS)

Les variantes sont réellement redimensionnées depuis le visuel `urbex_mobile.png`.
La version maskable place le visuel à 410x410px, centré sur fond bleu foncé :
le cercle blanc et le symbole restent dans la zone sûre centrale.

### 3. **Service Worker** ✅
- **Emplacement** : `public/service-worker.js`
- **Fonctionnalités** :
  - Cache des ressources statiques
  - Stratégie réseau d'abord, puis cache si le réseau échoue
  - Mise à jour automatique toutes les heures
  - Ignore les requêtes API (toujours en réseau)

### 4. **HTML Meta Tags** ✅
- **Fichier** : `index.html`
- **Balises ajoutées** :
  - `<link rel="manifest">` - Android PWA
  - `<meta name="theme-color">` - Couleur barre Android
  - `<meta name="mobile-web-app-capable">` - Android
  - `<meta name="apple-mobile-web-app-capable">` - iOS
  - `<meta name="apple-mobile-web-app-title">` - iOS
  - `<meta name="apple-mobile-web-app-status-bar-style">` - iOS
  - `<link rel="apple-touch-icon">` - Icône iOS

### 5. **Enregistrement Service Worker** ✅
- **Fichier** : `src/main.jsx`
- Enregistrement automatique au chargement
- Logs console pour debug
- Mise à jour périodique

Le cache `retrobus-essonne-v5` contient les nouvelles icônes PNG. Les anciennes
icônes SVG restent disponibles pour les installations qui n'ont pas encore reçu
le nouveau manifeste.

---

## 🚀 Installation sur Mobile

### 📱 Android (Chrome, Edge, Samsung Internet)

1. **Ouvrir le site** : `https://www.retrobus-interne.fr`
2. **Menu navigateur** (⋮) → **Ajouter à l'écran d'accueil** ou **Installer l'application**
3. **Confirmer** l'installation
4. L'icône URBEX apparaît sur l'écran d'accueil
5. **Lancer** l'app = mode plein écran, sans barre d'adresse

**Alternative** : Une bannière d'installation peut apparaître automatiquement après quelques visites.

### 🍎 iPhone/iPad (Safari)

1. **Ouvrir le site** dans Safari : `https://www.retrobus-interne.fr`
2. **Taper** sur le bouton **Partager** (icône avec flèche vers le haut)
3. **Défiler** et sélectionner **"Sur l'écran d'accueil"**
4. **Modifier** le nom si souhaité (URBEX)
5. **Ajouter**
6. L'icône URBEX apparaît sur l'écran d'accueil
7. **Lancer** l'app = mode plein écran

---

## 🧪 Test et Vérification

### 1. Test Local

```powershell
cd C:\Dev\RETROBUS_ESSONNE\interne
npm run dev
```

Ouvrir `http://localhost:5173` et vérifier dans la console :
```
✅ Service Worker enregistré: http://localhost:5173/
```

### 2. Test dans Chrome DevTools

1. **Ouvrir DevTools** (F12)
2. **Onglet Application**
3. **Manifest** : Vérifier les infos (nom, icônes, couleurs)
4. **Service Workers** : Vérifier l'enregistrement
5. **Storage** : Vérifier le cache

### 3. Test Lighthouse

1. **DevTools** → **Lighthouse**
2. Sélectionner **Progressive Web App**
3. **Générer le rapport**
4. Score cible : **90+/100**

### 4. Test sur Mobile

#### Android (Chrome Remote Debugging)
1. Connecter le téléphone en USB
2. Chrome → `chrome://inspect`
3. Ouvrir le site sur le mobile
4. Inspecter et vérifier les logs

#### iOS (Safari Web Inspector)
1. iPhone → Réglages → Safari → Avancé → Inspecteur Web (activer)
2. Mac → Safari → Développement → [Votre iPhone]
3. Ouvrir le site et inspecter

---

## 🎨 Personnalisation des Icônes

1. Préparer un visuel carré localement, sans déformer son ratio.
2. Produire les dimensions exactes listées ci-dessus.
3. Pour `maskable`, garder tout le dessin important dans le disque central de
   rayon 40 % de la largeur ; le fond doit couvrir l'image entière.
4. Mettre à jour les deux manifestes, les liens HTML et le précache du service
   worker ensemble. Utiliser de nouveaux noms de fichiers lors d'un changement
   de visuel et incrémenter la version du cache.
5. Contrôler les fichiers avec `scripts\setup\test-pwa.ps1` sous Windows,
   lorsque l'exécution des scripts est autorisée.

L'ancien script `scripts/generate-pwa-icons.mjs` produit uniquement des
placeholders RBE historiques ; il ne génère pas les nouvelles icônes URBEX.

La mise à jour d'une icône déjà installée dépend de Chrome et du lanceur Android,
pas uniquement du cache du site. Après déploiement, rouvrir la PWA ; si l'ancienne
icône persiste, désinstaller puis réinstaller depuis Chrome. Sur iOS, supprimer
le raccourci puis l'ajouter à nouveau depuis Safari.

---

## 🔧 Configuration Avancée

### Changer les Couleurs

**Fichier** : `public/manifest.json`

```json
{
  "theme_color": "#d30c4c",      // Couleur de la barre d'adresse (Android)
  "background_color": "#0f172a"  // Couleur de fond au lancement
}
```

**Fichier** : `index.html`

```html
<meta name="theme-color" content="#d30c4c" />
```

### Mode d'Affichage

Dans `manifest.json`, modifier `display` :

- `"standalone"` : Mode app complet (recommandé)
- `"fullscreen"` : Plein écran absolu (cache tout)
- `"minimal-ui"` : Minimal avec quelques contrôles
- `"browser"` : Comme un site web normal

### Orientation

```json
{
  "orientation": "any"  // any, portrait, landscape
}
```

---

## 📊 Fonctionnalités PWA

### ✅ Ce qui fonctionne

- ✅ **Installation** sur écran d'accueil (Android + iOS)
- ✅ **Mode standalone** (sans barre d'adresse)
- ✅ **Icône personnalisée** URBEX
- ✅ **Couleurs de marque** (rouge + bleu foncé)
- ✅ **Cache offline** pour navigation basique
- ✅ **Mise à jour automatique** du service worker
- ✅ **Splash screen** au lancement (Android)

### 🚧 Limitations iOS

iOS a quelques limitations PWA :
- ❌ Pas de notifications push (iOS 16.4+)
- ❌ Pas d'accès complet aux fichiers
- ❌ Pas de partage natif complet
- ⚠️ Cache limité à 50 MB
- ⚠️ Service worker peut être tué si inactif

### 📝 À noter

- Le service worker ne fonctionne **que en HTTPS** (sauf localhost)
- Les caches sont **automatiquement nettoyés** lors des mises à jour
- Les **requêtes API** (`/api/*`) ne sont **jamais mises en cache**
- Le cache se remplit **progressivement** lors de la navigation

---

## Confidentialité et publication Google Play

La politique du site public et d'URBEX reste accessible à l'adresse `/rgpd`,
sans connexion, avec le thème habituel de chaque site (Montserrat, couleurs et
composants Trilogy RBE). Les onze rubriques de la politique publique existante
sont conservées et complétées pour URBEX.

Le contenu `src/components/PrivacyPolicyContent.jsx` est présent à l'identique
dans les projets Externe et Interne ; `src/pages/RGPD.jsx` fournit l'habillage
et les métadonnées propres à chaque site. Toute modification du texte doit être
reportée dans les deux copies. La date de révision affichée doit être modifiée
uniquement lors d'une révision du contenu.

- URL à renseigner dans **Contenu de l'application > Politique de confidentialité** :
  `https://www.association-rbe.fr/rgpd`.
- Ne pas utiliser `/mentions-legales` : cette page décrit l'éditeur et les
  responsabilités, pas l'ensemble des traitements de données.
- La section `#suppression` décrit la demande de suppression de compte URBEX et
  des données associées par email. Le lien doit rester accessible sans compte.
  Ce texte ne met pas en place de suppression automatique : les demandes
  doivent être effectivement traitées par l'association.
- Le lien `/rgpd` est conservé sans redirection vers une autre politique.
  La route historique `/rgpd.pdf` du site public affiche aussi cette page.
- Le lien est disponible sur l'écran de connexion et dans le footer URBEX,
  ainsi que dans les mentions légales et le footer du site public.
- Les pages légales restent accessibles pendant la maintenance du site public,
  y compris lorsque la requête de statut de maintenance est en attente.

Avant de demander un nouvel examen :

1. Faire valider le contenu par le responsable des traitements, notamment les
   les durées déjà annoncées (contact : 3 ans ; événements publics : événement
   + 1 an ; navigation : 13 mois ; newsletter : jusqu'à désinscription), les
   critères de conservation des positions GPS, fichiers, journaux et sauvegardes,
   les prestataires et les garanties de transfert. Les délais opérationnels qui
   n'ont pas été confirmés ne doivent pas être inventés.
2. Vérifier les mécanismes de consentement du site public (audience/publicité)
   et les informations présentées au moment des demandes d'autorisation URBEX.
   Une politique publiée ne remplace pas ces mécanismes.
3. Déployer Externe **et** Interne, puis ouvrir l'URL en navigation privée,
   et sur mobile. Vérifier qu'elle affiche bien le document complet à `/rgpd`
   et ne redirige ni vers la connexion ni vers la maintenance.
4. Vérifier que les déclarations **Sécurité des données** correspondent aux
   fonctionnalités réellement distribuées dans la PWA/TWA, notamment les
   données de compte, documents et localisation.
5. Enregistrer la nouvelle URL dans Play Console, puis envoyer les changements
   depuis l'aperçu de la publication. Cette correction ne garantit pas à elle
   seule l'acceptation de l'application.

## 🐛 Dépannage

### Service Worker non enregistré

**Console** : `Service Worker registration failed`

**Solutions** :
1. Vérifier que le site est en **HTTPS**
2. Vérifier que `/service-worker.js` est accessible
3. Vérifier les **logs dans la console**
4. **Vider le cache** et recharger

```javascript
// Dans la console
navigator.serviceWorker.getRegistrations().then(registrations => {
  registrations.forEach(reg => reg.unregister());
  location.reload();
});
```

### Icônes ne s'affichent pas

**Solutions** :
1. Vérifier que les fichiers existent dans `/public/icons/`
2. Vérifier les chemins dans `manifest.json`
3. Vérifier la taille (192x192 et 512x512)
4. Format PNG recommandé (pas SVG pour iOS)

### App non installable

**Vérifier** :
1. ✅ Manifest valide (`/manifest.json` accessible)
2. ✅ Service worker enregistré
3. ✅ Site en HTTPS
4. ✅ Au moins 2 icônes (192 et 512)
5. ✅ `start_url` valide
6. ✅ `display: standalone`

**Chrome DevTools** → **Application** → **Manifest** pour diagnostiquer.

### Cache ne se met pas à jour

**Solution** :
```javascript
// Dans main.jsx, après l'enregistrement du SW
registration.update(); // Force la mise à jour
```

Ou **incrémenter** le nom du cache dans `service-worker.js` :
```javascript
const CACHE_NAME = 'retrobus-essonne-v2'; // v1 → v2
```

---

## 📚 Ressources

- [MDN PWA Guide](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps)
- [Web.dev PWA Checklist](https://web.dev/pwa-checklist/)
- [iOS PWA Limitations](https://firt.dev/notes/pwa-ios/)
- [Manifest Generator](https://www.simicart.com/manifest-generator.html/)
- [Icon Generator](https://www.pwabuilder.com/imageGenerator)

---

## ✅ Checklist de Vérification

- [ ] `manifest.json` créé avec les bonnes couleurs
- [ ] 4 icônes URBEX présentes dans `public/icons/`
- [ ] Icônes redimensionnées aux bonnes tailles
- [ ] `service-worker.js` créé et fonctionnel
- [ ] Balises HTML ajoutées dans `index.html`
- [ ] Service worker enregistré dans `main.jsx`
- [ ] Site déployé en HTTPS
- [ ] Test d'installation sur Android ✅
- [ ] Test d'installation sur iPhone ✅
- [ ] Lighthouse PWA score 90+ ✅

---

**🎉 Site RétroBus Essonne prêt pour installation mobile !**

Pour tester : https://www.retrobus-interne.fr
