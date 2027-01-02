# damareco.com

ダマレコ / DAMARECO の公式サイト。GitHub Pages（`main` の直下）で https://damareco.com に公開しています。

| ファイル | 内容 |
| --- | --- |
| `index.html` | LP（日本語） |
| `en/index.html` | LP（英語） |
| `support.html` / `privacy.html` | サポート、プライバシーポリシー（アプリとApp Storeからリンク） |
| `sponsor.html` | 保存画面のカードの説明と、協賛の相談のページ。アプリのカードのⓘから開くので、カードを1件でも登録する前に公開しておく。費用・申込み・支払いは書かず、メールで答える（App Review Guidelines 3.1.1・3.1.3） |
| `assets/lp.css`, `assets/lp.js` | LPの見た目と、ヒーローのRECの時計 |
| `assets/guide.js`, `assets/vendor/three/` | しくみの節の3Dの案内（three.js）。WebGLやreduced-motionの条件を満たさないときは、HTMLの図と手順のまま |
| `assets/img/screens/{ja,en}/` | アプリの実画面（6.0.0のApp Store画像と同じキャプチャ。01・03〜06は2026-12-09に7.2.0のストア画像のキャプチャ〔repo `hiralin/damareco` の `DamaRecorder/AppStore/store-20261110/native/`〕へ差し替えた。02（確認画面）と07（履歴）は2026-12-10に、同じ試験 `ScreenshotCaptureUITests` の添付 `richstore__<言語>__02-save`・`03-history` から差し替えた。07は同じ日に、空き不足で早く消す動きをやめた後の main（hiralin/damareco#440）で撮り直した）。360px・720pxのWebP |
| `assets/img/og-{ja,en}.jpg` | SNSで共有したときの画像（1200×630）。原本は `_og/og.html`（`.nojekyll` があるので公開はされるが、noindex）。画面は `assets/img/screens/` の04と02をそのまま使うので、画面を差し替えたら「OGPの作り直し」の手順で作り直す |
| `CNAME` | 独自ドメイン。消すと公開先が外れます |
| `app/sponsor.json`、`app/sponsor/`、`app/cheer/` | iPhone版の保存画面に出すカードの一覧と、画像・動画。手では直さず、下の「カードの管理ページ」から変えます。形の決まりは repo `hiralin/damareco` の `docs/plans/2026-12-24-sponsor-card.ja.md` |
| `_cards/` | カードの管理ページ（https://cards.damareco.com）の原本。Cloudflare で動きます |

## 更新の流れ

1. ブランチを切ってHTMLを直す。
2. 手元で確認する：`python3 -m http.server 8000` を実行して http://localhost:8000 を開く。
3. Pull Requestを作り、`main` にマージすると1〜2分で公開されます。

LPの文言は、公開中のアプリで成り立つことだけを書きます。新しい機能はApp Storeで配布されてから載せ、日本語と英語の両方を直してください。色はブランドのトークン（`assets/lp.css` の先頭）だけを使い、赤 `#FF3B40` は録画の点とけん玉の玉にだけ使います。

ストアへのリンクには、どのページから来たかを分ける印を付けます（日本語は `site-ja`、英語は `site-en`）。印の決まりと URL の作り方は、hiralin/damareco-promotion の `docs/links.md` にあります。構造化データ（`downloadUrl`）は人が押すリンクではないので、印を付けません。

投稿や QR からこのサイトへ送るときは、URL に `?from=<印>` を付けます（例: `https://damareco.com/?from=ig-bio`）。`assets/lp.js` が、ストアへのリンクの印をその値に差し替えます。ストアへのリンクか `lp.js` のこの部分を直したら、`node _check/from.js` を流します（`ok` と出れば通っています）。

### 案内ページの数字の出し直し

`sponsor.html` の「どのくらい見られるか」の数字は、repo `hiralin/damareco` の `DamaRecorder/scripts/analytics_read.py`（読み方は `docs/engineering/FIREBASE_READ.ja.md`）で読みます。期間は、終わった日までの4週間と、その前の4週間です。

```sh
# 保存した回数（eventCount）と端末（totalUsers）。国の割合は --dimensions country
python3 -B DamaRecorder/scripts/analytics_read.py --event photo_save_requested --start 2026-12-04 --end 2026-12-31 --dimensions eventName --metrics eventCount,totalUsers
# カードが出た回数・押された回数（協賛は sponsor_card_shown・sponsor_card_opened）
python3 -B DamaRecorder/scripts/analytics_read.py --start 2026-12-31 --end 2027-01-01 --dimensions eventName --metrics eventCount,totalUsers
```

「約4,000回」は、4週間の保存した回数に、同じ日の「カードが出た回数 ÷ 保存した回数」を掛けた数です。数字を替えたら、コースの目安（2週間はその半分）も合わせます。

## カードの管理ページ

https://cards.damareco.com を開き、GitHub でログインすると、保存画面のカードを追加・変更・削除できます（スマホからも同じ）。応援は「非表示にする」で、消さずにアプリに出ないようにできます（一覧の `hidden` に移ります。公開のリポジトリには残ります）。協賛広告には掲載の開始と終了の日時が要ります（日本時間。時刻は何もしなければ、開始日の 00:00:00 から終了日の 23:59:59 まで）。期間が重ならなければ、次の協賛広告も先に登録できます。ただし、このリポジトリも一覧も公開なので、登録した時点で、開始前でも名前と画像・動画は見られます。「公開する」を押すと `main` に直接 commit が積まれ、10分ほどでアプリに届きます。

カードには、画像に加えて動画も登録できます（任意）。動画は、15秒・4MBまでの MP4（H.264、1200×1200、音なし）です。手元の動画は次のコマンドで変換します（`brew install ffmpeg` が要ります）。中央を正方形に切り、15秒より後は切り捨てます。

```sh
_cards/video.sh 元の動画.mov カード.mp4
```

- 使えるのは hiralin だけです。書き込みは、ログインした人の GitHub の権限で行います（GitHub App「DAMARECO cards」。入れてあるのはこのリポジトリだけで、権限は Contents の書き込みだけ）。ログインは8時間で切れます。
- 端末をなくしたときは、GitHub の Settings → Applications → Authorized GitHub Apps で「DAMARECO cards」を取り消します。
- GitHub App の設定で Device Flow をオンにしないでください。オンにすると、ほかの人が本人に承認させて鍵を取れるようになります。
- 前の状態に戻すときは、GitHub でその commit を revert します。

直したら、`_cards/` で次を流します。手元で動かすときのログインはできません（GitHub App の戻り先が本番だけのため）。

```sh
npm ci --ignore-scripts
npm test
npx cf auth whoami           # Not logged in のときだけ npx cf auth login（本人が承認する）
npm run deploy -- --dry-run
npm run deploy
```

ログインの秘密の値（`GITHUB_CLIENT_SECRET`）は Cloudflare の secret にだけあります。作り直したときは、GitHub App の設定で新しい値を作り、`{"GITHUB_CLIENT_SECRET":"…"}` のファイルを作って `npx cf deploy --secrets-file <ファイル>` で入れ、ファイルを消します。

## 言葉の軸

ブランドの約束は「けん玉に集中できるカメラ。」です（2026-11-24 の決定。LPは2026-12-23に「けん玉撮影をミニマルに。」から切り替えました）。

- 約束には、理由の1行「容量や撮り忘れの心配なく、技のことだけ考えられます。」を添えます（ヒーロー、締め、OGP、titleとdescription）。英語は “The camera that lets you focus on kendama.” と “No worries about storage or forgetting to record. Think only about your trick.”。App Storeの説明文（repo `hiralin/damareco` の `DamaRecorder/AppStore/metadata/`）の冒頭と同じ文面にします。
- 決まった後のうれしいことは「3分まで遡って保存できます」、英語は “Save anything from the last 3 minutes.” と書きます（2026-12-25、本人の指摘。ストアと同じ言い方）。「その場面だけ残せます」「save just that moment」は、訴求が弱いので使いません。
- 各節の見出しには、気にしなくてよくなることを1つ書きます。しくみ（直近3分だけ残す）は、見出しの下の説明に書きます。
- ヒーローとOGPの録画中の画面は、赤い帯が出ている画面（04）を使います。赤い帯は、iPhone版もAndroid版も最初からオンです。

## OGPの作り直し

「更新の流れ」の2のサーバーを動かしたまま、`_og/og.html` をヘッドレスのChromeで撮ってJPEGにします。撮った画像は開いて見てから commit してください。

```sh
C="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
for l in ja en; do
  "$C" --headless=new --hide-scrollbars --force-device-scale-factor=1 --window-size=1200,630 \
    --virtual-time-budget=3000 --screenshot=/tmp/og-$l.png "http://127.0.0.1:8000/_og/og.html?lang=$l"
  sips -s format jpeg -s formatOptions 85 /tmp/og-$l.png --out assets/img/og-$l.jpg
done
```
