export interface Unit { id: string; title: string; sourceImage?: string; questionCount?: number }
interface BaseQuestion { id: string; unitId: string; question: string; explanation: string; verification?: string }
export interface Question extends BaseQuestion {
  subject: string
  source: { worksheetNumber?: number | string; [key: string]: unknown }
  category: 'term' | 'number' | 'year' | 'article'
  priority: 'high' | 'normal'
  answer: string
  acceptedAnswers: string[]
  choices?: string[]
  modes: string[]
}
export interface Ordering extends BaseQuestion {
  items: { label: string; [key: string]: unknown }[]
  correctOrder: string[]
}
export type Item = Question | Ordering
export interface Bank {
  schemaVersion: 1; title: string; subject: string; bankId?: string; sourcePolicy?: unknown
  units: Unit[]; questions: Question[]; orderingQuestions: Ordering[]; statistics?: unknown
}
export const isOrdering = (q: Item): q is Ordering => 'items' in q
export const needsCheck = (q: Item) => ['inferred_blank', 'worksheet_recent_unverified'].includes(q.verification ?? '')
export const normalize = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[\s\u200B\uFEFF]+/gu, '')
export const answerMatches = (q: Question, answer: string) =>
  normalize(answer) !== '' && [q.answer, ...q.acceptedAnswers].some(value => normalize(value) === normalize(answer))
export const correctOrder = (q: Ordering, values: string[]) =>
  q.correctOrder.length === values.length && q.correctOrder.every((name, i) => name === values[i])
export function numericKind(q: Item) {
  if (isOrdering(q) || q.category === 'term') return ''
  if (q.category === 'year') return '年号'
  if (q.category === 'article') return '条文番号'
  const answer = normalize(q.answer)
  if (/日/.test(answer)) return '日数'
  if (/人/.test(answer)) return '人数'
  if (/%|分の|半数|割/.test(answer)) return '割合'
  return 'その他の数字'
}
export const numberKinds = ['日数', '人数', '割合', '年号', '条文番号', 'その他の数字']
export const keyFor = (bankId: string, id: string) => JSON.stringify(['bank', bankId, id])
export const allItems = (bank: Bank): Item[] => [...bank.questions, ...bank.orderingQuestions]
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const string = (v: unknown): v is string => typeof v === 'string' && !!v.trim()
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every(string)

export type StoredBank = Bank & { bankId: string }
export interface Library { banks: StoredBank[]; selectedId: string | null }
export const emptyLibrary: Library = { banks: [], selectedId: null }
const bankIdValid = (v: unknown) => typeof v === 'string' && /^[a-f0-9]{32}$/.test(v)

export function parseLibrary(value: unknown): Library {
  if (!object(value) || !Array.isArray(value.banks)) throw Error('問題集の保存形式が正しくありません。')
  const ids = new Set<string>()
  const banks = value.banks.map(input => {
    const bank = parseBank(input)
    if (!bank.bankId || ids.has(bank.bankId)) throw Error('問題集IDが不正、または重複しています。')
    ids.add(bank.bankId)
    return { ...bank, bankId: bank.bankId }
  })
  const selectedId = typeof value.selectedId === 'string' && ids.has(value.selectedId)
    ? value.selectedId : banks[0]?.bankId ?? null
  return { banks, selectedId }
}

export function parseBank(value: unknown): Bank {
  if (!object(value) || value.schemaVersion !== 1 || !string(value.subject) || !string(value.title) ||
    (value.bankId !== undefined && !bankIdValid(value.bankId)) || !Array.isArray(value.units) || !value.units.length || !Array.isArray(value.questions) || !Array.isArray(value.orderingQuestions)) {
    throw Error('schemaVersion 1 の問題データを選択してください。')
  }
  const units = new Set<string>()
  for (const u of value.units) {
    if (!object(u) || !string(u.id) || !string(u.title) || units.has(u.id)) throw Error('単元ID・名前が不正、またはIDが重複しています。')
    units.add(u.id)
  }
  const ids = new Set<string>()
  function base(q: unknown): q is Record<string, unknown> {
    if (!object(q) || !string(q.id) || ids.has(q.id) || !string(q.unitId) || !units.has(q.unitId) ||
      !string(q.question) || typeof q.explanation !== 'string' || (q.verification !== undefined && !string(q.verification))) return false
    ids.add(q.id)
    return true
  }
  for (const q of value.questions) {
    if (!base(q) || q.items !== undefined || q.subject !== value.subject || typeof q.category !== 'string' ||
      !['term','number','year','article'].includes(q.category) || (q.priority !== 'high' && q.priority !== 'normal') || !string(q.answer) || !strings(q.acceptedAnswers) || !strings(q.modes) ||
      !object(q.source) || (q.source.worksheetNumber != null && (!string(q.source.worksheetNumber) && !(typeof q.source.worksheetNumber === 'number' && Number.isFinite(q.source.worksheetNumber)))) ||
      (q.choices !== undefined && (!strings(q.choices) || q.choices.length !== 4 ||
        new Set(q.choices).size !== 4 || !q.choices.includes(q.answer)))) {
      throw Error('通常問題の項目、選択肢、単元ID、または問題IDを確認してください。')
    }
  }
  for (const q of value.orderingQuestions) {
    if (!base(q) || !Array.isArray(q.items) || q.items.length < 2 || !q.items.every(item => object(item) && string(item.label)) ||
      !strings(q.correctOrder) || q.items.length !== q.correctOrder.length || new Set(q.correctOrder).size !== q.items.length ||
      new Set(q.items.map(item => item.label)).size !== q.items.length || !q.items.every(item => (q.correctOrder as string[]).includes(item.label))) {
      throw Error('並べ替え問題の項目、正答順、単元ID、または問題IDを確認してください。')
    }
  }
  return value as unknown as Bank
}
export function withStatistics<T extends Bank>(bank: T): T {
  return { ...bank,
    units: bank.units.map(unit => ({ ...unit, questionCount: bank.questions.filter(q => q.unitId === unit.id).length })),
    statistics: {
      questionCount: bank.questions.length,
      worksheetQuestions: bank.questions.filter(q => q.source.worksheetNumber != null).length,
      supplementaryQuestions: bank.questions.filter(q => q.source.worksheetNumber == null).length,
      multipleChoiceQuestions: bank.questions.filter(q => q.choices).length,
      orderingQuestions: bank.orderingQuestions.length,
      categories: Object.fromEntries(['term','year','number','article'].map(c => [c, bank.questions.filter(q => q.category === c).length])),
    },
  }
}
