import { useEffect, useRef } from "preact/hooks";
import { Key } from "./Showcase";

/** From package.json, so it always names the release that is running. */
declare const __VERSION__: string;
const CODE = "https://github.com/mreider/whereling";

export const Foot = ({ onAbout }: { onAbout: () => void }) => (
  <footer class="foot"><button aria-haspopup="dialog" onClick={onAbout}>About</button> <span>v{__VERSION__}</span></footer>
);

/** What this is, who to thank, and where the code lives. The address /#about opens it too. */
export function About({ onClose }: { onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => box.current!.showModal(), []);
  const close = () => {
    if (location.hash === "#about") history.replaceState(null, "", location.pathname + location.search);
    onClose();
  };
  return (
    <dialog ref={box} class="more about" aria-labelledby="about-title" onClose={close} onClick={(e) => e.target === box.current && box.current!.close()}>
      <div>
        <button class="info close" aria-label="Close" onClick={() => box.current!.close()}>×</button>
        <h2 id="about-title">About Whereling</h2>
        <p>A daily game about where things on Earth are found. Each day brings five questions. Two are about nature: animals, plants, the earth, things that are gone, and invaders. Three are about the world we live in: extremes, what is made where, power, people, food, culture, and language.</p>
        <p>Name three countries for each one. The more surprising a right answer is, the more it scores. Wrong answers cost nothing. The bar at the top shows your points out of the most anyone could score that day.</p>
        <Key />
        <p>Everyone gets the same five. New ones come at midnight in New York. When you finish, see the high scores and what everyone else answered.</p>
        <p>Points also turn into wherebucks. Spend them on new wherelings, or send one to a friend. Everything is saved under your wherecode. Copy it, and you can carry on with any phone or computer.</p>
        <p>The answers come from open sources, such as Kew Gardens, GBIF, the US Geological Survey, Our World in Data and Wikipedia. "Read more" lists them for each question. Think one is wrong? <a href={`${CODE}/issues`} target="_blank" rel="noreferrer">Tell us on GitHub</a>.</p>
        <p class="links">
          <a class="go coffee" href="https://buymeacoffee.com/mreider" target="_blank" rel="noreferrer">Buy me a coffee</a>
          <a class="go" href={CODE} target="_blank" rel="noreferrer">Code on GitHub</a>
        </p>
        <p class="version">Version {__VERSION__}</p>
      </div>
    </dialog>
  );
}
