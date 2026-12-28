import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { countryName, type Choice } from "../shared/countries";
import { bonus, found, LEVELS, RULES, type Reveal, type Round, type RoundView } from "../shared/engine";
import type { Wing } from "../shared/schema";
import { About, Foot } from "./About";
import type { Api, DayView } from "./api";
import { CountryInput, hasMouse } from "./CountryInput";
import { lookOf, Pencil, Shape, Whereling, type Mood } from "./parts";
import { Picture } from "./Picture";
import { Key, Showcase, wordOf } from "./Showcase";
import { WorldMap, type Box, type Mark } from "./WorldMap";

const WING: Record<Wing, { name: string; emoji: string }> = {
  animals: { name: "Animal", emoji: "🦊" },
  plants: { name: "Plant", emoji: "🌱" },
  earth: { name: "Earth", emoji: "💎" },
  gone: { name: "Gone", emoji: "🐚" },
  invaders: { name: "Invader", emoji: "🦠" },
};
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

const moodOf = (r: Round, current: boolean): Mood => (r.status !== "open" ? (r.score ? "done" : "sad") : current ? "playing" : "waiting");

export function App({ api }: { api: Api }) {
  const stage = useStage();
  const [day, setDay] = useState<DayView>();
  const [at, setAt] = useState(0);
  const [error, setError] = useState("");
  /** Points already scored but not shown yet, while a round is being revealed. */
  const [hidden, setHidden] = useState<number | null>(null);
  const [about, setAbout] = useState(location.hash === "#about");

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
            const mood = i === at && hidden !== null ? "playing" : moodOf(r.round, i === at);
            return (
              <button
                disabled={mood === "waiting" || hidden !== null} aria-current={i === at ? "step" : undefined} onClick={() => setAt(i)}
                aria-label={`${WING[r.question.wing].name}: ${mood === "done" || mood === "sad" ? `${r.round.score} points` : mood}`}
              >
                <Whereling wing={r.question.wing} mood={mood} score={r.round.score} />
              </button>
            );
          })}
        </nav>
        <p class="total"><span class="unseen">Points today:</span>{day.score - (hidden ?? 0)}</p>
        <button class="ask" aria-label="About Whereling" aria-haspopup="dialog" onClick={() => setAbout(true)}>?</button>
      </header>
      {view ? (
        <Play key={view.question.id} view={view} at={at} day={day} api={api} stage={stage} size={size} onDay={setDay} onHidden={setHidden} onNext={next} upNext={day.rounds.find((r) => r.round.status === "open")?.question.wing} />
      ) : (
        <End day={day} api={api} stage={stage} onReload={start} />
      )}
      <Foot onAbout={() => setAbout(true)} />
      {about && <About onClose={() => setAbout(false)} />}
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
  onHidden: (points: number | null) => void;
  onNext: () => void;
}
/** Picks not submitted yet, one for each place, with "" for an empty one. Kept so that a reload does not lose them. */
const drafts = {
  key: (day: string, id: string) => `picks:${day}:${id}`,
  read(day: string, id: string): string[] {
    let old: string[] = [];
    try { old = JSON.parse(sessionStorage.getItem(this.key(day, id)) ?? "[]"); } catch {}
    return Array.from({ length: RULES.picks }, (_, i) => old[i] ?? "");
  },
  write(day: string, id: string, codes: string[]) {
    try { codes.some(Boolean) ? sessionStorage.setItem(this.key(day, id), JSON.stringify(codes)) : sessionStorage.removeItem(this.key(day, id)); } catch {}
  },
};

/** Pick three, submit, see what each one earned, go on. */
function Play({ view, at, day, api, stage, size, upNext, onDay, onHidden, onNext }: PlayProps) {
  const { question: q, round, reveal } = view;
  const isOpen = round.status === "open";
  const [picks, setPicks] = useState(() => (isOpen ? drafts.read(day.day, q.id) : []));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [said, setSaid] = useState("");
  const [rule, setRule] = useState(false);
  const [more, setMore] = useState(false);
  /** After submitting, the points are shown off first. Then come the map and the fact. */
  const [settled, setSettled] = useState(!isOpen);
  const showing = !isOpen && settled;
  /** The place the player chose to fill or change. Otherwise the first empty one is next. */
  const [chosen, setChosen] = useState<number | null>(null);
  const slot = chosen ?? picks.indexOf("");
  const filled = picks.filter(Boolean);
  /** All three are in and none is being changed. */
  const full = isOpen && slot < 0;
  const changing = isOpen && picks[slot] ? countryName(picks[slot]!) : "";
  /** On a big screen a country can also be clicked on the map, which puts its name in the box. */
  const [clicked, setClicked] = useState<{ name: string } | null>(null);
  const canClick = isOpen && !busy && size === "desk";
  const extra = isOpen ? 0 : bonus(round);
  const finish = () => { onHidden(null); setSettled(true); };
  useEffect(() => () => onHidden(null), []);

  const submitButton = useRef<HTMLButtonElement>(null), nextButton = useRef<HTMLButtonElement>(null);
  // Before the screen is drawn, so that no key press can land in between.
  useLayoutEffect(() => { if (showing) nextButton.current?.focus({ preventScroll: true }); }, [showing]);
  useLayoutEffect(() => { if (full) submitButton.current?.focus({ preventScroll: true }); }, [full]);

  const choose = (codes: string[]) => {
    setPicks(codes);
    drafts.write(day.day, q.id, codes);
  };
  const pick = (c: Choice) => {
    const name = countryName(c.code), via = c.place ? `${c.place} counts for ${name}. ` : "";
    setClicked(null);
    if (picks[slot] === c.code) return keep();
    if (picks.includes(c.code)) return setSaid(`${via}You already picked ${name}.`);
    const now = picks.map((x, i) => (i === slot ? c.code : x)), left = now.filter((x) => !x).length;
    choose(now);
    setChosen(null);
    setSaid(`${via}${name} picked. ${left ? `${left} more.` : "Submit, or change a pick."}`);
  };
  /** Stops changing a pick, and leaves it as it was. */
  const keep = () => {
    setChosen(null);
    setClicked(null);
    if (changing) setSaid(`${changing} stays.`);
  };
  /** A press on a place: fill it or change it. A second press leaves it alone. */
  const press = (i: number) => {
    if (picks[i] && i === chosen) return keep();
    setChosen(i);
    setClicked(null);
    setSaid(picks[i] ? `Changing ${countryName(picks[i]!)}. Type another country.` : `Pick ${i + 1}.`);
    document.getElementById("country")?.focus();
  };
  const click = (code: string) => {
    const mine = picks.indexOf(code);
    if (mine >= 0 && mine !== slot) press(mine);
    else if (!full) setClicked({ name: countryName(code) });
  };
  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const d = await api.submit(day.day, q.id, picks);
      const r = d.rounds.find((x) => x.question.id === q.id)!.round;
      drafts.write(day.day, q.id, []);
      onHidden(r.score);
      onDay(d);
      const each = r.guesses.map((g) => `${countryName(g.code)}: ${wordOf(g)}, ${g.points ?? 0} points.`);
      setSaid([...each, ...(bonus(r) ? [`Every country found, ${bonus(r)} extra.`] : []), `${r.score} points this round.`].join(" "));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  /** One card for each pick: empty, picked, or scored. */
  const cards = isOpen ? filled.map((code) => ({ code, scored: undefined })) : round.guesses.map((g) => ({ code: g.code, scored: showing ? g : undefined }));
  const marks = useMemo<Mark[]>(() => {
    const mine: Mark[] = cards.map((c) => ({ code: c.code, look: c.scored ? lookOf(c.scored) : "pick", mine: true }));
    const named = new Set(mine.map((m) => m.code));
    const rest: Mark[] = showing ? reveal!.countries.filter((c) => !named.has(c.code)).map((c) => ({ code: c.code, look: `level${c.level}` as Mark["look"] })) : [];
    return [...rest, ...mine];
  }, [round, picks, showing]);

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
      <WorldMap wing={q.wing} marks={marks} stage={stage} view={box} wide={showing} onClick={canClick ? click : undefined} />
      <article class={`play ${showing ? "showing" : isOpen ? "" : "away"}`}>
        <header class="bubble" key={showing ? "fact" : "ask"} style={{ "--at": at - 2 }}>
          <h1 id="question" class={showing ? "unseen" : ""}>{q.question}</h1>
          {showing ? <p class="fact">{reveal!.fact.text} <button class="read" aria-label="Read more about your answers" aria-haspopup="dialog" onClick={() => setMore(true)}>Read more</button></p> : <button class="tag" aria-expanded={rule} onClick={() => setRule(!rule)}>{q.tag}</button>}
          {!showing && <p id="rule" class={rule ? "rule" : "unseen"}>{q.rule}</p>}
        </header>
        <Picture file={q.image.file} alt={q.image.alt} score={showing ? round.score : null} picks={isOpen ? filled.length : RULES.picks} done={showing} />
        <div class="gap" ref={gap} />
        <ul class="slots" aria-label="Your picks">
          {isOpen && picks.map((code, i) => (
            <li key={`${i}${code}`} class={`${code ? "picked" : "free"} ${i === slot ? "now" : ""}`}>
              <button disabled={busy} aria-pressed={i === slot} aria-label={code ? `Change ${countryName(code)}` : `Pick ${i + 1}`} onClick={() => press(i)}>
                <span>{code ? countryName(code) : i + 1}</span>
                {code && <Pencil />}
              </button>
            </li>
          ))}
          {!isOpen && cards.map(({ code, scored }) => (
            <li key={code} class={scored ? lookOf(scored) : "picked"}>
              <span>{countryName(code)}</span>
              {scored && <b><Shape look={lookOf(scored)} />{scored.points ?? 0}<span class="unseen"> points, {wordOf(scored)}</span></b>}
            </li>
          ))}
          {showing && extra > 0 && <li class="bonus">Every country found <b>+{extra}</b></li>}
        </ul>
        {showing && <Key />}
        {/* One spot for the next step: type, submit, go on. */}
        {isOpen && !full && <CountryInput used={filled} busy={busy} slot={slot} changing={changing} clicked={clicked} hint={canClick && hasMouse() ? "Type or click a country" : "Type a country"} onPick={pick} onKeep={keep} />}
        {full && <button class="go submit" ref={submitButton} aria-disabled={busy} onKeyDown={(e) => e.repeat && e.preventDefault()} onClick={submit}>Submit</button>}
        {showing && (
          <div class="onward">
            <button class="go next" ref={nextButton} aria-label={upNext ? `Next: ${WING[upNext].name}` : "See your score"} onClick={onNext}>
              {upNext ? "Next" : "Your score"}
              {upNext && <Whereling wing={upNext} mood="done" />}
            </button>
          </div>
        )}
      </article>
      {!isOpen && !settled && <Showcase wing={q.wing} round={round} before={day.score - round.score} onDone={finish} />}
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
  const reason = (g: Round["guesses"][number]) =>
    g.kind === "found" ? reveal.countries.find((c) => c.code === g.code)?.why
    : g.kind === "disputed" ? reveal.disputed.find((c) => c.code === g.code)?.why
    : reveal.ruledOut.find((c) => c.code === g.code)?.why ?? "We found no record of it there.";
  const pic = reveal.image;
  return (
    <dialog ref={box} class="more" aria-labelledby="more-title" onClose={onClose} onClick={(e) => e.target === box.current && box.current!.close()}>
      <div>
        <button class="info close" aria-label="Close" onClick={() => box.current!.close()}>×</button>
        <h2 id="more-title">{q.name}{q.scientific && <i>{q.scientific}</i>}</h2>
        <section class="yours">
          <h3>Your answers</h3>
          <ul>
            {round.guesses.map((g) => (
              <li class={lookOf(g)}><Shape look={lookOf(g)} /><p><b>{countryName(g.code)}</b> <em>{wordOf(g)}{g.points ? ` +${g.points}` : ""}</em>{reason(g) && <span>{reason(g)}</span>}</p></li>
            ))}
          </ul>
        </section>
        <p>{reveal.story}</p>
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
                {r.round.guesses.map((g) => <Shape look={lookOf(g)} />)}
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
