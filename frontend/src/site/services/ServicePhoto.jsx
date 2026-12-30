import { useState } from 'react'

// `fromCard`: the card's smaller copy is already loaded, so it is shown behind the larger one until that arrives.
export default function ServicePhoto({ service: s, eager = false, fromCard = false }) {
  const uploaded = s.imageUrl?.startsWith('/api/media/')
  const original = uploaded ? s.imageUrl.split('?')[0] : s.imageUrl
  const thumbnail = uploaded ? `${original}?width=${eager ? 960 : 480}` : original
  const [failed, setFailed] = useState(null)
  const src = failed === thumbnail || failed === original ? original : thumbnail
  const showImage = src && src !== failed
  const behind = fromCard && uploaded ? { background: `url("${original}?width=480") center / ${s.uncropped ? 'contain' : 'cover'} no-repeat` } : undefined
  return (
    // uncropped photos get a blurred copy of themselves behind, in place of empty bands
    <div className="photo-box" style={s.uncropped && showImage ? { '--fill': `url("${src}")` } : undefined}>
      {showImage && <img className={s.uncropped ? 'photo-uncropped' : undefined} src={src} alt={s.alt} style={behind}
        loading={eager ? 'eager' : 'lazy'} decoding={eager ? 'auto' : 'async'} fetchPriority={eager ? 'high' : undefined}
        onError={() => setFailed(src)} />}
    </div>
  )
}
