import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { keyFor, parseBank, parseGroups, parseLibrary, type StudyGroup } from '../src/data'
import { defaultGroups, groupItems, visibleGroups } from '../src/groups'
import { defaults, eligible, prepare, summarize } from '../src/study'
import { sampleBank } from './fixtures/bank.mjs'

const v2 = JSON.parse(readFileSync(new URL('../examples/sample-v2.json', import.meta.url), 'utf8'))
const bankId = '9'.repeat(32)
const bank = { ...parseBank(v2), bankId }

test('v1 は教科名によらず英語の細分類、公共のカテゴリ、未知の値を使う', () => {
  const types = ['vocab_en_ja', 'vocab_ja_en', 'idiom_en_ja', 'grammar', 'reading', 'custom']
  const legacy = { ...sampleBank, bankId, questions: types.map(type => ({
    ...sampleBank.questions[0], id: type, source: { type },
  })) }
  const loaded = parseLibrary({ banks: [legacy], selectedId: bankId }).banks[0]
  assert.deepEqual(loaded, legacy)
  const groups = defaultGroups(loaded)
  assert.deepEqual(groups.map(g => g.label), ['英単語', '熟語', '文法', '本文理解', 'custom', '並べ替え'])
  const records = new Map()
  const filters = { ...defaults, group: groups[0], type: 'vocab_ja_en', formats: ['text'] as const }
  assert.deepEqual(eligible(loaded, 'group', { ...filters, formats: [...filters.formats] }, records).map(q => q.id), ['vocab_ja_en'])
  const categories = ['term', 'number', 'year', 'article', '未知']
  const publicBank = parseBank({ ...sampleBank, questions: categories.map(category => ({ ...sampleBank.questions[0], id: category, category })) })
  assert.deepEqual(defaultGroups(publicBank).map(g => g.label), ['用語・制度', '数字', '年号', '条文', '未知', '並べ替え'])
})

test('分野条件、並べ替え条件、形式の共通部分を適用する', () => {
  const group: StudyGroup = {
    id: 'mixed', label: '混合', questionTypes: ['signal_to_meaning', 'other'], questionCategories: ['signal'],
    questionIds: ['signal-blue', 'signal-end', 'setup-order'], includeOrdering: true, allowedModes: ['choice', 'order'],
  }
  assert.deepEqual(groupItems(bank, group).map(q => q.id), ['signal-blue', 'setup-order'])
  assert.deepEqual(groupItems(bank, { ...group, questionIds: ['signal-blue'] }).map(q => q.id), ['signal-blue'])
  assert.deepEqual(groupItems(bank, { ...group, questionCategories: ['other'] }).map(q => q.id), ['setup-order'])
  assert.deepEqual(groupItems(bank, { ...group, questionIds: [], includeOrdering: false }).map(q => q.id), ['signal-blue'])
  assert.deepEqual(groupItems(bank, { ...group, allowedModes: ['text'] }).map(q => q.id), ['signal-blue'])
  const key = keyFor(bankId, 'signal-blue')
  const entries = summarize({ version: 1, favorites: [key], attempts: [{ key, at: '2026-01-01T00:00:00Z', correct: false }] })
  const filters = { ...defaults, group, formats: ['text', 'choice', 'order'] as ('text' | 'choice' | 'order')[], favoriteOnly: true }
  assert.deepEqual(prepare(bank, 'group', filters, entries).map(round => round.format), ['choice'])
  assert.equal(eligible(bank, 'group', { ...filters, units: ['setup'] }, entries).length, 0)
  assert.equal(eligible(bank, 'group', { ...filters, unlearned: true }, entries).length, 0)
  assert.equal(eligible(bank, 'group', { ...filters, weakOnly: true }, entries).length, 1)
  assert.equal(eligible(bank, 'group', { ...filters, formats: ['text'] }, entries).length, 0)
})

test('v2 の設定を検証し、表示順と非表示を適用する', () => {
  const [group, second] = defaultGroups(bank)
  assert.deepEqual(visibleGroups([{ ...group, enabled: false }, second, { ...group, id: 'third', order: -1 }]).map(g => g.id), ['third', second.id])
  for (const invalid of [
    null, {}, [{ ...group, icon: '<img>' }], [{ ...group, color: 'url(https://example.com)' }],
    [{ ...group, enabled: 'true' }], [{ ...group, includeOrdering: 1 }], [{ ...group, order: 0.5 }],
    [{ ...group, allowedModes: [] }], [{ ...group, allowedModes: ['exam'] }], [{ ...group, questionIds: ['a', 'a'] }],
    [{ ...group, html: '<script>' }], [group, group],
  ]) {
    assert.throws(() => parseBank({ ...v2, studyGroups: invalid }), /学習分野/)
  }
  assert.throws(() => parseBank({ ...v2, studyGroups: undefined }))
  assert.throws(() => parseBank({ ...v2, schemaVersion: 1 }))
  assert.deepEqual(parseGroups([]), [])
})
