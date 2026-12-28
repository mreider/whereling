import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { countryName, type Choice } from "../shared/countries";
import { found, LEVELS, RULES, spent, type Reveal, type Round, type RoundView } from "../shared/engine";
import type { Wing } from "../shared/schema";
import type { Api, DayView } from "./api";
import { CountryInput } from "./CountryInput";
import { Picture, type Beat } from "./Picture";
import { WorldMap, type Box, type Mark } from "./WorldMap";

const WING: Record<Wing, { name: string; emoji: string }> = {
  animals: { name: "Animal", emoji: "🦊" },
  plants: { name: "Plant", emoji: "🌱" },
  earth: { name: "Earth", emoji: "💎" },
  gone: { name: "Gone", emoji: "🐚" },
  invaders: { name: "Invader", emoji: "🦠" },
};
/** One shape and color for each kind of answer, on chips, the map and the score card. */
const SHAPE: Record<string, string> = {
  level1: "M3 3h10v10H3z",
  level2: "M8 0l8 8-8 8-8-8z",
  level3: "M6 0h4v6h6v4h-6v6H6v-6H0V6h6z",
  level4: "M8 0l2 5 5-3-3 5 4 1-4 1 3 5-5-3-2 5-2-5-5 3 3-5-4-1 4-1-3-5 5 3z",
  disputed: "M2 4h12v3H2zM2 9h12v3H2z",
  miss: "M3 0l5 5 5-5 3 3-5 5 5 5-3 3-5-5-5 5-3-3 5-5-5-5z",
};
const Shape = ({ look }: { look: string }) => <svg class={`shape ${look}`} width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d={SHAPE[look]} /></svg>;
const lookOf = (g: Round["guesses"][number]): Mark["look"] => (g.kind === "found" ? (`level${g.level}` as Mark["look"]) : g.kind);

/** The visible part of the window. On phones this shrinks when the keyboard opens. */
function useStage() {
  const read = () => {
    const v = window.visualViewport;
    return { w: Math.round(v?.width ?? innerWidth), h: Math.round(v?.height ?? innerHeight), top: Math.round(v?.offsetTop ?? 0) };
  };
  const [s, set] = useState(read);
  useEffect(() => {
    const go = () => set(read());
    const v = window.visualViewport;
    for (const t of [v, window]) t?.addEventListener("resize", go);
    v?.addEventListener("scroll", go);
    return () => {
      for (const t of [v, window]) t?.removeEventListener("resize", go);
      v?.removeEventListener("scroll", go);
    };
  }, []);
  return s;
}

type Mood = "waiting" | "playing" | "done" | "sad";
function Whereling({ wing, mood, score = 0 }: { wing: Wing; mood: Mood; score?: number }) {
  const file = mood === "waiting" ? `${wing}-waiting` : mood === "sad" ? `${wing}-lost` : wing;
  const shine = mood === "done" ? (score >= 100 ? "gold" : score >= 40 ? "bright" : "") : "";
  return <img class={`whereling ${mood} ${shine}`} src={`${import.meta.env.BASE_URL}pets/${file}.png`} alt="" width="18" height="18" />;
}
const moodOf = (r: Round, current: boolean): Mood => (r.status !== "open" ? (r.score ? "done" : "sad") : current ? "playing" : "waiting");

export function App({ api }: { api: Api }) {
  const stage = useStage();
  const [day, setDay] = useState<DayView>();
  const [at, setAt] = useState(0);
  const [error, setError] = useState("");

  const open = (d: DayView) => {
    setDay(d);
    const next = d.rounds.findIndex((r) => r.round.status === "open");
    setAt(next < 0 ? d.rounds.length : next);
  };
  const start = () => { setError(""); return api.today().then(open, (e: Error) => setError(e.message)); };
  useEffect(() => void start(), []);

  const size = stage.w >= 760 ? "desk" : stage.h < 600 ? "phone compact" : stage.h < 760 ? "phone snug" : "phone";
  const style = { top: `${stage.top}px`, height: `${stage.h}px` };
  if (!day)
    return <main class={`stage ${size}`} style={style}>{error && <p class="wait" role="alert">{error}<button class="go" onClick={start}>Try again</button></p>}</main>;

  const view = day.rounds[at];
  const next = () => {
    const i = day.rounds.findIndex((r) => r.round.status === "open");
    setAt(i < 0 ? day.rounds.length : i);
  };
  return (
    <main class={`stage ${size} ${view?.question.wing ?? "final"} ${stage.h < 430 ? "tight" : size === "desk" && stage.h < 620 ? "short" : ""}`} style={style}>
      <header class="top">
        <p class="logo">Whereling</p>
        <nav class="hud" aria-label="Today's five">
          {day.rounds.map((r, i) => {
            const mood = moodOf(r.round, i === at);
            return (
              <button
                disabled={mood === "waiting"} aria-current={i === at ? "step" : undefined} onClick={() => setAt(i)}
                aria-label={`${WING[r.question.wing].name}: ${r.round.status !== "open" ? `${r.round.score} points` : mood}`}
              >
                <Whereling wing={r.question.wing} mood={mood} score={r.round.score} />
              </button>
            );
          })}
        </nav>
        <p class="total"><span class="unseen">Points today:</span>{day.score}</p>
      </header>
      {view ? (
        <Play key={view.question.id} view={view} at={at} day={day} api={api} stage={stage} size={size} onDay={setDay} onNext={next} upNext={day.rounds.find((r) => r.round.status === "open")?.question.wing} />
      ) : (
        <End day={day} api={api} stage={stage} onReload={start} />
      )}
    </main>
  );
}

interface PlayProps {
  at: number;
  view: RoundView;
  day: DayView;
  api: Api;
  stage: { w: number; h: number };
  size: string;
  upNext?: Wing;
  onDay: (d: DayView) => void;
  onNext: () => void;
}
function Play({ view, at, day, api, stage, size, upNext, onDay, onNext }: PlayProps) {
  const { question: q, round, reveal } = view;
  const isOpen = round.status === "open";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [said, setSaid] = useState("");
  const [beat, setBeat] = useState<Beat>();
  const [rule, setRule] = useState(false);
  const [more, setMore] = useState(false);
  /** The last answer plays out before the answers light up. */
  const [settled, setSettled] = useState(!isOpen);
  useEffect(() => {
    if (isOpen || settled) return;
    const t = setTimeout(() => setSettled(true), 1200);
    return () => clearTimeout(t);
  }, [isOpen, settled]);
  const showing = !isOpen && settled;

  const nextButton = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (showing) nextButton.current?.focus({ preventScroll: true }); }, [showing]);

  const run = async (move: () => Promise<DayView>, then: (d: DayView, r: Round) => void) => {
    setBusy(true);
    setError("");
    try {
      const d = await move();
      then(d, d.rounds.find((x) => x.question.id === q.id)!.round);
      onDay(d);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const pick = (c: Choice) =>
    run(() => api.guess(day.day, q.id, c.code), (d, r) => {
      const name = countryName(c.code);
      const via = c.place ? `${c.place} counts for ${name}. ` : "";
      const g = r.guesses.find((x) => x.code === c.code)!;
      setBeat((b) => ({ kind: d.kind === "found" || d.kind === "miss" ? d.kind : "same", points: g.points ?? 0, n: (b?.n ?? 0) + 1 }));
      const left = RULES.tries - spent(r).length;
      const after = r.status === "open" ? `${left} ${left === 1 ? "try" : "tries"} left.` : `The round is over with ${r.score} points.`;
      setSaid(
        via +
          (d.kind === "repeat" ? `You already named ${name}.`
          : d.kind === "disputed" ? `${name} is disputed, so it uses no try.`
          : d.kind === "miss" ? `Not ${name}. ${after}`
          : `Yes, ${name}. ${LEVELS[g.level!]}, plus ${g.points}. ${after}`),
      );
    });
  const marks = useMemo<Mark[]>(() => {
    const mine: Mark[] = round.guesses.map((g) => ({ code: g.code, look: lookOf(g), mine: true }));
    const named = new Set(mine.map((m) => m.code));
    const rest: Mark[] = showing ? reveal!.countries.filter((c) => !named.has(c.code)).map((c) => ({ code: c.code, look: `level${c.level}` as Mark["look"] })) : [];
    return [...rest, ...mine];
  }, [round, showing]);

  // The gap the layout leaves free is where the camera points.
  const gap = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Box>({ x: 0, y: stage.h * 0.3, w: stage.w, h: stage.h * 0.4 });
  useLayoutEffect(() => {
    const el = gap.current!;
    const measure = () => {
      const r = el.getBoundingClientRect(), o = el.closest(".stage")!.getBoundingClientRect();
      setBox({ x: r.x - o.x, y: r.y - o.y, w: r.width, h: r.height });
    };
    measure();
    const seen = new ResizeObserver(measure);
    seen.observe(el);
    return () => seen.disconnect();
  }, [showing, size, stage.w, stage.h]);

  return (
    <>
      <WorldMap wing={q.wing} marks={marks} stage={stage} view={box} wide={showing} />
      <article class={`play ${showing ? "showing" : ""}`}>
        <header class="bubble" key={showing ? "fact" : "ask"} style={{ "--at": at - 2 }}>
          <h1 id="question" class={showing ? "unseen" : ""}>{q.question}</h1>
          {showing ? <p class="fact">{reveal!.fact.text}</p> : <button class="tag" aria-expanded={rule} onClick={() => setRule(!rule)}>{q.tag}</button>}
          {!showing && <p id="rule" class={rule ? "rule" : "unseen"}>{q.rule}</p>}
        </header>
        <Picture file={q.image.file} alt={q.image.alt} score={round.score} right={found(round).length} done={!isOpen} beat={beat} />
        <div class="gap" ref={gap} />
        <ul class="slots" aria-label="Your answers">
          {round.guesses.map((g) => (
            <li key={g.code} class={lookOf(g)}><Shape look={lookOf(g)} />{countryName(g.code)}<span class="unseen">{g.kind === "found" ? `${LEVELS[g.level!]}, ${g.points} points` : g.kind === "miss" ? "wrong" : "disputed"}</span></li>
          ))}
          {isOpen && Array.from({ length: RULES.tries - spent(round).length }, () => <li class="free"><span class="unseen">Free try</span></li>)}
        </ul>
        {!showing && <CountryInput used={round.guesses.map((g) => g.code)} busy={busy || !isOpen} onPick={pick} />}
        {showing && (
          <div class="onward">
            <button class="info" aria-label="Every country, sources and picture credit" onClick={() => setMore(true)}>i</button>
            <button class="go next" ref={nextButton} aria-label={upNext ? `Next: ${WING[upNext].name}` : "See your score"} onClick={onNext}>
              <svg width="28" height="28" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 1h2v1h2v1h2v1h1v2H8v1H6v1H4v1H2z" /></svg>
              {upNext && <Whereling wing={upNext} mood="done" />}
            </button>
          </div>
        )}
      </article>
      <p class="unseen" role="status">{said}</p>
      {error && <p class="error" role="alert">{error}</p>}
      {more && <More view={view} reveal={reveal!} onClose={() => setMore(false)} />}
    </>
  );
}

/** Everything else there is to know, one tap away. */
function More({ view, reveal, onClose }: { view: RoundView; reveal: Reveal; onClose: () => void }) {
  const { question: q, round } = view;
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => box.current!.showModal(), []);
  const mine = new Set(found(round).map((g) => g.code));
  const missed = round.guesses.filter((g) => g.kind === "miss");
  const pic = reveal.image;
  return (
    <dialog ref={box} class="more" aria-labelledby="more-title" onClose={onClose} onClick={(e) => e.target === box.current && box.current!.close()}>
      <div>
        <button class="info close" aria-label="Close" onClick={() => box.current!.close()}>×</button>
        <h2 id="more-title">{q.name}{q.scientific && <i>{q.scientific}</i>}</h2>
        <p>{reveal.story}</p>
        {missed.map((g) => <p><b>Why not {countryName(g.code)}?</b> {reveal.ruledOut.find((c) => c.code === g.code)?.why ?? "We found no record of it there."}</p>)}
        {[4, 3, 2, 1].map((level) => {
          const list = reveal.countries.filter((c) => c.level === level);
          if (!list.length) return null;
          return (
            <section>
              <h3 class={`level${level}`}><Shape look={`level${level}`} />{LEVELS[level]} {RULES.points[level]}</h3>
              <ul>
                {[...Map.groupBy(list, (c) => c.why ?? "")].map(([text, group]) => (
                  <li>{group.map((c, i) => <>{i > 0 && ", "}<b class={mine.has(c.code) ? "mine" : ""}>{countryName(c.code)}</b></>)}{text && <> <span>{text}</span></>}</li>
                ))}
              </ul>
            </section>
          );
        })}
        {reveal.disputed.length > 0 && (
          <section>
            <h3 class="disputed"><Shape look="disputed" />Disputed</h3>
            <ul>{[...Map.groupBy(reveal.disputed, (d) => d.why)].map(([text, group]) => <li><b>{group.map((d) => countryName(d.code)).join(", ")}</b> <span>{text}</span></li>)}</ul>
          </section>
        )}
        <section>
          <h3>Sources</h3>
          <ul>
            {reveal.sources.map((s) => <li><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a> <span>{s.license}</span></li>)}
            <li>Picture: {pic.url ? <a href={pic.url} target="_blank" rel="noreferrer">{pic.credit}</a> : pic.credit}. <span>{pic.license}. Cropped, recolored and pixelated by us.</span></li>
            <li>Map: Natural Earth. <span>Public domain. Countries are lit whole, territories included.</span></li>
          </ul>
        </section>
      </div>
    </dialog>
  );
}

const SQUARE = ["", "🟦", "🟩", "🟪", "🟨"];
function End({ day, api, stage, onReload }: { day: DayView; api: Api; stage: { w: number; h: number }; onReload: () => void }) {
  const [copied, setCopied] = useState("");
  const date = api.solo ? api.solo.label() : new Date(`${day.day}T00:00Z`).toLocaleDateString("en", { day: "numeric", month: "short", timeZone: "UTC" });
  const share = async () => {
    const rows = day.rounds.map((r) => WING[r.question.wing].emoji + spent(r.round).map((g) => (g.level ? SQUARE[g.level] : "⬛")).join(""));
    const text = [`Whereling, ${date}: ${day.score}`, ...rows, ...(api.solo ? [] : [location.origin])].join("\n");
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches && !api.solo) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        setCopied("Copied");
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") setCopied("Could not copy");
    }
  };
  return (
    <>
      <WorldMap wing="gone" marks={[]} stage={stage} view={{ x: 0, y: 0, w: stage.w, h: stage.h }} wide={false} />
      <section class="end">
        <div class="troupe">{day.rounds.map((r, i) => <span style={{ animationDelay: `${i * 0.16}s` }} class={moodOf(r.round, false)}><Whereling wing={r.question.wing} mood={moodOf(r.round, false)} score={r.round.score} /></span>)}</div>
        <h1 aria-label={`${day.score} points`}>{day.score}</h1>
        <div class="card">
          <p>Whereling · {date}</p>
          <ul>
            {day.rounds.map((r) => (
              <li aria-label={`${WING[r.question.wing].name}: ${r.round.score}`}>
                <Whereling wing={r.question.wing} mood={moodOf(r.round, false)} />
                {spent(r.round).map((g) => <Shape look={lookOf(g)} />)}
              </li>
            ))}
          </ul>
        </div>
        <button class="go share" onClick={share}>{copied || "Share"}</button>
        {api.solo && <button class="go" onClick={() => { api.solo!.next(); onReload(); }}>Play set {api.solo.other()}</button>}
      </section>
    </>
  );
}
