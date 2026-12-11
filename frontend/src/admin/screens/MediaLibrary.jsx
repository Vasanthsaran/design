import { useState } from 'react'
import { adminApi } from '../adminApi.js'
import { Feedback, Field, Resource, useSave } from '../workspace-ui.jsx'

export const imageName = (asset) => asset.name || asset.publicPath?.split('/').at(-1) || `Image ${asset.id.slice(0, 8)}`

function MediaThumbnail({ asset }) {
  const [missing, setMissing] = useState(false)
  return <li>
    {missing ? <span className="image-unavailable">Image unavailable</span> : (
      <img src={asset.publicPath || `/api/admin/media/${asset.id}`} alt="" loading="lazy" onError={() => setMissing(true)} />
    )}
    <span>{imageName(asset)}</span>
  </li>
}

export function MediaLibrary({ onExpired }) {
  const [state, save] = useSave(onExpired)
  return <Resource path="/media" onExpired={onExpired}>{({ assets, uploadsEnabled }, reload) => (
    <section>
      {uploadsEnabled && <form className="upload" onSubmit={async (event) => {
        event.preventDefault()
        const form = event.currentTarget
        const file = new FormData(form).get('image')
        if (!file?.size) return
        if (await save(() => adminApi('/media', { method: 'POST', file }), 'Image uploaded.')) {
          form.reset()
          reload()
        }
      }}>
        <Field label="Upload an image" hint="JPEG, PNG or WebP, up to 8 MB. Images are saved as WebP."><input type="file" name="image" required accept="image/jpeg,image/png,image/webp" /></Field>
        <button className="button primary" disabled={state.busy}>{state.busy ? 'Uploading…' : 'Upload image'}</button>
      </form>}
      {!uploadsEnabled && <p className="muted">Image uploads are available after storage is configured.</p>}
      <Feedback state={state} />
      {assets.length === 0 ? <p className="empty">No images in your library yet.</p> : (
        <ul className="image-grid">{assets.map((asset) => <MediaThumbnail key={asset.id} asset={asset} />)}</ul>
      )}
    </section>
  )}</Resource>
}
