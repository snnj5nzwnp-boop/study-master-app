import { StrictMode, useState, useMemo, useRef, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { BookOpen, House, GraduationCap, ChartNoAxesColumnIncreasing, Settings, Zap, Layers, ListChecks, PencilLine, ListOrdered, RotateCcw, Timer, ChevronRight, Star, ArrowLeft, Check, Target, CircleCheck, CalendarDays, Sun, Moon, Laptop, Download, Upload, Database } from 'lucide-react'
import { allItems, emptyLibrary, isOrdering, keyFor, needsCheck, numberKinds, parseBank, parseLibrary, withStatistics, formatLabels, groupFormats, parseGroups, type StudyGroup, type Library, type StoredBank } from './data'
import { defaults, eligible, emptyRecords, mastered, masteryRule, migrateRecordKeys, parseRecords, percent, prepare, summarize, weak, type Attempt, type Filters, type Format, type Mode, type Records, type Round } from './study'
import { Session, type Result } from './session'
import { defaultGroups, groupItems, sourceType, visibleGroups } from './groups'
import { GroupSettings, groupIcons } from './group-settings'
import { Manager } from './manager'
import './style.css'

const modes = {
  flash: { name: '一問一答', description: '答えをめくって、知識を定着', icon: Layers, color: 'blue' },
  choice: { name: '4択問題', description: '選択肢から正解を見つける', icon: ListChecks, color: 'violet' },
  text: { name: '記述問題', description: '答えを入力して、理解度を確認', icon: PencilLine, color: 'green' },
  numbers: { name: '数字特訓', description: '日数・割合・年号などを重点復習', icon: Zap, color: 'orange' },
  order: { name: '並べ替え', description: '出来事や手順を正しい順番に', icon: ListOrdered, color: 'orange' },
  review: { name: '苦手問題', description: '間違えた問題を中心に復習', icon: RotateCcw, color: 'rose' },
  exam: { name: '模擬試験', description: '本番形式で今の実力を確認', icon: Timer, color: 'blue' },
} as const
const nav = [
  { id: 'home', label: 'ホーム', icon: House },
  { id: 'study', label: '学習', icon: GraduationCap },
  { id: 'stats', label: '成績', icon: ChartNoAxesColumnIncreasing },
  { id: 'settings', label: '設定', icon: Settings },
] as const
type Page = typeof nav[number]['id']
type Theme = 'light' | 'dark' | 'system'
const prefix = 'study-master-app:v1:' + new URL('./', document.baseURI).pathname + ':'
function read<T>(key: string, fallback: T, parse: (data: unknown) => T) {
  try { const data = localStorage.getItem(prefix + key); return data ? parse(JSON.parse(data)) : fallback }
  catch { return fallback }
}
function readGroupSettings(value: unknown) {
  const settings: Record<string, StudyGroup[]> = {}
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const [id, groups] of Object.entries(value)) {
      if (!/^[a-f0-9]{32}$/.test(id)) continue
      try { settings[id] = parseGroups(groups) } catch { /* Use the bank defaults for invalid overrides. */ }
    }
  }
  return settings
}
const comprehensive: StudyGroup = { id: '', label: '総合学習', description: '問題集全体から出題', includeOrdering: true }

function download(name: string, value: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
function Bar({ value, label }: { value: number; label: string }) {
  return <div className="bar" role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}><span style={{ width: value + '%' }}/></div>
}
const dateLabel = (at: string) => new Date(at).toLocaleString('ja-JP', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
const dayKey = (at: string) => new Date(at).toLocaleDateString('ja-JP')

function App() {
  const [library, setLibrary] = useState(() => read('library', emptyLibrary, parseLibrary))
  const libraryRef = useRef(library)
  const bank = library.banks.find(item => item.bankId === library.selectedId)
  const bankId = bank?.bankId ?? ''
  const [groupSettings, setGroupSettings] = useState(() => read('studyGroups', {}, readGroupSettings))
  const groups = useMemo(() => bank ? groupSettings[bankId] ?? defaultGroups(bank) : [], [bank, bankId, groupSettings])
  const shownGroups = useMemo(() => visibleGroups(groups), [groups])
  const [records, setRecords] = useState(() => read('records', emptyRecords, parseRecords))
  const recordsRef = useRef(records)
  const updateRecords = (next: Records) => { recordsRef.current = next; setRecords(next) }
  const [theme, setTheme] = useState<Theme>(() => read('theme', 'system', data => data === 'light' || data === 'dark' ? data : 'system'))
  const [exclude, setExclude] = useState(() => read('exclude', false, data => data === true))
  const [page, setPage] = useState<Page>('home')
  const [mode, setMode] = useState<Mode | null>(null)
  const [filters, setFilters] = useState<Filters>(defaults)
  const [session, setSession] = useState<{ rounds: Round[]; exam: boolean; id: number }>()
  const [result, setResult] = useState<Result>()
  const [manage, setManage] = useState(false)
  const [message, setMessage] = useState('')
  const entries = useMemo(() => summarize(records), [records])
  const items = useMemo(() => bank ? allItems(bank) : [], [bank])
  const itemByKey = useMemo(() => new Map(items.map(q => [keyFor(bankId, q.id), q])), [bankId, items])
  const history = useMemo(() => records.attempts.filter(a => itemByKey.has(a.key)), [records, itemByKey])
  const mastery = (pool: typeof items) => percent(pool.filter(q => mastered(entries.get(keyFor(bankId, q.id)))).length, pool.length)
  const overall = mastery(items)
  const weakCount = items.filter(q => weak(entries.get(keyFor(bankId, q.id)))).length
  const today = new Set(history.filter(a => dayKey(a.at) === dayKey(new Date().toISOString())).map(a => a.key)).size
  const studied = new Set(history.map(a => a.key)).size
  const correct = history.filter(a => a.correct === true).length
  const accuracy = percent(correct, history.filter(a => a.correct !== null).length)
  document.documentElement.dataset.theme = theme

  function persist<T>(key: string, value: T, apply: (value: T) => void) {
    try { localStorage.setItem(prefix + key, JSON.stringify(value)); apply(value); return true }
    catch { setMessage('端末に保存できませんでした。ブラウザの空き容量や設定を確認してください。'); return false }
  }
  function saveLibrary(next: Library) {
    return persist('library', next, saved => { libraryRef.current = saved; setLibrary(saved) })
  }
  function selectBank(id: string) {
    const current = libraryRef.current
    if (saveLibrary({ ...current, selectedId: id })) {
      if (mode === 'group') go('study')
      setFilters(previous => ({ ...previous, units: [] }))
    }
  }
  function saveBank(next: StoredBank) {
    const current = libraryRef.current
    const banks = current.banks.map(item => item.bankId === next.bankId ? next : item)
    return saveLibrary({ ...current, banks })
  }
  async function importBank(file: File) {
    try {
      const input = parseBank(JSON.parse(await file.text()))
      const current = libraryRef.current
      const replacing = input.bankId && current.banks.some(item => item.bankId === input.bankId)
      if (replacing && !window.confirm('同じIDの問題集を読み込んだ内容で置き換えますか？')) return
      const bankId = input.bankId ?? Array.from(crypto.getRandomValues(new Uint8Array(16)),
        byte => byte.toString(16).padStart(2, '0')).join('')
      const next = withStatistics({ ...input, bankId })
      const banks = replacing ? current.banks.map(item => item.bankId === bankId ? next : item) : [...current.banks, next]
      if (saveLibrary({ banks, selectedId: bankId })) {
        go('home')
        setFilters(defaults)
        setMessage(allItems(next).length + '問を読み込みました。')
      }
    } catch (error) {
      setMessage(error instanceof SyntaxError ? 'JSONの書式を確認してください。' : (error as Error).message)
    }
  }
  function removeBank(id: string) {
    if (!window.confirm('この問題集を端末から削除しますか？学習記録は保持されます。')) return
    const banks = libraryRef.current.banks.filter(item => item.bankId !== id)
    if (saveLibrary({ banks, selectedId: banks[0]?.bankId ?? null })) {
      setFilters(defaults)
      setMessage('問題集を削除しました。')
    }
  }
  function go(next: Page) {
    setPage(next); setMode(null); setResult(undefined); setSession(undefined); setManage(false); setMessage('')
    window.scrollTo(0, 0)
  }
  function selectMode(next: Mode) {
    go('study')
    setMode(next)
    setFilters({ ...defaults, count: next === 'order' ? 0 : 10, exclude })
  }
  function selectGroup(group: StudyGroup) {
    go('study')
    setMode('group')
    setFilters({ ...defaults, group, formats: group.allowedModes ?? groupFormats, exclude })
  }
  function saveGroups(next?: StudyGroup[]) {
    const settings = { ...groupSettings }
    if (next) settings[bankId] = next
    else delete settings[bankId]
    return persist('studyGroups', settings, setGroupSettings)
  }
  function start(rounds: Round[], exam: boolean) {
    setResult(undefined); setSession({ rounds, exam, id: Date.now() }); window.scrollTo(0, 0)
  }
  function append(attempts: Attempt[]) {
    const current = recordsRef.current
    const updates = new Map(attempts.flatMap(a => a.id ? [[a.id,a] as const] : []))
    const next = current.attempts.map(a => {
      const replacement = a.id ? updates.get(a.id) : undefined
      if (!replacement) return a
      updates.delete(a.id!)
      return { ...replacement, at: a.at }
    })
    next.push(...attempts.filter(a => !a.id || updates.has(a.id)))
    return persist('records', { ...current, attempts: next }, updateRecords)
  }
  function toggleFavorite(key: string) {
    const current = recordsRef.current
    const favorites = current.favorites.includes(key) ? current.favorites.filter(k => k !== key) : [...current.favorites, key]
    persist('records', { ...current, favorites }, updateRecords)
  }
  const patch = (value: Partial<Filters>) => setFilters(current => ({ ...current, ...value }))
  const totalEligible = mode && bank ? eligible(bank, mode, filters, entries).length : 0
  const modeCount = (m: Mode) => bank ? eligible(bank, m, { ...defaults, exclude }, entries).length : 0
  const unitList = <div className="unit-list">{bank?.units.map(unit => {
    const pool = items.filter(q => q.unitId === unit.id)
    const value = mastery(pool)
    return <div className="unit-row" key={unit.id}><span className="unit-id">{unit.id}</span><div><strong>{unit.title}</strong><Bar value={value} label={unit.title}/></div><span className="unit-value">{value}%</span></div>
  })}</div>
  const statCards = <div className="stat-grid">
    {([[CalendarDays, '本日の学習', today, '問', 'blue'], [CircleCheck, '累計の学習', studied, '問', 'green'],
      [Target, '正答率', accuracy, '%', 'violet'], [RotateCcw, '苦手問題', weakCount, '問', 'rose']] as const).map(([Icon, label, value, suffix, color]) =>
      <div className="stat card" key={label}><span className={'icon-box ' + color}><Icon size={19}/></span><div><div className="muted stat-label">{label}</div><strong>{value}<small>{suffix}</small></strong></div></div>)}
  </div>
  const modeGrid = (list: (keyof typeof modes)[]) => <div className="mode-grid">{list.map(m => {
    const info = modes[m]
    return <button className="mode card" key={m} onClick={() => selectMode(m)}>
      <span className={'icon-box ' + info.color}><info.icon size={23}/></span>
      <span className="mode-info"><strong>{info.name}</strong><small>{info.description}</small></span>
      <span className="mode-end"><small>{modeCount(m)}問</small><ChevronRight size={17}/></span>
    </button>
  })}</div>
  const groupGrid = (list: StudyGroup[]) => <div className="mode-grid">{bank && list.map(group => {
    const pool = groupItems(bank, group)
    const Icon = groupIcons[group.icon ?? 'book']
    return <button className="mode group-card card" key={group.id} onClick={() => selectGroup(group)}>
      <span className={'icon-box ' + (group.color ?? 'blue')}><Icon size={23}/></span>
      <span className="mode-info"><strong>{group.label}</strong>{group.description && <small>{group.description}</small>}
        <small>{pool.length}問 · 習得率 {mastery(pool)}%</small></span>
      <span className="mode-end"><ChevronRight size={17}/></span>
    </button>
  })}</div>
  const bankSelect = bank && <label className="select-label"><span>問題集</span><select value={bankId} onChange={e => selectBank(e.target.value)}>
    {library.banks.map(item => <option key={item.bankId} value={item.bankId}>{item.subject} · {item.title}</option>)}
  </select></label>
  const importButton = <label className="primary upload"><Upload size={18}/>問題JSONを読み込む
    <input type="file" accept=".json,application/json" onChange={e => {
      const file = e.target.files?.[0]
      e.target.value = ''
      if (file) void importBank(file)
    }}/>
  </label>
  let content: ReactNode

  if (session && bank) {
    content = <Session key={session.id} {...session} bankId={bankId} entries={entries} toggleFavorite={toggleFavorite} append={append}
      onClose={() => { setSession(undefined); window.scrollTo(0, 0) }} onDone={next => { setResult(next); setSession(undefined); window.scrollTo(0, 0) }}/>
  } else if (result && bank) {
    const wrong = result.answers.filter(a => a.correct === false)
    const judged = result.answers.filter(a => a.correct !== null)
    const hits = judged.length - wrong.length
    const seconds = Math.floor(result.duration / 1000)
    const recap = (answers: Result['answers']) => {
      const marked = answers.filter(a => a.correct !== null)
      return marked.length ? marked.filter(a => a.correct).length + ' / ' + marked.length + '問正解' : answers.length + '問 学習'
    }
    content = <div className="stack narrow"><button className="back" onClick={() => go('study')}><ArrowLeft size={18}/>学習モードへ</button>
      <section className="card panel"><h1>{result.exam ? '模擬試験の結果' : '学習結果'}</h1>
        <div className="result-numbers"><div><span>{result.exam ? '得点' : '学習した問題'}</span><strong>{result.exam ? hits + ' / ' + result.answers.length : result.answers.length + '問'}</strong></div>
          <div><span>正答率</span><strong>{judged.length ? percent(hits, judged.length) + '%' : '—'}</strong></div><div><span>所要時間</span><strong>{Math.floor(seconds / 60)}分{seconds % 60}秒</strong></div></div>
        {!!wrong.length && <button className="primary" onClick={() => start(wrong.map(a => a.round), result.exam)}>間違えた {wrong.length} 問に再挑戦</button>}
      </section>
      <section className="card panel"><h2>単元別成績</h2>{bank.units.map(u => {
        const answers = result.answers.filter(a => a.round.item.unitId === u.id)
        return answers.length ? <div className="line" key={u.id}><span>{u.title}</span><strong>{recap(answers)}</strong></div> : null
      })}</section>
      {!!shownGroups.length && <section className="card panel"><h2>分野別成績</h2>{shownGroups.map(group => {
        const ids = new Set(groupItems(bank, group).map(q => q.id))
        const answers = result.answers.filter(a => ids.has(a.round.item.id))
        return answers.length ? <div className="line" key={group.id}><span>{group.label}</span><strong>{recap(answers)}</strong></div> : null
      })}</section>}
      <section className="card panel"><h2>解答と解説</h2>{result.answers.map(a => <details key={a.round.item.id}><summary>{a.correct === null ? '自己評価' : a.correct ? '正解' : '不正解'} · {a.round.item.question}</summary><p>あなたの解答　{a.response || '—'}</p><p>正答　{isOrdering(a.round.item) ? a.round.item.correctOrder.join(' → ') : a.round.item.answer}</p><p>{a.round.item.explanation}</p>{needsCheck(a.round.item) && <span className="warning">要確認</span>}</details>)}</section>
    </div>
  } else if (!bank && (page !== 'settings' || manage)) {
    content = <div className="stack home">
      <div className="page-heading"><div><p className="eyebrow">定期考査対策</p><h1>学習ダッシュボード</h1></div></div>
      <section className="hero"><div className="hero-main empty-library">
        <div className="hero-kicker"><BookOpen size={16}/>Study Master</div>
        <h2>問題集を読み込んで学習を始めよう</h2>
        <p>端末のファイルから問題集のJSONを選んでください。</p>
        {importButton}
      </div></section>
    </div>
  } else if (bank && page === 'home') {
    content = <div className="stack home">
      <div className="page-heading"><div><p className="eyebrow">定期考査対策</p><h1>学習ダッシュボード</h1><p className="muted">今日も、少しずつ知識を積み重ねよう。</p></div>{bankSelect}</div>
      <section className="hero">
        <div className="hero-main"><div className="hero-kicker"><BookOpen size={16}/> {bank.subject}の学習進捗</div><div className="hero-score">{overall}<span>%</span></div>
          <div className="hero-label">全体の習得率 <span>{items.filter(q => mastered(entries.get(keyFor(bankId, q.id)))).length} / {items.length} 問習得</span></div><Bar value={overall} label="全体の習得率"/>
          <button className="hero-button" onClick={() => selectMode('flash')}>一問一答をはじめる <ChevronRight size={17}/></button>
        </div>
        <div className="hero-art" aria-hidden="true"><div className="orbit one"/><div className="orbit two"/><div className="art-book"><BookOpen size={96} strokeWidth={1.2}/></div><div className="art-star"><Star size={23} fill="currentColor"/></div><div className="art-check"><Check size={25}/></div><span className="spark">✦</span><span className="spark second">✦</span></div>
      </section>
      {statCards}
      <button className="number-feature" onClick={() => selectMode('numbers')}><span className="feature-icon"><Zap size={28} fill="currentColor"/></span><span><strong>数字特訓</strong><small>日数・人数・割合・年号・条文番号をまとめて対策</small></span><span className="feature-end">{modeCount('numbers')}問 <ChevronRight size={19}/></span></button>
      <section className="stack section"><h2>学習モード</h2>{modeGrid(['flash','choice','text','order','review','exam'])}</section>
      <section className="card panel"><h2>単元別の習得率</h2>{unitList}<p className="muted rule">{masteryRule}</p></section>
    </div>
  } else if (bank && page === 'study' && !mode) {
    content = <div className="stack"><div className="page-heading"><div><p className="eyebrow">定期考査対策</p><h1>学習モード</h1><p className="muted">取り組みたい学習方法を選びましょう。</p></div>{bankSelect}</div>{groupGrid([comprehensive, ...shownGroups])}
      <h2>学習モードから選ぶ</h2>{modeGrid(['numbers','flash','choice','text','order','review','exam'])}</div>
  } else if (bank && mode) {
    const activeGroup = mode === 'group' ? filters.group : undefined
    const info = activeGroup ? { name: activeGroup.label, description: activeGroup.description, icon: groupIcons[activeGroup.icon ?? 'book'], color: activeGroup.color ?? 'blue' }
      : modes[mode === 'group' ? 'flash' : mode]
    const types = activeGroup ? [...new Set(groupItems(bank, activeGroup).map(sourceType).filter(Boolean))] : []
    const toggle = <T,>(values: T[], value: T) => values.includes(value) ? values.filter(v => v !== value) : [...values, value]
    content = <div className="stack narrow"><button className="back" onClick={() => go('study')}><ArrowLeft size={18}/>学習モード</button>
      <div className="page-heading"><div><span className={'icon-box ' + info.color}><info.icon size={24}/></span><h1>{info.name}</h1><p className="muted">{info.description}</p></div>{bankSelect}</div>
      <form className="card panel stack" onSubmit={e => { e.preventDefault(); if (totalEligible) start(prepare(bank, mode, filters, entries), mode === 'exam') }}>
        <fieldset><legend>単元</legend><div className="chips"><button type="button" aria-pressed={!filters.units.length} onClick={() => patch({ units: [] })}>すべて</button>
          {bank.units.map(u => <button type="button" key={u.id} aria-pressed={filters.units.includes(u.id)} onClick={() => patch({ units: toggle(filters.units, u.id) })}>{u.id} {u.title}</button>)}</div></fieldset>
        {mode === 'numbers' && <label>数字の種類<select value={filters.kind} onChange={e => patch({ kind: e.target.value })}><option value="">すべて</option>{numberKinds.map(k => <option key={k}>{k}</option>)}</select></label>}
        {mode === 'review' && <label>復習する問題<select value={filters.review} onChange={e => patch({ review: e.target.value as Filters['review'] })}>
          <option value="weak">苦手問題</option><option value="incorrect">過去に不正解</option><option value="rating">自己評価が低い</option><option value="new">未学習</option><option value="favorite">お気に入り</option></select></label>}
        {!!types.length && <label>問題の種類<select value={filters.type ?? ''} onChange={e => patch({ type: e.target.value })}>
          <option value="">すべて</option>{types.map(type => <option key={type}>{type}</option>)}
        </select></label>}
        {activeGroup && <fieldset><legend>解答形式</legend><div className="choices-inline">
          {(activeGroup.allowedModes ?? groupFormats).map(format => <label key={format}><input type="checkbox" checked={filters.formats.includes(format)}
            onChange={() => patch({ formats: toggle(filters.formats, format) })}/>{formatLabels[format]}</label>)}
        </div></fieldset>}
        {mode === 'exam' && <fieldset><legend>問題形式</legend><div className="choices-inline">{([['choice','4択'],['text','記述'],['order','並べ替え']] as [Format,string][]).map(([f,label]) =>
          <label key={f}><input type="checkbox" checked={filters.formats.includes(f)} onChange={() => patch({ formats: toggle(filters.formats,f) })}/>{label}</label>)}</div></fieldset>}
        <div className="form-grid"><label>問題数<select value={filters.count} onChange={e => patch({ count: Number(e.target.value) })}>
          {mode !== 'exam' && <><option value="3">3問</option><option value="5">5問</option></>}
          {[10,20,30,50,0].map(n => <option key={n} value={n}>{n ? n + '問' : '全問'}</option>)}</select></label>
          <label>出題順<select value={filters.sort} onChange={e => patch({ sort: e.target.value as Filters['sort'] })}><option value="random">ランダム</option><option value="worksheet">プリント番号順</option><option value="priority">重要問題優先</option></select></label></div>
        <fieldset><legend>絞り込み</legend><div className="checks">
          {([['numeric','数字問題のみ'],['unlearned','未学習問題のみ'],['weakOnly','苦手問題のみ'],['favoriteOnly','お気に入りのみ'],['exclude','要確認問題を除外']] as const).filter(([k]) => !(k === 'numeric' && ['numbers','order'].includes(mode))).map(([k,l]) =>
          <label key={k}><input type="checkbox" checked={!!filters[k]} onChange={e => patch({ [k]: e.target.checked })}/>{l}</label>)}</div></fieldset>
        <div className="start"><p className="muted" aria-live="polite">{totalEligible ? '出題対象 ' + totalEligible + '問' : '条件に一致する問題がありません。'}</p>
          <button className="primary" disabled={!totalEligible}>{totalEligible ? Math.min(filters.count || totalEligible,totalEligible) + '問の学習をはじめる' : '学習をはじめる'}</button></div>
      </form>
    </div>
  } else if (bank && page === 'stats') {
    content = <div className="stack"><div className="page-heading"><div><p className="eyebrow">学習記録</p><h1>成績</h1></div>{bankSelect}</div>{statCards}
      <section className="card panel"><h2>全体の習得率 <span className="accent">{overall}%</span></h2><Bar value={overall} label="全体の習得率"/><p className="muted rule">{masteryRule}</p></section>
      <section className="card panel"><h2>単元別の習得率</h2>{unitList}</section>
      {!!shownGroups.length && <section className="card panel"><h2>分野別成績</h2><div className="unit-list">{shownGroups.map(group => {
        const pool = groupItems(bank, group)
        const summary = pool.map(q => entries.get(keyFor(bankId, q.id)))
        const attempts = summary.reduce((total, entry) => total + (entry?.attempts ?? 0), 0)
        const correct = summary.reduce((total, entry) => total + (entry?.correct ?? 0), 0)
        const judged = correct + summary.reduce((total, entry) => total + (entry?.incorrect ?? 0), 0)
        const value = mastery(pool)
        return <div className="line" key={group.id}><div><strong>{group.label}</strong><p className="muted">{pool.length}問 · 解答 {attempts}回 · 正答率 {judged ? percent(correct, judged) + '%' : '—'}</p><Bar value={value} label={group.label}/></div><strong>{value}%</strong></div>
      })}</div></section>}
      <section className="card panel"><h2>学習履歴</h2><p className="muted">累計 {studied} 問を学習 · 解答 {history.length} 回</p>
        {history.length ? [...history].reverse().map((a,i) => <div className="line history" key={i}><span>{itemByKey.get(a.key)?.question}<small>{dateLabel(a.at)}</small></span>
          <strong className={a.correct === false ? 'error-text' : 'accent'}>{a.correct === true ? '正解' : a.correct === false ? '不正解' : a.rating === 'known' ? '覚えた' : a.rating === 'uncertain' ? '曖昧' : '覚えていない'}</strong></div>) : <p className="muted">学習を始めると、ここに履歴が表示されます。</p>}</section>
    </div>
  } else if (bank && manage) {
    content = <Manager key={bankId} bank={bank} bankSelect={bankSelect} importButton={importButton} saveBank={saveBank} exportBank={() => download('study-master-bank-' + bank.title + '.json', { ...bank, schemaVersion: 2, studyGroups: groups })} removeBank={() => removeBank(bankId)} onBack={() => { setManage(false); setMessage('') }}/>
  } else {
    content = <div className="stack narrow"><div><p className="eyebrow">アプリ設定</p><h1>設定</h1></div>
      <section className="card panel stack"><h2>表示と出題</h2>{bankSelect}
        <div className="chips" aria-label="表示テーマ">{([[Sun,'light','ライト'],[Moon,'dark','ダーク'],[Laptop,'system','端末設定']] as const).map(([Icon,t,label]) =>
          <button key={t} aria-pressed={theme === t} onClick={() => persist('theme',t,setTheme)}><Icon size={17}/>{label}</button>)}</div>
        <label className="check-label"><input type="checkbox" checked={exclude} onChange={e => persist('exclude',e.target.checked,setExclude)}/>初期設定で要確認問題を除外する</label>
      </section>
      {bank && <GroupSettings key={bankId} bank={bank} groups={groups} customized={!!groupSettings[bankId]}
        save={saveGroups} restore={() => saveGroups()}/>}
      <section className="card panel stack"><h2>学習記録</h2><p className="muted">記録はこの端末に保存されます。インポートすると現在の記録が置き換わります。</p>
        <div className="actions"><button className="secondary" onClick={() => download('study-master-records.json',records)}><Download size={18}/>エクスポート</button>
          <label className="secondary upload"><Upload size={18}/>インポート<input type="file" accept=".json,application/json" onChange={async e => {
            const file = e.target.files?.[0]; e.target.value = ''; if (!file) return
            try {
              const next = migrateRecordKeys(parseRecords(JSON.parse(await file.text())), libraryRef.current.banks)
              if (window.confirm('現在の学習記録を置き換えますか？') && persist('records',next,updateRecords)) setMessage('学習記録を読み込みました。')
            } catch (error) { setMessage(error instanceof SyntaxError ? 'JSONを読み込めませんでした。' : (error as Error).message) }
          }}/></label></div>
      </section>
      <section className="card panel stack"><h2>データ管理</h2>{bank ? <button className="secondary" onClick={() => { setManage(true); setMessage(''); window.scrollTo(0,0) }}><Database size={18}/>問題を管理</button> : importButton}</section>
    </div>
  }
  return <div className={session ? 'shell in-session' : 'shell'}>
    {!session && <aside className="sidebar"><button className="brand" onClick={() => go('home')}><span className="logo"><BookOpen size={23}/></span><span><strong>Study Master</strong><small>定期考査対策</small></span></button>
      <nav aria-label="メインナビゲーション">{nav.map(({ id,label,icon: Icon }) => <button key={id} onClick={() => go(id)} aria-current={page === id ? 'page' : undefined}><Icon size={20}/><span>{label}</span></button>)}</nav>
      {bank && <div className="sidebar-subject"><span className="sidebar-subject-icon"><GraduationCap size={19}/></span><div><strong>{bank.subject}</strong><small>{bank.units.length}単元 · {items.length}問</small></div></div>}
    </aside>}
    {!session && <header className="mobile-header"><button className="brand" onClick={() => go('home')}><span className="logo"><BookOpen size={20}/></span><strong>Study Master</strong></button></header>}
    <main>{message && <p className="notice" role="status">{message}</p>}{content}</main>
  </div>
}

createRoot(document.getElementById('root')!).render(<StrictMode><App/></StrictMode>)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const worker = new URL('./sw.js', document.baseURI)
    navigator.serviceWorker.register(worker).catch(error => console.warn('オフライン用の登録に失敗しました。', error))
  })
}
