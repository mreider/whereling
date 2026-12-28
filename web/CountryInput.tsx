import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { countryName, matchExact, suggest, type Choice } from "../shared/countries";

/** Text box with suggestions. A guess can cost points, so it only submits a name that is fully chosen. */
export function CountryInput({ used, busy, onPick }: { used: string[]; busy: boolean; onPick: (c: Choice) => void }) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const options = useMemo(() => (open ? suggest(text) : []), [text, open]);
  const chosen = matchExact(text);

  useEffect(() => {
    if (!busy && matchMedia("(pointer: fine)").matches) input.current?.focus();
  }, [busy]);

  const fill = (c: Choice) => {
    setText(c.label);
    setOpen(false);
    setActive(-1);
    input.current?.focus();
  };
  const submit = () => {
    if (busy) return;
    // Read the box itself: a fast typist can press Enter before the last letter is drawn.
    const now = input.current?.value ?? text;
    const chosen = matchExact(now);
    if (!chosen) {
      const options = suggest(now);
      if (options.length === 1) fill(options[0]!);
      else setOpen(true);
      return;
    }
    onPick(chosen);
    setText("");
    setOpen(false);
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      if (options.length) setActive((active + (e.key === "ArrowDown" ? 1 : active < 0 ? 0 : -1) + options.length) % options.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (options[active]) fill(options[active]!);
      else submit();
    } else if (e.key === "Escape") {
      setOpen(false);
      setActive(-1);
    }
  };

  return (
    <div class="entry">
      <label for="country">Name a country</label>
      <div class="entry-row">
        <div class="combo">
          <input
            id="country" ref={input} type="text" autocomplete="off" autocapitalize="words" spellcheck={false} enterkeyhint="go"
            role="combobox" aria-expanded={options.length > 0} aria-controls="country-list" aria-autocomplete="list" aria-describedby="question rule"
            aria-activedescendant={active >= 0 ? `opt${active}` : undefined}
            placeholder="Start typing" value={text}
            onInput={(e) => {
              setText(e.currentTarget.value);
              setOpen(true);
              setActive(-1);
            }}
            onKeyDown={key}
            onBlur={() => setTimeout(() => setOpen(false), 120)}
          />
          {options.length > 0 && !(chosen && options.length === 1) && (
            <ul id="country-list" role="listbox" aria-label="Countries and places">
              {options.map((o, i) => (
                <li id={`opt${i}`} role="option" aria-selected={i === active} onPointerDown={(e) => { e.preventDefault(); fill(o); }}>
                  {o.label}
                  {o.place && <small> counts for {countryName(o.code)}</small>}
                  {used.includes(o.code) && <small> already named</small>}
                </li>
              ))}
            </ul>
          )}
        </div>
        <button class="primary" disabled={!chosen || busy} onClick={submit}>Name it</button>
      </div>
    </div>
  );
}
