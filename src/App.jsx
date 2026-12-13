import { useEffect, useRef, useState } from "react";
import "./App.css";

const STORAGE_KEY = "dawa-saathi-reminders";
const MEDICINES = ["डेमो टैबलेट ए", "डेमो टैबलेट बी"];
const NUMBER_WORDS = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  एक: 1,
  दो: 2,
  तीन: 3,
  चार: 4,
  पाँच: 5,
  पांच: 5,
  छह: 6,
  सात: 7,
  आठ: 8,
  नौ: 9,
  दस: 10,
  ग्यारह: 11,
  बारह: 12,
};

function readTime(text) {
  const digits = text.replace(/[०-९]/g, (digit) => "०१२३४५६७८९".indexOf(digit));
  const timeText = digits.split(/[,।]|\s+नहीं\s+/).at(-1);
  const numeric = timeText.match(/(?<!\d)(\d{1,2})(?::(\d{2}))?(?!\d)/);
  const word = timeText
    .split(/\s+/)
    .find((part) => Object.hasOwn(NUMBER_WORDS, part));

  if (!numeric && !word) return null;

  const hour = numeric ? Number(numeric[1]) : NUMBER_WORDS[word];
  const minute = Number(numeric?.[2] ?? 0);
  if (hour < 1 || hour > 12 || minute > 59) return null;

  return `${hour}:${String(minute).padStart(2, "0")}`;
}

function readPeriod(text) {
  const morning = /सुबह|morning|\bam\b/i.test(text);
  const evening = /रात|शाम|evening|night|\bpm\b/i.test(text);
  if (morning === evening) return null;
  return morning ? "सुबह" : "रात";
}

function readReminders() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [transcript, setTranscript] = useState("");
  const [status, setStatus] = useState("माइक दबाकर अपना रिमाइंडर बोलिए।");
  const [listening, setListening] = useState(false);
  const [reminders, setReminders] = useState(readReminders);
  const conversation = useRef({ step: "request" });

  function reply(message, english) {
    if (en) message = english || translations[message] || message;
    setStatus(message);
    if (!("speechSynthesis" in window)) return;

    window.speechSynthesis.cancel();
    const speech = new SpeechSynthesisUtterance(message);
    speech.lang = en ? "en-IN" : "hi-IN";
    window.speechSynthesis.speak(speech);
  }

  function askForConfirmation(draft) {
    if (!draft.time) {
      draft.step = "time";
      reply("कितने बजे? सुबह आठ बजे या रात आठ बजे जैसे बोलिए।");
      return;
    }

    if (!draft.period) {
      draft.step = "time";
      reply(`${draft.time} बजे। सुबह या रात?`, draft.time + " AM or PM?");
      return;
    }

    draft.step = "confirm";
    reply(
      `${draft.medicine} का रिमाइंडर रोज़ ${draft.period} ${draft.time} बजे। सेव कर दूँ?`,
      "Save " + nameOf(draft.medicine) + " daily at " + clock(draft) + "?",
    );
  }

  function handleTranscript(text) {
    const draft = conversation.current;
    const time = readTime(text.toLowerCase().replace(/([ap])\.m\./gi, "$1m"));
    const period = readPeriod(text.replace(/([ap])\.m\./gi, "$1m"));

    if (draft.step === "request") {
      if (!/[बड]ी\s*पी|\b[bd]\s*p\b/i.test(text)) {
        reply("किस दवा का रिमाइंडर लगाना है? बीपी वाली दवा बोलकर देखिए।");
        return;
      }

      conversation.current = { step: "medicine", time, period };
      reply(
        "बीपी वाली दवा के लिए दो विकल्प हैं। डेमो टैबलेट ए, पहली वाली, या डेमो टैबलेट बी, दूसरी वाली?",
      );
      return;
    }

    if (draft.step === "medicine") {
      const first = /first|पहली|पहला|टैबलेट\s*ए|tablet\s*a\b/i.test(text);
      const second = /second|दूसरी|दुसरी|दूसरा|टैबलेट\s*बी|tablet\s*b\b/i.test(text);

      if (first === second) {
        reply("पहली वाली या दूसरी वाली?");
        return;
      }

      draft.medicine = MEDICINES[first ? 0 : 1];
      draft.time = time ?? draft.time;
      draft.period = period ?? draft.period;
      askForConfirmation(draft);
      return;
    }

    if (time || period) {
      draft.time = time ?? draft.time;
      draft.period = period ?? draft.period;
      askForConfirmation(draft);
      return;
    }

    if (draft.step === "time") {
      askForConfirmation(draft);
      return;
    }

    if (
      /^(yes|save|हाँ|हां|हा|जी हाँ|जी हां|सेव करो|save karo)[।.!?\s]*$/i.test(
        text.trim(),
      )
    ) {
      const reminder = {
        id: crypto.randomUUID(),
        medicine: draft.medicine,
        time: draft.time,
        period: draft.period,
      };

      const updated = [...reminders, reminder];
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch {
        reply("रिमाइंडर सेव नहीं हुआ। फिर से हाँ बोलकर कोशिश करें।");
        return;
      }

      setReminders(updated);
      conversation.current = { step: "request" };
      reply("रिमाइंडर सेव हो गया।");
      return;
    }

    if (/no|नहीं|नही/i.test(text)) {
      draft.step = "time";
      draft.time = null;
      draft.period = null;
      reply("नया समय बताइए। जैसे रात नौ बजे।");
      return;
    }

    reply("सेव करने के लिए हाँ बोलिए, या नया समय बताइए।");
  }

  function startListening() {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setStatus(
        en
          ? "Voice unavailable. Add a reminder manually."
          : "इस ब्राउज़र में माइक से बोलने की सुविधा उपलब्ध नहीं है।",
      );
      return;
    }

    window.speechSynthesis?.cancel();
    const recognition = new SpeechRecognition();
    recognition.lang = en ? "en-IN" : "hi-IN";
    recognition.interimResults = false;

    setListening(true);
    setStatus(en ? "Starting…" : "माइक शुरू हो रहा है…");

    recognition.onstart = () => setStatus(en ? "Listening…" : "सुन रहा हूँ…");
    recognition.onresult = (event) => {
      const text = event.results[0][0].transcript;
      setTranscript(text);
      handleTranscript(text);
    };
    recognition.onerror = (event) => {
      setStatus(
        en
          ? "Check microphone access and try again."
          : event.error === "not-allowed"
            ? "ब्राउज़र में माइक की अनुमति दें।"
            : "आवाज़ साफ़ नहीं आई। माइक दबाकर फिर बोलिए।",
      );
    };
    recognition.onend = () => setListening(false);

    try {
      recognition.start();
    } catch {
      setListening(false);
      setStatus(
        en ? "Could not start microphone." : "माइक शुरू नहीं हुआ। फिर कोशिश करें।",
      );
    }
  }

  const [en, setEn] = useState(false);
  const [now, setNow] = useState(Date.now);
  const dialog = useRef(null);
  const t = (hi, english) => (en ? english : hi);
  const nameOf = (name) =>
    en && MEDICINES.includes(name)
      ? "Demo Tablet " + (MEDICINES.indexOf(name) ? "B" : "A")
      : name;
  const clock = (r) => r.time + (r.period === "सुबह" ? " AM" : " PM");
  const today = new Date(now).toDateString();
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    document.documentElement.lang = en ? "en" : "hi";
  }, [en]);
  const done = (r) => r.taken === today;
  const taken = reminders.filter(done).length;
  function save(rows) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(rows));
      setReminders(rows);
      return true;
    } catch {
      alert(t("बदलाव सेव नहीं हुआ।", "Could not save changes."));
      return false;
    }
  }
  function reset() {
    conversation.current = { step: "request" };
    window.speechSynthesis?.cancel();
    setStatus("");
    setTranscript("");
  }
  function add(e) {
    e.preventDefault();
    const data = new FormData(e.target);
    const [h, m] = data.get("time").split(":");
    const medicine = data.get("medicine").trim();
    if (!medicine) return;
    if (
      save([
        ...reminders,
        {
          id: crypto.randomUUID(),
          medicine,
          time: (h % 12 || 12) + ":" + m,
          period: h < 12 ? "सुबह" : "रात",
        },
      ])
    ) {
      reset();
      e.target.reset();
      dialog.current.close();
    }
  }
  function change(row, fields) {
    save(reminders.map((r) => (r.id === row.id ? { ...r, ...fields } : r)));
  }
  function scheduled(r) {
    if (r.snooze && new Date(r.snooze).toDateString() === today)
      return r.snooze;
    const [h, m] = r.time.split(":");
    return new Date(now).setHours(
      (h % 12) + (r.period === "रात" ? 12 : 0),
      +m,
      0,
      0,
    );
  }
  const initial = !status || status.startsWith("माइक दबाकर");
  return (
    <>
      <header>
        <nav>
          <strong>
            <img src="/favicon.svg" alt="" />
            Dawa Saathi
          </strong>
          <button
            disabled={listening}
            onClick={() => {
              reset();
              setEn(!en);
            }}
          >
            <Icon id="globe" />
            {t("English", "हिन्दी")}
          </button>
        </nav>
      </header>
      <main>
        <section className="hero">
          <div>
            <b className="tag">
              <Icon id="sound" />
              {t("वॉइस असिस्टेंट", "Voice assistant")}
            </b>
            <h1>{t("बोलकर रिमाइंडर लगाएँ", "Set a reminder by voice")}</h1>
            <div role="status">
              {initial
                ? t("माइक दबाएँ और बोलें", "Tap the microphone and say")
                : status}
            </div>
            {initial && (
              <p>
                “
                {t(
                  "बीपी वाली दवा सुबह आठ बजे",
                  "BP medicine at 8 in the morning",
                )}
                ”
              </p>
            )}
            {transcript && (
              <small>
                {t("आपने कहा", "You said")} “{transcript}”
              </small>
            )}
            {!initial && !listening && (
              <button onClick={reset}>{t("फिर से शुरू करें", "Start over")}</button>
            )}
          </div>
          <div className="voice">
            <div className="wave">
              {Array.from({ length: 53 }, (_, i) => (
                <i
                  key={i}
                  style={{
                    height:
                      12 + Math.abs(Math.sin(i * 4) * Math.cos(i / 5)) * 66,
                  }}
                />
              ))}
            </div>
            <button
              className="mic"
              onClick={startListening}
              disabled={listening}
            >
              <Icon id="mic" />
              <span>
                {listening
                  ? t("सुन रहा हूँ…", "Listening…")
                  : t("बोलना शुरू करें", "Tap to speak")}
              </span>
            </button>
          </div>
        </section>
        <div className="line">
          <h2>{t("आज की दवाएँ", "Today’s medicines")}</h2>
          <time>
            {new Date(now).toLocaleDateString(en ? "en-IN" : "hi-IN", {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
          </time>
        </div>
        <div className="stats">
          {[
            [t("कुल दवाएँ", "Total"), reminders.length, "pill"],
            [t("ले लीं", "Taken"), taken, "tick"],
            [t("बाकी हैं", "Pending"), reminders.length - taken, "clock"],
          ].map(([label, num, id]) => (
            <article key={id}>
              <em>
                <Icon id={id} />
              </em>
              <div>
                {label}
                <strong>{num}</strong>
              </div>
            </article>
          ))}
        </div>
        <section className="list">
          <div className="line">
            <h2>{t("मेरे रिमाइंडर", "My reminders")}</h2>
            <button
              className="primary"
              disabled={listening}
              onClick={() => dialog.current.showModal()}
            >
              ＋ {t("रिमाइंडर जोड़ें", "Add reminder")}
            </button>
          </div>
          {!reminders.length && (
            <div className="empty">
              <em>
                <Icon id="bell" />
              </em>
              <b>{t("अभी कोई रिमाइंडर नहीं है", "No reminders yet")}</b>
              {t(
                "माइक से बोलें या पहला रिमाइंडर जोड़ें।",
                "Use your voice or add your first reminder.",
              )}
            </div>
          )}
          {[...reminders]
            .sort((a, b) => scheduled(a) - scheduled(b))
            .map((r) => (
              <div className="row" key={r.id}>
                <div>
                  <b>{nameOf(r.medicine)}</b>
                  {t("रोज़", "Daily")} · {clock(r)}
                  {!done(r) &&
                    (scheduled(r) <= now ? (
                      <strong> · {t("समय हो गया", "Due")}</strong>
                    ) : (
                      r.snooze === scheduled(r) &&
                      " → " +
                        new Date(r.snooze).toLocaleTimeString("en-US", {
                          hour: "numeric",
                          minute: "2-digit",
                        })
                    ))}
                </div>
                <button
                  aria-pressed={done(r)}
                  onClick={() =>
                    change(r, { taken: done(r) ? null : today, snooze: null })
                  }
                >
                  {done(r)
                    ? t("✓ ले ली · बदलें", "✓ Taken · Undo")
                    : t("ले ली", "Mark taken")}
                </button>
                {!done(r) && scheduled(r) <= now && (
                  <button
                    onClick={() => change(r, { snooze: Date.now() + 600000 })}
                  >
                    {t("10 मिनट बाद", "Snooze 10 min")}
                  </button>
                )}
                <button
                  aria-label={t("हटाएँ", "Delete")}
                  onClick={() =>
                    confirm(t("रिमाइंडर हटाएँ?", "Delete reminder?")) &&
                    save(reminders.filter((item) => item.id !== r.id))
                  }
                >
                  <Icon id="trash" />
                </button>
              </div>
            ))}
        </section>
        <footer>
          {t(
            "रिमाइंडर इसी ब्राउज़र में सेव होते हैं। समय देखने के लिए पेज खुला रखें। कोई अलार्म नहीं बजेगा।",
            "Saved in this browser. Keep this page open to see due times. No alarm will sound.",
          )}
        </footer>
        <dialog ref={dialog}>
          <form onSubmit={add}>
            <h2>{t("नया रिमाइंडर", "New reminder")}</h2>
            <label>
              {t("दवा का नाम", "Medicine name")}
              <input name="medicine" required pattern=".*\S.*" maxLength="70" />
            </label>
            <label>
              {t("रोज़ का समय", "Daily time")}
              <input type="time" name="time" required />
            </label>
            <div className="line">
              <button type="button" onClick={() => dialog.current.close()}>
                {t("रद्द करें", "Cancel")}
              </button>
              <button className="primary">{t("सेव करें", "Save")}</button>
            </div>
          </form>
        </dialog>
      </main>
    </>
  );
}
const translations = {
  "कितने बजे? सुबह आठ बजे या रात आठ बजे जैसे बोलिए।":
    "What time? Say 8 in the morning or 8 at night.",
  "किस दवा का रिमाइंडर लगाना है? बीपी वाली दवा बोलकर देखिए।":
    "Try saying BP medicine, or add another medicine manually.",
  "बीपी वाली दवा के लिए दो विकल्प हैं। डेमो टैबलेट ए, पहली वाली, या डेमो टैबलेट बी, दूसरी वाली?":
    "Demo Tablet A or Demo Tablet B? Say first or second.",
  "पहली वाली या दूसरी वाली?": "First or second?",
  "रिमाइंडर सेव हो गया।": "Reminder saved.",
  "नया समय बताइए। जैसे रात नौ बजे।": "Say a new time, like 9 at night.",
  "सेव करने के लिए हाँ बोलिए, या नया समय बताइए।":
    "Say yes to save or give a new time.",
  "रिमाइंडर सेव नहीं हुआ। फिर से हाँ बोलकर कोशिश करें।":
    "Could not save. Say yes to retry.",
};
function Icon({ id }) {
  const paths = {
    mic: "M8 6a4 4 0 0 1 8 0v6a4 4 0 0 1-8 0z M4 11v1a8 8 0 0 0 16 0v-1M12 20v3",
    globe:
      "M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20",
    pill: "M4 12 12 4a5.66 5.66 0 0 1 8 8l-8 8a5.66 5.66 0 0 1-8-8M8 8l8 8",
    tick: "M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M8 12l3 3 5-6",
    clock: "M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M12 6v6l4 2",
    sound: "M2 10v4M7 6v12M12 2v20M17 7v10M22 10v4",
    trash: "M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3M10 10v7M14 10v7",
    bell: "M4 17q2-3 2-8a6 6 0 0 1 12 0q0 5 2 8zM10 20q2 3 4 0M12 2V1",
  };
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[id]} />
    </svg>
  );
}
