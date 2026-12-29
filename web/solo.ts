/** Plays entirely in the browser, for trying out the pilot. Answers are inside this build, so never deploy it as the game. */
import { boardOf, countsOf, TOP, type Board, type Counts } from "../shared/board";
import { best, newRound, resume, submit, view, type Round } from "../shared/engine";
import { RESTING } from "../shared/resting";
import { NATURE, WORLD, type Specimen, type Wing } from "../shared/schema";
import { buyError, nameError, newCode, NOBODY, owns, priceOf, randomName, readCode, sendError, type Wallet } from "../shared/wallet";
import { STARTER, WHERELINGS } from "../shared/wherelings";
import type { Api, DayView } from "./api";

const files = import.meta.glob<Specimen>("../content/specimens/*/*.json", { eager: true, import: "default" });
const byId = new Map(Object.values(files).map((s) => [s.id, s]));
/** The pilot's two sets come first, so saved playtests still match. Then everything else, one per wing. */
const PILOT = [
  ["atlantic-puffin", "baobab", "precious-opal", "lion-lost", "cane-toad"],
  ["lion-today", "venus-flytrap", "amber", "woolly-mammoth", "gray-squirrel"],
];
const ready = [...byId.values()].filter((s) => !RESTING.has(s.id) && !PILOT.flat().includes(s.id));
/** Steps through each group by a prime number, so a set is not five things from the same part of the alphabet. */
const deal = (wings: readonly Wing[], step: number) => {
  const all = wings.map((w) => ready.filter((s) => s.wing === w).map((s) => s.id));
  return (n: number, w: number) => all[w]![(n * step + w * 7) % all[w]!.length]!;
};
const nature = deal(NATURE, 101), world = deal(WORLD, 37);
/** Two of the older wings and three of the newer ones, as in the real game. */
const SETS = [
  ...PILOT,
  ...Array.from({ length: 178 }, (_, n) => {
    const a = [0, 1].map((i) => nature(n, (n + i * 2) % 5)), b = [0, 1, 2].map((i) => world(n, (n + i * 2) % 7));
    return [b[0]!, a[0]!, b[1]!, a[1]!, b[2]!];
  }),
];

let memory: string | null = null;
const store = {
  read(): { set: number; rounds: Record<string, Round>; wallet?: Wallet; others?: Wallet[] } {
    try {
      // The key keeps the first working name, so saved playtests still load.
      memory = localStorage.getItem("geopets-solo") ?? memory;
    } catch {}
    return memory ? JSON.parse(memory) : { set: 0, rounds: {} };
  },
  write(v: unknown) {
    memory = JSON.stringify(v);
    try {
      localStorage.setItem("geopets-solo", memory);
    } catch {}
  },
};

function show(): DayView {
  const { set, rounds, wallet } = store.read();
  const list = SETS[set]!.map((id) => view(byId.get(id)!, resume(rounds[id])));
  return {
    day: `set-${set + 1}`,
    rounds: list,
    score: list.reduce((t, r) => t + r.round.score, 0),
    best: SETS[set]!.reduce((t, id) => t + best(byId.get(id)!), 0),
    finished: list.every((r) => r.round.status !== "open"),
    wallet: wallet ?? NOBODY,
  };
}
/** Made-up players, so that the end of the day can be tried without a server. The same ones each time for a set. */
function crowd(set: number): { name: string; avatar: string; rounds: Round[] }[] {
  let seed = (set + 1) * 7919;
  const chance = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  const guesses = ["US", "GB", "CN", "IN", "BR", "AU", "CA", "FR", "ES", "MX", "ZA", "JP", "RU", "ID", "EG", "IT", "AR", "KE", "NO", "DE"];
  return Array.from({ length: 87 }, (_, p) => {
    const skill = 0.35 + 0.6 * chance();
    return {
      name: randomName(p % 9 === 4, chance),
      avatar: WHERELINGS[Math.floor(chance() ** 2 * WHERELINGS.length)]!.id,
      rounds: SETS[set]!.map((id) => {
        const s = byId.get(id)!, codes = new Set<string>();
        for (let tries = 0; codes.size < 3; tries++) {
          if (tries < 60 && chance() < skill) {
            const c = s.countries[Math.floor(chance() * s.countries.length)]!;
            if (chance() < [0, 1, 0.4, 0.15, 0.05][c.level]!) codes.add(c.code);
          } else codes.add(guesses[Math.floor(chance() ** 1.7 * guesses.length)]!);
        }
        return submit(s, newRound(), [...codes]);
      }),
    };
  });
}
function board(): Board {
  const { set, rounds, wallet } = store.read();
  const mine = SETS[set]!.map((id) => resume(rounds[id])), me = wallet ?? NOBODY;
  const counts: Counts = {}, others = crowd(set), total = (l: Round[]) => l.reduce((t, r) => t + r.score, 0);
  for (const list of [mine, ...others.map((o) => o.rounds)]) for (const [k, v] of Object.entries(countsOf(list))) counts[k] = (counts[k] ?? 0) + v;
  const rows = others.map((o) => ({ name: o.name, avatar: o.avatar, score: total(o.rounds), me: false }));
  rows.push({ name: me.name, avatar: me.avatar, score: total(mine), me: true });
  return boardOf(counts, mine.length, rows.sort((a, b) => b.score - a.score).slice(0, TOP), total(mine));
}

/** A present from nobody real, now and then, to try out what it is like. */
const present = () => ({ id: String(Math.random()), from: randomName(), avatar: "llama", item: WHERELINGS[1 + Math.floor(Math.random() * 18)]!.id });
/** Starts with enough to try the shop. */
const fresh = (): Wallet => ({ code: newCode(), name: randomName(), bucks: 600, avatar: STARTER, owned: [], gifts: [present()] });
const mine = () => {
  const state = store.read();
  if (!state.wallet) store.write((state.wallet = fresh(), state));
  return { ...state, wallet: state.wallet! };
};
const fail = (bad: string | null) => { if (bad) throw new Error(bad); };

export const soloApi: Api = {
  today: async () => (mine(), show()),
  submit: async (_day, id, codes) => {
    const state = mine(), round = resume(state.rounds[id]);
    if (round.status !== "open") return show();
    store.write({ ...state, rounds: { ...state.rounds, [id]: submit(byId.get(id)!, round, codes) } });
    const now = show();
    if (now.finished) store.write({ ...mine(), wallet: { ...state.wallet, bucks: state.wallet.bucks + now.score } });
    return show();
  },
  board: async () => board(),
  /** The same rules as the server, without other people. */
  wallet: async (action, body = {}) => {
    const state = mine(), w = state.wallet, { item = "", to = "", name = "", id, as } = body;
    if (action === "buy") { fail(buyError(w, item)); w.bucks -= priceOf(item); w.owned.push(item); }
    if (action === "wear") { fail(owns(w, item) ? null : "You don't have that one."); w.avatar = item; }
    if (action === "name") { fail(nameError(name)); w.name = name; }
    if (action === "send") { fail(sendError(w, item, to)); w.owned = w.owned.filter((x) => x !== item); if (w.avatar === item) w.avatar = STARTER; }
    if (action === "take") {
      const gift = w.gifts.find((g) => g.id === id);
      w.gifts = w.gifts.filter((g) => g !== gift);
      if (gift && as === "bucks") w.bucks += priceOf(gift.item);
      else if (gift) { w.owned.push(gift.item); if (w.avatar === STARTER) w.avatar = gift.item; }
    }
    store.write(state);
    return w;
  },
  enter: async (code) => {
    const state = mine(), all = [state.wallet, ...(state.others ?? [])], next = all.find((w) => w.code === readCode(code));
    if (!next) throw new Error("Nobody has that wherecode. You still have your own.");
    store.write({ ...state, wallet: next, others: all.filter((w) => w !== next) });
    return show();
  },
  who: async (name) => { fail(nameError(name)); return { name, avatar: "llama" }; },
  solo: {
    label: () => `Set ${store.read().set + 1}`,
    other: () => ((store.read().set + 1) % SETS.length) + 1,
    /** Moves to the other set and clears it, so each one can be played again. */
    next: () => {
      const { set, rounds, wallet, others } = mine();
      const to = (set + 1) % SETS.length;
      if (to % 3 === 0) wallet.gifts.push(present());
      store.write({ set: to, wallet, others, rounds: Object.fromEntries(Object.entries(rounds).filter(([id]) => !SETS[to]!.includes(id))) });
    },
  },
};
