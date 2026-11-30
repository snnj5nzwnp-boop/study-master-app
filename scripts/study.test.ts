import test from 'node:test'
import assert from 'node:assert/strict'
import { allItems, answerMatches, correctOrder, isOrdering, keyFor, parseBank, parseLibrary, withStatistics } from '../src/data'
import { defaults, eligible, mastered, migrateRecordKeys, parseRecords, prepare, summarize, weak, type Records } from '../src/study'
import { sampleBank } from './fixtures/bank.mjs'

const bank = { ...parseBank(sampleBank), bankId: '1'.repeat(32) }
const other = { ...bank, bankId: '2'.repeat(32) }
const empty = new Map()

test('空の問題集一覧と保存後の選択状態を読み戻す', () => {
  assert.deepEqual(parseLibrary({ banks: [], selectedId: null }), { banks: [], selectedId: null })
  assert.equal(parseLibrary({ banks: [bank, other], selectedId: other.bankId }).selectedId, other.bankId)
  assert.throws(() => parseLibrary({ banks: [bank, bank] }))
})

test('各モードの出題条件と集計はインポートされた問題を参照する', () => {
  assert.equal(allItems(bank).length, 3)
  assert.equal(withStatistics(bank).units[0].questionCount, 2)
  assert.equal(eligible(bank, 'flash', defaults, empty).length, 2)
  assert.equal(eligible(bank, 'text', defaults, empty).length, 2)
  assert.equal(eligible(bank, 'choice', defaults, empty).length, 1)
  assert.equal(eligible(bank, 'numbers', { ...defaults, kind: '日数' }, empty).length, 1)
  assert.equal(eligible(bank, 'order', defaults, empty).length, 1)
  assert.equal(eligible(bank, 'review', defaults, empty).length, 0)
  assert.equal(eligible(bank, 'review', { ...defaults, review: 'new' }, empty).length, 3)
  assert.equal(eligible(bank, 'exam', defaults, empty).length, 3)
  assert.equal(eligible(bank, 'exam', { ...defaults, formats: ['order'] }, empty).length, 1)
  assert.equal(eligible(bank, 'text', { ...defaults, units: ['missing'] }, empty).length, 0)
  const question = bank.questions[0]
  const flagged = { ...bank, questions: [{ ...question, verification: 'inferred_blank' }] }
  assert.equal(eligible(flagged, 'text', { ...defaults, exclude: true }, empty).length, 0)
})

test('4択の選択肢、別解、全角半角、並べ替えの判定を維持する', () => {
  const round = prepare(bank, 'choice', defaults, empty)[0]
  assert.equal(round.format, 'choice')
  assert.ok(!isOrdering(round.item))
  assert.deepEqual([...round.options].sort(), [...round.item.choices!].sort())
  assert.equal(round.options.filter(option => option === round.item.answer).length, 1)
  assert.ok(answerMatches(bank.questions[1], '　７ 日'))
  assert.ok(answerMatches(bank.questions[1], '７'))
  assert.ok(!answerMatches(bank.questions[1], '8'))
  assert.ok(correctOrder(bank.orderingQuestions[0], ['2', '5', '8']))
  assert.ok(!correctOrder(bank.orderingQuestions[0], ['5', '2', '8']))
})

test('同一教科の問題集間で学習記録を分離し、旧記録は候補が一意の場合に引き継ぐ', () => {
  const key = keyFor(bank.bankId, bank.questions[0].id)
  const oldKey = JSON.stringify([bank.subject, bank.questions[0].id])
  const at = '2020-01-01T00:00:00Z'
  const records: Records = { version: 1, attempts: [{ key, at, correct: false }], favorites: [key] }
  const summary = summarize(parseRecords(JSON.parse(JSON.stringify(records))))
  assert.ok(weak(summary.get(key)))
  assert.ok(!mastered(summary.get(key)))
  assert.equal(eligible(bank, 'review', defaults, summary).length, 1)
  assert.equal(eligible(other, 'review', defaults, summary).length, 0)
  const old: Records = { ...records, attempts: [{ key: oldKey, at, correct: false }], favorites: [oldKey] }
  assert.deepEqual(migrateRecordKeys(old, [bank]), records)
  assert.deepEqual(migrateRecordKeys(old, [bank, other]), old)
})

test('不正な形式と、問題形式をまたぐ重複IDを拒否する', () => {
  assert.throws(() => parseBank(null))
  assert.throws(() => parseBank({ ...bank, questions: [bank.questions[0], bank.questions[0]] }))
  assert.throws(() => parseBank({ ...bank, orderingQuestions: [{ ...bank.orderingQuestions[0], id: bank.questions[0].id }] }))
  assert.throws(() => parseBank({ ...bank, questions: [{ ...bank.questions[0], choices: ['不正な選択肢'] }] }))
})
