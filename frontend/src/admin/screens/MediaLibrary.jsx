import { useState } from 'react'
import { adminApi } from '../adminApi.js'
import { AdminIcon } from '../admin-ui.jsx'
import { Feedback, ImageUpload, imageName, Resource, useSave } from '../workspace-ui.jsx'

function MediaThumbnail({ asset }) {
  const [missing, setMissing] = useState(false)
  return <li>
    {missing ? <span className="image-unavailable">Image unavailable</span> : (
      <img src={asset.publicPath || `/api/admin/media/${asset.id}`} alt="" loading="lazy" decoding="async" onError={() => setMissing(true)} />
    )}
    <span className="media-name">{imageName(asset)}</span>
  </li>
}

export function MediaLibrary({ onExpired }) {
  const [state, save] = useSave(onExpired)
  return <Resource path="/media" onExpired={onExpired}>{({ assets, uploadsEnabled }, reload) => (
    <section className="stack">
      {uploadsEnabled && <form className="panel" onSubmit={async (event) => {
        event.preventDefault()
        const form = event.currentTarget
        const file = new FormData(form).get('image')
        if (!file?.size) return
        if (await save(() => adminApi('/media', { method: 'POST', file }), 'Image uploaded.')) {
          form.reset()
          reload()
        }
      }}>
        <ImageUpload label="Upload an image" hint="JPEG, PNG or WebP, up to 8 MB. Images are saved as WebP." name="image" required />
        <button className="button primary block" disabled={state.busy}><AdminIcon name="upload" />{state.busy ? 'Uploading…' : 'Upload image'}</button>
      </form>}
      {!uploadsEnabled && <p className="muted">Image uploads are available after storage is configured.</p>}
      <Feedback state={state} />
      <div className="section-heading"><h2>All images</h2><span>{assets.length}</span></div>
      {assets.length === 0 ? <p className="empty">No images in your library yet.</p> : (
        <ul className="media-grid">{assets.map((asset) => <MediaThumbnail key={asset.id} asset={asset} />)}</ul>
      )}
    </section>
  )}</Resource>
}
