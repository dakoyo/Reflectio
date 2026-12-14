# reflectio.

iPhoneとPCで学べるローカルファーストの学習アプリです。ホームの「基数変換」から、ビットの重みを操作し、2進数と10進数の変換を練習できます。回答を確定すると正誤と解説が表示されます。2問を終えるとレッスン完了となり、正答数は別に記録します。

## 起動する

Node.js 24とnpmを使います。初回は `npm ci`、開発時は `npm run dev` を実行します。教材の編集後は `npm run sample` で教材ZIPを更新します。

本番ビルドと、同じWi-Fi上のiPhoneから確認するための静的プレビュー:

```sh
npm run build
npm run preview -- --host 0.0.0.0 --port 4173
```

Safariでターミナルの `Network` のURLを開きます。ホームの「学習を始める」からログインなしで進めます。「ホーム」または「保存して戻る」で中断し、「学習を再開」から本文の読書位置または回答途中の問題に戻れます。ビットの状態、入力中の答え、確定済みの解説、レッスン結果を端末に保存します。

iPhoneでオフライン起動を試す場合は `build/` を信頼済みのHTTPSオリジンのルートで配信します。Safariの共有メニューからホーム画面に追加し、追加したアプリをオンラインで一度開いてキャッシュの準備を済ませてください。LANのHTTPプレビューではオンラインで学習・再開できます。

## 旧版の教材と学習記録

Gitの旧コミット `6c6f128` から教材ランタイム・テスト・サンプルを復元しました。同コミットの `public/information.zip` と既存配布物 `dist/information.zip` はバイト単位で一致します。「情報科学の基礎」の3ステージ、章末問題、演習10問、模擬試験2件を従来のIDで読み込めます。「基数変換」は別のコース `fe-foundations` のステージ `radix` です。

- **同じ端末・ブラウザの保存領域・オリジンで更新する場合**は、従来のIndexedDB `reflectio` をそのまま開きます。教材、読書位置、確定・未確定の回答、復習情報、操作値を参照できます。新しいビルドの出力先は `build/` です。
- **別の端末・URL・保存領域に移す場合**は、旧版の「バックアップ」でZIPを保存し、新版の同じ画面から復元します。バックアップには教材ZIPと `learning.json` が入ります。復元先に同じ教材IDの記録がある場合はその教材をスキップするため、移行先では先に復元してください。
- **教材ZIPのみを持っている場合**は「教材を追加」から取り込めます。個人の学習記録の引き継ぎには、元のブラウザの保存領域か学習バックアップが必要です。

## 検証

```sh
npm run lint
npm test
npm run build
npx playwright install chromium webkit
npm run test:e2e
```

旧配布物がある環境では `REFLECTIO_PRIOR_BUILD=dist npm run test:e2e -- upgrade.spec.ts` で更新前後の引き継ぎも検証できます。E2Eはテスト専用のブラウザーデータを使用します。システムのChromeを使う場合は `PW_CHANNEL=chrome` を指定します。

[仕様書](docs/SPECIFICATION.md) · [実装計画](docs/IMPLEMENTATION_PLAN.md) · [教材形式](docs/RPF-v1.md)
