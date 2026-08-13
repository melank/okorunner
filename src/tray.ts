import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import { TrayIcon, type TrayIconEvent } from '@tauri-apps/api/tray'
import { loadTrayIcon } from './trayIcon'
import {
  bindTrayMenuHost,
  rememberTrayMenuAnchor,
  refreshTrayMenu,
} from './trayMenu'
import { assertTauriRuntime } from './tauriRuntime'

export const TRAY_ID = 'okorunner-main-tray'

/** Emitted from Rust when the pointer enters the tray icon. */
export const TRAY_HOVER_EVENT = 'okorunner-tray-hover'

let trayInstance: TrayIcon | null = null
let unlistenTrayHover: UnlistenFn | undefined

function rememberTrayRect(event: TrayIconEvent): void {
  if ('rect' in event) {
    rememberTrayMenuAnchor(event.rect)
  }
}

async function resolveTrayIcon(): Promise<TrayIcon> {
  // Prefer the Rust-created tray (stable on macOS 26+ menu bar permissions).
  const existing = await TrayIcon.getById(TRAY_ID)
  if (existing !== null) {
    // Icon is already set in Rust. Optional JS refresh must not block menu setup —
    // Image.fromBytes has hung in production WKWebView builds.
    void loadTrayIcon()
      .then((icon) => existing.setIcon(icon))
      .catch((error: unknown) => {
        console.error('トレイアイコンの更新に失敗しました', error)
      })
    await existing.setTooltip('やる気起こrunner')
    await existing.setShowMenuOnLeftClick(true)
    return existing
  }

  return TrayIcon.new({
    id: TRAY_ID,
    icon: await loadTrayIcon(),
    tooltip: 'やる気起こrunner',
    showMenuOnLeftClick: true,
    action: (event: TrayIconEvent) => {
      rememberTrayRect(event)
    },
  })
}

export async function registerTrayIcon(): Promise<() => Promise<void>> {
  assertTauriRuntime()

  if (trayInstance !== null) {
    return async () => {}
  }

  trayInstance = await resolveTrayIcon()
  bindTrayMenuHost(trayInstance)

  // Paint a menu immediately, then refresh suggestions in the background.
  await refreshTrayMenu(trayInstance, { deferSuggestionLoad: true })
  void refreshTrayMenu(trayInstance).catch((error: unknown) => {
    console.error('トレイメニューの更新に失敗しました', error)
  })

  unlistenTrayHover = await listen(TRAY_HOVER_EVENT, () => {
    if (trayInstance === null) {
      return
    }
    void refreshTrayMenu(trayInstance).catch((error: unknown) => {
      console.error('トレイメニューの更新に失敗しました', error)
    })
  })

  return async () => {
    unlistenTrayHover?.()
    unlistenTrayHover = undefined
    await trayInstance?.close()
    trayInstance = null
    bindTrayMenuHost(null)

    try {
      await TrayIcon.removeById(TRAY_ID)
    } catch {
      // 既に削除済みの場合は無視する
    }
  }
}
