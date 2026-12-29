/**
 * The characters a player can collect and wear. The first one is free.
 * The order here is the order of the drawings in web/wherelings.png, so after any change run `python3 tools/wherelings.py`.
 * A good day is about 200 points, so the ladder goes from half a day to a week. Never remove one: people own them.
 */
const PRICES = [100, 200, 350, 500, 750, 1000, 1250, 1500] as const;
const FREE: [string, string, string] = ["bear", "Bear Goggles", "Can't see a thing. Won't admit it."];
/** Six for each price: two animals, two plants, two rocks. */
const LADDER: [string, string, string][] = [
  // 100
  ["slug", "Sir Slug", "On his way. Please hold."],
  ["frog", "Frog Doug", "Has a lot of feelings about flies."],
  ["bean", "Bean Gene", "Full of beans. Is one bean."],
  ["spud", "Spud Bud", "Your friend. Also a side dish."],
  ["pebble", "Pebble Dave", "Was a boulder. Let himself go."],
  ["moss", "Moss Ross", "Claims it's a haircut."],
  // 200
  ["duck", "Duck Chuck", "Nobody has told him to duck."],
  ["hamster", "Ham Stan", "Not ham. Please stop asking."],
  ["cactus", "Cactus Gus", "A hugger. Sadly."],
  ["turnip", "Turnip Pip", "Always turns up."],
  ["slate", "Slate Nate", "Great at a clean start."],
  ["sandy", "Sandy Andy", "Afraid of exactly one thing: Tuesday's tide."],
  // 350
  ["bobcat", "Bob Bobcat", "Bob Bobcat, cat. Bob."],
  ["penguin", "Gwen Penguin", "Dressed up. Nowhere to fly."],
  ["fern", "Fern Vern", "Big hair. Small pot."],
  ["shroom", "Shroom Groom", "A real fun guy. Now taken."],
  ["quartz", "Quartz Schwartz", "Says he can feel your energy."],
  ["coal", "Coal Joel", "One squeeze from greatness."],
  // 500
  ["owl", "Hal Owl", "Who? Hal. Who? Hal."],
  ["axolotl", "Axel Lotl", "Grew his own leg back. Won't stop talking about it."],
  ["flytrap", "Venus Dennis", "Open for lunch."],
  ["pinecone", "Pine Joan", "Falls for everyone."],
  ["opal", "Opal Al", "A different color in every photo."],
  ["geode", "Geode Theo", "Plain outside. Party inside."],
  // 750
  ["crab", "Disco Crab", "Only knows the side step."],
  ["llama", "Drama Llama", "You won't believe what the alpaca said."],
  ["sunflower", "Sunny Flo", "Follows the sun. Never followed back."],
  ["corn", "Corn Vaughn", "All ears."],
  ["amber", "Amber Bert", "Bert is the bug."],
  ["lava", "Lava Laura", "Just needs to let it out."],
  // 1000
  ["moth", "Goth Moth", "Hates the light. Can't stay away."],
  ["shark", "Shark Mark", "Smiles too much for an accountant."],
  ["orchid", "Rich Orchid", "Watered with sparkling water only."],
  ["chili", "Chili Billy", "Not chilly."],
  ["ruby", "Ruby Rudy", "Red, but not embarrassed."],
  ["gold", "Gold Harold", "Heart of gold. Everything of gold."],
  // 1250
  ["bat", "Count Bat", "Counts bats. One. That's him."],
  ["narwhal", "Gnarly Narwhal", "Yes, it's real. Yes, you may stare."],
  ["melon", "Melon Ellen", "One slice short of a whole."],
  ["bonsai", "Bonsai Guy", "Eighty years old. Still short."],
  ["meteor", "Meteor Pete", "Here for a good time, not a long time."],
  ["iceberg", "Ice Bryce", "There's more to him. Much more."],
  // 1500
  ["trex", "T. Rex Rick", "King of the dinosaurs. Can't fix his crown."],
  ["phoenix", "Phoenix Nick", "Has died nine times. Feels great."],
  ["dragonfruit", "Dragon Fruit", "Half dragon. Half breakfast."],
  ["kale", "King Kale", "Nobody voted for him."],
  ["diamond", "Diamond Di", "Used to be coal. Never mentions it."],
  ["moon", "June Moon", "Knows what you did last night."],
];

export interface Whereling { id: string; name: string; line: string; price: number; /** Its place on the sheet. */ at: number }
export const WHERELINGS: Whereling[] = [FREE, ...LADDER].map(([id, name, line], at) => ({ id, name, line, at, price: at ? PRICES[Math.floor((at - 1) / 6)]! : 0 }));
export const STARTER = FREE[0];
const byId = new Map(WHERELINGS.map((w) => [w.id, w]));
export const whereling = (id: unknown): Whereling | undefined => byId.get(id as string);
/** For showing: an unknown one looks like the starter. */
export const lookup = (id: string) => byId.get(id) ?? WHERELINGS[0]!;
/** The shelves of the shop, cheapest first. */
export const SHELVES = PRICES.map((price) => ({ price, items: WHERELINGS.filter((w) => w.price === price) }));
