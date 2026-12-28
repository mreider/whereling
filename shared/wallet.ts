import { lookup, STARTER, whereling } from "./wherelings";

/** One point is one wherebuck, paid when the day is done. They are play money and nothing sells them. */
export const BUCKS = "wherebucks";

/** A whereling someone sent that has not been taken yet. */
export interface Gift { id: string; from: string; avatar: string; item: string }
export interface Wallet {
  /** Opens the wallet anywhere, so it is only ever shown to its owner. Empty until the wallet is first opened. */
  code: string;
  /** What others see, and where they send things. */
  name: string;
  bucks: number;
  avatar: string;
  /** Everything bought or accepted. The starter is always there and not listed. */
  owned: string[];
  gifts: Gift[];
}
export const NOBODY: Wallet = { code: "", name: "", bucks: 0, avatar: STARTER, owned: [], gifts: [] };
export const owns = (w: Pick<Wallet, "owned">, item: string) => item === STARTER || w.owned.includes(item);
/** Gifts one wallet can have waiting, so nobody gets buried. */
export const MOST_GIFTS = 20;

// ---- The code: 16 random letters and digits (80 bits), without I, L, O and U, which are easy to misread.
const LETTERS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const SIZE = 16;
/** Pure chance. It has nothing to do with the name, the score or the time. */
export const newCode = () => dress([...crypto.getRandomValues(new Uint8Array(SIZE))].map((b) => LETTERS[b & 31]).join(""));
const dress = (s: string) => `WB-${s.match(/.{4}/g)!.join("-")}`;
/** Tidies what was pasted, or null when it cannot be a code. */
export function readCode(s: unknown): string | null {
  if (typeof s !== "string" || s.length > 60) return null;
  const all = s.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const bare = (all.length === SIZE + 2 && all.startsWith("WB") ? all.slice(2) : all).replace(/O/g, "0").replace(/[IL]/g, "1");
  return bare.length === SIZE && [...bare].every((c) => LETTERS.includes(c)) ? dress(bare) : null;
}

// ---- The name
export const NAME_MAX = 16;
const FIRST = "Lucky Sleepy Brave Dizzy Fancy Grumpy Jolly Sneaky Wobbly Zippy Cosmic Dusty Electric Fuzzy Gentle Hasty Itchy Jazzy Kind Lazy Mighty Noble Odd Peppy Quiet Rusty Salty Tidy Upbeat Velvet Windy Zesty Bouncy Chilly Daring Eager Frosty Giddy Humble Icy Jumpy Lofty Mellow Nifty Plucky Quirky Rowdy Silly Toasty Witty Absent Breezy Curious Dapper Famous Golden Hidden Loud Misty Polite Secret Tiny Wild Wise".split(" ");
const SECOND = "Fern Otter Comet Pickle Badger Cactus Pebble Walrus Turnip Falcon Noodle Glacier Beetle Mango Lizard Acorn Puffin Waffle Canyon Magpie Radish Gecko Marble Tulip Bison Muffin Ferret Lagoon Parrot Biscuit Weasel Clover Dingo Nugget Toucan Willow Yak Teapot Tapir Bramble Heron Dune Lemur Pretzel Quokka Thistle Moose Crumpet Newt Orchid Pigeon Rocket Squid Truffle Wombat Zebra Donkey Lentil Possum Kettle Spoon Volcano Kiwi Panda".split(" ");
/** Two random words, such as "Wobbly Turnip". With `busy`, a number too, for when the plain one is taken. */
export function randomName(busy = false, chance: () => number = Math.random): string {
  const one = (l: string[]) => l[Math.floor(chance() * l.length)]!;
  for (;;) {
    const name = `${one(FIRST)} ${one(SECOND)}`, whole = busy ? `${name} ${10 + Math.floor(chance() * 990)}` : name;
    // A number can turn a name rude, so it goes through the same check.
    if (!nameError(whole)) return whole;
  }
}
/** Names that look the same are the same: "Lucky Fern", "luckyfern" and "LUCKY-FERN". */
export const nameKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
/** Found anywhere in a name. Words that hide inside innocent ones are in WHOLE. */
const RUDE = "fuck fuk shit cunt nigg niga fagg bitch whore slut penis vagina dildo porn rapist nazi hitler jizz wank twat pussy bollock bastard asshole arsehole kike chink spic retard tranny dyke cock boob titties blowjob handjob cumshot orgasm masturb pedo paedo incest suicide killyour kkk1488 1488 heilh".split(" ");
const WHOLE = new Set("ass arse cum tit tits sex sexy anal anus coon dick dicks fag fags hoe homo jap gook paki rape poof crap piss prick kys kkk fuk fck fuc cock wog nig".split(" "));
const FINE = /peacock|cockatoo|cockatiel|hancock|cocktail|cockle|shitake|shiitake|spice|spicy|spick|torpedo|klondyke|vandyke/g;
const plain = (s: string) => s.toLowerCase().replace(/[013457@$!]/g, (c) => ({ "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", $: "s", "!": "i" })[c]!);
export function nameError(s: unknown): string | null {
  if (typeof s !== "string" || !/^[A-Za-z0-9]+(?:[ -][A-Za-z0-9]+)*$/.test(s) || nameKey(s).length < 3) return "Use 3 to 16 letters or numbers.";
  if (s.length > NAME_MAX) return "Use 3 to 16 letters or numbers.";
  const forms = [s.toLowerCase(), plain(s)];
  for (const f of forms) {
    const joined = f.replace(/[^a-z0-9]/g, "").replace(FINE, "");
    // A letter said many times is the same rude word.
    if (RUDE.some((w) => joined.includes(w) || joined.replace(/(.)\1+/g, "$1").includes(w.replace(/(.)\1+/g, "$1")) && w.length > 4)) return "Try another name.";
    if (f.split(/[ -]/).some((w) => WHOLE.has(w)) || WHOLE.has(joined)) return "Try another name.";
  }
  return null;
}

// ---- What can be done, checked the same way by the server and the playtest
export function buyError(w: Wallet, item: unknown): string | null {
  const it = whereling(item);
  if (!it || !it.price) return "The shop doesn't have that one.";
  if (owns(w, it.id)) return `You already have ${it.name}.`;
  return w.bucks < it.price ? `You need ${it.price - w.bucks} more.` : null;
}
export function sendError(w: Wallet, item: unknown, to: string): string | null {
  const it = whereling(item);
  if (!it || !w.owned.includes(it.id)) return "You don't have that one.";
  return nameKey(to) === nameKey(w.name) ? "That's you." : null;
}
/** How many good days away something is. */
export const daysTo = (short: number) => {
  const n = Math.ceil(short / 200);
  return n <= 1 ? "One good day away" : `About ${n} good days away`;
};
export const priceOf = (item: string) => lookup(item).price;
export const money = (n: number) => n.toLocaleString("en-US");
