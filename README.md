# Antigravity 2.0 日本語化パッケージ

Windows と macOS 向けの非公式パッケージです。ターミナルからスクリプトを実行し、インストール済みの Antigravity 2.0 の画面を日本語化します。公式アプリ本体は含まれません。

## v1.1.0 の変更点

- Antigravity v2.43.0 の英語 UI を基準に、辞書を 3 ファイルに整理しました。正規化後の翻訳キーは 800 件から 1,526 件に増えました。
- 自動化、SSH 接続、利用枠、権限設定などの訳語を追加しました。ツールチップや複数の要素に分かれた文章の処理も改善しました。
- インストールと復元の前に公式アップデートの状態を確認します。ファイルの置き換え後に検証が失敗した場合は、直前の状態への復旧を試みます。
- Node.js **22.12.0 以上**と `@electron/asar` **4.3.4** を使用します。旧版をお使いの場合も、更新後に `npm install` を実行してください。

## 使用イメージ

日本語化したメイン画面と設定画面の例です。

### メイン画面

![日本語化したメイン画面](images/screenshot-main-ui.JPG)

### 設定画面

![日本語化した設定画面](images/screenshot-settings.JPG)

## 動作要件

- Windows または macOS にインストール済みの Antigravity 2.0
- [Node.js](https://nodejs.org/) 22.12.0 以上（LTS 推奨）と npm
- アプリのリソースを読み書きできる権限

## ダウンロード

[GitHub Releases](https://github.com/workkkkkkez00m/antigravity2.0-ja-jp/releases) から `antigravity2-ja-jp-v1.1.0.zip` を入手し、新しいフォルダーにすべて展開してください。スクリプト単体では動作しません。

Git を使う場合は次のコマンドで取得できます。

```sh
git clone https://github.com/workkkkkkez00m/antigravity2.0-ja-jp.git antigravity2-ja-jp
cd antigravity2-ja-jp
```

## インストール

### 初回およびパッケージ更新時の準備

Windows ではコマンドプロンプト、macOS ではターミナルを開き、展開先の `package.json` があるフォルダーに移動します。次のコマンドを順番に実行し、Node.js のバージョンと依存パッケージのインストール結果を確認してください。

```sh
node -v
npm -v
npm install
```

**作業を保存して Antigravity を終了してください。** インストールと復元では、確認後に残っているアプリやバックグラウンドプロセスを強制終了する場合があります。Windows ではほかの `Antigravity.exe` も終了対象になります。

### Windows

```bat
install-win.bat
```

### macOS

```sh
bash install-macos.command
```

確認画面で `1` を入力して Enter キーを押すと処理を開始します。`2` でキャンセルできます。完了後、Antigravity を起動して表示を確認してください。

### インストール先を手動で指定する場合

自動検出できない場合や複数のインストール先がある場合は、対象のパスを指定します。

**Windows**

```bat
install-win.bat --install-dir "%LOCALAPPDATA%\Programs\antigravity"
```

**macOS**

```sh
bash install-macos.command --install-dir "/Applications/Antigravity.app"
```

## 公式版への復元

初回適用時に元の `app.asar` を同じディレクトリの `app.asar.bak` に保存します。復元にも Node.js と依存パッケージが必要です。作業を保存してアプリを終了し、次のコマンドで復元してください。インストール先を手動で指定した場合は、復元時も同じ `--install-dir` を付けます。

| OS | コマンド |
| --- | --- |
| Windows | `restore-win.bat` |
| macOS | `bash restore-macos.command` |

確認画面で `1` を選択します。復元したファイルとバックアップの一致を確認後、使用済みのバックアップを削除します。

## 公式アップデート後の再適用

公式アップデートで `app.asar` が置き換わると、表示が英語に戻ることがあります。更新の完了後に一度起動してバージョンを確認し、アプリを終了してから日本語化を再実行してください。

- 更新の保留中や更新状態を確認できない場合は処理を中止します。公式アップデートを先に完了してください。
- 未適用の `app.asar` と以前のバックアップが異なる場合は、上書きせずに停止します。現在の公式版が正常に起動することを確認し、古い `app.asar.bak` を別の場所に保管してから再適用してください。

## 対応状況と翻訳範囲

v1.1.0 はテスト用 ASAR で適用、再適用、復元を確認しています。Windows と macOS の実際の Antigravity での動作と画面表示は未検証です。v2.43.0 は辞書の基準バージョンです。

メイン画面、メニュー、エージェント、プロジェクト、設定などが対象です。会話本文、エディター内のコード、ターミナル出力などは翻訳対象から除外しています。動的に生成される文章や新しい UI には英語が残る場合があります。

## プロジェクト構成

| ファイル | 役割 |
| --- | --- |
| `dicts/app_shell.json` | 共通操作、ナビゲーション、ワークスペース |
| `dicts/page_agents.json` | エージェント、モデル、連携機能 |
| `dicts/page_settings.json` | 設定、権限、ショートカット |
| `localization_engine.js` | 翻訳処理、バックアップ、適用、復元 |
| `package.json`、`package-lock.json` | Node.js の要件と依存パッケージ |
| `install-win.bat`、`restore-win.bat` | Windows 用スクリプト |
| `install-macos.command`、`restore-macos.command` | macOS 用スクリプト |

辞書は表の順に読み込みます。空白や引用符の正規化後に同じキーがある場合は、後から読み込んだ訳文を使用します。

## よくある質問

**Node.js や asar CLI が見つかりません。**

ターミナルを開き直して `node -v` と `npm -v` を確認し、パッケージのフォルダーで `npm install` を実行してください。旧版の依存パッケージはそのまま使えません。

**macOS で EPERM や EACCES が表示されます。**

アプリの終了とインストール先の書き込み権限を確認してください。バックアップのコピーで権限エラーが発生した場合は、システムの `/bin/cp` で再試行します。`sudo` で実行する必要はありません。

**バックアップが見つからない場合や復旧に失敗した場合はどうすればよいですか？**

エラーに表示されたファイルを保管してください。バックアップがない場合、このツールでは元の状態に戻せません。必要に応じて公式アプリを再インストールしてください。

## 注意事項・免責事項

このツールはローカルのアプリリソースを変更します。重要な作業は事前に保存してください。Antigravity 公式とは無関係のコミュニティプロジェクトであり、公式のバイナリは配布しません。ソフトウェアは無保証で提供されます。

## ライセンス

[Apache License 2.0](LICENSE)
