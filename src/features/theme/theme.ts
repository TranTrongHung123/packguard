import { createContext, useEffect, useLayoutEffect, useState } from 'react'

export type ThemePreference = 'light' | 'dark' | 'system'
const storageKey = 'packguard.theme'

export function parseTheme(value: string | null): ThemePreference {
  return value === 'dark' || value === 'system' ? value : 'light'
}

export function resolveTheme(preference: ThemePreference, systemDark: boolean) {
  return preference === 'system' ? (systemDark ? 'dark' : 'light') : preference
}

function readTheme(): ThemePreference {
  try {
    return parseTheme(window.localStorage.getItem(storageKey))
  } catch {
    return 'light'
  }
}

function updateBrowserColor() {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (meta) meta.content = getComputedStyle(document.documentElement).getPropertyValue('--page-bg').trim()
}

// The viewfinder temporarily uses its own palette without changing the saved choice.
export function useCameraTheme(active: boolean) {
  useLayoutEffect(() => {
    if (!active) return
    document.documentElement.dataset.camera = 'active'
    updateBrowserColor()
    return () => {
      delete document.documentElement.dataset.camera
      updateBrowserColor()
    }
  }, [active])
}

export function useAppTheme() {
  const [preference, setPreference] = useState(readTheme)
  const [saved, setSaved] = useState(true)

  useLayoutEffect(() => {
    const media = preference === 'system' ? window.matchMedia('(prefers-color-scheme: dark)') : null
    function apply() {
      document.documentElement.dataset.theme = resolveTheme(preference, media?.matches ?? false)
      updateBrowserColor()
    }
    apply()
    if (!media) return
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [preference])

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key !== storageKey && event.key !== null) return
      if (event.storageArea !== window.localStorage) return
      setPreference(parseTheme(event.newValue))
      setSaved(true)
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  function choose(theme: ThemePreference) {
    setPreference(theme)
    try {
      window.localStorage.setItem(storageKey, theme)
      setSaved(true)
    } catch {
      setSaved(false)
    }
  }

  return { preference, choose, saved }
}

export const ThemeContext = createContext<ReturnType<typeof useAppTheme> | null>(null)
