import { useCallback, useEffect, useRef, useState } from 'react'
import { adminCache, uploadImage } from './adminApi.js'
import { AdminIcon } from './admin-ui.jsx'

const dateFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
export const enquiryStatuses = { NEW: 'New', IN_PROGRESS: 'In progress', CLOSED: 'Closed' }
export const slugFromTitle = (title) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 120).replace(/-$/, '')
export const imageName = (asset) => asset.name || asset.publicPath?.split('/').at(-1) || `Image ${asset.id.slice(0, 8)}`

export function DateTime({ value }) {
  return <time dateTime={value}>{dateFormatter.format(new Date(value))}</time>
}

export function Notice({ error, children }) {
  return <p className={error ? 'notice notice-error' : 'notice'} role={error ? 'alert' : 'status'}>{children}</p>
}

export function Loading({ label = 'Loading…' }) {
  return <p className="loading" role="status"><span className="spinner" aria-hidden="true" />{label}</p>
}

// Placeholder blocks with the size of the content they stand for, so nothing moves when it arrives.
export function Skeleton({ className, count = 1, label = 'Loading…' }) {
  return <div className={className} role="status">
    <span className="visually-hidden">{label}</span>
    {Array.from({ length: count }, (_, index) => <span className="skeleton" key={index} aria-hidden="true" />)}
  </div>
}

export function Failed({ error, retry }) {
  return <div className="load-error"><Notice error>{error}</Notice><button type="button" className="button" onClick={retry}>Try again</button></div>
}

export function useResource(path, onExpired) {
  const [result, setResult] = useState(() => {
    const data = adminCache.peek(path)
    return data === undefined ? { loading: true } : { data }
  })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let active = true
    let sequence = 0
    function refresh(force = false) {
      const current = ++sequence
      adminCache.read(path, { force }).then((data) => {
        if (active && current === sequence) setResult({ data })
      }).catch((error) => {
        if (!active || current !== sequence || error.name === 'AbortError') return
        if (error.status === 401) onExpired()
        else setResult((previous) => previous.data !== undefined
          ? { data: previous.data, refreshError: error.message }
          : { error: error.message })
      })
    }
    refresh()
    const unwatch = adminCache.watch(refresh)
    return () => { active = false; unwatch() }
  }, [path, version, onExpired])

  function reload() {
    setResult({ loading: true })
    setVersion((previous) => previous + 1)
  }
  return { ...result, reload }
}

export function Resource({ path, onExpired, fallback, children }) {
  const { data, loading, error, refreshError, reload } = useResource(path, onExpired)
  if (loading) return fallback ?? <Loading />
  if (error) return <Failed error={error} retry={reload} />
  return <>
    {refreshError && <div className="load-error">
      <Notice error>Could not refresh the cached data. {refreshError}</Notice>
      <button type="button" className="button" onClick={reload}>Try again</button>
    </div>}
    {children(data, reload)}
  </>
}

// Keeps a record as it was when its editor opened. A background refresh must not swap the revision under unsaved
// edits, because the server uses it to detect a conflicting save.
export function useOpened(id, list) {
  const [opened, setOpened] = useState(null)
  const item = opened ?? list.find((entry) => entry.id === id)
  if (!opened && item) setOpened(item)
  return item
}

export function useSave(onExpired) {
  const [state, setState] = useState({})
  async function save(task, success) {
    setState({ busy: true })
    try {
      await task()
      setState({ success })
      return true
    } catch (error) {
      if (error.status === 401 && onExpired) onExpired()
      else setState({ error: error.message })
      return false
    }
  }
  const reset = useCallback(() => setState({}), [])
  return [state, save, reset]
}

// Status changes from a list stay busy until the new list has arrived, so an editor cannot open on the old record.
// The change itself has succeeded by then: a failed refresh is reported by the list, not as a failed change.
export async function changeAndRefresh(change, path) {
  await change()
  await adminCache.read(path).catch(() => {})
}

export function useImageUpload(onExpired) {
  const [state, save] = useSave(onExpired)
  function upload(event, select, message) {
    const input = event.currentTarget
    const file = input.files[0]
    input.value = ''
    if (file) return save(async () => select(await uploadImage(file)), message)
  }
  return [state, upload]
}

export function Feedback({ state, busyLabel }) {
  if (state.busy && busyLabel) return <p role="status">{busyLabel}</p>
  if (state.error) return <Notice error>{state.error}</Notice>
  if (state.success) return <Notice>{state.success}</Notice>
  return null
}

// The browser's own validation message is repeated under the field and stays until the value changes.
export function Field({ label, hint, children }) {
  const [problem, setProblem] = useState('')
  const field = useRef(null)
  // A value can also be filled in by the form, such as a page address made from the title.
  useEffect(() => { if (problem && !field.current.querySelector(':invalid')) setProblem('') })
  return <div ref={field} className={problem ? 'field field-invalid' : 'field'}
    onInvalidCapture={(event) => setProblem(event.target.validationMessage)}
    onInputCapture={() => setProblem('')} onChangeCapture={() => setProblem('')}>
    <label><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
    {problem && <p className="field-problem" role="alert"><AdminIcon name="alert" />{problem}</p>}
  </div>
}

export function ImageSelect({ label, assets, placeholder = 'No cover image', ...props }) {
  return <Field label={label}><select {...props}>
    <option value="">{placeholder}</option>
    {assets.map((asset) => <option key={asset.id} value={asset.id}>{imageName(asset)}</option>)}
  </select></Field>
}

export function ImageUpload({ label, hint = 'JPEG, PNG or WebP, up to 8 MB.', ...props }) {
  return <Field label={label} hint={hint}><input className="file-input" type="file" accept="image/jpeg,image/png,image/webp" {...props} /></Field>
}
