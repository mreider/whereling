import "@fontsource/silkscreen/400.css";
import "@fontsource/press-start-2p/400.css";
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import "./style.css";
import { render } from "preact";
import { App } from "./App";
import { soloApi } from "./solo";

render(<App api={soloApi} />, document.getElementById("app")!);
