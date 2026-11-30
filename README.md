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
npm run typecheck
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

**学習** では、読み込んだ問題集の `studyGroups` から分野カードが作られます。新しい教科や問題集は、端末でJSONを読み込むだけで追加できます。総合学習・苦手問題・模擬試験と既存の学習モードは、どの問題集でも利用できます。

- 新しい問題集の形式は `schemaVersion: 2` です。[仕様](QUESTION_FORMAT.md)、[JSON Schema](question-bank.schema.json)、[独自問題のサンプル](examples/sample-v2.json)を参照してください。
- `schemaVersion: 1` の問題集は再インポート不要です。`source.type` の英単語・熟語・文法・本文理解に対応する値をまとめ、実際の細分類は出題設定に表示します。種類がない問題は `category` の用語・制度・数字・年号・条文などでまとめます。未知の分類は元の文字列を分野名に使い、並べ替えには専用の分野を作ります。
- **設定 → 学習分野のカスタマイズ** で、選択中の問題集の分野を編集できます。「初期設定に戻す」はJSONの分野設定またはv1の自動生成に戻します。分野を削除しても問題・解答履歴・お気に入りは保持されます。
- **設定 → 問題を管理 → エクスポート** では、問題集IDと設定済みの分野を含むv2 JSONを書き出します。学習記録は設定の「学習記録」で別途エクスポートできます。同じ問題集IDのファイルを読み込む場合は、置き換えを確認します。端末に保存済みの分野設定がある場合は引き続き優先されます。
- 教科名と問題IDで記録していた旧版のバックアップを復元する場合は、問題集を先に読み込んでから学習記録を読み込んでください。元の教科名と問題IDで一意に照合できる記録を引き継ぎます。

### 分野の問題抽出ルール

通常問題は `questionTypes`、`questionCategories`、`questionIds` の指定条件をすべて満たす必要があります。各配列の中はOR、配列同士はANDで、未指定と空配列は制限なしです。比較は完全一致です。並べ替え問題は `includeOrdering: true` の場合に、ID条件と形式条件で抽出します。種類・カテゴリ条件は並べ替えに適用しません。

抽出した問題のうち、分野が許可する形式で出題できる問題をカードと分野別成績に集計します。学習開始前の対象数には、さらに単元・細分類・形式・学習状態などの条件が反映されます。複数分野に属する問題は各分野に表示されます。全体の問題数と解答回数は分野別の合計から独立して集計します。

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
