# Study Master 問題集の JSON 仕様

[サンプル問題集](examples/sample-v2.json)は、架空の観測基地を題材にした独自の問題で構成されています。JSON Schema 対応エディターでは [question-bank.schema.json](question-bank.schema.json) を利用できます。IDの重複、単元IDの参照、教科名の一致、選択肢や正答順の整合性はアプリでも確認します。

## 問題集

| 項目 | 必須 | 内容 |
| --- | --- | --- |
| `schemaVersion` | 必須 | 分野を指定する場合は数値の `2`。従来の `1` も読み込めます。 |
| `title`, `subject` | 必須 | 問題集名と教科名。空白のみの文字列は不可。 |
| `units` | 必須 | 1件以上の配列。単元には一意の `id` と `title` が必要です。 |
| `questions` | 必須 | 通常問題の配列。0件なら `[]`。 |
| `orderingQuestions` | 必須 | 並べ替え問題の配列。0件なら `[]`。 |
| `studyGroups` | v2で必須 | 学習分野の配列。分野なしは `[]`。 |
| `bankId` | 任意 | 既存の問題集を復元するときは書き出したIDを保持します。32桁の小文字16進数。新規作成時は省略するとアプリが発行します。 |
| `sourcePolicy`, `statistics` | 任意 | 互換用のメタデータ。問題数は読み込み時に再集計されます。 |

各問題に `id`、`unitId`、`question`、`explanation` が必要です。`id` は通常・並べ替えを通じて問題集内で一意にし、`unitId` は同じ問題集の単元IDを指定します。`explanation` は空文字列でも構いません。任意の `verification` が `inferred_blank` または `worksheet_recent_unverified` の場合、要確認として扱います。

### 通常問題

通常問題には、問題集と同じ `subject`、`source` オブジェクト、`category`、`priority`（`normal` または `high`）、`answer`、`acceptedAnswers`（別解なしは `[]`）、`modes`（互換用の文字列配列）が必要です。`category` には独自の文字列を使用できます。`number`、`year`、`article` は数字特訓でも使われます。`source.type` には細分類を表す空白以外の文字列を使います。省略時や文字列以外の既存メタデータは未分類として扱います。`source.worksheetNumber` は任意の文字列、数値、または `null` です。`choices` を指定する場合は、正答を含む重複のない文字列4件が必要です。利用できる解答形式は選択肢の有無と分野の `allowedModes` で決まります。

```json
{
  "id": "signal-blue",
  "unitId": "signals",
  "subject": "架空の観測実習",
  "question": "この架空の基地では青い信号は何の合図？",
  "answer": "観測開始",
  "acceptedAnswers": ["開始"],
  "explanation": "この問題集では青を観測開始の合図と決めています。",
  "category": "signal",
  "source": { "type": "signal_to_meaning" },
  "priority": "normal",
  "modes": ["flashcard", "text_input"]
}
```

### 並べ替え問題

`items` に異なる `label` を2件以上指定し、`correctOrder` に全ラベルを正答順で一度ずつ指定します。

```json
{
  "id": "setup-order",
  "unitId": "setup",
  "question": "観測準備を順に並べよう。",
  "explanation": "時刻をそろえてから観測表を開きます。",
  "items": [{ "label": "観測表を開く" }, { "label": "時計を合わせる" }],
  "correctOrder": ["時計を合わせる", "観測表を開く"]
}
```

## 学習分野

| 項目 | 必須 | 値と既定値 |
| --- | --- | --- |
| `id` | 必須 | 問題集内で一意の空白以外の文字列。 |
| `label` | 必須 | カードや成績に表示する空白以外の文字列。 |
| `description` | 任意 | 説明文。既定は説明なし。 |
| `icon` | 任意 | `book`（本）、`layers`（カード）、`pencil`（鉛筆）、`list`（リスト）、`zap`（稲妻）、`order`（並べ替え）。既定は `book`。 |
| `color` | 任意 | `blue`（青）、`violet`（紫）、`green`（緑）、`orange`（橙）、`rose`（ローズ）。既定は `blue`。 |
| `questionTypes`, `questionCategories`, `questionIds` | 任意 | それぞれ `source.type`、`category`、問題IDに一致する値の配列。重複は不可。省略や空配列はその項目で絞り込まない。 |
| `includeOrdering` | 任意 | 真偽値。既定は `false`。 |
| `allowedModes` | 任意 | `flash`（一問一答）、`choice`（4択）、`text`（記述）、`order`（並べ替え）のうち1つ以上。省略時は全形式。重複は不可。 |
| `enabled` | 任意 | 真偽値。既定は `true`。`false` の分野は設定に残り、学習画面と分野別成績では非表示になります。 |
| `order` | 任意 | 安全な整数。既定は `0`。小さい順に並び、同値では配列内の順序が維持されます。 |

分野に未定義の項目や、許可リストにないアイコン・色・形式を指定すると読み込み時にエラーになります。ラベルと説明はテキストとして描画されます。

```json
{
  "id": "signals",
  "label": "基地の信号",
  "description": "信号と意味の対応を練習します。",
  "icon": "zap",
  "color": "violet",
  "questionTypes": ["signal_to_meaning", "meaning_to_signal"],
  "questionCategories": ["signal"],
  "allowedModes": ["flash", "text"],
  "order": 10
}
```

### 抽出と集計

1. 通常問題は、有効な `questionTypes`・`questionCategories`・`questionIds` のすべてに一致した場合に対象になります。各配列の中ではいずれか一つに一致すればよく、値は大文字小文字を区別して完全一致します。未知の値は一致する問題が追加されるまで0件です。
2. 並べ替え問題は `includeOrdering: true` かつ並べ替え形式が許可され、`questionIds` が有効な場合はIDが一致すると対象になります。並べ替えには `source.type` と `category` の条件を適用しません。
3. 問題が対応する形式と、分野で許可する形式に共通部分がある問題をカードと成績に集計します。通常問題は一問一答と記述、選択肢付きなら4択にも対応します。並べ替え問題の形式は並べ替えのみです。
4. 出題設定では単元、細分類、選んだ解答形式、未学習、苦手、お気に入り、要確認の除外を重ねて適用します。細分類を選ぶと、その種類がない並べ替えも除外されます。複数形式に対応する問題には、選択中の対応形式を一つ割り当てます。出題対象数は問題数の上限を適用する前の件数です。
5. 各分野は独立して集計します。同じ問題が複数の分野に表示される場合も、問題集全体の問題数や学習回数は問題ID・保存済み解答からそれぞれ直接計算します。

## AIで問題集を作るとき

- サンプルと仕様を渡し、出力を JSON オブジェクト一つに限定してください。新規問題集の `bankId` は省略します。
- 出題文、正答、別解、4択の選択肢、並べ替え順を人が確認してください。継続利用する問題では `id` の変更を避け、採番の重複や単元IDの参照先も確認してください。
- 教材の利用条件を確認し、授業で配布された問題や個人情報を公開リポジトリや外部サービスに載せないでください。
- コードやHTMLによる表示指定は不要です。分野のアイコンと色は表の値を使い、生成したJSONをアプリに読み込んで件数と出題内容を確かめてください。
