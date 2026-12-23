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
| `src/state` | État partagé (lieu choisi, filtres, jour/nuit) |
| `src/map` | Carte MapLibre, style et modèle 3D Three.js |
| `src/routing` | Itinéraires à pied (A*), calculés dans le navigateur |
| `src/geolocation` | Suivi de la position, uniquement à la demande |
| `src/ui` | Panneau : liste, fiches et itinéraire |
| `public/tiles` | Carte vectorielle de Touba en un seul fichier |
| `public/data` | Réseau de rues, produit par `scripts/build-roads.mjs` |

## Ajouter un lieu

Ajouter un objet dans `src/data/places.ts`. Chaque lieu doit avoir au moins une source ;
tout ce qui est incertain va dans `toVerify`, affiché au visiteur.

## Mettre à jour la carte

Avec l'outil [pmtiles](https://github.com/protomaps/go-pmtiles) et une date récente de
<https://maps.protomaps.com/builds/> :

```bash
pmtiles extract https://build.protomaps.com/AAAAMMJJ.pmtiles public/tiles/touba.pmtiles --bbox=-15.95,14.77,-15.80,14.92 --maxzoom=15
```

Puis mettre à jour les rues avec `npm run data:roads`.

## Géolocalisation

Les navigateurs ne l'autorisent qu'en HTTPS ou sur `localhost`. La position reste sur
l'appareil : elle n'est ni envoyée ni enregistrée.

## Données et licences

- Carte et rues : © contributeurs OpenStreetMap (ODbL), tuiles Protomaps.
- Polices : Noto Sans (SIL Open Font License).
- Mosquée : contour OpenStreetMap ; minarets et coupoles estimés d'après photos.
