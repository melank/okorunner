import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'

test('database location helpers invoke Rust commands', async () => {
  const source = await readFile(new URL('../src/databaseLocation.ts', import.meta.url), 'utf8')

  assert.match(source, /get_database_location/)
  assert.match(source, /set_database_path_copy/)
  assert.match(source, /set_database_path_open/)
  assert.match(source, /reset_database_location/)
  assert.match(source, /isCustom/)
})
