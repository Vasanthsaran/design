import { apiOrigin } from './useServiceCatalogue.js'

export default function ServicePhoto({ service: s, eager = false }) {
  const src = s.imageUrl && (s.imageUrl.startsWith('/api/') ? apiOrigin + s.imageUrl : s.imageUrl)
  return (
    // uncropped photos get a blurred copy of themselves behind, in place of empty bands
    <div className="photo-box" style={s.uncropped && src ? { '--fill': `url("${src}")` } : undefined}>
      {src && <img className={s.uncropped ? 'photo-uncropped' : undefined} src={src} alt={s.alt}
        loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : undefined} />}
    </div>
  )
}
