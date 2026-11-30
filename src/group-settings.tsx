import { useState, type FormEvent } from 'react'
import { BookOpen, Layers, PencilLine, ListChecks, Zap, ListOrdered } from 'lucide-react'
import { allItems, colors, formatLabels, groupFormats, iconNames, parseGroups, type StudyGroup, type StoredBank } from './data'
import { orderedGroups, sourceType } from './groups'

export const groupIcons = { book: BookOpen, layers: Layers, pencil: PencilLine, list: ListChecks, zap: Zap, order: ListOrdered }
const iconLabels = { book: '本', layers: 'カード', pencil: '鉛筆', list: 'リスト', zap: '稲妻', order: '並べ替え' }
const colorLabels = { blue: '青', violet: '紫', green: '緑', orange: '橙', rose: 'ローズ' }

export function GroupSettings({ bank, groups, save, restore, customized }: {
  bank: StoredBank; groups: StudyGroup[]; save: (groups: StudyGroup[]) => boolean
  restore: () => boolean; customized: boolean
}) {
  const [draft, setDraft] = useState<StudyGroup>()
  const [editingId, setEditingId] = useState<string>()
  const [message, setMessage] = useState('')
  const ordered = orderedGroups(groups)
  const update = (patch: Partial<StudyGroup>) => setDraft(current => current && ({ ...current, ...patch }))
  function submit(event: FormEvent) {
    event.preventDefault()
    if (!draft) return
    try {
      const next = editingId === undefined ? [...groups, draft] : groups.map(group => group.id === editingId ? draft : group)
      if (save(parseGroups(next))) { setDraft(undefined); setMessage('学習分野を保存しました。') }
    } catch (error) {
      setMessage((error as Error).message)
    }
  }
  function selectList(key: 'questionTypes' | 'questionCategories' | 'questionIds', label: string, values: string[], labels = new Map<string, string>()) {
    const options = [...new Set([...values, ...(draft?.[key] ?? [])])]
    return <label>{label}<select multiple size={Math.min(6, Math.max(2, options.length))} value={draft?.[key] ?? []}
      onChange={event => update({ [key]: Array.from(event.target.selectedOptions, option => option.value) })}>
      {options.map(value => <option key={value} value={value}>{labels.get(value) ?? value}</option>)}
    </select></label>
  }
  return <section className="card panel stack">
    <h2>学習分野のカスタマイズ</h2>
    {message && <p role="status">{message}</p>}
    {draft ? <form className="stack" onSubmit={submit}>
      <div className="form-grid">
        <label>表示名<input required value={draft.label} onChange={e => update({ label: e.target.value })}/></label>
        <label>表示順<input type="number" required value={draft.order ?? 0} onChange={e => update({ order: e.target.valueAsNumber })}/></label>
      </div>
      <label>説明<textarea value={draft.description ?? ''} onChange={e => update({ description: e.target.value })}/></label>
      <div className="form-grid">
        <label>アイコン<select value={draft.icon ?? 'book'} onChange={e => update({ icon: iconNames.find(icon => icon === e.target.value) })}>
          {iconNames.map(icon => <option value={icon} key={icon}>{iconLabels[icon]}</option>)}
        </select></label>
        <label>テーマカラー<select value={draft.color ?? 'blue'} onChange={e => update({ color: colors.find(color => color === e.target.value) })}>
          {colors.map(color => <option value={color} key={color}>{colorLabels[color]}</option>)}
        </select></label>
      </div>
      <fieldset className="stack"><legend>対象の問題</legend>
        <p className="muted">複数選択できます。未選択の項目はすべてが対象です。</p>
        {selectList('questionTypes', '種類（source.type）', bank.questions.map(sourceType).filter(Boolean))}
        {selectList('questionCategories', 'カテゴリ', bank.questions.map(q => q.category))}
        {selectList('questionIds', '問題ID', allItems(bank).map(q => q.id), new Map(allItems(bank).map(q => [q.id, q.id + ' · ' + q.question])))}
        <label className="check-label"><input type="checkbox" checked={draft.includeOrdering === true} onChange={e => update({ includeOrdering: e.target.checked })}/>並べ替え問題を含む</label>
      </fieldset>
      <fieldset><legend>解答形式</legend><div className="choices-inline">
        {groupFormats.map(format => {
          const selected = draft.allowedModes ?? groupFormats
          return <label key={format}><input type="checkbox" checked={selected.includes(format)}
            onChange={e => update({ allowedModes: e.target.checked ? [...selected, format] : selected.filter(f => f !== format) })}/>{formatLabels[format]}</label>
        })}
      </div></fieldset>
      <label className="check-label"><input type="checkbox" checked={draft.enabled !== false} onChange={e => update({ enabled: e.target.checked })}/>学習画面に表示する</label>
      <div className="actions"><button className="primary">学習分野を保存</button>
        <button type="button" className="secondary" onClick={() => { setDraft(undefined); setMessage('') }}>キャンセル</button></div>
    </form> : <>
      {ordered.map(group => <div className="line" key={group.id}>
        <span>{group.label} · {group.order ?? 0}{group.enabled === false && ' · 非表示'}</span>
        <div className="actions"><button className="secondary" aria-label={group.label + 'を編集'} onClick={() => {
          setEditingId(group.id); setDraft(group); setMessage('')
        }}>編集</button>
          <button className="secondary" aria-label={group.label + 'を削除'} onClick={() => {
            if (window.confirm('この学習分野を削除しますか？') && save(groups.filter(g => g.id !== group.id))) setMessage('学習分野を削除しました。')
          }}>削除</button></div>
      </div>)}
      <div className="actions"><button className="primary" onClick={() => {
        setEditingId(undefined); setMessage('')
        const random = crypto.getRandomValues(new Uint32Array(4)).join('-')
        setDraft({ id: 'custom-' + random, label: '' })
      }}>学習分野を追加</button>
        <button className="secondary" disabled={!customized} onClick={() => {
          if (window.confirm('学習分野を問題集の初期設定に戻しますか？') && restore()) setMessage('学習分野を初期設定に戻しました。')
        }}>初期設定に戻す</button></div>
    </>}
  </section>
}
