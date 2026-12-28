import { useEffect, useRef } from "preact/hooks";
import { countryName } from "../shared/countries";
import { found, LEVELS, RULES, type Reveal, type Round, type RoundView } from "../shared/engine";
import { lookOf, Shape } from "./parts";
import { wordOf } from "./Showcase";

/** Everything else there is to know, one tap away. */
export function More({ view, reveal, onClose }: { view: RoundView; reveal: Reveal; onClose: () => void }) {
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
