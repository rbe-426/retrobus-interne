# Tracés d'itinéraires (Planning)

Éditeur d'itinéraire d'une ligne : arrêts, tracé sur la route, export du plan.
Code : `src\IneoRbe.Planning\Itinerary.cs`, `MapControl.cs`, `PdfPlan.cs` ; calcul côté API : `api\src\lib\busRouting.js`, routes `/ineo/bus-route` et `/ineo/map-tiles`.

## Modes de la carte
- **Clic = ajouter un arrêt** : chaque clic ajoute un arrêt à la liste.
- **Clic = tracer l'itinéraire** : chaque clic ajoute un point au tracé, relié en ligne droite au précédent. Le tracé est libre (sites propres, voies privées).

## Calcul sur la route
- Le serveur calcule le trajet bus entre les arrêts (Valhalla, profil `bus`), avec repli sur OSRM (voiture), puis sur une ligne droite si aucun moteur n'est joignable.
- **Gabarit** : hauteur, largeur, longueur (m) et poids (t) sont envoyés au calcul (défauts 3,3 / 2,55 / 12 / 18). Ils s'appliquent à la session.
- Le tracé bus est comparé au tracé poids lourd ; les passages interdits aux poids lourds sont comptés et signalés. Les restrictions dépendent des données OpenStreetMap.
- **Pas de demi-tour sur place** : les arrêts intermédiaires sont traversés (`break_through`). Les aller-retours courts (250 m ou moins) dans une impasse ou une rue latérale sont supprimés.
- Des suggestions (déplacer un arrêt sur la route, retirer, réordonner) apparaissent ; double-clic pour les appliquer.

## Boutons
| Bouton | Effet |
|---|---|
| Annuler le dernier point | Retire le dernier point du tracé |
| Effacer le tracé | Vide tout le tracé |
| Figer le tracé sur la route | Remplace le tracé par l'itinéraire routier calculé. Si un arrêt intermédiaire est sélectionné dans la liste, seul le tronçon de cet arrêt au terminus est recalculé et le début est conservé |
| Recalculer le tracé | Refait tout le tracé depuis les arrêts actuels (utile pour remplacer un ancien tracé enregistré) |
| Exporter le plan (PDF)… | Voir ci-dessous |

## Édition d'un point
Clic droit sur un arrêt ou un point du tracé, puis **Déplacer sur la carte** : le point suit le curseur. Clic gauche pour le poser, clic droit pour annuler.

## Affichage
- **Vue satellite** (Esri World Imagery) à la place d'OpenStreetMap.
- **Noms d'arrêts** : normaux, atténués (40 %) ou masqués.
- **Autres lignes** : affichées ou masquées.

## Export PDF du plan
- Fenêtre de réglage : orientation (paysage ou portrait), zoom (boutons ± ou molette), secteur (glisser la carte), noms d'arrêts.
- Le PDF contient 2 pages : la carte avec le tracé, puis la liste des arrêts.
- Le cadre exporté correspond à l'écran : un zoom fort donne une image moins nette.

## Simulation
Le mode simulation suit le tracé et enchaîne les courses. Les courses « Retour au dépôt » n'ont pas de tracé de ligne : seulement un trajet entre le dernier arrêt de la course précédente et le dépôt.

## Limites connues
- Le calcul dépend d'OpenStreetMap et du serveur Valhalla public ; un arrêt posé du mauvais côté d'une route peut fausser le sens de circulation (le déplacer au clic droit).
- Aucun test visuel automatisé : vérifier le tracé après un recalcul.
