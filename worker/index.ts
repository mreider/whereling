import type { Specimen } from "../shared/schema";
import { createApp } from "./app";

// Bundled into the Worker only. `npm test` checks that no answer reaches the public files.
const files = import.meta.glob<Specimen>("../content/specimens/*/*.json", { eager: true, import: "default" });

export default createApp(Object.values(files));
