import { useEffect, useState } from 'react';

/**
 * A looping, all-text demo of a handoff: a chat runs on ChatGPT, ChatGPT hits
 * its limit, the baton travels down the track and Claude carries on.
 */
const STATIONS = ['ChatGPT', 'Claude', 'Gemini'];

const SCRIPT = [
  { at: 0, active: 0, lines: [['you', 'how do I match an email address in a regex?']] },
  { at: 1400, active: 0, lines: [['you', 'how do I match an email address in a regex?'], ['ChatGPT', 'Start with ^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$ and tighten it from there.']] },
  { at: 3600, active: 0, lines: [['ChatGPT', 'Start with ^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$ and tighten it from there.'], ['you', 'now make it reject double dots']] },
  { at: 4800, active: 0, limit: true, lines: [['you', 'now make it reject double dots'], ['!', "ChatGPT: you've reached your message limit. Try again after 3:00 PM."]] },
  { at: 6200, active: 0, run: true, limit: true, lines: [['!', "ChatGPT: you've reached your message limit. Try again after 3:00 PM."], ['baton', 'handing the chat to Claude in 5s… (Cancel)']] },
  { at: 8600, active: 1, lines: [['baton', 'Claude got the 3 earlier messages and your question.'], ['Claude', 'Add (?!.*\\.\\.) after the ^ and double dots are rejected.']] },
  { at: 12500, restart: true },
];

/** Rail length between stations: shorter on narrow screens so the whole track fits. */
function useGap() {
  const query = "(max-width: 520px)";
  const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setNarrow(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return narrow ? 5 : 12;
}

function useReducedMotion() {
  const [reduce, setReduce] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReduce(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduce;
}

export default function RelayTrack() {
  const reduce = useReducedMotion();
  const GAP = useGap();
  const [step, setStep] = useState(reduce ? SCRIPT.length - 2 : 0);
  const [pos, setPos] = useState(-1); // baton position along the rail, or -1 when resting

  useEffect(() => {
    if (reduce) {
      setStep(SCRIPT.length - 2);
      return;
    }
    const timers = [];
    const run = () => {
      SCRIPT.forEach((s, i) => {
        timers.push(setTimeout(() => (s.restart ? run() : setStep(i)), s.at));
      });
    };
    run();
    return () => {
      timers.forEach(clearTimeout);
    };
  }, [reduce]);

  const cur = SCRIPT[step];
  useEffect(() => {
    if (!cur.run) {
      setPos(-1);
      return;
    }
    let p = 0;
    setPos(0);
    const t = setInterval(() => {
      p += 1;
      setPos(p < GAP ? p : -1);
      if (p >= GAP) clearInterval(t);
    }, 2200 / GAP);
    return () => clearInterval(t);
  }, [step, GAP]);

  // [ChatGPT]━━━━▬━━━━━━━ Claude ━━━━━━━━━━━━ Gemini : the baton rides the rail it is crossing.
  const track = STATIONS.map((name, i) => {
    const on = i === cur.active && !cur.limit;
    const label = on ? `[${name}]` : ` ${name} `;
    const carrying = cur.run && i === cur.active && pos >= 0;
    return (
      <span key={name}>
        <span className={on ? "station on" : cur.limit && i === 0 ? "station out" : "station"}>{label}</span>
        {i < STATIONS.length - 1 && (
          <span className="rail">
            {carrying ? (
              <>
                {"━".repeat(pos)}
                <span className="baton">▬</span>
                {"━".repeat(GAP - pos - 1)}
              </>
            ) : (
              "━".repeat(GAP)
            )}
          </span>
        )}
      </span>
    );
  });

  return (
    <figure className="relay" aria-label="Animated example: ChatGPT hits its limit and Claude continues the same chat">
      <pre className="track" aria-hidden="true">
        {track}
      </pre>
      <div className="transcript" aria-live="off">
        {cur.lines.map(([who, text], i) => (
          <p key={`${step}-${i}`} className={`line who-${who === '!' ? 'alert' : who.toLowerCase()}`}>
            <span className="who">{who === '!' ? '!!' : who}</span>
            <span className="text">{text}</span>
          </p>
        ))}
      </div>
    </figure>
  );
}
