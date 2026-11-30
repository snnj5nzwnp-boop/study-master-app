const subject = '理数'
const unitId = 'basics'
const common = { subject, unitId, source: {}, priority: 'normal', explanation: '', acceptedAnswers: [], modes: ['flashcard', 'text_input'] }

export const sampleBank = {
  schemaVersion: 1,
  subject,
  title: '基礎の確認',
  units: [{ id: unitId, title: '基本問題' }],
  questions: [
    { ...common, id: 'shape', category: 'term', question: '辺が3本ある多角形の名前は？', answer: '三角形',
      choices: ['三角形', '四角形', '五角形', '六角形'], explanation: '辺が3本の多角形を三角形と呼びます。' },
    { ...common, id: 'week', category: 'number', question: '1週間は何日？', answer: '7日', acceptedAnswers: ['7'] },
  ],
  orderingQuestions: [
    { id: 'sequence', unitId, question: '数字を小さい順に並べよう。', items: [{ label: '8' }, { label: '2' }, { label: '5' }],
      correctOrder: ['2', '5', '8'], explanation: '数の大きさを比べます。' },
  ],
}
