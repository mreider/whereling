import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { countryName, matchExact, suggest, type Choice } from "../shared/countries";

const hasMouse = () => matchMedia("(pointer: fine)").matches;

/** Text box with suggestions above it. Enter names the lit one, once the text is clear. */
export function CountryInput({ used, busy, onPick }: { used: string[]; busy: boolean; onPick: (c: Choice) => void }) {
  const [text, setText] = useState("");
  /** Which suggestion the arrow keys chose, or null to let the text decide. */
  const [chosen, setChosen] = useState<number | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = (t: string) => suggest(t, 3);
  const options = useMemo(() => list(text), [text]);
  /** A wrong guess costs a try, so a letter or two is not enough to light a country. */
  const sure = (t: string, l: Choice[]) => l.length === 1 || t.trim().length >= 3 || !!matchExact(t);
  const lit = chosen ?? (sure(text, options) ? 0 : -1);

  useEffect(() => {
    if (!busy && hasMouse()) input.current?.focus();
  }, [busy]);

  const pick = (c: Choice | null | undefined) => {
    if (!c || busy) return;
    setText("");
    setChosen(null);
    if (!hasMouse()) input.current?.blur(); // Put the keyboard away so the map can be seen.
    onPick(c);
  };
  const key = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (step && options.length) {
      e.preventDefault();
      setChosen(lit < 0 ? (step > 0 ? 0 : options.length - 1) : (lit + step + options.length) % options.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      // Read the box itself: a fast typist can press Enter before the last letter is drawn.
      const now = input.current?.value ?? text;
      if (now === text) return pick(options[lit]);
      const fresh = list(now);
      if (sure(now, fresh)) pick(matchExact(now) ?? fresh[0]);
    } else if (e.key === "Escape") setText("");
  };

  return (
    <div class="entry">
      {options.length > 0 && (
        <ul id="options" role="listbox" aria-label="Countries">
          {options.map((o, i) => (
            <li
              id={`option${i}`} role="option" aria-selected={i === lit} class={used.includes(o.code) ? "used" : ""}
              onPointerDown={(e) => e.preventDefault()} onClick={() => pick(o)}
            >
              {o.label}{o.place && <small>{countryName(o.code)}</small>}
            </li>
          ))}
        </ul>
      )}
      <input
        id="country" ref={input} type="text" autocomplete="off" autocapitalize="words" autocorrect="off" spellcheck={false} enterkeyhint="go"
        role="combobox" aria-label="Type a country" aria-describedby="question rule" aria-autocomplete="list"
        aria-expanded={options.length > 0} aria-controls="options" aria-activedescendant={lit >= 0 ? `option${lit}` : undefined}
        placeholder="Type a country" value={text}
        onInput={(e) => { setText(e.currentTarget.value); setChosen(null); }}
        onKeyDown={key}
      />
    </div>
  );
}
