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
