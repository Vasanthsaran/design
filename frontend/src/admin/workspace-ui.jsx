import { useEffect, useState } from 'react'
import { adminCache } from './adminApi.js'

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

export function Resource({ path, onExpired, children }) {
  return <ResourceResult result={useResource(path, onExpired)}>{children}</ResourceResult>
}

export function ResourceResult({ result, children }) {
  if (result.loading) return <Loading />
  if (result.error) return <Failed error={result.error} retry={result.reload} />
  return <>
    {result.refreshError && <div className="load-error">
      <Notice error>Could not refresh the cached data. {result.refreshError}</Notice>
      <button className="button" onClick={result.reload}>Try again</button>
    </div>}
    {children(result.data, result.reload)}
  </>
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
