import { adminApi } from '../adminApi.js'
import { Feedback, Field, Resource, useSave } from '../workspace-ui.jsx'

const fields = [
  ['businessName', 'Business name', 'text', 100], ['contactEmail', 'Contact email', 'email', 254],
  ['contactPhone', 'Contact phone', 'tel', 35], ['address', 'Address', 'text', 500],
  ['instagramUrl', 'Instagram URL', 'url', 500], ['linkedinUrl', 'LinkedIn URL', 'url', 500],
]

export function BusinessSettings({ onExpired }) {
  const [state, save] = useSave(onExpired)
  return <Resource path="/settings" onExpired={onExpired}>{(data) => (
    <form className="editor" onSubmit={(event) => {
      event.preventDefault()
      const form = new FormData(event.currentTarget)
      const values = Object.fromEntries(fields.map(([key]) => [key, form.get(key).trim() || null]))
      save(() => adminApi('/settings', { method: 'PUT', data: values }), 'Business settings saved.')
    }}>
      <h2>Business details</h2>
      {fields.map(([key, label, type, maxLength]) => (
        <Field label={label} key={key}>{key === 'address'
          ? <textarea name={key} defaultValue={data[key] ?? ''} rows={4} maxLength={maxLength} />
          : <input name={key} defaultValue={data[key] ?? ''} type={type} maxLength={maxLength} required={key === 'businessName'} />}</Field>
      ))}
      <Feedback state={state} />
      <button className="button primary" disabled={state.busy}>{state.busy ? 'Saving…' : 'Save business details'}</button>
    </form>
  )}</Resource>
}
