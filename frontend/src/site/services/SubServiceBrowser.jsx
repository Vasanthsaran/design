import { useId, useMemo, useRef, useState } from 'react'
import { subServicePrice } from './subServicePrice.js'
import { ServiceIcon, itemIcon } from './ServiceIcons.jsx'

// Category-specific icons where the name alone would match an unrelated icon (e.g. Glass falling back to the steel icon).
const categoryIcons = { Glass: 'window', Aluminium: 'layers' }
const tabIcon = (name, slug) => categoryIcons[name] ?? itemIcon(name, slug)

// Groups the options by category in the admin's order. Options without a live category, and categories with no options, are not shown as tabs.
export function groupSubServices(subServices, subCategories = []) {
  const groups = subCategories
    .map((category) => ({ key: category.id, name: category.name, items: subServices.filter((option) => option.categoryId === category.id) }))
    .filter((group) => group.items.length > 0)
  if (!groups.length) return [{ key: 'all', name: null, items: subServices }]
  const categoryIds = new Set(subCategories.map(({ id }) => id))
  const others = subServices.filter((option) => !option.categoryId || !categoryIds.has(option.categoryId))
  return others.length ? [...groups, { key: 'other', name: 'Other', items: others }] : groups
}

export default function SubServiceBrowser({ service, subServices, subCategories }) {
  const groups = useMemo(() => groupSubServices(subServices, subCategories), [subServices, subCategories])
  const [requested, setRequested] = useState(groups[0].key)
  const active = groups.find((group) => group.key === requested) ?? groups[0]
  const tabRefs = useRef([])
  const baseId = useId()
  const tabbed = groups[0].name !== null

  function choose(index) {
    setRequested(groups[index].key)
    tabRefs.current[index]?.focus()
  }

  function onTabKey(event, index) {
    const move = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
    if (move) {
      event.preventDefault()
      choose((index + move + groups.length) % groups.length)
    } else if (event.key === 'Home') {
      event.preventDefault()
      choose(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      choose(groups.length - 1)
    }
  }

  return <div className="sub-browser">
    {tabbed && <div className="sub-tabs" role="tablist" aria-label="Sub-service categories">
      {groups.map((group, index) => {
        const selected = group.key === active.key
        return <button key={group.key} ref={(node) => { tabRefs.current[index] = node }} id={`${baseId}-tab-${index}`}
          className="sub-tab" type="button" role="tab" aria-selected={selected} aria-controls={`${baseId}-panel`}
          tabIndex={selected ? 0 : -1} onClick={() => choose(index)} onKeyDown={(event) => onTabKey(event, index)}>
          <ServiceIcon name={tabIcon(group.name, service.slug)} /><span>{group.name}</span><span className="sub-tab-count" aria-hidden="true">{group.items.length}</span>
        </button>
      })}
    </div>}
    <div id={`${baseId}-panel`} className="sub-tile-grid" role={tabbed ? 'tabpanel' : undefined}
      aria-labelledby={tabbed ? `${baseId}-tab-${groups.indexOf(active)}` : undefined} aria-label={tabbed ? undefined : 'Sub-services'}>
      {active.items.map((option) => <SubServiceTile key={option.id} service={service} option={option} />)}
    </div>
  </div>
}

export function SubServiceTile({ service, option }) {
  const [failed, setFailed] = useState(false)
  const title = option.title || 'Untitled sub-service'
  const href = `/contact.html?${new URLSearchParams({ service: service.slug, subServiceId: option.id, option: option.title })}#enquire`
  const hasImage = Boolean(option.imageUrl) && !failed
  return <a className="sub-tile" href={href}>
    <span className="sub-tile-photo">
      {hasImage
        ? <img src={option.imageUrl} alt={option.alt ?? ''} loading="lazy" decoding="async" onError={() => setFailed(true)} />
        : <SubServicePlaceholder />}
    </span>
    <span className="sub-tile-name">{title}</span>
    <span className="sub-tile-price">{subServicePrice(option)}</span>
  </a>
}

export function SubServicePlaceholder() {
  return <span className="sub-tile-placeholder" aria-hidden="true">
    <svg viewBox="0 0 24 24" focusable="false"><path d="M4 5h16v14H4z" /><path d="m4 16 5-5 4 4 2-2 5 5" /><circle cx="15" cy="9" r="1.5" /></svg>
  </span>
}
