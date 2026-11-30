import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import { setTimeout as wait } from 'node:timers/promises'
import { JSDOM } from 'jsdom'
import { sampleBank } from './fixtures/bank.mjs'

const scope = 'https://example.github.io/study-master-app/'
const prefix = 'study-master-app:v1:/study-master-app/:'
const html = await readFile('dist/index.html', 'utf8')
const bundlePath = html.match(/src="\.\/([^"]+\.js)"/)?.[1]
assert.ok(bundlePath, 'サブディレクトリに対応する相対パスのJSが必要')
const javascript = await readFile('dist/' + bundlePath, 'utf8')
const unexpectedNetwork = []

async function loaded(storage = {}, url = scope) {
  const dom = new JSDOM(html, { url, runScripts: 'outside-only', pretendToBeVisual: true })
  const w = dom.window
  w.scrollTo = () => {}
  w.confirm = () => true
  for (const name of ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource']) {
    w[name] = function () { unexpectedNetwork.push(name); throw Error('ネットワークは利用できません。') }
  }
  w.navigator.sendBeacon = () => { unexpectedNetwork.push('sendBeacon'); return false }
  for (const [key, value] of Object.entries(storage)) w.localStorage.setItem(key, value)
  w.eval(javascript)
  await waitFor(() => w.document.querySelector('h1'))
  return dom
}
async function waitFor(check) {
  for (let i = 0; i < 100; i++) {
    if (check()) return
    await wait(10)
  }
  assert.fail('画面の更新を待っている間にタイムアウトしました。')
}
async function click(dom, label, selector = 'button') {
  const find = () => [...dom.window.document.querySelectorAll(selector)]
    .find(el => el.textContent.trim().startsWith(label) || el.getAttribute('aria-label') === label)
  await waitFor(find)
  find().click()
  await wait(25)
}
async function selectFile(dom, data, title = '問題JSONを読み込む') {
  const w = dom.window
  const input = [...w.document.querySelectorAll('input[type=file]')]
    .find(el => el.parentElement.textContent.includes(title))
  assert.ok(input)
  Object.defineProperty(input, 'files', { configurable: true, value: [{ text: async () => data }] })
  input.dispatchEvent(new w.Event('change', { bubbles: true }))
}
async function importBank(dom, bank = sampleBank) {
  await selectFile(dom, JSON.stringify(bank))
  await waitFor(() => displayed(dom, '問を読み込みました。'))
}
const displayed = (dom, value) => dom.window.document.querySelector('main').textContent.includes(value)
const get = (dom, key) => JSON.parse(dom.window.localStorage.getItem(prefix + key))
const snapshot = dom => Object.fromEntries(Object.entries(dom.window.localStorage))

test('初回は問題集なしで起動し、読み込み、再起動、不正JSONを扱える', async () => {
  const dom = await loaded()
  try {
    assert.ok(displayed(dom, '問題JSONを読み込む'))
    assert.equal(get(dom, 'library'), null)
    await click(dom, '学習', 'nav button')
    assert.ok(displayed(dom, '問題JSONを読み込む'))
    await selectFile(dom, '{')
    await waitFor(() => displayed(dom, 'JSONの書式を確認してください。'))
    assert.equal(get(dom, 'library'), null)
    await importBank(dom)
    const initial = get(dom, 'library')
    assert.equal(initial.banks.length, 1)
    assert.equal(initial.selectedId, initial.banks[0].bankId)
    await click(dom, '設定', 'nav button')
    await click(dom, '問題を管理')
    await selectFile(dom, JSON.stringify({ schemaVersion: 1 }))
    await waitFor(() => displayed(dom, 'schemaVersion'))
    assert.deepEqual(get(dom, 'library'), initial)
    const storage = snapshot(dom)
    const restored = await loaded(storage, scope + 'index.html')
    try { assert.ok(displayed(restored, '3 問習得')) } finally { restored.window.close() }
    const sibling = await loaded(storage, new URL('../another-app/', scope).href)
    try { assert.ok(displayed(sibling, '問題JSONを読み込む')) } finally { sibling.window.close() }
  } finally { dom.window.close() }
})

test('同一教科と別教科の問題集を追加・選択・削除できる', async () => {
  const dom = await loaded()
  try {
    await importBank(dom)
    await click(dom, '設定', 'nav button')
    await click(dom, '問題を管理')
    await importBank(dom, { ...sampleBank, title: '追加練習' })
    await click(dom, '設定', 'nav button')
    await click(dom, '問題を管理')
    await importBank(dom, { ...sampleBank, title: '別教科の練習', subject: '算数', questions: sampleBank.questions.map(q => ({ ...q, subject: '算数' })) })
    const current = get(dom, 'library')
    assert.equal(current.banks.length, 3)
    assert.equal(new Set(current.banks.map(b => b.bankId)).size, 3)
    assert.equal(current.selectedId, current.banks[2].bankId)
    const w = dom.window
    const select = w.document.querySelector('main select')
    select.value = current.banks[1].bankId
    select.dispatchEvent(new w.Event('change', { bubbles: true }))
    assert.equal(get(dom, 'library').selectedId, current.banks[1].bankId)
    await click(dom, '設定', 'nav button')
    await click(dom, '問題を管理')
    await click(dom, '問題集を削除')
    assert.deepEqual(get(dom, 'library').banks.map(b => b.title), ['基礎の確認', '別教科の練習'])
  } finally { dom.window.close() }
})

async function play(label, count, exercise) {
  const dom = await loaded()
  try {
    await importBank(dom)
    await click(dom, label)
    await click(dom, count + '問の学習をはじめる')
    await exercise(dom)
  } finally { dom.window.close() }
}
const enter = (dom, answer) => {
  const w = dom.window
  const input = w.document.querySelector('input[type=text]')
  Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, 'value').set.call(input, answer)
  input.dispatchEvent(new w.Event('input', { bubbles: true }))
}
test('一問一答・お気に入り・学習記録が保存され、再起動後も表示される', async () => {
  await play('一問一答をはじめる', 2, async dom => {
    await click(dom, 'お気に入り')
    await click(dom, '答えを見る')
    await click(dom, '覚えた')
    const data = get(dom, 'records')
    assert.equal(data.attempts[0].rating, 'known')
    assert.deepEqual(data.favorites, [data.attempts[0].key])
    const restored = await loaded(snapshot(dom))
    try {
      await click(restored, '成績', 'nav button')
      assert.ok(displayed(restored, '累計 1 問を学習'))
      assert.ok(displayed(restored, '覚えた'))
    } finally { restored.window.close() }
  })
})
test('4択の不正解を保存し、苦手問題を復習できる', async () => {
  await play('4択問題', 1, async dom => {
    const wrong = [...dom.window.document.querySelectorAll('.option')].find(el => !el.textContent.endsWith('三角形'))
    wrong.click()
    await waitFor(() => displayed(dom, '不正解'))
    assert.equal(get(dom, 'records').attempts[0].correct, false)
    await click(dom, '学習を終了')
    await click(dom, '学習モード')
    await click(dom, '苦手問題')
    assert.ok(displayed(dom, '出題対象 1問'))
    await click(dom, '1問の学習をはじめる')
    await click(dom, '答えを見る')
    assert.ok(displayed(dom, '三角形'))
  })
})
test('記述の誤判定を手動で訂正しても記録が重複しない', async () => {
  await play('記述問題', 2, async dom => {
    enter(dom, '別の答え')
    await click(dom, '答え合わせ')
    assert.equal(get(dom, 'records').attempts[0].correct, false)
    await click(dom, '手動で正解にする')
    assert.equal(get(dom, 'records').attempts.length, 1)
    assert.equal(get(dom, 'records').attempts[0].correct, true)
  })
})
test('数字特訓と並べ替えで正誤を判定する', async () => {
  await play('数字特訓', 1, async dom => {
    enter(dom, '　７ 日')
    await click(dom, '答え合わせ')
    assert.equal(get(dom, 'records').attempts[0].correct, true)
  })
  await play('並べ替え', 1, async dom => {
    for (const option of ['2', '5', '8']) await click(dom, option, 'form button.option')
    await click(dom, '答え合わせ')
    assert.equal(get(dom, 'records').attempts[0].correct, true)
  })
})
test('模擬試験の採点は終了時に行われる', async () => {
  await play('模擬試験', 3, async dom => {
    for (let i = 0; i < 2; i++) {
      await click(dom, '未解答で進む')
      assert.equal(get(dom, 'records'), null)
    }
    await click(dom, '未解答で進む')
    assert.ok(displayed(dom, '模擬試験の結果'))
    assert.ok(displayed(dom, '間違えた 3 問に再挑戦'))
    assert.equal(get(dom, 'records').attempts.length, 3)
  })
})
test('静的アセットをキャッシュから取得し、保存した問題で通信せずに学習する', async () => {
  const handlers = new Map()
  const cached = new Map()
  runInNewContext(await readFile('dist/sw.js', 'utf8'), {
    URL,
    self: { registration: { scope }, clients: { claim: async () => {} }, addEventListener: (name, handler) => handlers.set(name, handler) },
    caches: {
      open: async () => ({
        addAll: async urls => {
          for (const url of urls) {
            assert.ok(url.startsWith(scope))
            cached.set(url, await readFile('dist/' + url.slice(scope.length), 'utf8'))
          }
        },
        match: async url => cached.get(url),
      }),
      keys: async () => [],
    },
    fetch: async () => { throw Error('オフライン') },
  })
  let response
  handlers.get('install')({ waitUntil: promise => { response = promise } })
  await response
  handlers.get('activate')({ waitUntil: promise => { response = promise } })
  await response
  for (const [path, mode, expected] of [['?offline=1', 'navigate', html], [bundlePath, 'cors', javascript]]) {
    handlers.get('fetch')({ request: { method: 'GET', url: scope + path, mode }, respondWith: promise => { response = promise } })
    assert.equal(await response, expected)
  }
  const dom = await loaded()
  try {
    await importBank(dom)
    const offline = await loaded(snapshot(dom))
    try {
      await click(offline, '数字特訓')
      await click(offline, '1問の学習をはじめる')
      enter(offline, '7')
      await click(offline, '答え合わせ')
      assert.equal(get(offline, 'records').attempts[0].correct, true)
    } finally { offline.window.close() }
  } finally { dom.window.close() }
  assert.deepEqual(unexpectedNetwork, [])
})

const v2Sample = JSON.parse(await readFile('examples/sample-v2.json', 'utf8'))
const selectValue = (dom, label, value) => {
  const w = dom.window
  const select = [...w.document.querySelectorAll('main select')].find(el => el.parentElement.textContent.startsWith(label))
  assert.ok(select, label)
  select.value = value
  select.dispatchEvent(new w.Event('change', { bubbles: true }))
}
const editValue = (dom, label, value) => {
  const w = dom.window
  const input = [...w.document.querySelectorAll('main input')].find(el => el.parentElement.textContent === label)
  assert.ok(input, label)
  Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, 'value').set.call(input, value)
  input.dispatchEvent(new w.Event('input', { bubbles: true }))
}

test('未知の教科のカード、細分類、0件、重複分野と学習記録を扱える', async () => {
  const dom = await loaded()
  try {
    await importBank(dom, v2Sample)
    await click(dom, '学習', 'nav button')
    assert.ok(displayed(dom, '総合学習'))
    assert.ok(displayed(dom, '信号の意味と色を確認します。'))
    assert.ok(displayed(dom, '2問 · 習得率 0%'))
    await click(dom, '基地の信号')
    selectValue(dom, '問題の種類', 'meaning_to_signal')
    await waitFor(() => displayed(dom, '出題対象 1問'))
    const choices = [...dom.window.document.querySelectorAll('fieldset input[type=checkbox]')]
    for (const label of ['一問一答', '記述']) choices.find(input => input.parentElement.textContent === label).click()
    await waitFor(() => displayed(dom, '条件に一致する問題がありません。'))
    assert.ok(dom.window.document.querySelector('.start button').disabled)
    selectValue(dom, '問題の種類', 'signal_to_meaning')
    await click(dom, '1問の学習をはじめる')
    const correctOption = [...dom.window.document.querySelectorAll('button.option')].find(el => el.textContent.endsWith('観測開始'))
    assert.ok(correctOption)
    correctOption.click()
    await waitFor(() => get(dom, 'records')?.attempts.length === 1)
    await click(dom, '学習を終了')
    await click(dom, '成績', 'nav button')
    assert.ok(displayed(dom, '分野別成績'))
    assert.equal([...dom.window.document.querySelectorAll('.unit-list p')].filter(p => p.textContent.includes('解答 1回')).length, 2)
    assert.ok(displayed(dom, '累計 1 問を学習 · 解答 1 回'))
  } finally { dom.window.close() }
})

test('既存v1で分野を編集・追加・削除・書き出し・復元しても記録を維持する', async () => {
  const bankId = '4'.repeat(32)
  const key = JSON.stringify(['bank', bankId, sampleBank.questions[0].id])
  const records = { version: 1, attempts: [{ key, at: '2026-01-01T00:00:00Z', correct: true }], favorites: [key] }
  const library = { banks: [{ ...sampleBank, bankId }], selectedId: bankId }
  const dom = await loaded({ [prefix + 'library']: JSON.stringify(library), [prefix + 'records']: JSON.stringify(records) })
  try {
    await click(dom, '設定', 'nav button')
    await click(dom, '用語・制度を編集')
    editValue(dom, '表示名', '形の復習')
    selectValue(dom, 'アイコン', 'zap')
    await click(dom, '学習分野を保存')
    await waitFor(() => displayed(dom, '形の復習'))
    await click(dom, '学習分野を追加')
    editValue(dom, '表示名', '確認用')
    await click(dom, '学習分野を保存')
    await click(dom, '確認用を削除')
    assert.deepEqual(get(dom, 'library'), library)
    assert.deepEqual(get(dom, 'records'), records)
    const restored = await loaded(snapshot(dom))
    try {
      await click(restored, '学習', 'nav button')
      assert.ok(displayed(restored, '形の復習'))
      await click(restored, '設定', 'nav button')
      await click(restored, '問題を管理')
      let exported
      restored.window.Blob = class { constructor(parts) { exported = JSON.parse(parts[0]) } }
      restored.window.URL.createObjectURL = () => 'blob:mock'
      restored.window.URL.revokeObjectURL = () => {}
      restored.window.HTMLAnchorElement.prototype.click = () => {}
      await click(restored, 'エクスポート')
      assert.equal(exported.bankId, bankId)
      assert.equal(exported.schemaVersion, 2)
      assert.equal(exported.studyGroups[0].label, '形の復習')
      assert.equal(exported.studyGroups[0].icon, 'zap')
      assert.deepEqual(exported.questions, library.banks[0].questions)
      await click(restored, '設定')
      await click(restored, '初期設定に戻す')
      assert.ok(displayed(restored, '用語・制度'))
      assert.deepEqual(get(restored, 'records'), records)
    } finally { restored.window.close() }
  } finally { dom.window.close() }
})

test('不正な分野のインポートを拒否し、不正な端末設定は既定値に戻す', async () => {
  const bankId = '5'.repeat(32)
  const library = { banks: [{ ...v2Sample, bankId }], selectedId: bankId }
  const dom = await loaded({
    [prefix + 'library']: JSON.stringify(library),
    [prefix + 'studyGroups']: JSON.stringify({ [bankId]: [{ id: 'x', label: '危険な設定', icon: 'http://example.com' }] }),
  })
  try {
    await click(dom, '学習', 'nav button')
    assert.ok(displayed(dom, '基地の信号'))
    assert.ok(!displayed(dom, '危険な設定'))
    await click(dom, '設定', 'nav button')
    await click(dom, '問題を管理')
    await selectFile(dom, JSON.stringify({ ...v2Sample, studyGroups: [{}] }))
    await waitFor(() => displayed(dom, '学習分野のID'))
    assert.deepEqual(get(dom, 'library'), library)
  } finally { dom.window.close() }
})

test('PWA更新時に新しいキャッシュを用意し、旧キャッシュだけを削除する', async () => {
  const handlers = new Map()
  const names = new Set(['study-master:' + scope + ':old', 'unrelated'])
  let current
  runInNewContext(await readFile('dist/sw.js', 'utf8'), {
    URL,
    self: { registration: { scope }, clients: { claim: async () => {} }, addEventListener: (name, handler) => handlers.set(name, handler) },
    caches: {
      open: async name => ({ addAll: async urls => {
        assert.ok(urls.includes(scope + bundlePath))
        names.add(name)
        current = name
      } }),
      keys: async () => [...names],
      delete: async name => names.delete(name),
    },
  })
  for (const type of ['install', 'activate']) {
    let completion
    handlers.get(type)({ waitUntil: promise => { completion = promise } })
    await completion
  }
  assert.match(current, /:[0-9a-f]{16}$/)
  assert.deepEqual([...names].sort(), [current, 'unrelated'].sort())
})
