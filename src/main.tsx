import { getCurrentWindow } from '@tauri-apps/api/window'
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MAIN_WINDOW_LABEL } from './appTabs'
import { initializeAppShell } from './appShell'
import { ManageApp } from './ManageApp'
import './styles.css'

function ManageHost() {
  const [shouldRender, setShouldRender] = useState(false)

  useEffect(() => {
    const window = getCurrentWindow()
    let cancelled = false

    void window.isVisible().then((visible) => {
      if (!cancelled && visible) {
        setShouldRender(true)
      }
    })

    const unlistenFocus = window.onFocusChanged(({ payload: focused }) => {
      if (focused) {
        setShouldRender(true)
      }
    })

    return () => {
      cancelled = true
      void unlistenFocus.then((unlisten) => {
        unlisten()
      })
    }
  }, [])

  if (!shouldRender) {
    return null
  }

  return <ManageApp />
}

function Root() {
  const [windowLabel, setWindowLabel] = useState(() => getCurrentWindow().label)

  useEffect(() => {
    setWindowLabel(getCurrentWindow().label)
  }, [])

  if (windowLabel === MAIN_WINDOW_LABEL) {
    // Hidden host window for tray registration. Suggestions live in the tray menu.
    return null
  }

  return <ManageHost />
}

const rootElement = document.getElementById('root')

if (!rootElement) {
  throw new Error('Application root element is required')
}

initializeAppShell()

createRoot(rootElement).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)
