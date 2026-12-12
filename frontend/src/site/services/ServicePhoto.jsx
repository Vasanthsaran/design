import { useState } from 'react'
import { apiOrigin } from './useServiceCatalogue.js'

export default function ServicePhoto({ service: s, eager = false }) {
  const uploaded = s.imageUrl?.startsWith('/api/media/')
  const src = uploaded ? `${apiOrigin}${s.imageUrl}?width=${eager ? 960 : 480}` : s.imageUrl
  const [failed, setFailed] = useState(null)
  const showImage = src && src !== failed
  return (
    // uncropped photos get a blurred copy of themselves behind, in place of empty bands
    <div className="photo-box" style={s.uncropped && showImage ? { '--fill': `url("${src}")` } : undefined}>
      {showImage && <img className={s.uncropped ? 'photo-uncropped' : undefined} src={src} alt={s.alt}
        loading={eager ? 'eager' : 'lazy'} decoding={eager ? 'auto' : 'async'} fetchPriority={eager ? 'high' : undefined}
        onError={() => setFailed(src)} />}
    </div>
  )
}
