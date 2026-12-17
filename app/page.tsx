"use client";
import { useCallback, useEffect, useRef, useState } from "react";

type Mode = "concentration" | "etude" | "travail" | "calme";
interface FeedItem { type: "intention" | "encouragement"; text: string; mode: Mode; ts: number; }

const MODE_LABELS: Record<Mode, string> = { concentration: "Concentration", etude: "Étude", travail: "Travail profond", calme: "Calme" };
const DURATIONS = [10, 25, 50];
const CHEERS = ["Tu tiens, continue", "Encore un effort", "On avance ensemble", "Ne lâche pas"];
const QUOTES = [
  "La concentration, c'est dire non à cent bonnes idées pour en finir une.",
  "25 minutes vraies valent mieux que 3 heures à moitié.",
  "Tu n'as pas besoin de motivation, tu as besoin d'un début.",
  "Ce que tu fais maintenant, ton futur toi te dira merci.",
  "Avance lentement, mais n'arrête pas.",
];

function newSessionId(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export default function Page() {
  const [mode, setMode] = useState<Mode>("concentration");
  const [duration, setDuration] = useState(25);
  const [intention, setIntention] = useState("");
  const [running, setRunning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [count, setCount] = useState<number | null>(null);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [quote, setQuote] = useState(QUOTES[0]);
  const [stats, setStats] = useState({ sessions: 0, minutes: 0 });
  const sessionId = useRef(newSessionId());
  const modeRef = useRef(mode);
  modeRef.current = mode;

  useEffect(() => {
    try {
      const raw = localStorage.getItem("focus-stats");
      if (raw) setStats(JSON.parse(raw));
    } catch { /* stockage indisponible */ }
  }, []);

  const beat = useCallback(async () => {
    try {
      const r = await fetch("/api/presence", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessionId: sessionId.current, mode: modeRef.current }) });
      const d = await r.json();
      if (typeof d.count === "number") setCount(d.count);
    } catch { /* reseau coupe : on reessaiera au prochain battement */ }
  }, []);

  const loadFeed = useCallback(async () => {
    try {
      const r = await fetch("/api/wall");
      const d = await r.json();
      if (Array.isArray(d.items)) setFeed(d.items);
    } catch { /* idem */ }
  }, []);

  // Presence : battement toutes les 30 s pendant la session.
  // Mur : rafraichi toutes les 90 s (compromis cout / fraicheur).
  useEffect(() => {
    loadFeed();
    const f = setInterval(loadFeed, 90_000);
    return () => clearInterval(f);
  }, [loadFeed]);

  useEffect(() => {
    if (!running) return;
    beat();
    const b = setInterval(beat, 30_000);
    const q = setInterval(() => setQuote(QUOTES[Math.floor(Math.random() * QUOTES.length)]), 60_000);
    return () => { clearInterval(b); clearInterval(q); };
  }, [running, beat]);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [running]);

  useEffect(() => {
    if (running && secondsLeft === 0) stop(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft, running]);

  async function start() {
    sessionId.current = newSessionId();
    setSecondsLeft(duration * 60);
    setRunning(true);
    if (intention.trim()) {
      await fetch("/api/wall", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: intention.trim(), mode }) }).catch(() => {});
      loadFeed();
    }
  }

  function stop(finished: boolean) {
    setRunning(false);
    fetch("/api/presence", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessionId: sessionId.current, mode: modeRef.current, action: "leave" }), keepalive: true }).catch(() => {});
    if (finished) {
      const next = { sessions: stats.sessions + 1, minutes: stats.minutes + duration };
      setStats(next);
      try { localStorage.setItem("focus-stats", JSON.stringify(next)); } catch { /* ignore */ }
    }
  }

  async function cheer(text: string) {
    await fetch("/api/encouragements", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, mode }) }).catch(() => {});
    loadFeed();
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");
  const intentions = feed.filter((i) => i.type === "intention").slice(0, 12);
  const encouragements = feed.filter((i) => i.type === "encouragement").slice(0, 8);

  return (
    <main className="wrap">
      <header>
        <h1>Focus ensemble</h1>
        <p>Entre, concentre-toi, tu n&apos;es pas seul. Anonyme, sans compte, sans chat.</p>
      </header>
      <div className="grid">
        <section className="panel">
          <h2>Ta session</h2>
          <div className="inner">
            <div className="circle">
              <div className="n">{running && count !== null ? count : "—"}</div>
              <div className="lbl">{running ? "personne(s) en session avec toi, en ce moment" : "lance une session pour voir qui est là"}</div>
            </div>
            <div className="dots">{running && count !== null && Array.from({ length: Math.min(count, 40) }).map((_, i) => <span key={i} className="dot" />)}</div>
          </div>
          <div className="inner">
            <div className="row" style={{ marginBottom: 10 }}>
              {(Object.keys(MODE_LABELS) as Mode[]).map((m) => (
                <button key={m} className={mode === m ? "on" : ""} onClick={() => setMode(m)} disabled={running}>{MODE_LABELS[m]}</button>
              ))}
            </div>
            <div className="row" style={{ marginBottom: 12 }}>
              {DURATIONS.map((d) => (
                <button key={d} className={duration === d ? "on" : ""} onClick={() => { setDuration(d); setSecondsLeft(d * 60); }} disabled={running}>{d} min</button>
              ))}
            </div>
            <input type="text" maxLength={90} placeholder="Ton intention en une ligne (ex. : réviser le chapitre 4)" value={intention} onChange={(e) => setIntention(e.target.value)} disabled={running} />
            <p className="muted">Visible anonymement sur le mur pendant 2 heures. Pas de lien, pas de contact.</p>
          </div>
          <div className="inner">
            <div className="timer">{mm}:{ss}</div>
            <p className="quote">{running ? quote : "Prêt quand tu l'es."}</p>
            {!running
              ? <button className="big" onClick={start}>Entrer en session</button>
              : <button className="big stop" onClick={() => stop(false)}>Quitter la session</button>}
            <p className="muted" style={{ textAlign: "center" }}>Tes stats (sur cet appareil) : {stats.sessions} session(s), {stats.minutes} minutes.</p>
          </div>
        </section>
        <section className="panel">
          <h2>En ce moment, on avance sur…</h2>
          <div className="inner">
            {intentions.length === 0 && <p className="muted">Personne n&apos;a encore écrit son intention. Sois le premier.</p>}
            {intentions.map((i, k) => (
              <div key={k} className="wall-item"><span className="tag">{MODE_LABELS[i.mode]}</span><br />{i.text}</div>
            ))}
          </div>
          <div className="inner">
            <h2 style={{ fontSize: 16 }}>Encourager, en un tap</h2>
            <div className="row">
              {CHEERS.map((c) => <button key={c} onClick={() => cheer(c)}>{c}</button>)}
            </div>
            <div style={{ marginTop: 12 }}>
              {encouragements.map((i, k) => (
                <div key={k} className="wall-item enc"><span className="tag">Encouragement</span><br />{i.text}</div>
              ))}
            </div>
          </div>
        </section>
      </div>
      <footer>Présence anonyme : aucun compte, aucun nom, les intentions disparaissent après 2 heures.</footer>
    </main>
  );
}
