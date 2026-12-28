import { useEffect, useRef, useState } from "preact/hooks";
import { countryName, type Choice } from "../shared/countries";
import { found, LEVELS, pot, RULES, type Reveal, type Round, type RoundView } from "../shared/engine";
import type { Wing } from "../shared/schema";
import type { Api, DayView } from "./api";
import { CountryInput } from "./CountryInput";
import { WorldMap } from "./WorldMap";

const WING_NAMES: Record<Wing, string> = { animals: "Animals", plants: "Plants", earth: "Earth", gone: "Gone", invaders: "Invaders" };
const asset = (file: string) => `${import.meta.env.BASE_URL}img/${file}`;
const points = (n: number) => `${n} ${n === 1 ? "point" : "points"}`;

function outcome(r: Round) {
  if (r.status === "lost") return "Lost";
  if (r.status === "banked") return points(r.score);
  return "";
}

export function App({ api }: { api: Api }) {
  const [day, setDay] = useState<DayView>();
  const [at, setAt] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");
  const top = useRef<HTMLHeadingElement>(null);

  const open = (d: DayView) => {
    setDay(d);
    const next = d.rounds.findIndex((r) => r.round.status === "open");
    setAt(next < 0 ? d.rounds.length : next);
    setSaid("");
  };
  const start = () => api.today().then(open, (e: Error) => setError(e.message));
  useEffect(() => void start(), []);

  const go = (i: number) => {
    setAt(i);
    setSaid("");
    setError("");
    scrollTo({ top: 0 });
    // With a keyboard, an open round puts focus in the text box, which reads out the question.
    const boxTakesFocus = day?.rounds[i]?.round.status === "open" && matchMedia("(pointer: fine)").matches;
    if (!boxTakesFocus) setTimeout(() => top.current?.focus());
  };
  const run = async (move: () => Promise<DayView>, message: (d: DayView) => string) => {
    setBusy(true);
    setError("");
    try {
      const d = await move();
      setDay(d);
      setSaid(message(d));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!day) return <main class="wait">{error ? <p role="alert">{error} <button onClick={() => { setError(""); start(); }}>Try again</button></p> : <p>Opening the drawers…</p>}</main>;
  const view = day.rounds[at];

  const pick = (c: Choice) =>
    run(() => api.guess(day.day, view!.question.id, c.code), (d) => {
      const r = d.rounds[at]!.round;
      const name = countryName(c.code);
      const via = c.place ? `${c.place} counts for ${name}. ` : "";
      const g = r.guesses.find((x) => x.code === c.code);
      if (d.kind === "repeat") return `${via}You already named ${name}.`;
      if (d.kind === "disputed") return `${via}${name} is disputed, so it costs nothing. Go again.`;
      if (d.kind === "miss") return `${via}Not ${name}. ${pot({ ...r, status: "open" }) ? "You lost the pot." : "No points this time."}`;
      if (d.kind === "found") return `${via}Yes, ${name}. ${LEVELS[g!.level!]}, +${g!.points}.${r.status === "banked" ? " That is five, so your pot is banked." : ""}`;
      return "";
    });
  const bankIt = () =>
    run(() => api.bank(day.day, view!.question.id), (d) => {
      const r = d.rounds[at]!.round;
      const bonus = r.score - pot(r);
      return `Banked ${points(r.score)}.${bonus ? ` That includes ${bonus} for naming every country.` : ""}`;
    });

  return (
    <>
      <header class="top">
        <p class="brand">Whereling</p>
        <p class="total">{day.score}<span> today</span></p>
      </header>
      <nav class="drawers" aria-label="Today's specimens">
        {day.rounds.map((r, i) => (
          <button class={`drawer ${r.round.status}`} aria-current={i === at ? "step" : undefined} onClick={() => go(i)}>
            <span>{WING_NAMES[r.question.wing]}</span>
            <small>{outcome(r.round) || (found(r.round).length ? "Started" : "To do")}</small>
          </button>
        ))}
      </nav>
      <main>
        {view ? (
          <RoundScreen
            key={view.question.id} view={view} busy={busy} said={said} error={error} heading={top} onPick={pick} onBank={bankIt}
            onNext={() => {
              const later = day.rounds.findIndex((r, i) => i > at && r.round.status === "open");
              const any = later >= 0 ? later : day.rounds.findIndex((r) => r.round.status === "open");
              go(any < 0 ? day.rounds.length : any);
            }}
            last={day.finished}
          />
        ) : (
          <Summary day={day} api={api} heading={top} onOpen={go} onReload={() => { start(); scrollTo({ top: 0 }); }} />
        )}
      </main>
      <footer>
        {api.solo ? <p>{api.solo.label()}. Records are drafts and still need checking.</p> : <p>A new set opens every day at midnight UTC.</p>}
      </footer>
    </>
  );
}

interface RoundProps {
  view: RoundView;
  busy: boolean;
  said: string;
  error: string;
  last: boolean;
  heading: { current: HTMLHeadingElement | null };
  onPick: (c: Choice) => void;
  onBank: () => void;
  onNext: () => void;
}
function RoundScreen({ view, busy, said, error, last, heading, onPick, onBank, onNext }: RoundProps) {
  const { question: q, round, reveal } = view;
  const mine = found(round);
  const stake = pot(round);
  const isOpen = round.status === "open";
  return (
    <article class={`round ${round.status}`}>
      <figure class="plate">
        <img src={asset(q.image.file)} alt={q.image.alt} />
        <figcaption>
          <b>{q.name}</b>
          {q.scientific && <i>{q.scientific}</i>}
        </figcaption>
      </figure>

      <section class="ask">
        <h1 id="question" ref={heading} tabIndex={-1}>{q.question}</h1>
        <p id="rule" class="rule">{q.rule}</p>

        {isOpen && (
          <>
            <CountryInput used={round.guesses.map((g) => g.code)} busy={busy} onPick={onPick} />
            <div class="stake">
              <p><strong>{stake}</strong> at risk <span>{mine.length} of up to {RULES.maxCountries} named</span></p>
              <button class="bank" disabled={!mine.length || busy} onClick={onBank}>{mine.length ? `Bank ${stake}` : "Bank"}</button>
            </div>
          </>
        )}
        <p class={`said ${round.status}`} role="status">{said || (!isOpen ? (round.status === "banked" ? `You banked ${points(round.score)}.` : "You lost this one.") : !round.guesses.length ? "One wrong country loses the pot. Bank whenever you like." : "")}</p>
        {error && <p class="error" role="alert">{error}</p>}
        {round.guesses.length > 0 && (
          <ul class="named">
            {round.guesses.map((g) => (
              <li class={g.kind === "found" ? `chip level${g.level}` : `chip ${g.kind}`}>
                {countryName(g.code)}
                <small>{g.kind === "found" ? `${LEVELS[g.level!]} ${g.points}` : g.kind === "miss" ? "Not here" : "Disputed"}</small>
              </li>
            ))}
          </ul>
        )}
        {!isOpen && <button class="primary next" onClick={onNext}>{last ? "See today's results" : "Next specimen"}</button>}
      </section>

      <WorldMap round={round} reveal={reveal} />
      {reveal && <RevealPanel reveal={reveal} round={round} />}
    </article>
  );
}

function RevealPanel({ reveal, round }: { reveal: Reveal; round: Round }) {
  const credit = reveal.image;
  const mine = new Set(found(round).map((g) => g.code));
  const missed = round.guesses.find((g) => g.kind === "miss");
  const why = missed && reveal.ruledOut.find((c) => c.code === missed.code);
  return (
    <section class="reveal">
      {missed && <p class="why-not"><b>Why not {countryName(missed.code)}?</b> {why ? why.why : "We found no record of it there. If you think that is wrong, it is worth checking."}</p>}
      <p class="story">{reveal.story}</p>
      <p class="fact">{reveal.fact.text}</p>
      <h2>Every country that counts</h2>
      {[4, 3, 2, 1].map((level) => {
        const list = reveal.countries.filter((c) => c.level === level);
        if (!list.length) return null;
        // Countries sharing one explanation are listed together.
        const groups = new Map<string, string[]>();
        for (const c of list) groups.set(c.why ?? "", [...(groups.get(c.why ?? "") ?? []), c.code]);
        return (
          <div class="tier">
            <h3 class={`level${level}`}>{LEVELS[level]} <span>{RULES.points[level]}</span></h3>
            <ul>
              {[...groups].map(([text, codes]) => (
                <li>
                  {codes.map((c, i) => <>{i > 0 && ", "}<b class={mine.has(c) ? "mine" : ""}>{countryName(c)}</b></>)}
                  {text && <span> {text}</span>}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {reveal.disputed.length > 0 && (
        <details>
          <summary>{reveal.disputed.length} disputed</summary>
          <ul>
            {[...Map.groupBy(reveal.disputed, (d) => d.why)].map(([text, list]) => <li><b>{list.map((d) => countryName(d.code)).join(", ")}</b> {text}</li>)}
          </ul>
        </details>
      )}
      <details>
        <summary>Sources and picture credit</summary>
        <ul>
          {reveal.sources.map((s) => <li><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a> <span>{s.license}</span></li>)}
          <li>Picture: {credit.url ? <a href={credit.url} target="_blank" rel="noreferrer">{credit.credit}</a> : credit.credit}. <span>{credit.license}</span></li>
        </ul>
      </details>
    </section>
  );
}

function Summary({ day, api, heading, onOpen, onReload }: { day: DayView; api: Api; heading: { current: HTMLHeadingElement | null }; onOpen: (i: number) => void; onReload: () => void }) {
  const names = day.rounds.reduce((t, r) => t + found(r.round).length, 0);
  return (
    <section class="summary">
      <h1 ref={heading} tabIndex={-1}>{day.finished ? points(day.score) : "Not finished yet"}</h1>
      <p>You named {names} {names === 1 ? "country" : "countries"} that count.</p>
      <ul class="cabinet">
        {day.rounds.map((r, i) => (
          <li>
            <button onClick={() => onOpen(i)} class={r.round.status}>
              <img src={asset(r.question.image.file)} alt="" class={found(r.round).length ? "" : "sketch"} />
              <b>{r.question.name}</b>
              <small>{outcome(r.round) || "Still open"}</small>
            </button>
          </li>
        ))}
      </ul>
      {api.solo && (
        <p class="solo">
          <button class="primary" onClick={() => { api.solo!.next(); onReload(); }}>Play the other set</button>
          <button class="quiet" onClick={() => { api.solo!.restart(); onReload(); }}>Start over</button>
        </p>
      )}
    </section>
  );
}
