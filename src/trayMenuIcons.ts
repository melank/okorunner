import { Image } from '@tauri-apps/api/image'
import type { TimeBand } from './timeBand'
import sunIconUrl from './assets/sun.png'
import moonIconUrl from './assets/moon.png'

const iconCache = new Map<string, Promise<Image>>()

async function loadPngIcon(url: string): Promise<Image> {
  let pending = iconCache.get(url)
  if (pending === undefined) {
    pending = (async () => {
      const response = await fetch(url)
      if (!response.ok) {
        throw new Error(`メニューアイコンを読み込めませんでした: ${url}`)
      }

      return Image.fromBytes(new Uint8Array(await response.arrayBuffer()))
    })()
    iconCache.set(url, pending)
  }

  return pending
}

export async function loadTimeBandIcon(timeBand: TimeBand): Promise<Image> {
  if (timeBand === 'evening') {
    return loadPngIcon(moonIconUrl)
  }

  return loadPngIcon(sunIconUrl)
}
