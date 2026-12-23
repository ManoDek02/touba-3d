// Construit public/data/roads.json : le réseau piéton de Touba, d'après OpenStreetMap.
// Usage : npm run data:roads
import { writeFile } from 'node:fs/promises'

const BBOX = '14.77,-15.95,14.92,-15.80' // sud, ouest, nord, est : même zone que touba.pmtiles
const NOT_WALKABLE =
  'motorway|motorway_link|trunk_link|construction|proposed|raceway|bridleway|corridor|abandoned|razed'
const QUERY = `[out:json][timeout:40];
way["highway"]["highway"!~"^(${NOT_WALKABLE})$"]["foot"!~"^(no|private)$"]["access"!~"^(no|private)$"](${BBOX});
out skel qt; >; out skel qt;`

const response = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST',
  headers: { 'User-Agent': 'osm-road-extract/1.0' },
  body: new URLSearchParams({ data: QUERY }),
  signal: AbortSignal.timeout(55_000),
})
if (!response.ok) throw new Error(`Overpass a répondu ${response.status}`)
const { elements, osm3s, remark } = await response.json()
if (remark) throw new Error(`Extraction incomplète : ${remark}`)

const nodes = new Map(elements.filter((e) => e.type === 'node').map((n) => [n.id, n]))
const ways = elements
  .filter((e) => e.type === 'way')
  .map((w) => w.nodes.filter((id) => nodes.has(id)))
  .filter((w) => w.length > 1)

// On ne garde que le plus grand réseau connexe : tout point retenu est ainsi atteignable.
const parent = new Map()
const find = (id) => {
  let root = id
  while ((parent.get(root) ?? root) !== root) root = parent.get(root)
  while (id !== root) {
    const next = parent.get(id) ?? id
    parent.set(id, root)
    id = next
  }
  return root
}
for (const way of ways) for (const id of way) parent.set(find(id), find(way[0]))
const sizes = new Map()
for (const way of ways) sizes.set(find(way[0]), (sizes.get(find(way[0])) ?? 0) + way.length)
const [main] = [...sizes].sort((a, b) => b[1] - a[1])[0]
const kept = ways.filter((way) => find(way[0]) === main)

// Coordonnées entières (1e-6 degré, environ 10 cm), chacune relative à la précédente.
const index = new Map()
const coords = []
let previous = [0, 0]
for (const id of kept.flat()) {
  if (index.has(id)) continue
  index.set(id, index.size)
  const { lon, lat } = nodes.get(id)
  const point = [Math.round(lon * 1e6), Math.round(lat * 1e6)]
  coords.push(point[0] - previous[0], point[1] - previous[1])
  previous = point
}

const output = JSON.stringify({
  source: '© contributeurs OpenStreetMap, ODbL',
  date: osm3s.timestamp_osm_base,
  coords,
  ways: kept.map((way) => way.map((id) => index.get(id))),
})
await writeFile(new URL('../public/data/roads.json', import.meta.url), output)
console.log(`${kept.length}/${ways.length} rues, ${index.size} points, ${Math.round(output.length / 1024)} Ko`)
