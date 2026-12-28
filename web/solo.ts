/** Plays entirely in the browser, for trying out the pilot. Answers are inside this build, so never deploy it as the game. */
import { guess, newRound, view, type GuessKind, type Round } from "../shared/engine";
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
/** Steps through each wing by a different amount, so a set is not five things from the same part of the alphabet. */
const SETS = [
  ...PILOT,
  ...Array.from({ length: Math.min(...rest.map((r) => r.length)) }, (_, n) => rest.map((r, w) => r[(n * [11, 5, 9, 13, 3][w]! + w * 7) % r.length]!)),
];

let memory: string | null = null;
const store = {
  read(): { set: number; rounds: Record<string, Round> } {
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

function show(kind?: GuessKind): DayView {
  const { set, rounds } = store.read();
  const list = SETS[set]!.map((id) => view(byId.get(id)!, rounds[id] ?? newRound()));
  return {
    day: `set-${set + 1}`,
    rounds: list,
    score: list.reduce((t, r) => t + r.round.score, 0),
    finished: list.every((r) => r.round.status !== "open"),
    kind,
  };
}
function move(id: string, act: (s: Specimen, r: Round) => { round: Round; kind?: GuessKind }) {
  const state = store.read();
  const { round, kind } = act(byId.get(id)!, state.rounds[id] ?? newRound());
  store.write({ ...state, rounds: { ...state.rounds, [id]: round } });
  return show(kind);
}

export const soloApi: Api = {
  today: async () => show(),
  guess: async (_day, id, code) => move(id, (s, r) => guess(s, r, code)),
  solo: {
    label: () => `Set ${store.read().set + 1}`,
    other: () => ((store.read().set + 1) % SETS.length) + 1,
    /** Moves to the other set and clears it, so each one can be played again. */
    next: () => {
      const { set, rounds } = store.read();
      const to = (set + 1) % SETS.length;
      store.write({ set: to, rounds: Object.fromEntries(Object.entries(rounds).filter(([id]) => !SETS[to]!.includes(id))) });
    },
  },
};
