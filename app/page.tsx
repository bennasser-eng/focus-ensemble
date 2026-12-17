"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Mode = "concentration" | "etude" | "travail" | "calme";
type Sound = "pluie" | "nappe" | "piano";
interface FeedItem { type: "intention" | "encouragement"; text: string; mode: Mode; ts: number; }
interface Companion { text: string; mode: Mode; minutes: number; }

const MODE_LABELS: Record<Mode, string> = {
  concentration: "Concentration",
  etude: "Étude",
  travail: "Travail profond",
  calme: "Calme",
};
const DURATIONS = [10, 25, 50];
const CHEERS = ["Tu tiens, continue", "Encore un effort", "On avance ensemble", "Ne lâche pas"];
const QUOTES = [
  "Tu n'as pas besoin de motivation, tu as besoin d'un début.",
  "25 minutes vraies valent mieux que 3 heures à moitié.",
  "Avance lentement, mais n'arrête pas.",
  "Ce que tu fais maintenant, ton futur toi te dira merci.",
  "Une seule chose à la fois. C'est déjà beaucoup.",
];
const SOUNDS: { id: Sound; label: string; detail: string; icon: string }[] = [
  { id: "pluie", label: "Pluie douce", detail: "Bruit feutré, régulier", icon: "☂" },
  { id: "nappe", label: "Nappe calme", detail: "Accord lent qui respire", icon: "◌" },
  { id: "piano", label: "Piano lent", detail: "Notes espacées, générées", icon: "♪" },
];

// Présences d'ambiance : toujours visibles pour que le premier visiteur
// ne tombe jamais sur une page vide. Elles sont explicitement étiquetées
// comme telles dans l'interface et ne sont jamais comptées comme de
// vraies personnes. La sélection tourne toutes les 10 minutes.
const COMPANIONS: Companion[] = [
  { text: "Relire un chapitre sans téléphone", mode: "etude", minutes: 25 },
  { text: "Écrire la première version, sans corriger", mode: "travail", minutes: 50 },
  { text: "Réviser les formules une par une", mode: "etude", minutes: 25 },
  { text: "Respirer et vider la tête", mode: "calme", minutes: 10 },
  { text: "Terminer une tâche commencée hier", mode: "concentration", minutes: 25 },
  { text: "Préparer demain, calmement", mode: "calme", minutes: 10 },
  { text: "Comprendre un exercice difficile", mode: "etude", minutes: 50 },
  { text: "Avancer sur le projet, un bloc à la fois", mode: "travail", minutes: 25 },
];
const COMPANION_COUNT = 4;

function companionsNow(): Companion[] {
  const slot = Math.floor(Date.now() / (10 * 60 * 1000));
  return Array.from({ length: COMPANION_COUNT }, (_, i) => COMPANIONS[(slot + i * 2) % COMPANIONS.length]);
}

function newSessionId(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/**
 * Musique sans fichier audio : tout est synthétisé dans le navigateur
 * avec Web Audio API. Aucun MP3 à héberger, aucun droit d'auteur,
 * aucun coût de bande passante. Le navigateur exige un clic avant
 * de produire du son : c'est le bouton lecture qui crée le contexte.
 */
function useAmbientSound() {
  const ctxRef = useRef<AudioContext | null>(null);
  const masterRef = useRef<GainNode | null>(null);
  const nodesRef = useRef<AudioNode[]>([]);
  const timerRef = useRef<number | null>(null);
  const [sound, setSound] = useState<Sound>("pluie");
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(55);

  const stopNodes = useCallback(() => {
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    timerRef.current = null;
    nodesRef.current.forEach((node) => {
      try { (node as AudioBufferSourceNode).stop?.(); } catch { /* déjà arrêté */ }
      try { node.disconnect(); } catch { /* déjà déconnecté */ }
    });
    nodesRef.current = [];
  }, []);

  const start = useCallback(async (next: Sound) => {
    if (!ctxRef.current) {
      const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctxRef.current = new AudioCtor();
      masterRef.current = ctxRef.current.createGain();
      masterRef.current.connect(ctxRef.current.destination);
    }
    const ctx = ctxRef.current;
    const master = masterRef.current!;
    await ctx.resume();
    stopNodes();
    master.gain.setTargetAtTime((volume / 100) * 0.75, ctx.currentTime, 0.15);

    if (next === "pluie") {
      const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < data.length; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.035 * white) / 1.035; // bruit brun, plus doux
        data[i] = last * 3.2;
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 850;
      const gain = ctx.createGain();
      gain.gain.value = 0.5;
      source.connect(filter).connect(gain).connect(master);
      source.start();
      nodesRef.current = [source, filter, gain];
    }

    if (next === "nappe") {
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 720;
      filter.connect(master);
      const nodes: AudioNode[] = [filter];
      [130.81, 196, 261.63, 329.63, 392].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        osc.type = i < 2 ? "sine" : "triangle";
        osc.frequency.value = freq;
        osc.detune.value = i % 2 ? 4 : -4;
        const gain = ctx.createGain();
        gain.gain.value = i === 0 ? 0.075 : 0.035;
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 0.05 + i * 0.017;
        const lfoGain = ctx.createGain();
        lfoGain.gain.value = gain.gain.value * 0.45;
        lfo.connect(lfoGain).connect(gain.gain);
        osc.connect(gain).connect(filter);
        osc.start();
        lfo.start();
        nodes.push(osc, gain, lfo, lfoGain);
      });
      nodesRef.current = nodes;
    }

    if (next === "piano") {
      const notes = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33];
      const playNote = () => {
        const now = ctx.currentTime;
        const freq = notes[Math.floor(Math.random() * notes.length)];
        [1, 2].forEach((harmonic) => {
          const osc = ctx.createOscillator();
          osc.type = harmonic === 1 ? "triangle" : "sine";
          osc.frequency.value = freq * harmonic;
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(harmonic === 1 ? 0.16 : 0.035, now);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.8);
          osc.connect(gain).connect(master);
          nodesRef.current.push(osc, gain);
          osc.onended = () => {
            nodesRef.current = nodesRef.current.filter((node) => node !== osc && node !== gain);
          };
          osc.start(now);
          osc.stop(now + 4);
        });
      };
      playNote();
      timerRef.current = window.setInterval(playNote, 2900);
    }

    setSound(next);
    setPlaying(true);
  }, [stopNodes, volume]);

  const pause = useCallback(() => {
    stopNodes();
    setPlaying(false);
  }, [stopNodes]);

  const changeVolume = useCallback((value: number) => {
    setVolume(value);
    if (ctxRef.current && masterRef.current) {
      masterRef.current.gain.setTargetAtTime((value / 100) * 0.75, ctxRef.current.currentTime, 0.08);
    }
  }, []);

  useEffect(() => () => {
    stopNodes();
    void ctxRef.current?.close();
  }, [stopNodes]);

  return { sound, playing, volume, start, pause, changeVolume };
}

function Leaves() {
  return (
    <svg className="leaves" viewBox="0 0 220 520" aria-hidden="true" focusable="false">
      <path d="M196 510 C170 390 178 250 205 70" />
      <path d="M188 420 C130 400 104 355 108 300 C158 312 188 355 188 420Z" />
      <path d="M194 330 C140 318 116 278 118 228 C164 238 192 278 194 330Z" />
      <path d="M200 238 C150 222 130 185 134 140 C176 152 198 188 200 238Z" />
      <path d="M205 150 C166 132 152 102 156 66 C190 80 204 110 205 150Z" />
      <path d="M184 468 C146 452 130 424 132 392 C164 402 182 430 184 468Z" />
    </svg>
  );
}

export default function Page() {
  const [mode, setMode] = useState<Mode>("concentration");
  const [duration, setDuration] = useState(25);
  const [intention, setIntention] = useState("");
  const [running, setRunning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [realCount, setRealCount] = useState<number | null>(null);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [quoteIndex, setQuoteIndex] = useState(0);
  const [stats, setStats] = useState({ sessions: 0, minutes: 0 });
  const [companions, setCompanions] = useState<Companion[]>(() => COMPANIONS.slice(0, COMPANION_COUNT));
  const sessionId = useRef(newSessionId());
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const audio = useAmbientSound();

  useEffect(() => {
    setCompanions(companionsNow());
    const rotate = window.setInterval(() => setCompanions(companionsNow()), 60_000);
    try {
      const raw = localStorage.getItem("focus-stats");
      if (raw) setStats(JSON.parse(raw));
    } catch { /* stockage indisponible */ }
    return () => window.clearInterval(rotate);
  }, []);

  const beat = useCallback(async () => {
    try {
      const r = await fetch("/api/presence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: sessionId.current, mode: modeRef.current }),
      });
      const d = await r.json();
      if (typeof d.count === "number") setRealCount(Math.max(1, d.count));
    } catch { /* prochain heartbeat dans 30 s */ }
  }, []);

  const loadFeed = useCallback(async () => {
    try {
      const r = await fetch("/api/wall");
      const d = await r.json();
      if (Array.isArray(d.items)) setFeed(d.items);
    } catch { /* prochain rafraîchissement dans 90 s */ }
  }, []);

  useEffect(() => {
    loadFeed();
    const id = window.setInterval(loadFeed, 90_000);
    return () => window.clearInterval(id);
  }, [loadFeed]);

  useEffect(() => {
    if (!running) return;
    beat();
    const heartbeat = window.setInterval(beat, 30_000);
    const quote = window.setInterval(() => setQuoteIndex((i) => (i + 1) % QUOTES.length), 60_000);
    const timer = window.setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => {
      window.clearInterval(heartbeat);
      window.clearInterval(quote);
      window.clearInterval(timer);
    };
  }, [running, beat]);

  const stop = useCallback((finished: boolean) => {
    setRunning(false);
    fetch("/api/presence", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId: sessionId.current, mode: modeRef.current, action: "leave" }),
      keepalive: true,
    }).catch(() => {});
    if (finished) {
      setStats((current) => {
        const next = { sessions: current.sessions + 1, minutes: current.minutes + duration };
        try { localStorage.setItem("focus-stats", JSON.stringify(next)); } catch { /* ignore */ }
        return next;
      });
    }
  }, [duration]);

  useEffect(() => {
    if (running && secondsLeft === 0) stop(true);
  }, [running, secondsLeft, stop]);

  async function start() {
    sessionId.current = newSessionId();
    setRealCount(1);
    setSecondsLeft(duration * 60);
    setRunning(true);
    if (intention.trim()) {
      await fetch("/api/wall", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: intention.trim(), mode }),
      }).catch(() => {});
      loadFeed();
    }
  }

  async function cheer(text: string) {
    await fetch("/api/encouragements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, mode }),
    }).catch(() => {});
    loadFeed();
  }

  const totalSeconds = duration * 60;
  const elapsed = totalSeconds - secondsLeft;
  const progress = Math.min(100, Math.max(0, (elapsed / totalSeconds) * 100));
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");
  const realIntentions = feed.filter((i) => i.type === "intention").slice(0, 6);
  const encouragements = feed.filter((i) => i.type === "encouragement").slice(0, 3);
  const visibleReal = running ? (realCount ?? 1) : 0;
  const presenceTotal = visibleReal + companions.length;
  const presenceText = useMemo(() => {
    if (!running) return `${companions.length} compagnons d'ambiance sont déjà là. Entre quand tu veux.`;
    if (visibleReal <= 1) return `Toi, en vrai, + ${companions.length} compagnons d'ambiance. Tu n'es pas seul.`;
    return `${visibleReal} personnes réelles, dont toi, + ${companions.length} compagnons d'ambiance.`;
  }, [companions.length, running, visibleReal]);

  return (
    <main className="page">
      <Leaves />
      <header className="hero">
        <div>
          <p className="eyebrow">Présence anonyme · sans compte · sans chat</p>
          <h1>Focus <em>ensemble</em></h1>
          <p className="subtitle">Entre, choisis une chose, avance doucement. Autour de toi, d'autres avancent aussi.</p>
        </div>
        <div className="presence-card" aria-live="polite">
          <strong>{presenceTotal}</strong>
          <span>présences autour de toi</span>
          <small>{presenceText}</small>
          <div className="presence-dots" aria-hidden="true">
            {Array.from({ length: Math.min(presenceTotal, 14) }).map((_, i) => (
              <i key={i} className={i < visibleReal ? "real" : "companion"} />
            ))}
          </div>
        </div>
      </header>

      <div className="layout">
        <aside className="panel people-panel" aria-label="Ce que font les autres">
          <div className="panel-heading">
            <span>À gauche, la présence</span>
            <h2>En ce moment, on avance sur…</h2>
          </div>

          <div className="people-list">
            {realIntentions.map((item, index) => (
              <article className="person real-person" key={`${item.ts}-${index}`}>
                <div className="avatar" aria-hidden="true">{item.text.trim().charAt(0).toUpperCase() || "•"}</div>
                <div>
                  <p>{item.text}</p>
                  <small><b>{MODE_LABELS[item.mode]}</b> · personne réelle, anonyme</small>
                </div>
                <span className="live-dot" aria-label="En session" />
              </article>
            ))}

            {companions.map((companion, index) => (
              <article className="person companion-person" key={`${companion.text}-${index}`}>
                <div className="avatar soft" aria-hidden="true">✿</div>
                <div>
                  <p>{companion.text}</p>
                  <small><b>{MODE_LABELS[companion.mode]}</b> · {companion.minutes} min · compagnon d'ambiance</small>
                </div>
              </article>
            ))}
          </div>

          <p className="honesty-note">
            Les compagnons d'ambiance gardent la pièce vivante quand tu es le premier.
            Ils sont toujours étiquetés et ne remplacent jamais le compteur réel.
          </p>
        </aside>

        <section className="panel session-panel" aria-label="Ta session">
          <div className="panel-heading center">
            <span>Au centre, ta session</span>
            <h2>{running ? "Tu es dedans." : "Prêt quand tu l'es."}</h2>
          </div>

          <div className="timer-wrap">
            <div className="timer" aria-label={`Temps restant ${mm} minutes ${ss} secondes`}>{mm}:{ss}</div>
            <p className="quote">{running ? QUOTES[quoteIndex] : "Une intention courte, une durée, puis on commence."}</p>
          </div>

          <div className="progress-block">
            <div className="progress-labels">
              <span>{running ? `${Math.floor(elapsed / 60)} min écoulées` : "Départ"}</span>
              <strong>{Math.round(progress)}%</strong>
              <span>{duration} min</span>
            </div>
            <div className="progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}>
              <div className="progress-fill" style={{ width: `${progress}%` }} />
              <span className="progress-leaf" style={{ left: `${progress}%` }} aria-hidden="true">❧</span>
            </div>
            <p>La ligne avance avec toi, minute après minute.</p>
          </div>

          <fieldset disabled={running}>
            <legend>Mode</legend>
            <div className="choice-row">
              {(Object.keys(MODE_LABELS) as Mode[]).map((item) => (
                <button key={item} type="button" className={mode === item ? "choice selected" : "choice"} onClick={() => setMode(item)}>
                  {MODE_LABELS[item]}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset disabled={running}>
            <legend>Durée</legend>
            <div className="choice-row durations">
              {DURATIONS.map((item) => (
                <button key={item} type="button" className={duration === item ? "choice selected" : "choice"} onClick={() => { setDuration(item); setSecondsLeft(item * 60); }}>
                  {item} min
                </button>
              ))}
            </div>
          </fieldset>

          <label className="intention-label" htmlFor="intention">Ton intention, en une ligne</label>
          <input id="intention" type="text" maxLength={90} placeholder="Ex. : réviser le chapitre 4" value={intention} onChange={(e) => setIntention(e.target.value)} disabled={running} />
          <p className="microcopy">Visible anonymement pendant 2 heures. Pas de lien, pas de contact.</p>

          {!running ? (
            <button className="primary" type="button" onClick={start}>Entrer en session <span aria-hidden="true">→</span></button>
          ) : (
            <button className="primary stop" type="button" onClick={() => stop(false)}>Quitter doucement</button>
          )}
          <p className="stats">Sur cet appareil : {stats.sessions} session(s) terminée(s), {stats.minutes} minutes.</p>
        </section>

        <aside className="side-stack" aria-label="Musique et encouragements">
          <section className="panel music-panel">
            <div className="panel-heading">
              <span>À droite, le son</span>
              <h2>Une ambiance pour rester</h2>
            </div>
            <div className="sound-list">
              {SOUNDS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={audio.sound === item.id && audio.playing ? "sound active" : "sound"}
                  onClick={() => void audio.start(item.id)}
                  aria-pressed={audio.sound === item.id && audio.playing}
                >
                  <span className="sound-icon" aria-hidden="true">{item.icon}</span>
                  <span><b>{item.label}</b><small>{item.detail}</small></span>
                  <span aria-hidden="true">{audio.sound === item.id && audio.playing ? "●" : "▶"}</span>
                </button>
              ))}
            </div>
            <div className="volume-row">
              <button type="button" className="pause" onClick={audio.pause} disabled={!audio.playing}>Pause</button>
              <label htmlFor="volume">Volume</label>
              <input id="volume" type="range" min={0} max={100} value={audio.volume} onChange={(e) => audio.changeVolume(Number(e.target.value))} />
            </div>
            <p className="microcopy">Sons générés sur ton appareil : aucun fichier à charger, rien à payer, rien à héberger.</p>
          </section>

          <section className="panel cheer-panel">
            <div className="panel-heading">
              <span>Un geste simple</span>
              <h2>Encourager, en un tap</h2>
            </div>
            <div className="cheer-grid">
              {CHEERS.map((cheerText) => (
                <button key={cheerText} type="button" onClick={() => void cheer(cheerText)}>{cheerText}</button>
              ))}
            </div>
            <div className="cheer-feed" aria-live="polite">
              {encouragements.length > 0 ? encouragements.map((item, index) => (
                <p key={`${item.ts}-${index}`}>“{item.text}” <small>· encouragement réel</small></p>
              )) : (
                <p>“On avance ensemble.” <small>· message d'ambiance</small></p>
              )}
            </div>
          </section>

          <section className="breath-card">
            <span aria-hidden="true">❧</span>
            <p>Respire. Reviens à la ligne. Une minute à la fois.</p>
          </section>
        </aside>
      </div>

      <footer>
        Aucun compte, aucun nom, aucun chat. Les intentions réelles disparaissent après 2 heures.
      </footer>
    </main>
  );
}
