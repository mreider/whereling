import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { highlights, initialsError, shareOf, TOP, type Board } from "../shared/board";
import { countryName } from "../shared/countries";
import { found } from "../shared/engine";
import type { Api, DayView } from "./api";
import { More } from "./More";
import { lookOf, moodOf, Shape, Trophy, Whereling, WING } from "./parts";
import { Count, fly, still } from "./Showcase";
import { useGap, WorldMap, type Mark, type Tag } from "./WorldMap";

interface Stage { w: number; h: number }
const SQUARE = ["", "🟦", "🟩", "🟪", "🟨"];
/** How long each screen stays before the next one, while nobody touches anything. */
const SCORES_MS = 12_000, BEAT_MS = 850, HOLD_MS = 5_000;
/** The last letters used here, to save typing them again tomorrow. */
const letters = {
  read: () => { try { return localStorage.getItem("initials") ?? ""; } catch { return ""; } },
  write: (s: string) => { try { localStorage.setItem("initials", s); } catch {} },
};
const nth = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;

/**
 * The end of the day. First the player signs with three letters. After that the screen goes round by itself,
 * like an arcade machine nobody is playing: the high scores, then each of the five answers.
 */
export function End({ day, api, stage, onReload }: { day: DayView; api: Api; stage: Stage; onReload: () => void }) {
  const [board, setBoard] = useState<Board>();
  const [error, setError] = useState("");
  /** 0 is the scores, 1 to 5 the answers. */
  const [stop, setStop] = useState(0);
  const [auto, setAuto] = useState(!still());
  const [skipped, setSkipped] = useState(false);
  const [signedNow, setSignedNow] = useState(false);
  const box = useRef<HTMLElement>(null);

  const load = () => { setError(""); api.board(day.day).then(setBoard, (e: Error) => setError(e.message)); };
  useEffect(load, []);
  useEffect(() => {
    // Someone who comes back to an open page sees the newest scores.
    const back = () => document.visibilityState === "visible" && api.board(day.day).then(setBoard, () => {});
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, []);

  const signing = !!board && !board.me.initials && !skipped;
  const view = day.rounds[stop - 1];
  const shown = useMemo(() => (board && view ? highlights(view.reveal!, view.round, board.rounds[stop - 1]!.picks) : []), [board, stop]);
  const lasts = stop ? BEAT_MS * (shown.length + 1) + HOLD_MS : SCORES_MS;
  const running = auto && !!board && !signing;
  useEffect(() => {
    if (!running) return;
    const t = setTimeout(() => setStop((stop + 1) % (day.rounds.length + 1)), lasts);
    return () => clearTimeout(t);
  }, [running, stop, lasts]);

  const go = (to: number) => { setAuto(false); setStop((to + day.rounds.length + 1) % (day.rounds.length + 1)); };
  const sign = async (initials: string) => {
    const b = await api.sign(day.day, initials);
    letters.write(initials);
    setSignedNow(true);
    setBoard(b);
  };
  /** Everything the player found today lights up behind the scores. */
  const all = useMemo<Mark[]>(() => {
    const best = new Map<string, Mark>();
    for (const r of day.rounds) for (const g of found(r.round)) if (!best.has(g.code) || best.get(g.code)!.look < lookOf(g)) best.set(g.code, { code: g.code, look: lookOf(g) });
    return [...best.values()];
  }, [day]);

  return (
    <section
      class={`end ${stop ? "tour" : signing ? "signing" : "scores"}`} ref={box} aria-label="The day is done"
      onKeyDown={(e) => {
        // Anyone using the keys sets the pace.
        if (!signing && e.key !== "Shift" && !(e.target as Element).closest?.(".pace")) setAuto(false);
        const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (step && !(signing && !stop) && !(e.target as Element).closest?.("dialog")) go(stop + step);
      }}
    >
      {!stop && <WorldMap wing="gone" marks={all} frame={[]} stage={stage} view={{ x: 0, y: 0, w: stage.w, h: stage.h }} wide={false} />}
      <nav class="reel" aria-label="Scores and answers">
        {[...Array(day.rounds.length + 1).keys()].map((i) => {
          const r = day.rounds[i - 1];
          return (
            <button key={i} class={i === stop ? "on" : ""} aria-current={i === stop ? "true" : undefined} aria-label={r ? `${WING[r.question.wing].name}: the answers` : "High scores"} onClick={() => go(i)}>
              {r ? <Whereling wing={r.question.wing} mood={moodOf(r.round, false)} score={i === stop ? r.round.score : 0} /> : <Trophy />}
              <span class="bar"><i key={`${running}${stop}`} class={i === stop ? (running ? "run" : "full") : ""} style={{ animationDuration: `${lasts}ms` }} /></span>
            </button>
          );
        })}
        {!signing && board && (
          <button class="pace" aria-label={auto ? "Pause the tour" : "Play the tour"} onClick={() => setAuto(!auto)}>
            <svg viewBox="0 0 8 8" aria-hidden="true" shape-rendering="crispEdges"><path d={auto ? "M1 1h2v6H1zM5 1h2v6H5z" : "M2 0h1v1h1v1h1v1h1v2H5v1H4v1H3v1H2z"} fill="currentColor" /></svg>
          </button>
        )}
      </nav>
      {error ? <p class="error" role="alert">{error}<button class="go" onClick={load}>Try again</button></p>
        : !board ? <p class="unseen" role="status">Loading the scores</p>
        : view ? <Answer key={stop} day={day} at={stop - 1} board={board} shown={shown} stage={stage} onRead={() => setAuto(false)} />
        : signing ? <Sign board={board} onSign={sign} onSkip={() => setSkipped(true)} />
        : <Scores board={board} day={day} api={api} fresh={signedNow} onLanded={() => setSignedNow(false)} onSign={() => setSkipped(false)} onReload={onReload} part={(s) => box.current?.querySelectorAll(s) ?? []} />}
    </section>
  );
}

/** Three letters, the way the old machines asked for them. Works by touch, mouse, arrows or typing. */
const ALPHABET = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
function Sign({ board, onSign, onSkip }: { board: Board; onSign: (s: string) => Promise<void>; onSkip: () => void }) {
  const [text, setText] = useState(letters.read);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pad = useRef<HTMLDivElement>(null);
  const latest = useRef(text);
  const set = (s: string) => { latest.current = s; setText(s); setError(""); };
  const add = (l: string) => latest.current.length < 3 && set(latest.current + l);
  const back = () => set(latest.current.slice(0, -1));
  const done = async () => {
    const bad = initialsError(latest.current);
    if (bad) return setError(bad);
    if (busy) return;
    setBusy(true);
    await onSign(latest.current).catch((e: Error) => { setError(e.message); setBusy(false); });
  };
  const keys = () => [...pad.current!.querySelectorAll<HTMLButtonElement>("button")];
  // Before the screen is drawn, so that typing three letters and Enter always works.
  useLayoutEffect(() => { keys()[text.length === 3 ? 27 : 0]!.focus({ preventScroll: true }); }, [text.length === 3]);
  const { me } = board, listed = board.top.length < TOP || me.score > board.top.at(-1)!.score;
  return (
    <div
      class="sign"
      onKeyDown={(e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (/^[a-z]$/i.test(e.key)) return e.repeat ? undefined : add(e.key.toUpperCase());
        if (e.key === "Backspace") { e.preventDefault(); return back(); }
        if (e.key === "Enter" && e.repeat) return e.preventDefault();
        const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 }[e.key], list = keys(), at = list.indexOf(document.activeElement as HTMLButtonElement);
        if (step && at >= 0) { e.preventDefault(); list[(at + step + 28) % 28]!.focus(); }
      }}
    >
      <div class="result">
        <h1>{listed ? "New high score" : "Your score"}</h1>
        <p class="sum"><Tally to={me.score} /><span class="unseen"> points</span></p>
        <p class="ask-for" id="ask-for">Enter your initials</p>
        <p class="cells" aria-live="polite" aria-label={text ? `Initials: ${[...text].join(" ")}` : "No letters yet"}>
          {[0, 1, 2].map((i) => <span key={`${i}${text[i] ?? ""}`} class={text[i] ? "set" : i === text.length ? "now" : ""} aria-hidden="true">{text[i] ?? "_"}</span>)}
        </p>
        {error && <p class="oops" role="alert">{error}</p>}
      </div>
      <div class="pad" ref={pad} role="group" aria-labelledby="ask-for">
        {ALPHABET.map((l) => <button aria-disabled={text.length === 3} onClick={() => add(l)}>{l}</button>)}
        <button class="back" aria-label="Delete a letter" onClick={back}>
          <svg viewBox="0 0 9 7" aria-hidden="true" shape-rendering="crispEdges"><path d="M3 0h1v2h5v3H4v2H3V6H2V5H1V4H0V3h1V2h1V1h1z" fill="currentColor" /></svg>
        </button>
        <button class="fin" aria-disabled={text.length < 3 || busy} onClick={done}>End</button>
      </div>
      <button class="skip" onClick={onSkip}>No thanks</button>
    </div>
  );
}
/** Runs up from nothing when it first appears. */
function Tally({ to }: { to: number }) {
  const [n, set] = useState(still() ? to : 0);
  useEffect(() => { const t = setTimeout(() => set(to), 250); return () => clearTimeout(t); }, [to]);
  return <Count to={n} />;
}

function Scores({ board, day, api, fresh, onLanded, onSign, onReload, part }: {
  board: Board; day: DayView; api: Api; fresh: boolean; onLanded: () => void; onSign: () => void; onReload: () => void; part: (s: string) => ArrayLike<Element>;
}) {
  const { me, top } = board;
  const listed = top.some((r) => r.me);
  const [joined] = useState(fresh);
  const date = api.solo ? api.solo.label() : new Date(`${day.day}T00:00Z`).toLocaleDateString("en", { day: "numeric", month: "short", timeZone: "UTC" });
  useEffect(() => {
    if (!fresh) return;
    onLanded();
    // The five throw their points into the player's new row.
    const t = setTimeout(() => {
      const row = part(".row.me")[0] ?? null;
      [...Array.from(part(".reel .whereling"))].forEach((pet, i) => fly(pet, row, day.rounds[i]!.round.score, i % 2 ? "#ff86d4" : "#ffd23f"));
    }, 950);
    return () => clearTimeout(t);
  }, []);
  const line = (place: string, initials: string, score: number | null, mine: boolean, i: number) => (
    <li key={place} class={`row ${mine ? "me" : ""} ${score === null ? "free" : ""}`} style={{ "--i": i }} aria-hidden={score === null ? "true" : undefined}>
      <span class="place">{place}</span><span class="who">{initials}{mine && <span class="unseen"> (you)</span>}</span><b>{score ?? "0"}</b>
    </li>
  );
  return (
    <div class={`list ${joined ? "joined" : ""}`}>
      <h1>High scores <small>{date}</small></h1>
      <ol class="rows">{Array.from({ length: TOP }, (_, i) => line(nth(i + 1), top[i]?.initials ?? "---", top[i]?.score ?? null, !!top[i]?.me, i))}</ol>
      {!listed && <ol class="rows below">{line(nth(me.rank), me.initials ?? "YOU", me.score, true, TOP)}</ol>}
      <dl class="facts">
        <div><dt>Players</dt><dd>{board.players}</dd></div>
        <div><dt>Average</dt><dd>{board.average}</dd></div>
        <div><dt>You beat</dt><dd>{me.beat === null ? "-" : `${me.beat}%`}</dd></div>
      </dl>
      <div class="buttons">
        {!me.initials && <button class="go add" onClick={onSign}>Add initials</button>}
        <Share day={day} api={api} date={date} />
        {api.solo && <button class="go" onClick={() => { api.solo!.next(); onReload(); }}>Set {api.solo.other()}</button>}
      </div>
      {api.solo ? <p class="soon">The other players are made up for this test.</p> : <Soon day={day.day} onReload={onReload} />}
    </div>
  );
}

/** Counts down to the next five. */
function Soon({ day, onReload }: { day: string; onReload: () => void }) {
  const end = Date.parse(`${day}T00:00Z`) + 86_400_000;
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const s = Math.ceil((end - now) / 1000);
  if (s <= 0) return <button class="go new" onClick={onReload}>Play the new five</button>;
  const two = (n: number) => String(Math.floor(n)).padStart(2, "0");
  return <p class="soon">New five in <time>{two(s / 3600)}:{two((s / 60) % 60)}:{two(s % 60)}</time></p>;
}

function Share({ day, api, date }: { day: DayView; api: Api; date: string }) {
  const [copied, setCopied] = useState("");
  const share = async () => {
    const rows = day.rounds.map((r) => WING[r.question.wing].emoji + r.round.guesses.map((g) => (g.level ? SQUARE[g.level] : g.kind === "disputed" ? "⬜" : "⬛")).join(""));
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
  return <button class="go share" onClick={share}>{copied || "Share"}</button>;
}

/** One answer, after the game: the countries light up one at a time, each with how many people named it. */
function Answer({ day, at, board, shown, stage, onRead }: { day: DayView; at: number; board: Board; shown: ReturnType<typeof highlights>; stage: Stage; onRead: () => void }) {
  const view = day.rounds[at]!, { question: q, round } = view, reveal = view.reveal!;
  const everyone = board.rounds[at]!;
  const [step, setStep] = useState(still() ? shown.length + 1 : 0);
  const [more, setMore] = useState(false);
  useEffect(() => {
    if (step > shown.length) return;
    const t = setTimeout(() => setStep(step + 1), step ? BEAT_MS : 500);
    return () => clearTimeout(t);
  }, [step]);
  const lookFor = (e: (typeof shown)[number]): Mark["look"] => (e.kind === "found" ? (`level${e.level}` as Mark["look"]) : e.kind);
  const marks = useMemo<Mark[]>(() => {
    const lit = shown.slice(0, step), named = new Set(lit.map((e) => e.code));
    // Once the talked-about ones are lit, all the rest follow.
    const rest = step > shown.length ? reveal.countries.filter((c) => !named.has(c.code)).map((c): Mark => ({ code: c.code, look: `level${c.level}` as Mark["look"] })) : [];
    return [...rest, ...lit.map((e): Mark => ({ code: e.code, look: lookFor(e), mine: true }))];
  }, [step]);
  // A wrong guess on the far side of the world should not make everything small.
  const frame = useMemo(() => [...new Set([...reveal.countries.map((c) => c.code), ...shown.filter((e) => e.kind !== "miss").map((e) => e.code)])], []);
  const tags: Tag[] = useMemo(() => shown.map((e, i) => ({ code: e.code, text: shareOf(e.count, board.players), look: lookFor(e), on: i < step })), [step]);
  const [gap, view_] = useGap(stage, []);
  return (
    <>
      <WorldMap wing={q.wing} marks={marks} frame={frame} tags={tags} stage={stage} view={view_} wide />
      <div class={`answer ${q.wing}`}>
        <h1>{q.question}</h1>
        <div class="still"><img src={`${import.meta.env.BASE_URL}art/${q.image.file}.webp`} alt={q.image.alt} width="640" height="640" /></div>
        <dl class="facts">
          <div><dt>You</dt><dd>{round.score}</dd></div>
          <div><dt>Average</dt><dd>{everyone.average}</dd></div>
          <div><dt>All 3 right</dt><dd>{shareOf(everyone.allRight, board.players)}</dd></div>
        </dl>
        <div class="gap" ref={gap} />
        <ol class="shares" aria-label="How many players named each country">
          {shown.map((e, i) => (
            <li key={e.code} class={`${lookFor(e)} ${i < step ? "lit" : ""} ${e.mine ? "mine-too" : ""}`}>
              {/* A full bar stops short of the number. */}
              <i style={{ width: i < step ? `${Math.min(100, (e.count / board.players) * 100) * 0.8}%` : 0 }} />
              <Shape look={lookFor(e)} />
              <span class="name">{countryName(e.code)}</span>
              <small>{e.mine ? "You" : e.note}</small>
              <b>{shareOf(e.count, board.players)}</b>
            </li>
          ))}
        </ol>
        <button class="go all" aria-haspopup="dialog" onClick={() => { onRead(); setMore(true); }}>All the answers</button>
      </div>
      {more && <More view={view} reveal={reveal} onClose={() => setMore(false)} />}
    </>
  );
}
