import { useEffect } from "react";

/* Native, smooth scrolling — nothing is intercepted. When scrolling pauses for IDLE ms (so trackpad momentum
   and quick wheel notches count as one movement),
   the page glides to a page boundary so it never rests between two pages:
   moved more than THRESHOLD of a page in some direction → the next page that way, otherwise back.
   Landing only: the listener and any pending timer are removed on unmount. No scroll-snap, no wheel handlers. */
const THRESHOLD = 0.25;   // fraction of a page that counts as "go to the next one"
const IDLE = 180;        // ms without scroll events = the scroll has ended (wheel notches and trackpad momentum add up within this)

export default function useSettle() {
  useEffect(() => {
    const pageH = () => (document.querySelector("section[data-shape]") as HTMLElement | null)?.offsetHeight || window.innerHeight;
    const pages = () => document.querySelectorAll("section[data-shape]").length;
    let start = Math.round(window.scrollY / pageH());   // page the current scroll began on
    let settling = false, timer = 0;

    const settle = () => {
      const H = pageH(), f = window.scrollY / H;
      if (settling) {
        settling = false;
        if (Math.abs(window.scrollY - Math.round(f) * H) < 2) { start = Math.round(f); return; }
        // the glide was interrupted by a new scroll: judge that scroll from the page we were heading to
      }
      const moved = f - start;
      // past THRESHOLD → one page that way; a long fling only counts as two pages once it has
      // travelled 1.7 pages, so momentum never carries you a page further than you meant
      let target = start;
      if (Math.abs(moved) > THRESHOLD) target = start + Math.sign(moved) * Math.max(1, Math.floor(Math.abs(moved) + 0.3));
      target = Math.max(0, Math.min(pages() - 1, target));
      if (Math.abs(window.scrollY - target * H) < 2) { start = target; return; }
      settling = true;
      start = target;
      window.scrollTo({ top: target * H, behavior: "smooth" });
    };

    const onScroll = () => {
      clearTimeout(timer);
      timer = window.setTimeout(settle, IDLE);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      clearTimeout(timer);
    };
  }, []);
}
