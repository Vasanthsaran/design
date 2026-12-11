import { useEffect } from 'react'

export function useScrollReveal(content) {
  useEffect(() => {
    let observer
    try {
      observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return
          entry.target.classList.add('is-inview')
          observer.unobserve(entry.target)
        })
      }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' })
      document.querySelectorAll('[data-reveal]:not(.is-inview)').forEach((element) => observer.observe(element))
    } catch {
      document.documentElement.classList.remove('js-motion')
    }
    return () => observer?.disconnect()
  }, [content])
}
