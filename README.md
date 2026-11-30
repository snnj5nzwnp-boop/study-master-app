# Study Master

スマートフォン向けの定期考査対策アプリです。端末で問題集のJSONを読み込むと、一問一答、4択、記述、数字特訓、並べ替え、苦手問題、模擬試験の7モードで学習できます。

## 起動とテスト

Node.js 22を用意し、このフォルダで実行します。

```bash
npm ci
npm run dev
```

画面に表示されたURLをブラウザで開きます。本番ビルドとテストは次のコマンドで実行できます。

```bash
npm test
npm run build
npm run test:build
npm run preview
```

`npm run build` は型チェックを実行し、静的ファイルとオフライン用のService Workerを `dist/` に生成します。PWAの動作確認には本番ビルドを使ってください。

## iPhoneへの追加と問題集の読み込み

1. SafariでGitHub Pagesの公開URLを開き、初回の読み込みを完了させます。
2. 共有メニューから「ホーム画面に追加」を選び、追加します。
3. ホーム画面のStudy Masterを開き、「問題JSONを読み込む」を押します。「ファイル」から手元のJSONを選ぶと、読み込んだ問題集が自動で選択されます。
4. 2件目以降は **設定 → 問題を管理 → 問題JSONを読み込む** から追加します。画面の「問題集」で同じ教科の別問題集や他教科へ切り替えられます。
5. 初回はオンラインで開き、続いて機内モードで開き直して、問題を表示できることを確認してください。クラウドにあるJSONをオフラインで選ぶ場合は、先に端末へダウンロードしてください。

問題集と学習記録はブラウザ内に保存され、アプリの処理による外部送信はありません。ブラウザの保存データを削除した場合や、別の端末・ブラウザ・公開URLに移る場合は、設定の問題管理と学習記録からそれぞれ書き出したJSONを使って復元できます。

## 問題集の形式と管理

- JSONのトップレベルに `schemaVersion: 1`、`title`、`subject`、`units`、`questions`、`orderingQuestions` を指定します。独自のテスト用問題集は `scripts/fixtures/bank.mjs` で形式を確認できます。
- 各単元に `id` と `title` を指定します。各問題の `unitId` は単元IDを参照します。問題IDは、1つの問題集の通常問題と並べ替え問題を通して一意にします。
- 通常問題では、教科名と一致する `subject`、`source`（出典情報がなければ `{}`）、`category`、`priority`、`question`、`answer`、`acceptedAnswers`、`explanation`、`modes` を指定します。4択にする場合は、正答を含む重複のない文字列4つを `choices` に指定します。
- 並べ替え問題には `items` の各要素に `label` を指定し、`correctOrder` にラベルを正しい順序で並べます。並べ替えがない場合は `orderingQuestions: []` を指定します。
- 問題管理から問題の追加・編集・削除と問題集の書き出しができます。初めて取り込むJSONには端末で問題集IDを割り当てます。アプリから書き出したJSONにはそのIDが含まれ、同じIDを読み込むときは置き換えを確認します。学習記録との対応を保つため、バックアップでは問題集と学習記録の両方を保存してください。
- 旧版から移行する場合は、問題集を先に読み込んでから学習記録を読み込んでください。旧版の記録は、教科名と問題IDが一致する問題が1件に絞れる場合に引き継ぎます。

習得率は、直近の正誤判定が不正解でなく、最新の自己評価が「曖昧」「覚えていない」でもない問題のうち、2回連続で正解したか「覚えた」と評価した問題数を、問題集または単元の全問題数で割った値です。正答率は採点した問題で集計します。

## GitHubへの初回登録

1. GitHubの **Settings → Emails** で、メールアドレスを非公開にする設定を有効にし、GitHubが表示するコミット用の `noreply` アドレスをコピーします。
2. この公開用フォルダで新しいGit履歴を作ります。以下の `公開用表示名` と `GITHUB_NOREPLY_EMAIL` は、自分が公開する名前とGitHubで確認したアドレスに置き換えてください。

   ```bash
   git init -b main
   git config --local user.name "公開用表示名"
   git config --local user.email "GITHUB_NOREPLY_EMAIL"
   git add -- .github .gitignore README.md index.html package.json package-lock.json public scripts src tsconfig.json vite.config.ts
   git diff --cached --name-only
   git commit -m "Add Study Master app"
   git log -1 --format=fuller
   ```

3. ステージしたファイルと、初回コミットの作者・コミッター両方の名前とメールを確認します。履歴とファイルを確認してから、GitHubに `study-master-app` という空のリポジトリを作成します。GitHubが表示するHTTPS URLを使用します。

   ```bash
   git remote add origin YOUR_NEW_REPOSITORY_URL
   git push -u origin main
   ```

## GitHub Pagesで公開する

1. 公開用リポジトリの内容とコミット情報を確認し、公開範囲を決めます。
2. **Settings → Pages → Build and deployment → Source** で **GitHub Actions** を選びます。
3. **Actions** で **Deploy Study Master to GitHub Pages** を開き、`main` を対象に **Run workflow** を選びます。以降の `main` へのpushでも実行されます。
4. 成功後にPages設定画面のURLから開き、問題集のJSONを読み込みます。GitHub Pagesのリポジトリ名を含むURLに対応するため、アプリは相対パスで静的ファイルを参照します。
