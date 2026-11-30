import { allItems, isOrdering, groupFormats, type Bank, type Item, type GroupFormat, type StudyGroup } from './data'

export const sourceType = (item: Item) =>
  !isOrdering(item) && typeof item.source.type === 'string' && !!item.source.type.trim() ? item.source.type : ''
export const availableFormats = (item: Item): GroupFormat[] =>
  isOrdering(item) ? ['order'] : item.choices ? ['flash', 'choice', 'text'] : ['flash', 'text']

export const groupFormatsFor = (group: StudyGroup, item: Item) =>
  availableFormats(item).filter(format => (group.allowedModes ?? groupFormats).includes(format))

export function groupMatches(group: StudyGroup, item: Item) {
  if (group.questionIds?.length && !group.questionIds.includes(item.id)) return false
  if (!groupFormatsFor(group, item).length) return false
  if (isOrdering(item)) return group.includeOrdering === true
  return (!group.questionTypes?.length || group.questionTypes.includes(sourceType(item))) &&
    (!group.questionCategories?.length || group.questionCategories.includes(item.category))
}

const english = [
  { id: 'vocabulary', label: '英単語', icon: 'layers', color: 'blue', pattern: /^(?:vocab(?:ulary)?|words?|単語)(?:$|[-_:/\s])/i },
  { id: 'idiom', label: '熟語', icon: 'book', color: 'violet', pattern: /^(?:idioms?|phrases?|熟語)(?:$|[-_:/\s])/i },
  { id: 'grammar', label: '文法', icon: 'pencil', color: 'green', pattern: /^(?:grammar|文法)(?:$|[-_:/\s])/i },
  { id: 'reading', label: '本文理解', icon: 'book', color: 'rose', pattern: /^(?:reading|comprehension|passages?|text|本文理解)(?:$|[-_:/\s])/i },
] as const
const categories: StudyGroup[] = [
  { id: 'term', label: '用語・制度', icon: 'book', color: 'blue' },
  { id: 'number', label: '数字', icon: 'zap', color: 'orange' },
  { id: 'year', label: '年号', icon: 'list', color: 'violet' },
  { id: 'article', label: '条文', icon: 'pencil', color: 'green' },
]

export function defaultGroups(bank: Bank): StudyGroup[] {
  if (bank.studyGroups) return bank.studyGroups
  const types = [...new Set(bank.questions.map(sourceType).filter(Boolean))]
  const known = new Set<string>()
  const groups: StudyGroup[] = english.flatMap(({ pattern, ...info }) => {
    const matches = types.filter(t => pattern.test(t))
    matches.forEach(t => known.add(t))
    return matches.length ? [{ ...info, questionTypes: matches }] : []
  })
  for (const type of types.filter(t => !known.has(t))) {
    groups.push({ id: 'type:' + type, label: type, questionTypes: [type] })
  }
  for (const category of new Set(bank.questions.filter(q => !sourceType(q)).map(q => q.category))) {
    const info = categories.find(g => g.id === category) ?? { id: category, label: category }
    const questionIds = types.length ? bank.questions.filter(q => !sourceType(q) && q.category === category).map(q => q.id) : undefined
    groups.push({ ...info, id: 'category:' + category, questionCategories: [category], questionIds })
  }
  if (bank.orderingQuestions.length) {
    groups.push({ id: 'ordering', label: '並べ替え', icon: 'order', color: 'orange', includeOrdering: true, allowedModes: ['order'] })
  }
  return groups
}

export const orderedGroups = (groups: StudyGroup[]) => [...groups].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
export const visibleGroups = (groups: StudyGroup[]) => orderedGroups(groups.filter(group => group.enabled !== false))
export const groupItems = (bank: Bank, group: StudyGroup) => allItems(bank).filter(item => groupMatches(group, item))
