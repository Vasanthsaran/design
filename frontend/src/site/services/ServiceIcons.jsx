const shapes = {
  home: 'M3 11 12 3l9 8M5 10v11h14V10M10 21v-7h4v7',
  construction: 'M3 8h18v13H3zM3 14h18M9 8v6m6 0v7M6 3h12v5',
  interior: 'M5 12V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v4M3 12a2 2 0 0 1 4 0v3h10v-3a2 2 0 0 1 4 0v6H3zM5 18v3m14-3v3',
  door: 'M5 3h14v18H5zM8 5h8v16M13 12h1',
  paint: 'M3 4h15v5H3zM18 6h3v6h-9v3M10 15h4v7h-4z',
  steel: 'M3 4h18v4H3zM9 8h6v8H9zM3 16h18v4H3z',
  electrical: 'm13 2-8 12h6l-1 8 9-13h-7z',
  plumbing: 'M3 6h8v4h5V6h5v8h-5v-1h-5v5H3zM7 3v3M7 18v3',
  tiles: 'M3 3h18v18H3zM3 12h18M12 3v18',
  plans: 'M3 3h18v18H3zM3 10h8V3m0 7v11m0-6h10M16 15v6',
  supply: 'M3 7h18v14H3zM3 7l4-4h10l4 4M9 7v5h6V7',
  shield: 'M12 2 21 6v6c0 5-4 8-9 10-5-2-9-5-9-10V6zM7 12l3 3 7-7',
  light: 'M5 15h14l-4-9H9zM12 2v4m-6 13-2 2m8-2v3m6-3 2 2',
  window: 'M3 3h18v18H3zM12 3v18M3 12h18',
  tools: 'm3 20 9-9M14 3a5 5 0 0 0-5 7l5 5a5 5 0 0 0 7-5l-4 2-4-4zM3 3l4 4m9 9 5 5',
  layers: 'm12 3 10 6-10 6L2 9zM2 13l10 6 10-6M2 17l10 6 10-6',
  helmet: 'M3 17h18v3H3zM5 17v-3a7 7 0 0 1 5-7V4h4v3a7 7 0 0 1 5 7v3M10 7v6m4-6v6',
  building: 'M5 3h14v18H5zM9 7h1m4 0h1M9 11h1m4 0h1M9 15h1m4 0h1M10 21v-3h4v3',
  bed: 'M3 20v-9h18v9M3 17h18M5 11V5h14v6M7 8h4v3m2-3h4v3',
  cabinet: 'M3 3h18v18H3zM12 3v18M9 11v3m6-3v3',
  kitchen: 'M3 13h18v8H3zM3 13h18M9 13v8M15 13v8M8 9h8l-2-5h-4zM12 2v2',
  gate: 'M3 3v18M21 3v18M3 7l9-3 9 3v12H3zM12 4v15M7 6v13m10-13v13',
  railing: 'M3 5h18M3 19h18M5 5v14M10 5v14M15 5v14M19 5v14',
  faucet: 'M3 20h10M8 20V8a4 4 0 0 1 8 0v4h4v3h-7V8M5 11h6M19 18v2',
  drain: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM8 7h.1M16 7h.1M12 12h.1M8 17h.1M16 17h.1',
  palette: 'M20 14c-2 0-4 1-4 3 0 3-4 4-7 2C2 15 2 7 8 4c7-4 15 1 14 7 0 2-1 3-2 3ZM7 10h.1M10 6h.1M15 6h.1M18 10h.1',
  switch: 'M3 5h18v14H3zM6 8h5v8H6zM15 9h.1m3 0h.1m-1.5 6h.1',
  truck: 'M2 5h13v13H2zM15 10h4l3 4v4h-7M5 18a2 2 0 1 0 4 0m9 0a2 2 0 1 0 4 0',
}

const serviceIcons = {
  'construction-works': 'construction', 'interior-designs': 'interior', 'doors-and-windows': 'door',
  'paint-works': 'paint', 'fabrication-works': 'steel', electrical: 'electrical', plumbing: 'plumbing',
  'tiles-and-granites': 'tiles', 'plans-and-design': 'plans', 'services-and-material-supply': 'supply',
}
export const serviceIcon = (slug) => serviceIcons[slug] ?? 'home'

const itemIconRules = [
  [/supervision|new construction/i, 'helmet'], [/commercial/i, 'building'],
  [/kitchen/i, 'kitchen'], [/wardrobe|storage/i, 'cabinet'], [/bedroom/i, 'bed'],
  [/lighting|light|ceiling/i, 'light'], [/window|sliding/i, 'window'], [/door/i, 'door'],
  [/switch|socket/i, 'switch'], [/gate|grill/i, 'gate'], [/railing|handrail/i, 'railing'],
  [/water supply|bathroom fixture|borewell/i, 'faucet'], [/drainage/i, 'drain'],
  [/colour/i, 'palette'], [/floor|tile|granite|plaster|surface|texture/i, 'layers'],
  [/plan|layout|drawing|design/i, 'plans'], [/repair|hardware|fitting|installation/i, 'tools'],
  [/delivery/i, 'truck'], [/material|cement|aggregate/i, 'supply'], [/home|residential|extension/i, 'home'],
]

export function itemIcon(item, slug) {
  return itemIconRules.find(([pattern]) => pattern.test(item))?.[1] ?? serviceIcon(slug)
}

export function ServiceIcon({ name, className }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={shapes[name] ?? shapes.home} /></svg>
}

export function ServiceBrand({ businessName }) {
  return <a className="service-brand" href="/" aria-label={`${businessName} home`}><ServiceIcon name="home" />{businessName}</a>
}
