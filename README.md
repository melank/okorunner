# やる気起こrunner (okorunner)

やる気が出ないときに、作業興奮のきっかけになる家事や雑務を提案してくれる個人用アプリ。

## コンセプト

- 任意のタイミングでメニューバーから即起動（トレイアイコン）
- トレイメニューで単純作業を提案
- 提案・実行の履歴を学習し、時間帯に応じて適切な項目を提示
- 「Done」で記録
- 「やる気が出た Done」も記録して学習に反映
- やる気が出ないときは、とりあえずこのアプリを開く

## はじめに（ソースからビルド）

```bash
git clone https://github.com/melank/okorunner.git
cd okorunner
./scripts/build-and-install.sh
```

`/Applications/okorunner.app` が入ります。初回起動で macOS にブロックされた場合は、Finder でアプリを Control-クリック →「開く」を選んでください。

前提条件・手動ビルド・トラブルシューティングは [docs/build-from-source.md](docs/build-from-source.md) を参照してください。

## データ（SQLite）

初回起動時に、アプリが SQLite データベースを自動作成します。手作業でのスキーマ作成は不要です。

デフォルトの保存場所（macOS）:

```text
~/Library/Application Support/com.melank.okorunner/okorunner.db
```

Dropbox や iCloud など別の場所に置きたい場合は、アプリの **設定** タブ → **データベース** から次のいずれかを選べます。

- **コピーして切替**: 今の DB を選んだ場所へコピーして使う
- **既存を開く**: すでにある `.db` を指定して使う
- **標準に戻す**: デフォルトの場所に戻す

変更はアプリ再起動後に反映されます。パス設定自体は同ディレクトリの `config.json` に保存されます。

## 技術スタック

- **Tauri 2**（Rust + TypeScript / React）— macOS メニューバー常駐アプリ
- **SQLite**（`tauri-plugin-sql`）— 履歴の永続化
- 提案ロジック — 時間帯 × タスクの ε-greedy（詳細は [docs/suggestion-logic.md](docs/suggestion-logic.md)）

## ドキュメント

- [ソースからビルド](docs/build-from-source.md) — 前提・インストール・トラブルシューティング
- [提案ロジック](docs/suggestion-logic.md) — 時間帯・スコア・ε-greedy の仕様

## 開発

前提: macOS、Xcode Command Line Tools、Node.js / npm、[rustup](https://rustup.rs/) の stable toolchain（`rustc` / `cargo`）。

```bash
npm install
npm run build          # フロントエンドビルド
cargo check --manifest-path src-tauri/Cargo.toml
npm run tauri dev      # 開発起動
```

初回の `cargo` / `tauri` 実行時に `src-tauri/gen/` が生成される（ビルド成果物のため Git 管理外）。

アプリアイコンは `assets/app-icon.png` から生成する。

```bash
npx tauri icon assets/app-icon.png -o src-tauri/icons
```

## ライセンス / author

melank。All Rights Reserved。
