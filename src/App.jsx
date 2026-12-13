import { useRef, useState } from 'react'

const STORAGE_KEY = 'dawa-saathi-reminders'
const MEDICINES = ['डेमो टैबलेट ए', 'डेमो टैबलेट बी']
const NUMBER_WORDS = {
  एक: 1, दो: 2, तीन: 3, चार: 4, पाँच: 5, पांच: 5, छह: 6,
  सात: 7, आठ: 8, नौ: 9, दस: 10, ग्यारह: 11, बारह: 12,
}

function readTime(text) {
  const digits = text.replace(/[०-९]/g, (digit) => '०१२३४५६७८९'.indexOf(digit))
  const timeText = digits.split(/[,।]|\s+नहीं\s+/).at(-1)
  const numeric = timeText.match(/(?<!\d)(\d{1,2})(?::(\d{2}))?(?!\d)/)
  const word = timeText.split(/\s+/).find((part) => Object.hasOwn(NUMBER_WORDS, part))

  if (!numeric && !word) return null

  const hour = numeric ? Number(numeric[1]) : NUMBER_WORDS[word]
  const minute = Number(numeric?.[2] ?? 0)
  if (hour < 1 || hour > 12 || minute > 59) return null

  return `${hour}:${String(minute).padStart(2, '0')}`
}

function readPeriod(text) {
  const morning = /सुबह|\bam\b/i.test(text)
  const evening = /रात|शाम|\bpm\b/i.test(text)
  if (morning === evening) return null
  return morning ? 'सुबह' : 'रात'
}

function readReminders() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(saved) ? saved : []
  } catch {
    return []
  }
}

export default function App() {
  const [transcript, setTranscript] = useState('')
  const [status, setStatus] = useState('माइक दबाकर अपना रिमाइंडर बोलिए।')
  const [listening, setListening] = useState(false)
  const [reminders, setReminders] = useState(readReminders)
  const conversation = useRef({ step: 'request' })

  function reply(message) {
    setStatus(message)
    if (!('speechSynthesis' in window)) return

    window.speechSynthesis.cancel()
    const speech = new SpeechSynthesisUtterance(message)
    speech.lang = 'hi-IN'
    window.speechSynthesis.speak(speech)
  }

  function askForConfirmation(draft) {
    if (!draft.time) {
      draft.step = 'time'
      reply('कितने बजे? सुबह आठ बजे या रात आठ बजे जैसे बोलिए।')
      return
    }

    if (!draft.period) {
      draft.step = 'time'
      reply(`${draft.time} बजे। सुबह या रात?`)
      return
    }

    draft.step = 'confirm'
    reply(`${draft.medicine} का रिमाइंडर रोज़ ${draft.period} ${draft.time} बजे। सेव कर दूँ?`)
  }

  function handleTranscript(text) {
    const draft = conversation.current
    const time = readTime(text)
    const period = readPeriod(text)

    if (draft.step === 'request') {
      if (!/[बड]ी\s*पी|\b[bd]\s*p\b/i.test(text)) {
        reply('किस दवा का रिमाइंडर लगाना है? बीपी वाली दवा बोलकर देखिए।')
        return
      }

      conversation.current = { step: 'medicine', time, period }
      reply('बीपी वाली दवा के लिए दो विकल्प हैं। डेमो टैबलेट ए, पहली वाली, या डेमो टैबलेट बी, दूसरी वाली?')
      return
    }

    if (draft.step === 'medicine') {
      const first = /पहली|पहला|टैबलेट\s*ए|tablet\s*a\b/i.test(text)
      const second = /दूसरी|दुसरी|दूसरा|टैबलेट\s*बी|tablet\s*b\b/i.test(text)

      if (first === second) {
        reply('पहली वाली या दूसरी वाली?')
        return
      }

      draft.medicine = MEDICINES[first ? 0 : 1]
      draft.time = time ?? draft.time
      draft.period = period ?? draft.period
      askForConfirmation(draft)
      return
    }

    if (time || period) {
      draft.time = time ?? draft.time
      draft.period = period ?? draft.period
      askForConfirmation(draft)
      return
    }

    if (draft.step === 'time') {
      askForConfirmation(draft)
      return
    }

    if (/^(हाँ|हां|हा|जी हाँ|जी हां|सेव करो|save karo)[।.!?\s]*$/i.test(text.trim())) {
      const reminder = {
        id: Date.now(),
        medicine: draft.medicine,
        time: draft.time,
        period: draft.period,
      }

      const updated = [...reminders, reminder]
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated))
      } catch {
        reply('रिमाइंडर सेव नहीं हुआ। फिर से हाँ बोलकर कोशिश करें।')
        return
      }

      setReminders(updated)
      conversation.current = { step: 'request' }
      reply('रिमाइंडर सेव हो गया।')
      return
    }

    if (/नहीं|नही/.test(text)) {
      draft.step = 'time'
      draft.time = null
      draft.period = null
      reply('नया समय बताइए। जैसे रात नौ बजे।')
      return
    }

    reply('सेव करने के लिए हाँ बोलिए, या नया समय बताइए।')
  }

  function startListening() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      setStatus('इस ब्राउज़र में माइक से बोलने की सुविधा उपलब्ध नहीं है।')
      return
    }

    window.speechSynthesis?.cancel()
    const recognition = new SpeechRecognition()
    recognition.lang = 'hi-IN'
    recognition.interimResults = false

    setListening(true)
    setStatus('माइक शुरू हो रहा है…')

    recognition.onstart = () => setStatus('सुन रहा हूँ…')
    recognition.onresult = (event) => {
      const text = event.results[0][0].transcript
      setTranscript(text)
      handleTranscript(text)
    }
    recognition.onerror = (event) => {
      setStatus(event.error === 'not-allowed'
        ? 'ब्राउज़र में माइक की अनुमति दें।'
        : 'आवाज़ साफ़ नहीं आई। माइक दबाकर फिर बोलिए।')
    }
    recognition.onend = () => setListening(false)

    try {
      recognition.start()
    } catch {
      setListening(false)
      setStatus('माइक शुरू नहीं हुआ। फिर कोशिश करें।')
    }
  }

  return (
    <main>
      <h1>Dawa Saathi</h1>
      <button type="button" onClick={startListening} disabled={listening}>
        {listening ? 'सुन रहा हूँ…' : '🎙️ बोलना शुरू करें'}
      </button>
      <p role="status">{status}</p>
      {transcript && <p><strong>ऐप ने सुना:</strong> {transcript}</p>}

      <h2>सेव किए गए रिमाइंडर</h2>
      {reminders.length === 0 && <p>अभी कोई रिमाइंडर सेव नहीं है।</p>}
      <ul>
        {reminders.map((reminder) => (
          <li key={reminder.id}>
            {reminder.medicine} — रोज़ {reminder.period} {reminder.time} बजे
          </li>
        ))}
      </ul>
    </main>
  )
}