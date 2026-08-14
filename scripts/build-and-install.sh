#!/usr/bin/env bash
set -euo pipefail

APP_NAME="okorunner"
INSTALL_PATH="/Applications/${APP_NAME}.app"
BUILD_FROM_SOURCE_DOC="docs/build-from-source.md"

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo_root="$(cd "${script_dir}/.." && pwd)"
cd "${repo_root}"

die() {
  echo "error: $*" >&2
  exit 1
}

need_cmd() {
  local cmd="$1"
  local hint="$2"
  if ! command -v "${cmd}" >/dev/null 2>&1; then
    die "${cmd} が見つかりません。
${hint}
詳細は ${BUILD_FROM_SOURCE_DOC} を参照してください。"
  fi
}

if [[ "$(uname -s)" != "Darwin" ]]; then
  die "okorunner は macOS 上でのみビルドできます。"
fi

if ! xcode-select -p >/dev/null 2>&1; then
  die "Xcode Command Line Tools が見つかりません。
次を実行してください: xcode-select --install
詳細は ${BUILD_FROM_SOURCE_DOC} を参照してください。"
fi

need_cmd rustc "https://rustup.rs/ から Rust を導入してください。"
need_cmd cargo "https://rustup.rs/ から Rust を導入してください。"
need_cmd node "https://nodejs.org/ から Node.js を導入してください。"
need_cmd npm "https://nodejs.org/ から Node.js（npm 同梱）を導入してください。"

echo "==> npm install"
npm install

echo "==> ${APP_NAME}.app をビルド中（数分かかることがあります）..."
npx tauri build --bundles app

bundle_candidates=(
  "src-tauri/target/release/bundle/macos"
  "src-tauri/target/aarch64-apple-darwin/release/bundle/macos"
  "src-tauri/target/x86_64-apple-darwin/release/bundle/macos"
)
if [[ -n "${CARGO_TARGET_DIR:-}" ]]; then
  bundle_candidates+=(
    "${CARGO_TARGET_DIR}/release/bundle/macos"
    "${CARGO_TARGET_DIR}/aarch64-apple-darwin/release/bundle/macos"
    "${CARGO_TARGET_DIR}/x86_64-apple-darwin/release/bundle/macos"
  )
fi

# Prefer the newest .app so a stale src-tauri/target bundle is not chosen when
# CARGO_TARGET_DIR (or another out-of-tree target) produced the latest build.
app_path=""
app_mtime=0
for candidate in "${bundle_candidates[@]}"; do
  [[ -d "${candidate}" ]] || continue
  while IFS= read -r -d '' path; do
    mtime="$(stat -f '%m' "${path}" 2>/dev/null || echo 0)"
    if [[ -z "${app_path}" || "${mtime}" -gt "${app_mtime}" ]]; then
      app_path="${path}"
      app_mtime="${mtime}"
    fi
  done < <(find "${candidate}" -maxdepth 1 -name '*.app' -print0 2>/dev/null)
done

if [[ -z "${app_path}" ]]; then
  if [[ -n "${CARGO_TARGET_DIR:-}" ]]; then
    die "ビルド済み .app が見つかりません（src-tauri/target/**/release/bundle/macos または \$CARGO_TARGET_DIR/**/release/bundle/macos、CARGO_TARGET_DIR=${CARGO_TARGET_DIR}）"
  else
    die "ビルド済み .app が見つかりません（src-tauri/target/**/release/bundle/macos）。CARGO_TARGET_DIR を使っている場合はその配下も確認してください。"
  fi
fi

echo "==> 見つかったバンドル: ${app_path}"
echo "==> アドホック署名: ${app_path}"
codesign --force --deep -s - "${app_path}"
codesign --verify --deep --strict "${app_path}"

if [[ -e "${INSTALL_PATH}" ]]; then
  echo "既存のアプリがあります: ${INSTALL_PATH}"
  if [[ -t 0 ]]; then
    read -r -p "上書きしますか？ [y/N] " reply || reply=""
  else
    read -r reply || reply=""
    if [[ -z "${reply}" ]]; then
      die "上書きには確認が必要です。対話入力がないため中断しました。
ビルド済みアプリ: ${app_path}"
    fi
  fi
  case "${reply}" in
    y|Y|yes|YES) ;;
    *)
      echo "中止しました。ビルド済みアプリ: ${app_path}"
      exit 0
      ;;
  esac
  if pgrep -f "${INSTALL_PATH}" >/dev/null 2>&1; then
    die "okorunner が起動中です。終了してから再実行してください。
ビルド済みアプリ: ${app_path}"
  fi
  rm -rf "${INSTALL_PATH}"
fi

echo "==> ${INSTALL_PATH} へインストール"
cp -R "${app_path}" "${INSTALL_PATH}"

cat <<EOF

インストール完了: ${INSTALL_PATH}

初回起動で macOS にブロックされた場合:
  1. Finder で「アプリケーション」を開く
  2. 「${APP_NAME}」を Control-クリック（右クリック）→「開く」
  3. 確認ダイアログで「開く」を選ぶ

または: システム設定 → プライバシーとセキュリティ → ブロックされたアプリを許可

詳細: ${BUILD_FROM_SOURCE_DOC}
EOF
