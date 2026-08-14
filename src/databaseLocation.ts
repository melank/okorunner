import { invoke } from '@tauri-apps/api/core'
import { assertTauriRuntime } from './tauriRuntime'

export type DatabaseLocationInfo = {
  path: string
  isCustom: boolean
}

export async function getDatabaseLocation(): Promise<DatabaseLocationInfo> {
  assertTauriRuntime()
  return invoke<DatabaseLocationInfo>('get_database_location')
}

export async function setDatabasePathCopy(path: string): Promise<void> {
  assertTauriRuntime()
  await invoke('set_database_path_copy', { path })
}

export async function setDatabasePathOpen(path: string): Promise<void> {
  assertTauriRuntime()
  await invoke('set_database_path_open', { path })
}

export async function resetDatabaseLocation(): Promise<void> {
  assertTauriRuntime()
  await invoke('reset_database_location')
}
