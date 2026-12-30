# Inéo RétroBus embarqué

Application Windows embarquée destinée aux ordinateurs installés dans les bus RétroBus Essonne.

## Compatibilité et fonctionnement

### RétroBus T-REX (26.12.002)

Le Gestionnaire Windows devient **RétroBus T-REX**, « ouTils des Responsabilités d'EXploitation ». Les écrans de démarrage et de connexion, les titres, l'installateur et les raccourcis portent ce nom. L'installateur est `artifacts/RetroBus-T-REX-Setup.exe` (`build-installer.ps1 -Product PLANNING`).

Le produit de mise à jour `PLANNING`, l'AppId, l'exécutable et les dossiers de données/installation restent inchangés afin de mettre à jour les postes existants sans perdre leur configuration. URBEX et l'onglet RétroSupport conservent leur nom actuel. L'assistance F1 reste disponible.

### Gestionnaire : assistance F1 (26.12.001)

**F1** ou **Assistance (F1)** capture la page du Gestionnaire et ouvre un formulaire : bug, suggestion ou autre demande, titre, description et commentaire. La capture peut être décochée avant l'envoi volontaire vers **URBEX > RétroSupport > InéoRBE Gestionnaire**.

Le ticket conserve la capture PNG (2 Mo maximum, 1600 pixels par côté), la page et la version dans ses détails en base via l'API authentifiée. Les droits, commentaires et statuts de RétroSupport s'appliquent ; les archives restent dans l'onglet Archives. Les surfaces natives intégrées peuvent être absentes de la capture WPF. En cas d'envoi non confirmé, la saisie reste dans le formulaire : vérifier RétroSupport avant de réessayer pour éviter un doublon.

Les versions suivent **AA.MM.REV** (année, mois, révision à trois chiffres).

- **Windows XP SP3 à Windows 11** (32 et 64 bits) ;
- **.NET Framework 4.0 minimum** (dernière version installable sur XP ; déjà présent ou installable sur Windows 7 et plus récent). L'installateur vérifie sa présence ;
- interface locale minimaliste ;
- vérification de l'accès Internet et des mises à jour au démarrage ;
- démarrage automatique pour tous les utilisateurs du poste ;
- installateur Inno Setup 5.6.1 (compatible XP) avec désinstallation propre ;
- connexion sécurisée **TLS 1.2 embarquée** (BouncyCastle) pour les Windows qui ne la gèrent pas (XP, Vista) : le serveur est validé avec les racines Let's Encrypt (ISRG Root X1/X2) intégrées au programme, sans vérification de révocation, et seul le serveur RétroBus est joignable dans ce mode.

Sur Windows 7 et plus récent avec .NET 4.5+, le chiffrement du système est utilisé. Sur XP/Vista, ou si Windows refuse TLS 1.2, le logiciel bascule seul sur le client embarqué (affiché sur la page « Ce poste »).

Le programme ne télécharge jamais un exécutable sans que son empreinte SHA-256, publiée par l'API Railway, corresponde à l'empreinte du fichier téléchargé.

## Identité du poste (UC) et profil véhicule

L'ordinateur embarqué s'appelle un **UC**. À chaque démarrage (et dès que la connexion revient), le logiciel :

1. lit le **numéro de série (SN)** de l'ordinateur via WMI (BIOS, puis carte mère, puis produit) ; les valeurs génériques des constructeurs (« To Be Filled By O.E.M. », « Default string »…) sont refusées car elles ne distinguent pas deux ordinateurs ;
2. envoie ce SN à l'API Railway (`POST /api/ineo-rbe-desktop/identify`) ;
3. affiche le **profil du véhicule** auquel l'UC est rattaché (ex. « Profil 920 ») et le conserve en cache local pour fonctionner sans Internet.

Côté URBEX (**Inéo RétroBus > Profils véhicules**), chaque profil porte le **N° IMEI** (boîtier GPS) et le **N° de série UC**. Un UC qui s'identifie pour la première fois apparaît dans la liste **UC détectés** : il suffit de le rattacher au véhicule voulu, puis de cliquer sur « Actualiser le profil » sur l'UC.

## Profils écrans, simulateur et véhicule pilote

**Profils écrans (URBEX > Inéo RétroBus > Profils écrans).** Un profil regroupe les écrans d'un véhicule : pour chacun, son **emplacement** (girouette avant/latérale/arrière, intérieur avant/milieu/arrière, libre), sa **position** sur le plan du véhicule (glisser-déposer), sa **taille** (largeur sur le plan + résolution en pixels) et ses deux images (**perte de connexion** / **média si connecté**, 6 Mo max, PNG/JPEG/GIF/WebP, stockées sur le serveur). Le profil se rattache à un véhicule dans **Profils véhicules**.

**Simulateur d'écrans (logiciel UC > Config SAEIV).** Le logiciel récupère le profil écran de son véhicule et ses images, les conserve localement (utilisables hors connexion) et les affiche sur un plan. Il bascule seul entre l'image « connecté » et l'image « perte de connexion » selon l'état du réseau. Un double-clic sur un écran l'ouvre dans une fenêtre à son ratio réel ; « Mire de test » affiche une mire de couleur pendant 60 s.

**Contenu SAEIV.** « Publier la révision » du configurateur envoie au serveur la configuration (annonces, écrans) et les fichiers (sons, images ≤ 25 Mo). L'UC la télécharge à la synchronisation suivante, l'applique, puis rejoue les annonces « à l'allumage » si elles n'avaient pas pu l'être. La révision déclarée par l'UC est celle réellement appliquée.

**Synchronisation.** Le logiciel interroge `POST /api/ineo-rbe-desktop/sync` (toutes les 60 s, 15 s pour le véhicule pilote) : profil du véhicule, profil écran (révision) et commandes. L'URBEX voit en retour la version du logiciel, l'état du réseau du PC et si le profil écran est à jour. L'ancienne route `identify` reste disponible pour les logiciels déjà installés.

**Véhicule pilote (URBEX > Inéo RétroBus > Véhicule pilote).** Borne de test propre à Inéo (hors parc RBE), identifiée par le **numéro de série du PC pilote** (différent des UC rattachés aux véhicules). L'URBEX affiche son état (en ligne, version, dernière connexion, réseau, profil écran à jour) et son aperçu en temps réel, et permet d'envoyer des commandes : vérifier/installer la mise à jour, recharger le profil et les écrans, jouer une annonce de test, afficher une mire de test. Les commandes sont exécutées à la prochaine synchronisation du PC pilote et expirent après 10 minutes.

> Test local : définir la variable d'environnement `INEO_RBE_API_BASE` (par exemple `http://127.0.0.1:3999/api/ineo-rbe-desktop`) fait pointer le logiciel vers un serveur local. Seules les adresses `http://` de la machine elle-même sont acceptées.

## Config SAEIV

L'onglet **Config SAEIV** regroupe deux sous-onglets, dans une interface volontairement « Windows classique » :

### Configuration annonces sonores

**T-REX 26.12.011 / UC 26.12.005** — cohérence de la fenêtre des annonces : étapes numérotées (modèle général, ligne et sens, arrêts), arrêts listés dans l'ordre du parcours, état de chaque sens affiché. Le numéro de ligne et la destination se règlent uniquement au niveau de la ligne / du sens (les champs par arrêt, ignorés dès qu'une ligne existait, sont retirés) et alimentent aussi les annonces existantes en synthèse vocale. Un module hérité reste écoutable mais n'est modifiable qu'après avoir coché « Personnaliser » ou « Faire une exception ». Fermer une fenêtre avec des modifications non validées ou non enregistrées demande confirmation.

Le **modèle général** contient les cinq compositions (avant, à l'arrêt, annonce de ligne, accueil, terminus). Les nouvelles lignes/sens le suivent automatiquement. Cocher **Personnaliser les annonces de cette ligne / ce sens** crée une composition indépendante ; décocher revient au modèle général. Les lignes enregistrées avec les anciennes versions restent personnalisées afin de conserver leur travail. Priorité : exception d'arrêt, puis ligne personnalisée, puis modèle général. **Valider** ferme l'éditeur ; **Enregistrer** dans la fenêtre principale des annonces sauvegarde l'ensemble du profil.

La liste **Voix de test sur ce PC** de l'éditeur utilise les voix SAPI5 visibles par T-REX 32 bits et Claire SAPI4 lorsqu'elle est détectée. **Actualiser les voix du PC** recharge la liste. Ce choix ne concerne que la préécoute et n'est pas enregistré dans le profil UC. La préécoute s'exécute dans un processus séparé (T-REX 26.12.010) : une voix installée mais défaillante affiche une erreur au lieu de faire planter T-REX, et **Arrêter l'écoute** coupe la lecture immédiatement. **Tonalité** désigne le pitch (grave/aigu, 0 neutre) ; l'échelle historique d'un autre panneau vocal n'est pas nécessairement identique.

Les blocs texte/variables consécutifs avec la même vitesse et le même pitch sont regroupés en une seule lecture TTS, en préécoute comme sur l'UC. Seul un bloc **Pause** positif interrompt ce regroupement (une pause de 0 ms est ignorée). Les fichiers audio, annonces existantes et changements de réglages vocaux restent des lectures distinctes. La ponctuation saisie conserve la prosodie naturelle de la voix.

**T-REX 26.12.005 / UC 26.12.002** : choisir la ligne puis le sens **ALLER / RETOUR**, puis **Configurer les annonces de la ligne et du sens**. Chaque sens conserve ses blocs avant l'arrêt, à l'arrêt, annonce de ligne au début de course, accueil voyageurs et terminus. Le numéro de ligne prononcé et la destination sont saisis une fois par sens ; l'info trafic reste commune à la ligne. Les arrêts héritent des blocs de leur sens, avec personnalisation possible.

Les déclenchements restent ceux du lecteur : GPS avant/à l'arrêt, début de course et arrivée au terminus. L'accueil s'enchaîne après l'annonce à l'arrêt avec le même rayon GPS ; aucun signal d'ouverture de porte n'est utilisé. Aucune pause supplémentaire n'est insérée entre les blocs : ajouter un bloc pause uniquement lorsque souhaité. Mettre à jour l'API et l'UC avant de publier un profil utilisant les modèles par sens.

Dans **T-REX**, l'éditeur ouvre une fenêtre blanche d'assemblage de blocs pour chaque arrêt de chaque ligne :

- Modèle commun **avant l'arrêt** (texte « Prochain arrêt », pause de 300 ms, nom d'arrêt) ; module **à l'arrêt** désactivé initialement.
- Blocs réordonnables : texte libre, nom d'arrêt, numéro de ligne, direction, info trafic, pause ou annonce existante.
- Nom d'arrêt prononcé saisi par arrêt ; numéro de ligne et destination saisis par ligne / sens ; info trafic partagée par ligne. Exception par arrêt indépendante et copie entre arrêts du même nom.
- Préécoute avec les voix TTS installées ; vitesse et pitch par bloc parlé. Ces réglages ne transforment pas les fichiers audio.
- Déclenchement par rayon GPS, une fois par arrêt et par course. « À l'arrêt » ne détecte pas l'immobilisation ; un rayon « avant » de 0 déclenche immédiatement.

Les modules sont **désactivés par défaut** pour préserver les profils existants. Les anciennes annonces restent dans la bibliothèque. Enregistrer conserve le profil local ; **Publier la révision** transmet les modules aux UC. Le serveur doit prendre en charge `announcementModules` (vérification préalable via `/ineo/content-capabilities`) et les UC doivent disposer du nouveau lecteur. Déployer l'API et le logiciel UC avant d'activer les modules en exploitation.

Fonctionnement des annonces classiques :

- Une annonce = un nom, un fichier son (`wav`, `mp3`, `wma`, 50 Mo max), un point GPS (latitude / longitude) et une variable de déclenchement :
  - **Position GPS** : l'annonce se diffuse quand le bus entre dans le rayon du point ;
  - **Pré-annonce** : l'annonce se diffuse X mètres avant le point.
- Le bouton **Écouter** permet de tester le son sans attendre le GPS.
- La case **Diffuser les annonces automatiquement** démarre la lecture selon la position GPS. Deux sources, au choix (`Automatique` par défaut) :
  - **Localisation Windows** (Windows 7 et plus récent) ;
  - **Port série** (obligatoire sous XP/Vista) : lecture d'un récepteur GPS USB/série qui émet des phrases NMEA 0183 (GGA/RMC, somme de contrôle vérifiée). Port `AUTO` = détection du port qui répond, sinon COMx et vitesse (4800 à 115200 bauds) à choisir. Une annonce ne se rejoue qu'après que le bus s'est éloigné du point.
- Plusieurs annonces déclenchées en même temps sont lues l'une après l'autre.

### Configurations d'écrans

Pour chaque écran SAEIV : un nom, une **image de perte de connexion** (affichée sans Internet) et un **média/image si connecté**. L'aperçu met en gras l'image qui serait diffusée avec l'état réseau actuel. Pour l'instant, seules des images sont importables (`png`, `jpg`, `bmp`, `gif`, 20 Mo max). La diffusion effective sur les écrans sera ajoutée ultérieurement.

### Stockage

La configuration est enregistrée dans `C:\ProgramData\IneoRbe\` (`saeiv-config.json`, dossiers `sounds`, `screens` et `media`), partagée par tous les comptes Windows du poste, et conservée lors d'une mise à jour ou d'une désinstallation.

## Compiler l'installateur

1. Installer **Visual Studio Build Tools** avec la charge de travail « .NET desktop build tools ».
2. Installer **Inno Setup 5.6.1** (`innosetup-5.6.1-unicode.exe` sur https://files.jrsoftware.org/is/5/) : la version 6 refuse de produire un installateur pour XP.
3. Ouvrir PowerShell dans ce dossier puis exécuter :

```powershell
powershell -ExecutionPolicy Bypass -File .\build-installer.ps1
```

Le script télécharge une fois, avec vérification de leur empreinte SHA-256, les assemblies de référence .NET 4.0 (`.refs\`) et BouncyCastle (`lib\`). Compiler contre les assemblies 4.0 garantit qu'aucune API plus récente que XP n'est utilisée. Il affiche à la fin la version et l'empreinte de l'installateur, créé dans `artifacts\InéoRétroBus-Setup.exe`.

## Publier une mise à jour

**T-REX 26.12.004** conserve le fonctionnement normal du Gestionnaire et ajoute le banc d'essai des annonces via `/local`. Ce banc d'essai limité n'est pas un environnement local complet ; la refonte des annonces par sens et par type n'est pas incluse.

### Essai local avant publication

Lancer `powershell -ExecutionPolicy Bypass -File .\start-local.ps1` pour compiler en Debug et ouvrir **T-REX - TEST LOCAL**, sans installation. `-BuildOnly` compile sans ouvrir de fenêtre.

Ce banc d'essai ouvre l'éditeur d'annonces actuel avec une ligne fictive, sans authentification, appel API, recherche de mise à jour ni publication. Les sauvegardes sont conservées dans `%LOCALAPPDATA%\RetroBus-T-REX-Test`, séparément des profils installés. La préécoute utilise les voix du poste. La ligne fictive a deux arrêts dans chaque sens. Ce n'est pas une simulation de toute l'application.

Pour la refonte en cours, tester localement et **attendre la validation explicite de l'utilisateur avant toute publication**.

Pour **T-REX**, chaque livraison comprend systématiquement la compilation, la publication de l'installateur `PLANNING` sur le serveur et la mise à jour de l'artifact partagé. Une compilation seule n'est pas une publication. Vérifier la détection depuis la version précédente, le téléchargement et son SHA-256. Si une dépendance API ou UC change, la livrer également avant l'activation de la fonctionnalité.

La révision **T-REX 26.12.003** ajoute les modules d'annonces par blocs ; le lecteur embarqué correspondant est **UC 26.12.001**.

1. Incrémenter `AssemblyVersion` et `AssemblyFileVersion` dans `src\IneoRbe.Desktop\Properties\AssemblyInfo.cs`.
2. Compiler l'installateur (voir ci-dessus).
3. Dans l'URBEX : **Inéo RétroBus > Logiciel > Installateur UC**, importer le fichier avec son numéro de version (et des notes facultatives).
4. Ajouter une entrée au journal des modifications (`/api/changelog`).

Aucune variable Railway n'est nécessaire : l'API propose la version la plus récente de l'URBEX et la sert elle-même (`GET /api/ineo-rbe-desktop/installer/:id`), ce qui est indispensable pour les Windows anciens qui ne peuvent joindre que le serveur RétroBus. Les variables `INEO_RBE_DESKTOP_*` (installateur hébergé ailleurs, par exemple une GitHub Release) restent prises en compte : la version la plus récente l'emporte, et à version égale celle de l'URBEX.

L'application interroge `GET /api/ineo-rbe-desktop/update`, compare la version reçue avec la sienne et active le bouton **Mettre à jour** seulement si une version plus récente existe. Elle vérifie l'empreinte SHA-256 du fichier téléchargé avant de le lancer, et se relance seule après l'installation, réussie ou non.

> Mise à jour depuis une version installée avec un ancien installateur (Inno 6) : même identifiant d'application et même dossier, l'installation se fait par-dessus. Ne désactivez pas `ArchitecturesInstallIn64BitMode` dans `installer\IneoRbe.iss`, sinon une 2e copie serait créée dans `Program Files (x86)`.