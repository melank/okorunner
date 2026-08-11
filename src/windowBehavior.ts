import { invoke } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { WebviewWindow } from '@tauri-apps/api/webviewWindow'
import { MANAGE_WINDOW_LABEL } from './appTabs'
import { assertTauriRuntime } from './tauriRuntime'

async function requireManageWindow(): Promise<WebviewWindow> {
  const manage = await WebviewWindow.getByLabel(MANAGE_WINDOW_LABEL)
  if (manage === null) {
    throw new Error('管理画面ウィンドウが見つかりません')
  }

  return manage
}

async function raiseAppWindow(label: string): Promise<void> {
  await invoke('raise_app_window', { label })
}

export async function hideWindowOnClose(): Promise<() => void> {
  assertTauriRuntime()
  const window = getCurrentWindow()

  return await window.onCloseRequested(async (event) => {
    event.preventDefault()
    await window.hide()
  })
}

export async function openManageWindow(): Promise<void> {
  assertTauriRuntime()

  const manage = await requireManageWindow()

  await manage.show()
  await manage.unminimize()
  await raiseAppWindow(MANAGE_WINDOW_LABEL)
  await manage.center()
  await manage.setFocus()
}

export async function quitApp(): Promise<void> {
  assertTauriRuntime()
  await invoke('quit_app')
}
