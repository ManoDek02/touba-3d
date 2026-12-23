# Touba 3D

Carte 3D de Touba (Sénégal) pour aider les pèlerins à s'orienter et à découvrir l'histoire des lieux.

## Démarrer

```bash
npm install
npm run dev     # développement
npm test        # tests
npm run build   # version de production
```

## Organisation

| Dossier | Rôle |
| --- | --- |
| `src/domain` | Types et calculs purs (distances, recherche), sans dépendance à l'interface |
| `src/data` | Lieux et géométrie de la mosquée, avec leurs sources |
| `src/state` | État partagé (lieu choisi, filtres, ambiance, qualité, visite) |
| `src/map` | Carte MapLibre, couleurs et mouvements de caméra |
| `src/map/scene` | Scène Three.js : lumière, ciel, sol, ville, halos |
| `src/map/scene/mosque` | Modèle de la Grande Mosquée et de son parvis |
| `src/routing` | Itinéraires à pied (A*), calculés dans le navigateur |
| `src/geolocation` | Suivi de la position, uniquement à la demande |
| `src/ui` | Panneau : liste, fiches et itinéraire |
| `public/tiles` | Carte vectorielle de Touba en un seul fichier |
| `public/data` | Rues et ville 3D, produites par les scripts de `scripts/` |

## Ajouter un lieu

Ajouter un objet dans `src/data/places.ts`. Chaque lieu doit avoir au moins une source ;
tout ce qui est incertain va dans `toVerify`, affiché au visiteur.

## Mettre à jour la carte

Avec l'outil [pmtiles](https://github.com/protomaps/go-pmtiles) et une date récente de
<https://maps.protomaps.com/builds/> :

```bash
pmtiles extract https://build.protomaps.com/AAAAMMJJ.pmtiles public/tiles/touba.pmtiles --bbox=-15.95,14.77,-15.80,14.92 --maxzoom=15
```

Puis mettre à jour les rues avec `npm run data:roads` et la ville 3D avec
`npm run data:city -- 033303021.csv.gz`. Ce fichier de Microsoft (16 Mo) n'est pas dans le projet :
l'en-tête de `scripts/build-city.mjs` dit où le trouver.

La ville compte 173 122 bâtiments : 51 394 viennent d'OpenStreetMap, la référence, et 121 728 des
contours que Microsoft détecte sur des images satellite (licence ODbL). Ceux-ci peuvent contenir des
erreurs. `src/map/scene/CityStream.ts` ne construit que les environs du visiteur.

## Rendu 3D

Tout le relief est dessiné par une seule couche, `src/map/scene/SceneLayer.ts`, dans le
contexte WebGL de MapLibre. L'itinéraire et les noms de quartiers passent toujours devant.

- **Ambiances** : une ligne par moment de la journée dans `lighting.ts` (scène) et `style.ts`
  (carte). Celle d'ouverture suit l'heure de Touba.
- **Ouverture** : la carte graphique prépare les effets en arrière-plan (`SceneLayer.prepare`) et
  `cityWorker.ts` construit les maisons sur un second fil. Chaque effet différent coûte environ
  0,3 s : les matières de la mosquée partagent donc le même. Les repères `mosquee-prete`,
  `carte-visible`, `ville-visible` et `ville-complete` se lisent dans l'onglet Performance.
- **Affichage détaillé ou allégé** : choisi selon l'appareil, corrigé si la carte manque
  de fluidité une fois la ville construite, et réglable en bas de la liste des lieux.
- **Promenade sur le parvis** : `src/map/walk`. `Walker` pose la caméra à hauteur d'yeux, `area.ts`
  dit où l'on peut marcher, `look.ts` traduit les mouvements du téléphone. MapLibre n'y dessine que
  les rues, et `SceneLayer.closeUp` prolonge le décor au-delà de ses 150 m.
- **Son de la promenade** : `src/map/walk/sound.ts`, coupé au départ. Vent, pas, brouhaha et moteurs
  sont synthétisés sur l'appareil : aucun fichier, aucun son religieux, aucun mot reconnaissable.
- **Circulation** : `src/map/scene/life/traffic.ts` suit le tracé des vraies rues ; les véhicules sont imaginés.
- **Visites guidées** : `src/data/tour.ts` en définit deux ; en ajouter une suffit à l'afficher.
- **Déboguer** : `window.touba` donne la carte et la scène, en développement seulement.

Ce qui est réel : contours des bâtiments, position des arbres, rues, contours de la mosquée, de
ses galeries et du parvis. Ce qui est supposé ou décoratif : hauteurs, façades et couleurs des
maisons, essence des arbres, lampadaires, passants, mobilier du parvis, et tout
`src/map/scene/life` (foule, palmiers, étals, véhicules, oiseaux). Étals et véhicules, imaginés,
n'apparaissent que pendant la promenade, pour ne pas passer pour des repères.

## Point de retour et rendez-vous

- Les deux repères sont enregistrés sur l'appareil seulement (`src/state/personalPoints.ts`).
- Le code de 6 caractères contient la position elle-même, à 3 m près, avec une clé de contrôle
  contre les fautes de frappe (`src/domain/meetingCode.ts`). Changer `src/data/area.ts` ou
  l'alphabet rendrait faux tous les codes déjà partagés.
- Le lien et le QR code placent tout après le `#` : le serveur ne reçoit ni le lieu ni l'heure.

## Mise en ligne

Le site est prévu pour Cloudflare Pages : de simples fichiers, sans serveur.

1. Une seule fois : `npx wrangler@4.177.0 login`, puis
   `npx wrangler@4.177.0 pages project create touba-3d --production-branch main --force`
   (déjà fait ; `--force` choisit Pages plutôt que Workers, que Cloudflare propose désormais).
2. À chaque version : `npm run deploy` (tests, construction, puis envoi du dossier `dist`).

- `public/_headers` règle la sécurité et le cache. Il demande aussi aux moteurs de recherche de ne
  pas référencer le site : retirer `X-Robots-Tag` pour l'ouverture au public. L'adresse reste
  accessible à toute personne qui la connaît.
- Cloudflare Pages ne sert pas les fichiers par morceaux : `src/map/tileFile.ts` charge donc la
  carte en une fois. Chaque fichier doit rester sous 25 Mio.

## Mode hors ligne

Après la première ouverture, tout est gardé sur l'appareil (`src/offline`). `vite-offline.ts` donne
au service worker la liste des fichiers de chaque version.

- **Coupure** : le téléchargement reprend aux fichiers manquants. Chaque fichier est vérifié, car un
  wifi à page de connexion peut répondre à la place du vrai.
- **Mise à jour** : seuls les fichiers modifiés sont retéléchargés, et le visiteur décide quand
  l'installer.
- **Essayer** : inactif avec `npm run dev`. Faire `npm run build`, puis `npm run preview`, ouvrir la
  page, attendre « Prête à fonctionner sans réseau », arrêter le serveur et recharger.
- Comme le GPS, il exige HTTPS ou `localhost`.

## Géolocalisation

Les navigateurs ne l'autorisent qu'en HTTPS ou sur `localhost`. La position reste sur
l'appareil : elle n'est ni envoyée ni enregistrée.

## Données et licences

- Carte et rues : © contributeurs OpenStreetMap (ODbL), tuiles Protomaps.
- Polices : Noto Sans (SIL Open Font License).
- Mosquée : contour OpenStreetMap ; élévations, minarets et coupoles estimés d'après photos.
