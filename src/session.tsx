import { useState, type FormEvent } from 'react'
import { Star, X, RotateCcw, Check } from 'lucide-react'
import { answerMatches, correctOrder, isOrdering, keyFor, needsCheck } from './data'
import type { Attempt, Rating, RecordEntry, Round } from './study'

interface Answer { round: Round; response: string; correct: boolean | null; rating?: Rating; at: string }
export interface Result { answers: Answer[]; duration: number; exam: boolean }
interface Props {
  id: number; rounds: Round[]; exam: boolean; bankId: string; entries: Map<string,RecordEntry>
  toggleFavorite: (key: string) => void; append: (attempts: Attempt[]) => boolean
  onClose: () => void; onDone: (result: Result) => void
}
const ratings: [Rating,string][] = [['unknown','覚えていない'],['uncertain','曖昧'],['known','覚えた']]
const names = { flash: '一問一答', choice: '4択', text: '記述', order: '並べ替え' }

export function Session(props: Props) {
  const [answers, setAnswers] = useState<Answer[]>([])
  const [started] = useState(Date.now)
  const round = props.rounds[answers.length]

  const attemptId = String(props.id) + ':' + answers.length
  function saveGrade(correct: boolean) {
    return props.append([{ id: attemptId, key: keyFor(props.bankId,round.item.id), at: new Date().toISOString(), correct }])
  }

  function advance(answer: Omit<Answer,'round'|'at'>) {
    const current = { ...answer, round, at: new Date().toISOString() }
    const next = [...answers, current]
    const done = next.length === props.rounds.length
    const toAttempt = (a: Answer): Attempt => ({ key: keyFor(props.bankId,a.round.item.id), at: a.at, correct: a.correct, rating: a.rating })
    if (!props.exam && round.format === 'flash' && !props.append([toAttempt(current)])) return
    if (props.exam && done && !props.append(next.map(toAttempt))) return
    if (done) props.onDone({ answers: next, duration: Date.now() - started, exam: props.exam })
    else { setAnswers(next); window.scrollTo(0,0) }
  }

  return <div className="stack narrow">
    <div className="session-top"><button className="icon-button" aria-label="学習を終了" onClick={() => {
      const prompt = props.exam ? '試験を中断しますか？ここまでの試験の解答は保存されません。' : '学習を終了しますか？答え合わせや自己評価が済んだ問題は記録されています。'
      if (window.confirm(prompt)) props.onClose()
    }}><X size={22}/></button><strong>{props.exam ? '模擬試験' : names[round.format]}</strong><span>{answers.length + 1} / {props.rounds.length}</span></div>
    <progress className="session-progress" value={answers.length + 1} max={props.rounds.length} aria-label="出題進捗"/>
    <QuestionView key={round.item.id} round={round} exam={props.exam} last={answers.length + 1 === props.rounds.length}
      favorite={!!props.entries.get(keyFor(props.bankId, round.item.id))?.favorite}
      toggleFavorite={() => props.toggleFavorite(keyFor(props.bankId, round.item.id))} saveGrade={saveGrade} advance={advance}/>
  </div>
}
function QuestionView({ round, exam, last, favorite, toggleFavorite, saveGrade, advance }: {
  round: Round; exam: boolean; last: boolean; favorite: boolean; toggleFavorite: () => void
  saveGrade: (correct: boolean) => boolean
  advance: (answer: Omit<Answer,'round'|'at'>) => void
}) {
  const { item, format, options } = round
  const ordered = isOrdering(item)
  const [revealed, setRevealed] = useState(false)
  const [input, setInput] = useState('')
  const [sequence, setSequence] = useState<string[]>([])
  const [graded, setGraded] = useState<boolean | null>(null)
  const response = ordered ? sequence.join(' → ') : input
  const action = last ? exam ? '試験を終了する' : '結果を見る' : '次の問題'
  const ready = ordered ? sequence.length === options.length : !!input.trim()
  function grade(correct: boolean) { if (saveGrade(correct)) setGraded(correct) }
  function submit(e: FormEvent) {
    e.preventDefault()
    if (!ready || graded !== null) return
    const correct = ordered ? correctOrder(item, sequence) : format === 'choice' ? input === item.answer : answerMatches(item,input)
    if (exam) advance({ correct, response })
    else grade(correct)
  }

  return <section className="card panel stack question-card">
    <div className="question-meta"><div><span className="tag">{item.unitId}</span>{needsCheck(item) && <span className="warning">要確認</span>}</div>
      <button className={'icon-button favorite ' + (favorite ? 'is-favorite' : '')} aria-pressed={favorite} aria-label="お気に入り" onClick={toggleFavorite}><Star size={23} fill={favorite ? 'currentColor' : 'none'}/></button></div>
    <h1>{item.question}</h1>
    {format === 'flash' ? <>
      {!revealed && <button className="primary" onClick={() => setRevealed(true)}>答えを見る</button>}
      {revealed && <><AnswerPanel item={item}/><div className="ratings" aria-label="自己評価">{ratings.map(([rating,label]) =>
        <button className={rating === 'known' ? 'primary' : 'secondary'} key={rating} onClick={() => advance({ response: label, correct: null, rating })}>{label}</button>)}</div></>}
    </> : <form className="stack" onSubmit={submit}>
      {format === 'choice' && <div className="stack compact">{options.map((choice,i) => <button type="button" className="option" aria-pressed={input === choice}
        key={choice} disabled={graded !== null} onClick={() => {
          setInput(choice)
          if (!exam && !ordered) grade(choice === item.answer)
        }}><span>{String.fromCharCode(65+i)}</span>{choice}</button>)}</div>}
      {format === 'text' && <label>解答<input type="text" value={input} onChange={e => setInput(e.target.value)} disabled={graded !== null} placeholder="答えを入力" autoComplete="off"/></label>}
      {format === 'order' && <div className="stack compact">
        <p className="muted">選択肢を正しい順にタップしてください。選んだ項目をタップすると取り消せます。</p>
        <div className="sequence" aria-label="解答順">{sequence.length ? sequence.map((choice,i) =>
          <button type="button" key={choice} className="option" disabled={graded !== null} onClick={() => setSequence(sequence.filter(s => s !== choice))}><span>{i+1}</span>{choice}</button>) : <span className="muted">選んだ項目がここに入ります</span>}</div>
        {options.filter(choice => !sequence.includes(choice)).map(choice => <button key={choice} type="button" className="option" onClick={() => setSequence([...sequence,choice])}>{choice}</button>)}
        {!!sequence.length && graded === null && <button type="button" className="back" onClick={() => setSequence([])}><RotateCcw size={17}/>並べ直す</button>}
      </div>}
      {graded !== null ? <>
        <div className={'feedback ' + (graded ? 'positive' : 'negative')} role="status">{graded ? <Check size={20}/> : <X size={20}/>} {graded ? '正解' : '不正解'}</div>
        <AnswerPanel item={item}/>
        {format === 'text' && !graded && <button type="button" className="secondary" onClick={() => grade(true)}>手動で正解にする</button>}
        <button type="button" className="primary" onClick={() => advance({ response, correct: graded })}>{action}</button>
      </> : <>
        {(exam || format !== 'choice') && <button type="submit" className="primary" disabled={!ready}>{exam ? action : '答え合わせ'}</button>}
        {exam && <button type="button" className="secondary" onClick={() => advance({ correct: false, response: '' })}>未解答で進む</button>}
      </>}
    </form>}
  </section>
}
function AnswerPanel({ item }: { item: Round['item'] }) {
  return <div className="answer-panel"><h2>正答</h2><p><strong>{isOrdering(item) ? item.correctOrder.join(' → ') : item.answer}</strong></p><h2>解説</h2><p>{item.explanation || '—'}</p></div>
}
