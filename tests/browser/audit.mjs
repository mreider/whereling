// Looks at a screen the way a careful person would: does any text run into other text, get cut off or leave the
// screen, is any button covered or too small, and does anything say "wallet"?

/** Everything found on any screen, reported together at the end. */
export const problems = [];

export async function audit(page, name) {
  const { width, height } = page.viewportSize();
  const found = await page.evaluate(() => {
    const bad = [], dialogs = [...document.querySelectorAll("dialog[open]")];
    const root = document.querySelector(".veil") ?? dialogs.at(-1) ?? document.querySelector(".stage");
    const W = innerWidth, H = innerHeight;
    const scroller = root.closest?.("dialog")?.querySelector(".den-body") ?? (root.matches("dialog") ? root : null);
    const area = scroller ? scroller.getBoundingClientRect() : { top: 0, bottom: H };
    const shows = (el) => {
      for (let e = el; e && e !== document; e = e.parentElement) {
        const s = getComputedStyle(e);
        if (s.visibility === "hidden" || s.display === "none" || s.clipPath.startsWith("inset(50%") || Number(s.opacity) === 0 || e.classList.contains("unseen")) return false;
      }
      return true;
    };
    const label = (el) => `${el.className?.baseVal ?? el.className ?? ""} "${(el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 30)}"`;
    // Every run of words, where it is drawn.
    const words = [];
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode()); ) {
      const el = n.parentElement;
      if (!n.data.trim() || el.closest(".paper, .bit, .burst, .cheer, .share-tag, option") || !shows(el)) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) {
        if (r.width < 2) continue;
        if (scroller?.contains(el) && (r.bottom < area.top + 4 || r.top > area.bottom - 4)) continue;
        // Shortened text ends where its box does.
        const cut = getComputedStyle(el).textOverflow === "ellipsis" ? el.getBoundingClientRect().right : Infinity;
        words.push({ el, x: r.left, y: r.top + r.height * 0.18, r: Math.min(r.right, cut), b: r.bottom - r.height * 0.18, sticky: !!el.closest(".close") });
        if (r.left < -1 || r.right > W + 1 || (!scroller?.contains(el) && (r.top < -3 || r.bottom > H + 3))) bad.push(`off the screen: ${label(el)}`);
      }
      for (let e = el; e && e !== root; e = e.parentElement) {
        const s = getComputedStyle(e);
        if (s.overflowX === "hidden" && e.scrollWidth > e.clientWidth + 2 && s.textOverflow !== "ellipsis" && !e.matches(".stage, .sheet, .den")) { bad.push(`cut off: ${label(e)}`); break; }
      }
    }
    for (let i = 0; i < words.length; i++) for (let j = i + 1; j < words.length; j++) {
      const a = words[i], b = words[j];
      if (a.el === b.el || a.sticky || b.sticky) continue;
      const w = Math.min(a.r, b.r) - Math.max(a.x, b.x), h = Math.min(a.b, b.b) - Math.max(a.y, b.y);
      if (w > 1.5 && h > 1.5) bad.push(`on top of each other: ${label(a.el)} and ${label(b.el)}`);
    }
    // Every button can be pressed in its middle, and is big enough for a finger.
    for (const el of root.querySelectorAll("button, a[href], input")) {
      if (!shows(el) || el.disabled) continue;
      const r = el.getClientRects()[0], after = getComputedStyle(el, "::after"), out = after.content !== "none" && after.position === "absolute" ? -2 * (parseFloat(after.top) || 0) : 0;
      if (!r) continue;
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      if (scroller?.contains(el) && (y < area.top + 2 || y > area.bottom - 2)) continue;
      const hit = document.elementFromPoint(x, y);
      if (!hit || !(el.contains(hit) || hit.contains(el))) bad.push(`covered: ${label(el)} by ${hit && label(hit)}`);
      if (el.matches("button, input") && (r.width + out < 28 || r.height + out < 28)) bad.push(`too small to tap: ${label(el)} ${Math.round(r.width + out)}x${Math.round(r.height + out)}`);
    }
    const said = [root.innerText, ...[...root.querySelectorAll("[aria-label], [placeholder]")].flatMap((e) => [e.getAttribute("aria-label"), e.getAttribute("placeholder")])].join(" ");
    if (/wallet/i.test(said)) bad.push("it says wallet");
    if (/undefined|NaN|\[object|\u2014/.test(said)) bad.push("it says something broken");
    return [...new Set(bad)];
  });
  if (found.length) problems.push(...found.map((f) => `${name} at ${width}x${height}: ${f}`));
}
