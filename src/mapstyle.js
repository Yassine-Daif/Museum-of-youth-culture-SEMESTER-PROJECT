// A 1960s British road atlas, printed on paper: A roads red, B roads yellow, railways hatched,
// motorways (built after the Ton-Ups' heyday) drawn as faint "under construction" dashes.
// OpenStreetMap data, OpenMapTiles schema, served keyless by OpenFreeMap. The night is painted on top (bike3d.js).

const sans = ['Noto Sans Regular'];
const bold = ['Noto Sans Bold'];
const italic = ['Noto Sans Italic'];
export const ink = '#2a241c';
export const paper = '#ece1c4';
// Atlas widths at county scale; from z16 roads widen at their true width in metres (px per metre doubles each zoom,
// ~1.35 px/m at z16 around London), so close up the Triton rides on a carriageway of the right size.
const PXM16 = 1.35;
const w = (base, metres = base * 9) => ['interpolate', ['exponential', 2], ['zoom'], 8, base * 0.35, 12, base, 14, Math.max(base * 2.2, metres * PXM16 / 4), 16, metres * PXM16, 22, metres * PXM16 * 64];
const roads = (id, classes, fill, casing, base, metres, minzoom = 8) => [
  {
    id: `${id}-case`, type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom,
    filter: ['all', ['match', ['get', 'class'], classes, true, false], ['!=', ['get', 'brunnel'], 'tunnel']],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': casing, 'line-width': w(base * 1.45, metres + 1.6) },
  },
  {
    id, type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom,
    filter: ['all', ['match', ['get', 'class'], classes, true, false], ['!=', ['get', 'brunnel'], 'tunnel']],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': fill, 'line-width': w(base, metres) },
  },
];

export const mapStyle = {
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: { omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } },
  layers: [
    { id: 'paper', type: 'background', paint: { 'background-color': paper } },
    { id: 'wood', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['match', ['get', 'class'], ['wood', 'forest'], true, false], paint: { 'fill-color': '#c4cf9c', 'fill-opacity': 0.85 } },
    { id: 'grass', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['match', ['get', 'class'], ['grass', 'farmland', 'wetland'], true, false], paint: { 'fill-color': '#dfe0b5', 'fill-opacity': 0.6 } },
    { id: 'park', type: 'fill', source: 'omt', 'source-layer': 'park', paint: { 'fill-color': '#ccd6a2', 'fill-outline-color': '#9fae73' } },
    { id: 'town', type: 'fill', source: 'omt', 'source-layer': 'landuse', filter: ['match', ['get', 'class'], ['residential', 'commercial', 'industrial', 'retail', 'railway'], true, false], paint: { 'fill-color': '#e2cfa6', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 9, 0.9, 15, 0.45] } },
    { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': '#aecbd0', 'fill-outline-color': '#6f97a2' } },
    { id: 'river', type: 'line', source: 'omt', 'source-layer': 'waterway', paint: { 'line-color': '#7fa6b0', 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.6, 15, 3] } },
    { id: 'buildings', type: 'fill', source: 'omt', 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': '#d3bc90', 'fill-outline-color': '#a88f66', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, 0.9] } },
    // railway: the classic black line broken by paper-coloured dashes
    { id: 'rail-base', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 10, filter: ['==', ['get', 'class'], 'rail'], paint: { 'line-color': '#3b352c', 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 1.2, 16, 4] } },
    { id: 'rail-dash', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 12, filter: ['==', ['get', 'class'], 'rail'], paint: { 'line-color': paper, 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.8, 16, 2.2], 'line-dasharray': [3, 3] } },
    ...roads('minor', ['minor', 'service', 'street', 'street_limited'], '#fbf6ea', '#a89a7d', 0.42, 5.5, 12.5),
    // motorways did not exist on these roads yet: drawn as a faint planned line
    {
      id: 'motorway', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 7,
      filter: ['==', ['get', 'class'], 'motorway'],
      paint: { 'line-color': '#9d927b', 'line-opacity': 0.55, 'line-width': w(0.55, 11), 'line-dasharray': [2, 2] },
    },
    ...roads('b-road', ['secondary', 'tertiary'], '#efb437', '#7b5a25', 0.62, 7, 9),
    ...roads('a-road', ['primary', 'trunk'], '#cf3b2c', '#5c1d16', 0.85, 9, 7),
    {
      id: 'a-ref', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 11,
      filter: ['all', ['match', ['get', 'class'], ['primary', 'trunk', 'secondary'], true, false], ['has', 'ref']],
      layout: { 'symbol-placement': 'line', 'symbol-spacing': 420, 'text-field': ['get', 'ref'], 'text-font': bold, 'text-size': 11, 'text-letter-spacing': 0.08, 'text-rotation-alignment': 'viewport' },
      paint: { 'text-color': ink, 'text-halo-color': paper, 'text-halo-width': 2.4 },
    },
    {
      id: 'street-names', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 15,
      filter: ['match', ['get', 'class'], ['primary', 'trunk', 'secondary', 'tertiary', 'minor'], true, false],
      layout: { 'symbol-placement': 'line', 'text-field': ['upcase', ['coalesce', ['get', 'name:en'], ['get', 'name']]], 'text-font': sans, 'text-size': 10.5, 'text-letter-spacing': 0.12 },
      paint: { 'text-color': '#4a3f30', 'text-halo-color': paper, 'text-halo-width': 1.6 },
    },
    {
      id: 'places', type: 'symbol', source: 'omt', 'source-layer': 'place',
      filter: ['match', ['get', 'class'], ['city', 'town', 'village', 'suburb'], true, false],
      layout: {
        'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
        'text-font': ['match', ['get', 'class'], 'suburb', ['literal', italic], ['literal', bold]],
        'text-size': ['match', ['get', 'class'], 'city', 20, 'town', 15, 12],
        'text-transform': ['match', ['get', 'class'], 'suburb', 'none', 'uppercase'],
        'text-letter-spacing': ['match', ['get', 'class'], 'suburb', 0.02, 0.22],
        'text-max-width': 9,
      },
      paint: { 'text-color': ink, 'text-halo-color': paper, 'text-halo-width': 2 },
    },
  ],
};
