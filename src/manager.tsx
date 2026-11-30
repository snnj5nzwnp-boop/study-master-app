import { useState, type ReactNode } from 'react'
import { ArrowLeft, Download, PencilLine, Plus, Trash2 } from 'lucide-react'
import { allItems, isOrdering, needsCheck, normalize, parseBank, withStatistics, type StoredBank, type Item } from './data'

const newQuestion = (bank: StoredBank, order: boolean): Item => order
  ? { id: '', unitId: bank.units[0].id, question: '', explanation: '', items: [{label:''},{label:''}], correctOrder: ['',''] }
  : { id: '', subject: bank.subject, unitId: bank.units[0].id, question: '', explanation: '', source: {}, category: 'term', priority: 'normal', answer: '', acceptedAnswers: [], modes: ['flashcard','text_input'] }

export function Manager({ bank, saveBank, removeBank, exportBank, bankSelect, importButton, onBack }: {
  bank: StoredBank; saveBank: (bank: StoredBank) => boolean; removeBank: () => void
  exportBank: () => void; bankSelect: ReactNode; importButton: ReactNode; onBack: () => void
}) {
  const [search, setSearch] = useState('')
  const [unit, setUnit] = useState('')
  const [type, setType] = useState('')
  const [edit, setEdit] = useState<{ id?: string; subject: string; value: string }>()
  const [message, setMessage] = useState('')
  const items = allItems(bank).filter(q => {
    const text = [q.id,q.question,isOrdering(q) ? q.correctOrder.join(' ') : q.answer].join(' ')
    return normalize(text).includes(normalize(search)) && (!bank.units.some(u => u.id === unit) || unit === q.unitId) &&
      (type === '' || (type === 'check' ? needsCheck(q) : type === (isOrdering(q) ? 'order' : q.category)))
  })
  const activeEdit = edit?.subject === bank.subject ? edit : undefined
  function begin(item: Item, id?: string) {
    setEdit({ id, subject: bank.subject, value: JSON.stringify(item,null,2) }); setMessage('')
    window.scrollTo(0,0)
  }
  function remove(id: string) {
    if (window.confirm('この問題を端末の問題集から削除しますか？') &&
      saveBank(withStatistics({ ...bank, questions: bank.questions.filter(q => q.id !== id),
        orderingQuestions: bank.orderingQuestions.filter(q => q.id !== id) }))) setMessage('問題を削除しました。')
  }
  function save() {
    if (!activeEdit) return
    try {
      const item: Item = JSON.parse(activeEdit.value)
      if (!item || typeof item !== 'object' || Array.isArray(item)) throw Error('問題はJSONオブジェクトで入力してください。')
      if (activeEdit.id && item.id !== activeEdit.id) throw Error('編集時は、記録との対応を保つため問題IDを変更できません。')
      const next = { ...bank, questions: [...bank.questions], orderingQuestions: [...bank.orderingQuestions] }
      const replace = <T extends Item>(list: T[], value: T) => {
        const index = list.findIndex(q => q.id === activeEdit.id)
        if (index >= 0) list[index] = value
        else if (activeEdit.id) throw Error('編集時に通常問題と並べ替え問題を切り替えることはできません。')
        else list.push(value)
      }
      if (isOrdering(item)) replace(next.orderingQuestions,item)
      else replace(next.questions,item)
      parseBank(next)
      if (saveBank(withStatistics(next))) { setEdit(undefined); setMessage('問題を保存しました。') }
    } catch (error) { setMessage(error instanceof SyntaxError ? 'JSONの書式を確認してください。' : (error as Error).message) }
  }
  return <div className="stack">
    <button className="back" onClick={onBack}><ArrowLeft size={18}/>設定</button>
    <div className="page-heading"><div><h1>問題管理</h1><p className="muted">問題集の変更はこの端末に保存されます。</p></div>{!activeEdit && bankSelect}</div>
    {message && <p className="notice" role="status">{message}</p>}
    {activeEdit ? <section className="card panel stack"><h2>{activeEdit.id ? '問題を編集' : '問題を追加'}</h2>
      <label>問題のJSON<textarea rows={18} spellCheck={false} value={activeEdit.value} onChange={e => setEdit({ ...activeEdit, value: e.target.value })}/></label>
      <div className="actions"><button className="primary" onClick={save}>保存する</button><button className="secondary" onClick={() => { setEdit(undefined); setMessage('') }}>キャンセル</button></div>
    </section> : <>
      <section className="card panel stack">
        <div className="actions"><button className="primary" onClick={() => begin(newQuestion(bank,false))}><Plus size={18}/>通常問題</button><button className="secondary" onClick={() => begin(newQuestion(bank,true))}><Plus size={18}/>並べ替え問題</button>
          <button className="secondary" onClick={exportBank}><Download size={18}/>エクスポート</button>
          {importButton}
          <button className="secondary" onClick={removeBank}><Trash2 size={18}/>問題集を削除</button>
        </div>
        <label>問題を検索<input type="search" placeholder="問題文・解答・ID" value={search} onChange={e => setSearch(e.target.value)}/></label>
        <div className="form-grid"><label>単元<select value={bank.units.some(u => u.id === unit) ? unit : ''} onChange={e => setUnit(e.target.value)}><option value="">すべて</option>
          {bank.units.map(u => <option value={u.id} key={u.id}>{u.title}</option>)}</select></label>
          <label>種類<select value={type} onChange={e => setType(e.target.value)}><option value="">すべて</option>
            {[['term','用語'],['number','数字'],['year','年号'],['article','条文'],['order','並べ替え'],['check','要確認'], ...[...new Set(bank.questions.map(q => q.category))].filter(category => !['term','number','year','article','order','check'].includes(category)).map(category => [category, category])].map(([value,label]) => <option value={value} key={value}>{label}</option>)}</select></label></div>
      </section>
      <section className="card panel"><h2>問題一覧 <span className="muted">{items.length}問</span></h2>
        {items.map(q => <div className="line management-row" key={q.id}><div><small>{q.id}</small> {needsCheck(q) && <span className="warning">要確認</span>}<p>{q.question}</p></div>
          <div className="actions"><button className="icon-button" aria-label={q.id + 'を編集'} onClick={() => begin(q,q.id)}><PencilLine size={17}/></button>
            <button className="icon-button" aria-label={q.id + 'を削除'} onClick={() => remove(q.id)}><Trash2 size={17}/></button></div></div>)}
        {!items.length && <p className="muted">該当する問題がありません。</p>}
      </section>
    </>}
  </div>
}
