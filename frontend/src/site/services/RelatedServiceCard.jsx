import ServicePhoto from './ServicePhoto.jsx'
import { serviceUrl } from './useServiceCatalogue.js'
import { prefetchService } from './servicePagePrefetch.js'

export default function RelatedServiceCard({ service, preview }) {
  const prefetch = preview ? undefined : prefetchService
  return <a className={`project-card${service.imageUrl ? '' : ' detail-related-text'}`} href={serviceUrl(service.slug)} onPointerEnter={prefetch} onFocus={prefetch}>
    {service.imageUrl && <ServicePhoto service={service} />}
    <h3 className="project-title">{service.title}</h3>
    {service.summary && <p className="project-loc">{service.summary}</p>}
  </a>
}
