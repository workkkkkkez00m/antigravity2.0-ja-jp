#!/usr/bin/env bash
cd "$(dirname "$0")" || exit 1
echo "Antigravity 2.0 日本語化パッケージ - インストール"

if ! command -v node >/dev/null || ! node -e "const [major, minor] = process.versions.node.split('.').map(Number); process.exit(major > 22 || major === 22 && minor >= 12 ? 0 : 1)"; then
    echo "[エラー] Node.js 22.12.0 以上をインストールし、PATH を確認してください。"
    result=1
elif [ ! -f "./node_modules/@electron/asar/bin/asar.mjs" ]; then
    echo "[エラー] このフォルダーで npm install を実行してからやり直してください。"
    result=1
else
    node localization_engine.js "$@"
    result=$?
    case "$result" in
        0) echo "インストールが完了しました。Antigravity を起動してください。" ;;
        2) echo "インストールをキャンセルしました。" ;;
        *) echo "[エラー] インストールに失敗しました。" ;;
    esac
fi

read -r -p "Enter キーを押して終了..."
exit "$result"
