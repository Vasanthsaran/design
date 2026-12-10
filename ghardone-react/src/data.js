export { default as services } from '../backend/prisma/services.json'

export const serviceUpdates = {
  'construction-works': {
    title: 'Construction',
    summary: 'Residential and commercial building construction.',
    intro: 'From foundations to finishing, we build residential and commercial buildings.',
    items: ['Residential construction', 'Commercial construction', 'Masonry, plastering and flooring', 'Site supervision'],
  },
  'interior-designs': {
    title: 'Interior Design',
    imageUrl: '/service-photos/interior-designs.webp',
    alt: 'Finished living room with timber cabinetry and a cream sofa',
    uncropped: false,
  },
  electrical: {
    imageUrl: '/service-photos/electrical.webp',
    alt: 'Electrician fitting a wall switchboard',
    uncropped: false,
  },
  plumbing: {
    summary: 'Borewell drilling, water supply, drainage, and plumbing fixtures.',
    items: ['Borewell drilling', 'Water supply', 'Drainage', 'Plumbing fixtures'],
  },
}

export const additionalServices = [
  {
    id: 'plans-and-design',
    title: 'Plans & Design',
    summary: '2D and 3D plans for your home.',
    imageUrl: '/service-photos/plans-and-design.webp',
    alt: 'Printed CAD floor plan on a drafting table',
    intro: 'Plan your home layout and see how the rooms fit together before construction starts.',
    items: ['2D floor plans', '3D home designs'],
  },
  {
    id: 'services-and-material-supply',
    title: 'Services & Material Supply',
    summary: 'Sourcing and supplying materials for construction and interiors.',
    imageUrl: '/service-photos/services-and-material-supply.webp',
    alt: 'Construction and interior finishing materials',
    intro: 'We source and supply materials for building construction and interior projects.',
    items: ['Construction materials', 'Interior finishing materials'],
  },
]

// shortcut: bundle owner-approved projects here until a public project feed is available.
export const projects = []
