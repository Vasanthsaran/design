import { useEffect, useState } from 'react'
import { adminApi } from './adminApi.js'

const dateFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
export const imageName = (asset) => asset.name || asset.publicPath?.split('/').at(-1) || `Image ${asset.id.slice(0, 8)}`

export function DateTime({ value }) {
  return <time dateTime={value}>{dateFormatter.format(new Date(value))}</time>
}

export function Notice({ error, children }) {
  return <p className={error ? 'notice notice-error' : 'notice'} role={error ? 'alert' : 'status'}>{children}</p>
}

export function Loading({ label = 'Loading…' }) {
  return <p className="loading" role="status">{label}</p>
}

export function Failed({ error, retry }) {
  return <div className="load-error"><Notice error>{error}</Notice><button className="button" onClick={retry}>Try again</button></div>
}

export function useResource(path, onExpired) {
  const [result, setResult] = useState({ loading: true })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    adminApi(path, { signal: controller.signal }).then((data) => {
      setResult({ data })
    }).catch((error) => {
      if (error.name === 'AbortError') return
      if (error.status === 401) onExpired()
      else setResult({ error: error.message })
    })
    return () => controller.abort()
  }, [path, version, onExpired])

  function reload() {
    setResult({ loading: true })
    setVersion((previous) => previous + 1)
  }
  return { ...result, reload }
}

export function Resource({ path, onExpired, children }) {
  const result = useResource(path, onExpired)
  if (result.loading) return <Loading />
  if (result.error) return <Failed error={result.error} retry={result.reload} />
  return children(result.data, result.reload)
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
  return [state, save]
}

export function Feedback({ state }) {
  if (state.error) return <Notice error>{state.error}</Notice>
  if (state.success) return <Notice>{state.success}</Notice>
  return null
}

export function Field({ label, hint, children }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
}
