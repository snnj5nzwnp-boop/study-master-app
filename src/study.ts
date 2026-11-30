import { groupFormatsFor, groupMatches, sourceType } from './groups'
import { allItems, isOrdering, keyFor, needsCheck, numericKind, type StoredBank, type Item, type GroupFormat, type StudyGroup } from './data'

export type Mode = 'flash' | 'choice' | 'text' | 'numbers' | 'order' | 'review' | 'exam' | 'group'
export type Rating = 'known' | 'uncertain' | 'unknown'
export type Format = GroupFormat
export interface Attempt { id?: string; key: string; at: string; correct: boolean | null; rating?: Rating }
export interface Records { version: 1; attempts: Attempt[]; favorites: string[] }
export interface RecordEntry {
  attempts: number; correct: number; incorrect: number; streak: number; last: string
  rating?: Rating; favorite: boolean; lastCorrect?: boolean
}
export const emptyRecords: Records = { version: 1, attempts: [], favorites: [] }
export function parseRecords(input: unknown): Records {
  const data = input as Records | null
  const isKey = (key: unknown) => typeof key === 'string' && !!key
  if (!data || data.version !== 1 || !Array.isArray(data.attempts) || !Array.isArray(data.favorites) ||
    !data.favorites.every(isKey) || !data.attempts.every(a => a && isKey(a.key) && typeof a.at === 'string' &&
      Number.isFinite(Date.parse(a.at)) && (a.id === undefined || isKey(a.id)) && (a.correct === null || typeof a.correct === 'boolean') &&
      (a.rating === undefined || ['known','uncertain','unknown'].includes(a.rating)) && (a.correct !== null || a.rating !== undefined))) {
    throw Error('学習記録の形式が正しくありません。Study Masterから書き出したファイルを選んでください。')
  }
  return { version: 1, attempts: [...data.attempts].sort((a,b) => Date.parse(a.at) - Date.parse(b.at)), favorites: [...new Set(data.favorites)] }
}
export function migrateRecordKeys(data: Records, banks: StoredBank[]): Records {
  const byLegacyKey = new Map<string, string | null>()
  for (const bank of banks) {
    for (const item of allItems(bank)) {
      const oldKey = JSON.stringify([bank.subject, item.id])
      byLegacyKey.set(oldKey, byLegacyKey.has(oldKey) ? null : keyFor(bank.bankId, item.id))
    }
  }
  const remap = (key: string) => byLegacyKey.get(key) ?? key
  return {
    ...data,
    attempts: data.attempts.map(attempt => ({ ...attempt, key: remap(attempt.key) })),
    favorites: [...new Set(data.favorites.map(remap))],
  }
}
export function summarize(data: Records) {
  const entries = new Map<string, RecordEntry>()
  const get = (key: string): RecordEntry => {
    const entry = entries.get(key) ?? { attempts: 0, correct: 0, incorrect: 0, streak: 0, last: '', favorite: false }
    entries.set(key, entry)
    return entry
  }
  for (const attempt of data.attempts) {
    const e = get(attempt.key)
    e.attempts++
    e.last = attempt.at
    if (attempt.rating) e.rating = attempt.rating
    if (attempt.correct !== null) {
      e.lastCorrect = attempt.correct
      if (attempt.correct) { e.correct++; e.streak++ }
      else { e.incorrect++; e.streak = 0 }
    }
  }
  for (const favorite of data.favorites) get(favorite).favorite = true
  return entries
}
export const weak = (e?: RecordEntry) => !!e && (e.lastCorrect === false || e.rating === 'uncertain' || e.rating === 'unknown')
export const mastered = (e?: RecordEntry) => !!e && !weak(e) && (e.streak >= 2 || e.rating === 'known')
export const masteryRule = '直近に不正解がなく、自己評価が「曖昧」「覚えていない」でもない問題のうち、2回連続で正解した問題、または「覚えた」と評価した問題の割合。'
export const percent = (n: number, total: number) => total ? Math.round(100 * n / total) : 0
export function shuffle<T>(input: readonly T[]): T[] {
  const result = [...input]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}
export interface Filters {
  group?: StudyGroup; type?: string; favoriteOnly?: boolean
  units: string[]; count: number; sort: 'random' | 'worksheet' | 'priority'
  numeric: boolean; unlearned: boolean; weakOnly: boolean; exclude: boolean
  kind: string; review: 'weak' | 'incorrect' | 'rating' | 'new' | 'favorite'; formats: Format[]
}
export const defaults: Filters = {
  units: [], count: 10, sort: 'random', numeric: false, unlearned: false, weakOnly: false,
  exclude: false, kind: '', review: 'weak', formats: ['choice', 'text', 'order'],
}
export function eligible(bank: StoredBank, mode: Mode, f: Filters, records: Map<string, RecordEntry>) {
  return allItems(bank).filter(q => {
    const e = records.get(keyFor(bank.bankId, q.id))
    if (f.favoriteOnly && !e?.favorite) return false
    if (f.type && sourceType(q) !== f.type) return false
    if (mode === 'group' && (!f.group || !groupMatches(f.group, q) ||
      !groupFormatsFor(f.group, q).some(format => f.formats.includes(format)))) return false
    if (f.units.length && !f.units.includes(q.unitId)) return false
    if (f.exclude && needsCheck(q)) return false
    if ((f.numeric || mode === 'numbers') && (!numericKind(q) || (mode === 'numbers' && f.kind && numericKind(q) !== f.kind))) return false
    if ((f.unlearned && e?.attempts) || (f.weakOnly && !weak(e))) return false
    if (mode === 'group') return true
    if (mode === 'order') return isOrdering(q)
    if (mode === 'choice') return !isOrdering(q) && !!q.choices
    if (mode === 'review') {
      if (f.review === 'favorite') return !!e?.favorite
      if (f.review === 'new') return !e?.attempts
      if (f.review === 'incorrect') return !!e?.incorrect
      if (f.review === 'rating') return e?.rating === 'uncertain' || e?.rating === 'unknown'
      return weak(e)
    }
    if (mode === 'exam') return isOrdering(q) ? f.formats.includes('order') :
      f.formats.includes('text') || (f.formats.includes('choice') && !!q.choices)
    return !isOrdering(q)
  })
}
export interface Round { item: Item; format: Format; options: string[] }
export function prepare(bank: StoredBank, mode: Mode, f: Filters, records: Map<string, RecordEntry>): Round[] {
  let pool = eligible(bank, mode, f, records)
  if (f.sort !== 'worksheet') pool = shuffle(pool)
  if (f.sort === 'worksheet') {
    const collator = new Intl.Collator('ja', { numeric: true })
    const worksheet = (item: Item) => isOrdering(item) ? '' : String(item.source.worksheetNumber ?? '')
    pool.sort((a,b) =>
      bank.units.findIndex(u => u.id === a.unitId) - bank.units.findIndex(u => u.id === b.unitId) ||
      Number(!worksheet(a)) - Number(!worksheet(b)) ||
      collator.compare(worksheet(a), worksheet(b)) || collator.compare(a.id, b.id))
  }
  if (f.sort === 'priority') pool.sort((a,b) => Number(!isOrdering(b) && b.priority === 'high') - Number(!isOrdering(a) && a.priority === 'high'))
  if (mode === 'review') pool.sort((a,b) =>
    Number(!!records.get(keyFor(bank.bankId,b.id))?.incorrect) - Number(!!records.get(keyFor(bank.bankId,a.id))?.incorrect))
  return pool.slice(0, f.count || pool.length).map(item => {
    if (isOrdering(item)) return { item, format: 'order', options: shuffle(item.items.map(i => i.label)) }
    const matching = f.group ? groupFormatsFor(f.group, item).filter(format => f.formats.includes(format)) : []
    const format = mode === 'group' ? shuffle(matching)[0] : mode === 'choice' || (mode === 'exam' && item.choices && f.formats.includes('choice') &&
      (!f.formats.includes('text') || Math.random() < .5)) ? 'choice' :
      mode === 'flash' || mode === 'review' ? 'flash' : 'text'
    return { item, format, options: format === 'choice' ? shuffle(item.choices ?? []) : [] }
  })
}
