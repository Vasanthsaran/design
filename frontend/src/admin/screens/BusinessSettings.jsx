import { useState } from 'react'
import { adminApi } from '../adminApi.js'
import { Feedback, Field, Resource, useSave } from '../workspace-ui.jsx'

const fields = [
  ['businessName', 'Business name', 'text', 100], ['contactEmail', 'Contact email', 'email', 254],
  ['contactPhone', 'Contact phone', 'tel', 35], ['address', 'Address', 'text', 500],
  ['legalName', 'Approved legal business name', 'text', 150], ['privacyEmail', 'Privacy requests email', 'email', 254],
  ['grievanceName', 'Approved grievance contact name and title', 'text', 150], ['grievanceEmail', 'Grievance contact email', 'email', 254],
  ['instagramUrl', 'Instagram URL', 'url', 500], ['linkedinUrl', 'LinkedIn URL', 'url', 500],
]

export function BusinessSettings({ onExpired }) {
  const [state, save] = useSave(onExpired)
  return <Resource path="/settings" onExpired={onExpired}>{(data, reload) => (
    <SettingsForm data={data} state={state} save={save} reload={reload} />
  )}</Resource>
}

function SettingsForm({ data, state, save, reload }) {
  const [edits, setEdits] = useState({})
  const input = (key) => ({
    value: edits[key] ?? data[key] ?? '',
    disabled: state.busy,
    onChange: (event) => {
      const value = event.target.value
      setEdits((current) => ({ ...current, [key]: value === (data[key] ?? '') ? undefined : value }))
    },
  })
  return (
    <form className="panel form" onSubmit={async (event) => {
      event.preventDefault()
      const form = new FormData(event.currentTarget)
      const values = Object.fromEntries(fields.map(([key]) => [key, form.get(key).trim() || null]))
      if (await save(() => adminApi('/settings', { method: 'PUT', data: values }), 'Business settings saved.')) reload()
    }}>
      <div className="section-heading"><h2>Business details</h2></div>
      <p className="muted">Confirm the address, email and phone for publication before adding the legal business name. Set a privacy requests email before launch. The privacy and grievance fields are public when provided.</p>
      {fields.map(([key, label, type, maxLength]) => (
        <Field label={label} key={key}>{key === 'address'
          ? <textarea name={key} {...input(key)} rows={4} maxLength={maxLength} />
          : <input name={key} {...input(key)} type={type} maxLength={maxLength} required={key === 'businessName'} />}</Field>
      ))}
      <Feedback state={state} />
      <div className="form-footer">
        <button className="button primary block" disabled={state.busy}>{state.busy ? 'Saving…' : 'Save business details'}</button>
      </div>
    </form>
  )
}
