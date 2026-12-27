// Reviewed mapping from a legacy service offering to the image-based sub-service cards that cover it.
// An offering is hidden from "Additional Services" only when one of its mapped sub-services is live for that parent,
// so an unpublished sub-service never makes an offering disappear. Offerings not listed here stay visible.
export const offeringCoverage = {
  'construction-works': {
    'Residential construction': ['Residential'],
    'Commercial construction': ['Commercial'],
  },
  'interior-designs': {
    'Modular kitchens': ['Modular Kitchen'],
    'Wardrobes & storage': ['Wardrobe Design'],
    'Living room design': ['Living Hall Interior'],
    'Bedroom interiors': ['Master Bedroom Interior'],
    'False ceilings & lighting': ['False Ceiling'],
    'TV units & pooja rooms': ['TV Unit Design', 'Pooja Room Design'],
  },
  'doors-and-windows': {
    'Wood, aluminium & UPVC windows': ['UPVC Sliding Window', 'UPVC Openable Window', 'Aluminium Sliding Window', 'Aluminium Openable Window', 'Wooden Window', 'MS Steel Window'],
    'Sliding systems': ['UPVC Sliding Window', 'Aluminium Sliding Window'],
  },
  'paint-works': {
    'Interior painting': ['Interior and Exterior Painting'],
    'Exterior painting': ['Interior and Exterior Painting'],
    'Putty & surface prep': ['Wall Putty'],
    'Texture & accent walls': ['Texture Painting'],
  },
  'fabrication-works': {
    'Gates & grills': ['Main Gates', 'Stainless Steel Gates'],
    'Balcony railings': ['Balcony Railing'],
    'Stair handrails': ['Staircase Railing'],
    'Window safety frames': ['Window Grills'],
  },
  electrical: {
    'Wiring & rewiring': ['Electrical Wiring'],
    'Switches & sockets': ['Switches and Sockets'],
    'Lighting installation': ['Lighting Works'],
    'Fan & appliance points': ['Fan, AC, Washing Machine & Geyser Works'],
  },
  plumbing: {
    'Bathroom fixtures': ['Sanitary Works'],
    'Borewell support': ['Borewell'],
  },
  'tiles-and-granites': {
    'Floor tiles': ['Flooring Tiles'],
    'Granite countertops': ['Countertops'],
  },
  'plans-and-design': {
    '2D house plans': ['AutoCAD Plans (2D & 3D)'],
    '3D home designs': ['AutoCAD Plans (2D & 3D)'],
  },
  'services-and-material-supply': {
    'Building materials': ['Sand', 'Aggregate', 'Bricks', 'Silt & Fly Ash'],
  },
}

// Offerings that still need their own icon card: the service's items minus those covered by a live sub-service.
export function additionalOfferings(service) {
  const liveTitles = new Set((service.subServices ?? []).map((option) => option.title))
  const coverage = offeringCoverage[service.slug] ?? {}
  return (service.items ?? []).filter((item) => !(coverage[item] ?? []).some((title) => liveTitles.has(title)))
}
