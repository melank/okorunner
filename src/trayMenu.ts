import { invoke } from '@tauri-apps/api/core'
import { Menu, NativeIcon } from '@tauri-apps/api/menu'
import type { TrayIcon } from '@tauri-apps/api/tray'
import {
  completeSuggestion,
  getCurrentSuggestion,
  suggestNextTask,
  TIME_BAND_LABELS,
  undoSuggestionCompletion,
  type Suggestion,
} from './suggest'
import { formatTauriError } from './tauriRuntime'
import { loadTimeBandIcon } from './trayMenuIcons'
import { formatFixedMenuLabel, formatSuggestionMenuLine } from './trayMenuLayout'
import { completionMessage, type ViewState } from './viewState'
import { openManageWindow, quitApp } from './windowBehavior'

export type TrayRect = {
  position: { x: number; y: number }
  size: { width: number; height: number }
}

let trayRef: TrayIcon | null = null
let lastTrayRect: TrayRect | undefined
let view: ViewState = { kind: 'loading' }
let loadPromise: Promise<void> | null = null

export function bindTrayMenuHost(tray: TrayIcon | null): void {
  trayRef = tray
  if (tray === null) {
    lastTrayRect = undefined
  }
}

export function rememberTrayMenuAnchor(rect: TrayRect): void {
  lastTrayRect = rect
}

async function popupMenuAtTray(): Promise<void> {
  // Native menus always dismiss on click; reopen the status-item menu after
  // dismissal settles. Menu.popup() from the hidden Accessory host is unreliable.
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 50)
  })
  await invoke('show_tray_menu')
}

async function refreshBoundTrayMenu(options?: { reopen?: boolean }): Promise<void> {
  if (trayRef === null) {
    return
  }

  const menu = await prepareTrayMenu()
  await trayRef.setMenu(menu)

  if (options?.reopen === true) {
    await popupMenuAtTray()
  }
}

async function loadSuggestion(options?: {
  forceNew?: boolean
  excludeTaskId?: number
  replaceSuggestionId?: number
}): Promise<void> {
  const run = async () => {
    try {
      if (!options?.forceNew) {
        const current = await getCurrentSuggestion()
        if (current !== null) {
          view = { kind: 'suggestion', suggestion: current }
          return
        }
      }

      const nextSuggestion = await suggestNextTask(new Date(), Math.random, {
        excludeTaskIds: options?.excludeTaskId !== undefined ? [options.excludeTaskId] : undefined,
        replaceSuggestionId: options?.replaceSuggestionId,
      })
      view = { kind: 'suggestion', suggestion: nextSuggestion }
    } catch (loadError: unknown) {
      console.error('提案の取得に失敗しました', loadError)
      view = { kind: 'error', message: formatTauriError(loadError) }
    }
  }

  loadPromise = run()
  await loadPromise
  loadPromise = null
}

async function completeCurrentSuggestion(motivated: boolean): Promise<void> {
  if (view.kind !== 'suggestion') {
    return
  }

  const suggestion = view.suggestion

  try {
    await completeSuggestion(suggestion.id, motivated)
    view = {
      kind: 'completed',
      message: completionMessage(motivated),
      suggestion,
    }
  } catch (completeError: unknown) {
    console.error('Doneの記録に失敗しました', completeError)
    view = { kind: 'error', message: formatTauriError(completeError) }
  }

  await refreshBoundTrayMenu()
}

async function undoCurrentCompletion(): Promise<void> {
  if (view.kind !== 'completed') {
    return
  }

  try {
    await undoSuggestionCompletion(view.suggestion.id)
    view = { kind: 'suggestion', suggestion: view.suggestion }
  } catch (undoError: unknown) {
    console.error('Doneの取り消しに失敗しました', undoError)
    view = { kind: 'error', message: formatTauriError(undoError) }
  }

  await refreshBoundTrayMenu()
}

async function requestAnotherSuggestion(suggestion: Suggestion): Promise<void> {
  await loadSuggestion({
    forceNew: true,
    excludeTaskId: suggestion.taskId,
    replaceSuggestionId: suggestion.id,
  })
  await refreshBoundTrayMenu({ reopen: true })
}

async function suggestionItems(suggestion: Suggestion) {
  let timeBandIcon: Awaited<ReturnType<typeof loadTimeBandIcon>> | undefined
  try {
    timeBandIcon = await loadTimeBandIcon(suggestion.timeBand)
  } catch (iconError: unknown) {
    console.error('時間帯アイコンの読み込みに失敗しました', iconError)
  }

  return [
    {
      id: 'suggestion-line',
      // Keep enabled so macOS does not gray the label. Clicking just reopens the menu.
      text: formatSuggestionMenuLine(
        TIME_BAND_LABELS[suggestion.timeBand],
        suggestion.title,
      ),
      ...(timeBandIcon !== undefined ? { icon: timeBandIcon } : {}),
      action: () => {
        void refreshBoundTrayMenu({ reopen: true })
      },
    },
    { item: 'Separator' as const },
    {
      id: 'done-not-motivated',
      text: '出なかった',
      icon: NativeIcon.StatusUnavailable,
      action: () => {
        void completeCurrentSuggestion(false)
      },
    },
    {
      id: 'done-motivated',
      text: '出た',
      icon: NativeIcon.StatusAvailable,
      action: () => {
        void completeCurrentSuggestion(true)
      },
    },
    {
      id: 'another',
      text: '別の提案',
      icon: NativeIcon.Refresh,
      action: () => {
        void requestAnotherSuggestion(suggestion)
      },
    },
  ]
}

function completedItems(message: string, _suggestion: Suggestion) {
  return [
    {
      id: 'completed-message',
      text: formatFixedMenuLabel(message),
      enabled: false,
      icon: NativeIcon.MenuOnState,
    },
    { item: 'Separator' as const },
    {
      id: 'undo',
      text: '取り消す',
      icon: NativeIcon.GoLeft,
      action: () => {
        void undoCurrentCompletion()
      },
    },
    {
      id: 'next',
      text: '次の提案をもらう',
      icon: NativeIcon.GoRight,
      action: () => {
        void loadSuggestion({ forceNew: true }).then(() => refreshBoundTrayMenu())
      },
    },
  ]
}

function errorItems(message: string) {
  return [
    {
      id: 'error-message',
      text: message,
      enabled: false,
      icon: NativeIcon.Caution,
    },
    {
      id: 'retry',
      text: 'もう一度試す',
      icon: NativeIcon.RefreshFreestanding,
      action: () => {
        void loadSuggestion({ forceNew: true }).then(() => refreshBoundTrayMenu())
      },
    },
  ]
}

function footerItems() {
  return [
    { item: 'Separator' as const },
    {
      id: 'manage',
      text: '設定を開く',
      action: () => {
        void openManageWindow().catch((error: unknown) => {
          console.error('管理画面を開けませんでした', error)
        })
      },
    },
    { item: 'Separator' as const },
    {
      id: 'quit',
      text: '終了',
      action: () => {
        void quitApp().catch((error: unknown) => {
          console.error('アプリを終了できませんでした', error)
        })
      },
    },
  ]
}

export async function prepareTrayMenu(options?: {
  deferSuggestionLoad?: boolean
}): Promise<Menu> {
  if (options?.deferSuggestionLoad === true) {
    return createTrayMenu()
  }

  if (loadPromise !== null) {
    await loadPromise
  } else if (view.kind === 'loading') {
    await loadSuggestion()
  } else if (view.kind === 'suggestion') {
    // Keep unfinished suggestion, but refresh title in case the task was renamed.
    const current = await getCurrentSuggestion()
    if (current !== null) {
      view = { kind: 'suggestion', suggestion: current }
    } else {
      await loadSuggestion()
    }
  }

  return createTrayMenu()
}

async function createTrayMenu(): Promise<Menu> {
  const proposalItems =
    view.kind === 'loading'
      ? [{
          id: 'loading',
          text: '提案を選んでいます…',
          enabled: false,
          icon: NativeIcon.StatusPartiallyAvailable,
        }]
      : view.kind === 'error'
        ? errorItems(view.message)
        : view.kind === 'completed'
          ? completedItems(view.message, view.suggestion)
          : await suggestionItems(view.suggestion)

  return Menu.new({
    items: [...proposalItems, ...footerItems()],
  })
}

export async function refreshTrayMenu(
  tray: TrayIcon,
  options?: { deferSuggestionLoad?: boolean },
): Promise<void> {
  await tray.setMenu(await prepareTrayMenu(options))
}
