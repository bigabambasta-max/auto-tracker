'use client'
import { useEffect, useState } from 'react'
import { Sun, Moon, Contrast } from 'lucide-react'
const themes = { system: Contrast, light: Sun, dark: Moon }
export function Theme() {
  const [choice, choose] = useState('system')
  useEffect(() => {
    const root = document.documentElement
    function refresh() {
      const value = root.dataset.theme || 'system'
      choose(value)
      document
        .querySelector('meta[name=theme-color]')
        ?.setAttribute('content', getComputedStyle(document.body).backgroundColor)
    }
    const media = matchMedia('(prefers-color-scheme: dark)')
    const observer = new MutationObserver(refresh)
    observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] })
    media.addEventListener('change', refresh)
    refresh()
    return () => {
      observer.disconnect()
      media.removeEventListener('change', refresh)
    }
  }, [])
  const Icon = themes[choice as keyof typeof themes] ?? Contrast
  return (
    <div className="theme">
      <Icon size={17} aria-hidden />
      <select
        aria-label="Тема оформления"
        value={choice}
        onChange={(e) => {
          const value = e.target.value
          document.documentElement.dataset.theme = value
          choose(value)
          try {
            localStorage.setItem('appearance', value)
          } catch {
            /* Session only */
          }
        }}
      >
        <option value="system">Система</option>
        <option value="light">Светлая</option>
        <option value="dark">Тёмная</option>
      </select>
    </div>
  )
}
