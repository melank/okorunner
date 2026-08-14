# ソースからビルド

Mac 上でビルドして `/Applications` へ入れる手順です。

## 要件

- macOS（主対象は Apple Silicon / `aarch64`）
- [Xcode Command Line Tools](https://developer.apple.com/xcode/resources/)
- [Rust ツールチェーン](https://rustup.rs/)（`rustc` / `cargo`）
- [Node.js](https://nodejs.org/)（`node` / `npm`）

確認:

```bash
xcode-select -p
rustc --version
cargo --version
node --version
npm --version
```

Command Line Tools がない場合:

```bash
xcode-select --install
```

Rust がない場合は rustup で導入してください: https://rustup.rs/

Node.js がない場合は公式サイトから導入してください: https://nodejs.org/

## 推奨: ワンショットインストール

### 1. ソースを取得する

```bash
git clone https://github.com/melank/okorunner.git
cd okorunner
```

GitHub のリリースがある場合は、**Source code (zip)** を展開してそのディレクトリに入っても構いません。

```bash
cd okorunner-*   # 例: okorunner-0.1.0
```

### 2. インストールスクリプトを実行する

リポジトリのルートで:

```bash
./scripts/build-and-install.sh
```

スクリプトの内容:

1. 前提ツールを確認する（**自動インストールはしない**）
2. `npm install` で依存関係を入れる
3. `npx tauri build --bundles app` で `okorunner.app` をビルドする
4. アドホック署名する
5. `/Applications/okorunner.app` へコピーする（上書き時は確認する）
6. 初回起動の案内を表示する（macOS にブロックされた場合）

## 手動ビルド（スクリプトを使わない場合）

```bash
npm install
npx tauri build --bundles app
```

`.app` は次のいずれか配下にあります。

- `src-tauri/target/release/bundle/macos/`
- `src-tauri/target/aarch64-apple-darwin/release/bundle/macos/`

`CARGO_TARGET_DIR` が設定されている場合（一部 IDE のサンドボックスなど）、バンドルはそのディレクトリ配下に出力されます。

リポジトリのルートから:

```bash
APP="$(find src-tauri/target -path '*/release/bundle/macos/*.app' -maxdepth 6 -print -quit)"
# CARGO_TARGET_DIR が設定されていて上記で見つからない場合:
# APP="$(find "$CARGO_TARGET_DIR" -path '*/release/bundle/macos/*.app' -maxdepth 6 -print -quit)"
codesign --force --deep -s - "$APP"
codesign --verify --deep --strict "$APP"
cp -R "$APP" "/Applications/okorunner.app"
```

## 初回起動（macOS にブロックされた場合）

macOS がアプリをブロックした場合、「開発元を確認できない」と表示されることがあります。

1. Finder で **アプリケーション** を開く
2. **okorunner** を Control-クリック（右クリック）→ **開く**
3. ダイアログで **開く** を確認する

または **システム設定 → プライバシーとセキュリティ** からブロックされたアプリを許可します。

## インストール後

1. okorunner を起動する（メニューバー / トレイアイコン）
2. トレイをクリックして提案メニューが出ることを確認する
3. 必要なら「設定を開く」からタスクを編集する

## トラブルシューティング

| 症状 | 対処 |
|---|---|
| `Xcode Command Line Tools not found` | `xcode-select --install` を実行する |
| `rustc` / `cargo` が見つからない | https://rustup.rs/ から Rust を入れる |
| `node` / `npm` が見つからない | https://nodejs.org/ から Node.js を入れる |
| ビルド失敗 | macOS と CLT が入っていることを確認し、ログ先頭のエラーから直して再実行する |
| アプリが開かない / macOS にブロックされる | Control-クリック → 開く、または「プライバシーとセキュリティ」 |
| `/Applications` への書き込み権限がない | 管理者権限を確認する。または任意のフォルダへ `.app` を手動コピーする |
| 起動するがメニューバーにアイコンが出ない | アプリを一度終了し再起動する。macOS 26 以降は **システム設定 → コントロールセンター → メニューバーに表示**（または同等のメニューバー項目）で「okorunner」を許可する |
| Dock に常駐してしまう | `/Applications` のアプリを終了してから入れ直す。メニューバー常駐アプリとして `LSUIElement` 付きでビルドされている必要がある |

## 関連

- 開発（`npm run tauri dev`）: [README.md](../README.md) の **開発** を参照
- 提案ロジック: [suggestion-logic.md](./suggestion-logic.md)
