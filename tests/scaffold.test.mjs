import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { loadConfigFromFile } from 'vite'

const readProjectFile = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

test('should define the required application metadata and connect Vite to Tauri', async () => {
  const [packageJson, tauriConfig, viteConfigResult] = await Promise.all([
    readProjectFile('package.json'),
    readProjectFile('src-tauri/tauri.conf.json'),
    loadConfigFromFile(
      { command: 'serve', mode: 'test' },
      fileURLToPath(new URL('../vite.config.ts', import.meta.url)),
    ),
  ])
  const packageManifest = JSON.parse(packageJson)
  const config = JSON.parse(tauriConfig)

  assert.ok(viteConfigResult)
  const viteConfig = viteConfigResult.config

  assert.equal(packageManifest.name, 'okorunner')
  assert.equal(packageManifest.scripts.build, 'tsc -b && vite build')
  assert.equal(packageManifest.scripts.tauri, 'tauri')
  assert.deepEqual(
    Object.keys(packageManifest.dependencies)
      .filter((name) => name.startsWith('@tauri-apps/'))
      .sort(),
    ['@tauri-apps/api', '@tauri-apps/plugin-dialog', '@tauri-apps/plugin-sql'].sort(),
  )
  assert.equal(config.productName, 'okorunner')
  assert.equal(config.identifier, 'com.melank.okorunner')
  assert.equal(config.app.windows[0].label, 'main')
  assert.equal(config.app.windows[0].visible, false)
  assert.equal(config.app.windows[0].skipTaskbar, true)
  assert.equal(config.app.windows[0].decorations, false)
  assert.equal(config.app.windows[1].label, 'manage')
  assert.equal(config.app.windows[1].resizable, true)
  assert.equal(config.build.beforeDevCommand, 'npm run dev')
  assert.equal(config.build.beforeBuildCommand, 'npm run build')
  assert.equal(config.build.frontendDist, '../dist')
  assert.deepEqual(config.app.security.csp, {
    'default-src': "'self' asset:",
    'connect-src': 'ipc: http://ipc.localhost',
    'img-src': "'self' asset: http://asset.localhost blob: data:",
  })
  assert.ok(viteConfig.server)
  assert.equal(viteConfig.server.strictPort, true)
  assert.equal(viteConfig.server.port, Number(new URL(config.build.devUrl).port))
  assert.ok(
    viteConfig.optimizeDeps?.exclude?.includes('@tauri-apps/plugin-sql'),
    'Tauri packages must be excluded from Vite pre-bundling',
  )
})

test('should host tray suggestions outside the React manage UI', async () => {
  const [trayMenuSource, manageSource, mainSource] = await Promise.all([
    readProjectFile('src/trayMenu.ts'),
    readProjectFile('src/ManageApp.tsx'),
    readProjectFile('src/main.tsx'),
  ])

  assert.match(trayMenuSource, /createTrayMenu|prepareTrayMenu/)
  assert.match(trayMenuSource, /suggestNextTask/)
  assert.match(trayMenuSource, /completeSuggestion/)
  assert.match(trayMenuSource, /設定を開く/)
  assert.match(trayMenuSource, /終了/)
  assert.match(manageSource, /TasksView/)
  assert.match(manageSource, /StatsView/)
  assert.match(manageSource, /SettingsView/)
  assert.match(mainSource, /initializeAppShell\(\)/)
  assert.doesNotMatch(mainSource, /PopoverApp/)
  assert.match(mainSource, /ManageApp|ManageHost/)
  assert.match(mainSource, /MAIN_WINDOW_LABEL/)
  assert.match(mainSource, /createRoot\(rootElement\)\.render/)
})

test('should keep recent completions collapsed below the primary stats panel', async () => {
  const statsSource = await readProjectFile('src/views/StatsView.tsx')

  assert.match(statsSource, /const \[isRecentOpen, setIsRecentOpen\] = useState\(false\)/)
  assert.match(statsSource, /aria-expanded=\{isRecentOpen\}/)
  assert.match(statsSource, /recent-completions--open/)
  assert.match(statsSource, /recent-completions__scroll/)
})

test('should define the SQLite schema and initial task seed', async () => {
  const [schema, seed, sortOrderMigration, settingsMigration, deletedMigration, capabilities] = await Promise.all([
    readProjectFile('src-tauri/migrations/001_schema.sql'),
    readProjectFile('src-tauri/migrations/002_seed_tasks.sql'),
    readProjectFile('src-tauri/migrations/003_task_sort_order.sql'),
    readProjectFile('src-tauri/migrations/004_settings.sql'),
    readProjectFile('src-tauri/migrations/005_task_deleted.sql'),
    readProjectFile('src-tauri/capabilities/default.json'),
  ])
  const capabilitiesConfig = JSON.parse(capabilities)

  assert.match(schema, /CREATE TABLE tasks/)
  assert.match(schema, /CREATE TABLE suggestions/)
  assert.match(seed, /INSERT INTO tasks/)
  assert.match(sortOrderMigration, /sort_order/)
  assert.match(settingsMigration, /CREATE TABLE settings/)
  assert.match(deletedMigration, /deleted/)
  assert.ok(capabilitiesConfig.permissions.includes('sql:allow-execute'))
  assert.deepEqual(capabilitiesConfig.windows, ['main', 'manage'])
})

test('should link documentation from README', async () => {
  const [readme, doc, buildDoc, installScript] = await Promise.all([
    readProjectFile('README.md'),
    readProjectFile('docs/suggestion-logic.md'),
    readProjectFile('docs/build-from-source.md'),
    readProjectFile('scripts/build-and-install.sh'),
  ])
  const tauriConfig = JSON.parse(await readProjectFile('src-tauri/tauri.conf.json'))

  assert.match(readme, /docs\/suggestion-logic\.md/)
  assert.match(readme, /docs\/build-from-source\.md/)
  assert.match(readme, /scripts\/build-and-install\.sh/)
  assert.match(readme, /Application Support\/com\.melank\.okorunner\/okorunner\.db/)
  assert.match(readme, /コピーして切替/)
  assert.doesNotMatch(readme, /docs\/ROADMAP\.md/)
  assert.match(doc, /ε-greedy/)
  assert.match(doc, /EPSILON/)
  assert.match(buildDoc, /npx tauri build --bundles app/)
  assert.match(installScript, /npx tauri build --bundles app/)
  assert.match(installScript, /\/Applications\/\$\{APP_NAME\}\.app/)
  assert.match(installScript, /app_mtime/)
  assert.match(installScript, /CARGO_TARGET_DIR/)
  assert.deepEqual(tauriConfig.bundle.targets, ['app'])
  assert.deepEqual(tauriConfig.plugins.sql.preload, [])
})

test('should manage SQLite location from the settings tab', async () => {
  const [settingsSource, locationSource, sectionSource, rustSource, capabilities] = await Promise.all([
    readProjectFile('src/views/SettingsView.tsx'),
    readProjectFile('src/databaseLocation.ts'),
    readProjectFile('src/views/DatabaseLocationSection.tsx'),
    readProjectFile('src-tauri/src/lib.rs'),
    readProjectFile('src-tauri/capabilities/default.json'),
  ])
  const capabilitiesConfig = JSON.parse(capabilities)

  assert.match(settingsSource, /DatabaseLocationSection/)
  assert.match(locationSource, /get_database_location/)
  assert.match(locationSource, /set_database_path_copy/)
  assert.match(locationSource, /set_database_path_open/)
  assert.match(locationSource, /reset_database_location/)
  assert.match(sectionSource, /コピーして切替/)
  assert.match(sectionSource, /既存を開く/)
  assert.match(sectionSource, /標準に戻す/)
  assert.match(rustSource, /apply_database_location/)
  assert.match(rustSource, /tauri_plugin_dialog::init/)
  assert.ok(capabilitiesConfig.permissions.includes('allow-database-location'))
  assert.ok(capabilitiesConfig.permissions.includes('dialog:default'))
})

test('should record Done completion in suggestions', async () => {
  const source = await readProjectFile('src/suggest.ts')

  assert.match(source, /completeSuggestion/)
  assert.match(source, /undoSuggestionCompletion/)
  assert.match(source, /purgeLogicallyDeletedTaskIfNoDoneHistory/)
  assert.match(source, /listRecentCompletions/)
  assert.match(source, /excludeTaskIds/)
  assert.match(source, /replaceSuggestionId/)
})

test('should delete tasks based on done execution count', async () => {
  const source = await readProjectFile('src/tasks.ts')

  assert.match(source, /deleteTask/)
  assert.match(source, /deleted = 1/)
  assert.match(source, /purgeLogicallyDeletedTaskIfNoDoneHistory/)
  assert.match(source, /listVisibleTasks/)
})

test('should initialize tray and window shell outside React', async () => {
  const [appShellSource, mainSource] = await Promise.all([
    readProjectFile('src/appShell.ts'),
    readProjectFile('src/main.tsx'),
  ])

  assert.match(appShellSource, /initializeAppShell/)
  assert.match(appShellSource, /registerTrayIcon/)
  assert.match(appShellSource, /MAIN_WINDOW_LABEL/)
  assert.match(mainSource, /initializeAppShell\(\)/)
  assert.doesNotMatch(mainSource, /hideMainWindowOnClose/)
})

test('should show suggestions from the native tray menu', async () => {
  const [traySource, trayMenuSource, windowSource] = await Promise.all([
    readProjectFile('src/tray.ts'),
    readProjectFile('src/trayMenu.ts'),
    readProjectFile('src/windowBehavior.ts'),
  ])

  assert.match(traySource, /TRAY_ID = 'okorunner-main-tray'/)
  assert.match(traySource, /TRAY_HOVER_EVENT/)
  assert.match(traySource, /getById\(TRAY_ID\)/)
  assert.match(traySource, /removeById\(TRAY_ID\)/)
  assert.match(traySource, /showMenuOnLeftClick: true/)
  assert.match(traySource, /refreshTrayMenu/)
  assert.match(traySource, /loadTrayIcon/)
  assert.doesNotMatch(traySource, /openTrayMenuAtPointer/)
  assert.doesNotMatch(traySource, /toggleTrayWindows/)
  assert.match(trayMenuSource, /prepareTrayMenu/)
  assert.match(trayMenuSource, /show_tray_menu/)
  assert.match(trayMenuSource, /NativeIcon/)
  assert.match(trayMenuSource, /出なかった/)
  assert.match(trayMenuSource, /出た/)
  assert.match(trayMenuSource, /別の提案/)
  assert.match(trayMenuSource, /reopen: true/)
  assert.match(trayMenuSource, /popupMenuAtTray|show_tray_menu/)
  assert.match(trayMenuSource, /rememberTrayMenuAnchor|lastTrayRect/)
  assert.doesNotMatch(trayMenuSource, /outerPosition/)
  assert.doesNotMatch(trayMenuSource, /openTrayMenuAtPointer/)
  assert.match(traySource, /deferSuggestionLoad/)
  assert.match(trayMenuSource, /deferSuggestionLoad/)
  assert.match(trayMenuSource, /loadTimeBandIcon/)
  assert.match(trayMenuSource, /id: 'suggestion-line'/)
  assert.match(trayMenuSource, /Keep enabled/)
  assert.doesNotMatch(trayMenuSource, /StopProgress/)
  assert.match(trayMenuSource, /StatusAvailable/)
  assert.match(trayMenuSource, /StatusUnavailable/)
  assert.match(traySource, /rememberTrayMenuAnchor|rememberTrayRect/)
  assert.match(windowSource, /raise_app_window/)
  assert.match(windowSource, /quit_app/)
  assert.match(windowSource, /openManageWindow/)
  assert.match(windowSource, /hideWindowOnClose/)
  assert.doesNotMatch(windowSource, /activatePopoverWindow/)
  assert.doesNotMatch(windowSource, /toggleTrayWindows/)
})

test('should register only the required Rust Tauri plugins', async () => {
  const [cargoManifest, rustSource, macosWindowSource, infoPlist, tauriConfig, capabilities] =
    await Promise.all([
      readProjectFile('src-tauri/Cargo.toml'),
      readProjectFile('src-tauri/src/lib.rs'),
      readProjectFile('src-tauri/src/macos_window.rs'),
      readProjectFile('src-tauri/Info.plist'),
      readProjectFile('src-tauri/tauri.conf.json'),
      readProjectFile('src-tauri/capabilities/default.json'),
    ])
  const config = JSON.parse(tauriConfig)
  const capabilitiesConfig = JSON.parse(capabilities)

  assert.match(cargoManifest, /^tauri = \{ version = "2", features = \["tray-icon", "image-png"\] \}$/m)
  assert.match(cargoManifest, /^tauri-plugin-sql = \{ version = "2", features = \["sqlite"\] \}$/m)
  assert.match(rustSource, /tauri_plugin_dialog::init/)
  assert.match(rustSource, /tauri_plugin_sql::Builder::default\(\)/)
  assert.match(rustSource, /\.add_migrations\(db::DATABASE_URL, db::migrations\(\)\)/)
  assert.match(rustSource, /ActivationPolicy::Accessory/)
  assert.match(rustSource, /TrayIconBuilder::with_id/)
  assert.match(rustSource, /okorunner-main-tray/)
  assert.match(rustSource, /okorunner-tray-hover/)
  assert.match(rustSource, /show_menu_on_left_click\(true\)/)
  assert.match(rustSource, /Menu::with_items/)
  assert.match(rustSource, /show_tray_menu/)
  assert.match(rustSource, /configure_popover_for_active_space/)
  assert.match(macosWindowSource, /MoveToActiveSpace/)
  assert.match(macosWindowSource, /makeKeyAndOrderFront/)
  assert.match(macosWindowSource, /activate_app/)
  assert.doesNotMatch(macosWindowSource, /install_inert_menu_item_styler/)
  assert.match(rustSource, /raise_app_window/)
  assert.match(rustSource, /quit_app/)
  assert.match(infoPlist, /LSUIElement/)
  assert.ok(Array.isArray(config.bundle.icon))
  assert.ok(config.bundle.icon.includes('icons/icon.icns'))
  assert.ok(capabilitiesConfig.permissions.includes('allow-show-tray-menu'))
  assert.equal((rustSource.match(/\.plugin\(/g) ?? []).length, 2)
})
