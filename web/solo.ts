/** Plays entirely in the browser, for trying out the pilot. Answers are inside this build, so never deploy it as the game. */
import { boardOf, countsOf, initialsError, TOP, type Board, type Counts } from "../shared/board";
import { newRound, resume, submit, view, type Round } from "../shared/engine";
import { WINGS, type Specimen } from "../shared/schema";
import type { Api, DayView } from "./api";

const files = import.meta.glob<Specimen>("../content/specimens/*/*.json", { eager: true, import: "default" });
const byId = new Map(Object.values(files).map((s) => [s.id, s]));
/** The pilot's two sets come first, so saved playtests still match. Then everything else, one per wing. */
const PILOT = [
  ["atlantic-puffin", "baobab", "precious-opal", "lion-lost", "cane-toad"],
  ["lion-today", "venus-flytrap", "amber", "woolly-mammoth", "gray-squirrel"],
];
const rest = WINGS.map((wing) => [...byId.values()].filter((s) => s.wing === wing && !PILOT.flat().includes(s.id)).map((s) => s.id));
/** Steps through each wing by a different prime number, so a set is not five things from the same part of the alphabet. */
const SETS = [
  ...PILOT,
  ...Array.from({ length: Math.min(...rest.map((r) => r.length)) }, (_, n) => rest.map((r, w) => r[(n * [101, 103, 107, 109, 113][w]! + w * 7) % r.length]!)),
];

let memory: string | null = null;
const store = {
  read(): { set: number; rounds: Record<string, Round>; initials?: Record<number, string> } {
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
  const { set, rounds } = store.read();
  const list = SETS[set]!.map((id) => view(byId.get(id)!, resume(rounds[id])));
  return {
    day: `set-${set + 1}`,
    rounds: list,
    score: list.reduce((t, r) => t + r.round.score, 0),
    finished: list.every((r) => r.round.status !== "open"),
  };
}
/** Made-up players, so that the end of the day can be tried without a server. The same ones each time for a set. */
const NAMES = "ZED KAT BOB LUX MIA PIP REX TOM IVY OLA JAX FAY GUS NIA WES ADA HAL UMA SID VAL".split(" ");
function crowd(set: number): { initials: string; rounds: Round[] }[] {
  let seed = (set + 1) * 7919;
  const chance = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  const guesses = ["US", "GB", "CN", "IN", "BR", "AU", "CA", "FR", "ES", "MX", "ZA", "JP", "RU", "ID", "EG", "IT", "AR", "KE", "NO", "DE"];
  return Array.from({ length: 87 }, (_, p) => {
    const skill = 0.35 + 0.6 * chance();
    return {
      initials: NAMES[p] ?? "",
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
  const { set, rounds, initials } = store.read();
  const mine = SETS[set]!.map((id) => resume(rounds[id])), signed = initials?.[set] ?? null;
  const counts: Counts = {}, others = crowd(set), total = (l: Round[]) => l.reduce((t, r) => t + r.score, 0);
  for (const list of [mine, ...others.map((o) => o.rounds)]) for (const [k, v] of Object.entries(countsOf(list))) counts[k] = (counts[k] ?? 0) + v;
  const rows = others.filter((o) => o.initials).map((o) => ({ initials: o.initials, score: total(o.rounds), me: false }));
  if (signed) rows.push({ initials: signed, score: total(mine), me: true });
  return boardOf(counts, mine.length, rows.sort((a, b) => b.score - a.score).slice(0, TOP), { initials: signed, score: total(mine) });
}

export const soloApi: Api = {
  today: async () => show(),
  submit: async (_day, id, codes) => {
    const state = store.read();
    const round = resume(state.rounds[id]);
    if (round.status === "open") store.write({ ...state, rounds: { ...state.rounds, [id]: submit(byId.get(id)!, round, codes) } });
    return show();
  },
  board: async () => board(),
  sign: async (_day, letters) => {
    const bad = initialsError(letters), state = store.read();
    if (bad) throw new Error(bad);
    store.write({ ...state, initials: { ...state.initials, [state.set]: letters } });
    return board();
  },
  solo: {
    label: () => `Set ${store.read().set + 1}`,
    other: () => ((store.read().set + 1) % SETS.length) + 1,
    /** Moves to the other set and clears it, so each one can be played again. */
    next: () => {
      const { set, rounds, initials } = store.read();
      const to = (set + 1) % SETS.length;
      store.write({ set: to, initials: { ...initials, [to]: undefined }, rounds: Object.fromEntries(Object.entries(rounds).filter(([id]) => !SETS[to]!.includes(id))) });
    },
  },
};
