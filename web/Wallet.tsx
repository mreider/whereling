import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { buyError, daysTo, money, NAME_MAX, nameError, owns, randomName, readCode, type Gift, type Wallet } from "../shared/wallet";
import { lookup, SHELVES, WHERELINGS, type Whereling } from "../shared/wherelings";
import type { Api, DayView } from "./api";
import { Avatar, Coin, Pencil, Present } from "./parts";
import { Count } from "./fx";

const Bucks = ({ n }: { n: number }) => <span class="bucks"><Coin />{money(n)}<span class="unseen"> wherebucks</span></span>;

/** The balance and the character being worn, always in the corner. Opens the shop. */
export const Chip = ({ wallet, bucks, onOpen }: { wallet: Wallet; bucks: number; onOpen: () => void }) => (
  <button class="chip" aria-haspopup="dialog" aria-label={`Shop and wherecode. ${bucks} wherebucks`} onClick={onOpen}>
    <Avatar id={wallet.avatar} /><b><Coin /><Count to={bucks} /></b>
  </button>
);

/** Wherecodes used on this device before, so that trying another code never loses one. */
const past = {
  read(): { code: string; name: string }[] { try { return JSON.parse(localStorage.getItem("wallets") ?? "[]"); } catch { return []; } },
  add(w: Wallet) { if (w.code) try { localStorage.setItem("wallets", JSON.stringify([{ code: w.code, name: w.name }, ...this.read().filter((x) => x.code !== w.code)].slice(0, 4))); } catch {} },
};

type Tab = "shop" | "mine" | "code";
const TABS: [Tab, string][] = [["shop", "Shop"], ["mine", "Mine"], ["code", "Wherecode"]];
interface Props { wallet: Wallet; api: Api; start?: "shop" | "name"; onWallet: (w: Wallet) => void; onDay: (d: DayView) => void; onAbout: () => void; onClose: () => void }

/** The shop, the player's own wherelings, and the wherecode. */
export function Den({ wallet, api, start = "shop", onWallet, onDay, onAbout, onClose }: Props) {
  const box = useRef<HTMLDialogElement>(null), scroll = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<Tab>(start === "name" ? "code" : "shop");
  /** The name was pressed, so its box takes the focus. */
  const [naming, setNaming] = useState(start === "name");
  const [open, setOpen] = useState<Whereling | null>(null);
  const [error, setError] = useState("");
  const [said, setSaid] = useState("");
  useEffect(() => {
    box.current!.showModal();
    // The first time, this makes the code and the name.
    if (!wallet.code) api.wallet("open").then(onWallet, (e: Error) => setError(e.message));
  }, []);
  const go = (t: Tab, name = false) => { setTab(t); setNaming(name); setOpen(null); setError(""); scroll.current!.scrollTop = 0; };
  const close = () => box.current!.close();
  const mine = WHERELINGS.filter((w) => owns(wallet, w.id));
  return (
    <dialog
      ref={box} class="den" aria-label="Shop and wherecode" onClose={onClose}
      onCancel={(e) => { if (open) { e.preventDefault(); setOpen(null); } }}
    >
      <header class="den-top">
        <div class="stand"><Avatar id={wallet.avatar} /></div>
        <div class="id">
          <button class="nameplate" aria-label={`Your name: ${wallet.name}. Change it`} onClick={() => { go("code", true); document.getElementById("my-name")?.focus(); }}><span>{wallet.name || "..."}</span><Pencil /></button>
          <p class="purse"><Coin /><Count to={wallet.bucks} /><span class="unseen"> wherebucks</span></p>
        </div>
        <button class="info close" aria-label="Close" onClick={close}>×</button>
      </header>
      <nav class="tabs" aria-label="Shop and wherecode">
        {TABS.map(([t, label]) => <button key={t} aria-current={t === tab ? "page" : undefined} onClick={() => go(t)}>{label}{t === "mine" && <small>{mine.length}</small>}</button>)}
      </nav>
      <div class="den-body" ref={scroll}>
        {error && <p class="oops" role="alert">{error}</p>}
        {tab === "shop" && SHELVES.map(({ price, items }) => {
          const short = price - wallet.bucks, left = items.filter((w) => !owns(wallet, w.id)).length;
          return (
            <section key={price} class={`shelf ${short <= 0 ? "can" : ""}`}>
              <h2><Bucks n={price} /><span class="far">{!left ? "All yours" : short <= 0 ? "You can get one" : daysTo(short)}</span></h2>
              {short > 0 && left > 0 && <span class="saved" aria-hidden="true"><i style={{ width: `${(wallet.bucks / price) * 100}%` }} /></span>}
              <Cards items={items} wallet={wallet} onPick={setOpen} />
            </section>
          );
        })}
        {tab === "mine" && (
          <section class="shelf can">
            <Cards items={mine} wallet={wallet} onPick={setOpen} />
            {mine.length === 1 && <p class="hint">Points you earn turn into wherebucks. Spend them on new wherelings. <button class="read" onClick={() => go("shop")}>See the shop</button></p>}
          </section>
        )}
        {tab === "code" && wallet.code && <Papers naming={naming} wallet={wallet} api={api} onAbout={onAbout} onWallet={onWallet} onSaid={setSaid} onDay={(d) => { past.add(wallet); past.add(d.wallet); onDay(d); }} />}
      </div>
      <p class="unseen" role="status">{said}</p>
      {open && <Sheet key={open.id} item={open} wallet={wallet} api={api} onWallet={onWallet} onClose={() => setOpen(null)} />}
    </dialog>
  );
}

const Cards = ({ items, wallet, onPick }: { items: Whereling[]; wallet: Wallet; onPick: (w: Whereling) => void }) => (
  <ul class="cards-of">
    {items.map((w) => {
      const has = owns(wallet, w.id), worn = wallet.avatar === w.id;
      return (
        <li key={w.id}>
          <button class={`card ${worn ? "worn" : has ? "has" : ""}`} aria-haspopup="dialog" onClick={() => onPick(w)}>
            <Avatar id={w.id} /><span>{w.name}</span>
            {has && <small>{worn ? "Wearing" : "Yours"}</small>}
          </button>
        </li>
      );
    })}
  </ul>
);

/** One whereling, up close: buy it, wear it, or send it to someone. */
function Sheet({ item, wallet, api, onWallet, onClose }: { item: Whereling; wallet: Wallet; api: Api; onWallet: (w: Wallet) => void; onClose: () => void }) {
  const has = owns(wallet, item.id), short = item.price - wallet.bucks;
  const [step, setStep] = useState<"look" | "new" | "to" | "sure" | "sent">("look");
  const [to, setTo] = useState("");
  const [who, setWho] = useState<{ name: string; avatar: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const before = useRef(document.activeElement as HTMLElement | null);
  // The first thing to press takes the focus at each step, and it goes back to the card at the end.
  useLayoutEffect(() => box.current!.querySelector<HTMLElement>("input, .go")?.focus({ preventScroll: true }), [step]);
  useEffect(() => () => before.current?.focus({ preventScroll: true }), []);
  const run = async (f: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    await f().catch((e: Error) => setError(e.message));
    setBusy(false);
  };
  const wear = () => run(async () => { onWallet(await api.wallet("wear", { item: item.id })); onClose(); });
  const buy = () => run(async () => { onWallet(await api.wallet("buy", { item: item.id })); setStep("new"); });
  const find = () => run(async () => { setWho(await api.who(to.trim())); setStep("sure"); });
  const send = () => run(async () => { onWallet(await api.wallet("send", { item: item.id, to: who!.name })); setStep("sent"); });
  const no = (label: string) => <button class="go plain" onClick={onClose}>{label}</button>;
  return (
    <div class="veil" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class={`sheet ${step}`} ref={box} role="group" aria-labelledby="sheet-title">
        <div class={`spot ${step === "look" && !has && short > 0 ? "dim" : ""}`}><i class="rays" /><Avatar id={item.id} />{step === "new" && <Burst />}</div>
        <h2 id="sheet-title">{step === "new" ? `${item.name} is yours!` : step === "sent" ? `${item.name} is on the way` : item.name}</h2>
        {step === "sent" ? <p>{who!.name} will get a surprise next time they play.</p>
          : step === "to" ? <p>Who is it for? Type their whereling name.</p>
          : step === "sure" ? <p>Send {item.name} to <b class="friend"><Avatar id={who!.avatar} />{who!.name}</b>? You won't have it any more.</p>
          : <p class="line">{item.line}</p>}
        {step === "look" && !has && (short <= 0
          ? <p class="deal">Buy it for <Bucks n={item.price} />? <small>You will have {money(-short)} left.</small></p>
          : <div class="deal"><Bucks n={item.price} /><span class="saved" aria-hidden="true"><i style={{ width: `${(wallet.bucks / item.price) * 100}%` }} /></span><small>You need {money(short)} more. {daysTo(short)}.</small></div>)}
        {error && <p class="oops" role="alert">{error}</p>}
        {step === "to" ? (
          <form onSubmit={(e) => { e.preventDefault(); void find(); }}>
            <input value={to} maxLength={NAME_MAX} aria-label="Their name" placeholder="Wobbly Turnip" autocomplete="off" spellcheck={false} onInput={(e) => { setTo(e.currentTarget.value); setError(""); }} />
            <div class="pair"><button class="go" aria-disabled={busy || !to.trim()}>Next</button><button type="button" class="go plain" onClick={() => setStep("look")}>Back</button></div>
          </form>
        ) : (
          <div class="pair">
            {step === "sure" ? <><button class="go" aria-disabled={busy} onClick={send}>Send it</button>{no("No")}</>
              : step === "sent" ? <button class="go" onClick={onClose}>Done</button>
              : step === "new" ? <><button class="go" aria-disabled={busy} onClick={wear}>Wear it</button>{no("Later")}</>
              : !has ? short <= 0 ? <><button class="go buy" aria-disabled={busy} onClick={buy}>Yes!</button>{no("No")}</> : <button class="go" onClick={onClose}>OK</button>
              : <>
                  {wallet.avatar === item.id ? <button class="go" onClick={onClose}>Wearing it</button> : <button class="go" aria-disabled={busy} onClick={wear}>Wear it</button>}
                  {item.price > 0 && <button class="go plain" onClick={() => setStep("to")}>Send to a friend</button>}
                </>}
          </div>
        )}
      </div>
    </div>
  );
}
/** Pixels flying out from behind something new. */
const Burst = () => <span class="burst" aria-hidden="true">{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ "--r": `${i * 20}deg`, "--d": `${90 + (i % 3) * 34}px`, background: ["#ffd23f", "#ff86d4", "#5fe3ff"][i % 3] }} />)}</span>;

/** The code, the way into another one, and the name. */
function Papers({ wallet, api, onWallet, onDay, onSaid, onAbout, naming }: { naming: boolean; onAbout: () => void; wallet: Wallet; api: Api; onWallet: (w: Wallet) => void; onDay: (d: DayView) => void; onSaid: (s: string) => void }) {
  const [name, setName] = useState(wallet.name);
  const [named, setNamed] = useState("");
  const [copied, setCopied] = useState("");
  const [code, setCode] = useState("");
  const [entered, setEntered] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (naming) document.getElementById("my-name")?.focus(); }, []);
  useEffect(() => { setName(wallet.name); setNamed(""); }, [wallet.code]);
  const rename = async () => {
    const wanted = name.trim().replace(/\s+/g, " "), bad = nameError(wanted);
    if (bad) return setNamed(bad);
    try { onWallet(await api.wallet("name", { name: wanted })); setNamed("Saved"); } catch (e) { setNamed((e as Error).message); }
  };
  const shown = useRef<HTMLElement>(null), box = useRef<HTMLInputElement>(null);
  const copy = async () => {
    // Selected too, so that it can still be copied by hand if the browser says no.
    getSelection()?.selectAllChildren(shown.current!);
    let ok = await (async () => navigator.clipboard.writeText(wallet.code))().then(() => true, () => false);
    if (!ok) try { ok = document.execCommand("copy"); } catch {}
    setCopied(ok ? "yes" : "no");
    onSaid(ok ? "Wherecode copied." : "Could not copy. The code is selected.");
  };
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(""), 3000);
    return () => clearTimeout(t);
  }, [copied]);
  const enter = async (c: string) => {
    if (busy || !c.trim()) return;
    if (readCode(c) === wallet.code) return setEntered({ ok: false, text: "That's the one you are using." });
    setBusy(true);
    try {
      const d = await api.enter(c);
      onDay(d);
      setCode("");
      setEntered({ ok: true, text: `Welcome back, ${d.wallet.name}!` });
    } catch (e) { setEntered({ ok: false, text: (e as Error).message }); }
    setBusy(false);
  };
  /** One tap: takes the code from the clipboard and opens it. */
  const paste = async () => {
    const text = await (async () => navigator.clipboard.readText())().catch(() => "");
    if (!text.trim()) { box.current!.focus(); return setEntered({ ok: false, text: "Paste your wherecode in the box." }); }
    setCode(text.trim().slice(0, 60));
    await enter(text);
  };
  const others = past.read().filter((p) => p.code !== wallet.code);
  return (
    <div class="papers">
      <section>
        <h2>Your wherecode</h2>
        <p>Your points and wherelings are saved under it. Paste it on another phone or computer to carry on there. Keep it to yourself: whoever has it can play as you.</p>
        {/* The whole panel copies. The button inside is there for the keyboard and screen readers. */}
        <div class={`code ${copied === "yes" ? "copied" : ""}`} onClick={() => void copy()}>
          <code ref={shown}>{wallet.code}</code>
          <button class="go copy" onClick={(e) => { e.stopPropagation(); void copy(); }}>{copied === "yes" ? "Copied!" : "Copy"}<span class="unseen"> my wherecode</span></button>
        </div>
        {copied === "no" && <p class="oops">Your browser did not allow it. The code is selected, so you can copy it by hand.</p>}
      </section>
      <form onSubmit={(e) => { e.preventDefault(); void enter(code); }}>
        <h2><label for="other-code">Have another wherecode?</label></h2>
        <div class="field"><input id="other-code" ref={box} class="mono" value={code} placeholder="WB-" maxLength={60} autocomplete="off" autocapitalize="characters" spellcheck={false} onInput={(e) => { setCode(e.currentTarget.value); setEntered(null); }} />
          {code.trim() ? <button class="go" aria-disabled={busy}>Open</button> : <button type="button" class="go" aria-disabled={busy} onClick={() => void paste()}>Paste</button>}</div>
        {entered && <p class={entered.ok ? "good" : "oops"} role="status">{entered.text}</p>}
        {others.map((p) => <button key={p.code} type="button" class="read" onClick={() => void enter(p.code)}>Go back to {p.name}</button>)}
      </form>
      <form onSubmit={(e) => { e.preventDefault(); void rename(); }}>
        <h2><label for="my-name">Your name</label></h2>
        <p>It goes on the high scores. Friends send wherelings to it.</p>
        <div class="field"><input id="my-name" value={name} maxLength={NAME_MAX} autocomplete="off" spellcheck={false} onInput={(e) => { setName(e.currentTarget.value); setNamed(""); }} />
          <button type="button" class="go plain" onClick={() => { setName(randomName()); setNamed(""); }}>Random</button>
          <button class="go" aria-disabled={name.trim() === wallet.name}>Save</button></div>
        {named && <p class={named === "Saved" ? "good" : "oops"} role="status">{named}</p>}
      </form>
      <p class="hint">Wherebucks are play money. One point is one wherebuck. <button class="read" onClick={onAbout}>About Whereling</button></p>
    </div>
  );
}

/** Someone sent a present. It opens before the game does. */
export function GiftBox({ gift, count, wallet, api, onWallet, onLater }: { gift: Gift; count: number; wallet: Wallet; api: Api; onWallet: (w: Wallet) => void; onLater: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const item = lookup(gift.item), has = owns(wallet, gift.item);
  useEffect(() => { box.current!.showModal(); box.current!.focus(); }, []);
  useEffect(() => { const t = setTimeout(() => setOpen(true), matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1100); return () => clearTimeout(t); }, []);
  useEffect(() => { if (open) box.current!.querySelector<HTMLElement>(".go")?.focus(); }, [open]);
  const take = async (as: "keep" | "bucks") => {
    if (busy) return;
    setBusy(true);
    try { onWallet(await api.wallet("take", { id: gift.id, as })); } catch (e) { setError((e as Error).message); setBusy(false); }
  };
  return (
    <dialog ref={box} class="gift" tabIndex={-1} aria-labelledby="gift-title" onClose={onLater}>
      <p class="from" id="gift-title"><Avatar id={gift.avatar} /><span><b>{gift.from}</b> sent you {open ? <b>{item.name}</b> : "something"}</span></p>
      <div class="spot">{open ? <><i class="rays" /><Avatar id={gift.item} /><Burst /></> : <Present />}</div>
      {open && <p class="line">{has ? "You already have this one." : item.line}</p>}
      {error && <p class="oops" role="alert">{error}</p>}
      <div class="pair" style={open ? undefined : { visibility: "hidden" }}>
        {!has && <button class="go" aria-disabled={busy} onClick={() => take("keep")}>Keep it</button>}
        <button class={`go ${has ? "" : "plain"}`} aria-disabled={busy} onClick={() => take("bucks")}>Take <Bucks n={item.price} /></button>
      </div>
      <button class="skip" onClick={() => box.current!.close()}>{count > 1 ? `Later (${count} waiting)` : "Later"}</button>
    </dialog>
  );
}
