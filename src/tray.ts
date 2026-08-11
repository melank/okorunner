import { TrayIcon, type TrayIconEvent } from '@tauri-apps/api/tray'
import { loadTrayIcon } from './trayIcon'
import {
  bindTrayMenuHost,
  rememberTrayMenuAnchor,
  refreshTrayMenu,
} from './trayMenu'
import { assertTauriRuntime } from './tauriRuntime'

export const TRAY_ID = 'okorunner-main-tray'

let trayInstance: TrayIcon | null = null

function rememberTrayRect(event: TrayIconEvent): void {
  if ('rect' in event) {
    rememberTrayMenuAnchor(event.rect)
  }
}

async function removeExistingTray(): Promise<void> {
  try {
    const existing = await TrayIcon.getById(TRAY_ID)
    if (existing !== null) {
      await existing.close()
    }
    await TrayIcon.removeById(TRAY_ID)
  } catch {
    // 既存トレイがない場合は無視する
  }

  trayInstance = null
  bindTrayMenuHost(null)
}

export async function registerTrayIcon(): Promise<() => Promise<void>> {
  assertTauriRuntime()

  if (trayInstance !== null) {
    return async () => {}
  }

  await removeExistingTray()

  trayInstance = await TrayIcon.new({
    id: TRAY_ID,
    icon: await loadTrayIcon(),
    tooltip: 'やる気起こrunner',
    showMenuOnLeftClick: true,
    action: (event: TrayIconEvent) => {
      rememberTrayRect(event)

      if (
        event.type === 'Click' &&
        event.buttonState === 'Down' &&
        trayInstance !== null
      ) {
        void refreshTrayMenu(trayInstance).catch((error: unknown) => {
          console.error('トレイメニューの更新に失敗しました', error)
        })
      }
    },
  })

  bindTrayMenuHost(trayInstance)
  await refreshTrayMenu(trayInstance)

  return async () => {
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
