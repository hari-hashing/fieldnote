import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, animate, motion, useMotionValue, useTransform, type PanInfo } from "motion/react";
import { Check, Plus, X } from "lucide-react";
import type { LandingBin, LandingCard } from "@/lib/landing";
import { binColor, binShort } from "./colors";

type Card = LandingCard;
type Decision = "keep" | "skip";

const THRESHOLD = 110;     // px of drag that counts as a decision
const FLICK = 650;         // or a fast flick (px/s)

function CardFace({ c }: { c: Card }) {
  return (
    <div className="flex h-full flex-col justify-between rounded-2xl border border-white/10 bg-[#11131b] p-5 text-left shadow-[0_20px_50px_-20px_rgba(0,0,0,.8)]">
      <div>
        <div className="mb-3 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em]" style={{ color: binColor(c.bin_index) }}>
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: binColor(c.bin_index) }} />
          {c.bin}
        </div>
        <div className="font-serif text-[1.35rem] leading-tight text-ink">{c.title}</div>
        <p className="mt-3 text-[0.8rem] leading-relaxed text-muted">{c.abstract}</p>
      </div>
      <div className="mt-4 font-mono text-[10px] text-faint">{String(c.id).replace(/^https?:\/\/(dx\.)?doi\.org\//, "doi:").replace(/^arxiv:/i, "arXiv ")}</div>
    </div>
  );
}

function TopCard({ c, onDecide, forced }: { c: Card; onDecide: (d: Decision) => void; forced: Decision | null }) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-260, 260], [-16, 16]);
  const keepO = useTransform(x, [18, THRESHOLD], [0, 1]);
  const skipO = useTransform(x, [-THRESHOLD, -18], [1, 0]);
  const keepGlow = useTransform(x, [0, THRESHOLD * 1.4], [0, 0.55]);
  const skipDim = useTransform(x, [-THRESHOLD * 1.4, 0], [0.45, 0]);
  const gone = useRef(false);

  const fly = useCallback((d: Decision) => {
    if (gone.current) return;
    gone.current = true;
    animate(x, d === "keep" ? 560 : -560, { duration: 0.32, ease: [0.4, 0, 0.6, 1] }).then(() => onDecide(d));
  }, [x, onDecide]);

  useEffect(() => { if (forced) fly(forced); }, [forced, fly]);

  const end = (_: unknown, info: PanInfo) => {
    if (info.offset.x > THRESHOLD || info.velocity.x > FLICK) fly("keep");
    else if (info.offset.x < -THRESHOLD || info.velocity.x < -FLICK) fly("skip");
    else animate(x, 0, { type: "spring", stiffness: 420, damping: 30 });
  };

  const hue = binColor(c.bin_index);
  return (
    <motion.div
      className="absolute inset-0 cursor-grab touch-pan-y active:cursor-grabbing"
      style={{ x, rotate, zIndex: 10 }}
      drag="x" dragMomentum={false} onDragEnd={end}
      initial={{ scale: 0.96, y: 10 }} animate={{ scale: 1, y: 0 }} transition={{ duration: 0.25 }}
    >
      <CardFace c={c} />
      {/* keep: the card warms up in its bin's colour */}
      <motion.div className="pointer-events-none absolute inset-0 rounded-2xl" style={{ opacity: keepGlow, boxShadow: `inset 0 0 0 1.5px ${hue}, 0 0 40px -6px ${hue}` }} />
      {/* skip: the card greys out */}
      <motion.div className="pointer-events-none absolute inset-0 rounded-2xl bg-[#07080c]" style={{ opacity: skipDim }} />
      <motion.div className="pointer-events-none absolute left-4 top-4 flex -rotate-6 items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[10px] uppercase tracking-[0.14em]"
        style={{ opacity: keepO, color: hue, borderColor: hue, background: "rgba(7,8,12,.75)" }}>
        <Plus size={12} /> Add to graph
      </motion.div>
      <motion.div className="pointer-events-none absolute right-4 top-4 flex rotate-6 items-center gap-1.5 rounded-md border border-white/25 px-2 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted"
        style={{ opacity: skipO, background: "rgba(7,8,12,.75)" }}>
        <X size={12} /> Skip
      </motion.div>
    </motion.div>
  );
}

export default function SwipeDeck({ cards, bins }: { cards: Card[]; bins: LandingBin[] }) {
  const [order, setOrder] = useState(() => cards.map((_, i) => i));
  const [kept, setKept] = useState<Card[]>([]);
  const [toast, setToast] = useState<{ d: Decision; c: Card; key: number } | null>(null);
  const [forced, setForced] = useState<Decision | null>(null);
  const turn = useRef(0);

  const decide = useCallback((d: Decision) => {
    const c = cards[order[0]];
    turn.current += 1;
    setToast({ d, c, key: turn.current });
    if (d === "keep") {
      setKept((k) => (k.some((x) => x.id === c.id) ? k : [...k, c]));
      window.dispatchEvent(new CustomEvent("fieldnote:keep", { detail: { bin: c.bin_index } }));
    }
    setOrder((o) => [...o.slice(1), o[0]]);   // the deck loops so it never runs dry
    setForced(null);
  }, [cards, order]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  const top = cards[order[0]];
  if (!top) {
    return (
      <div className="flex h-[330px] w-[min(310px,80vw)] items-center justify-center rounded-2xl border border-white/10 bg-[#11131b] p-6 text-center font-mono text-[0.72rem] text-faint min-[560px]:h-[380px]">
        Abstracts are unavailable right now.
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center">
      <div
        className="relative h-[330px] w-[min(310px,80vw)] outline-none min-[560px]:h-[380px]" tabIndex={0} aria-label="Paper deck. Right arrow adds to your graph, left arrow skips."
        onKeyDown={(e) => { if (e.key === "ArrowRight") setForced("keep"); if (e.key === "ArrowLeft") setForced("skip"); }}
      >
        {/* the pile behind */}
        {order.slice(1, 4).map((idx, i) => (
          <div key={cards[idx].id} className="absolute inset-0 transition-transform duration-300"
            style={{ transform: `translateY(${(i + 1) * 9}px) scale(${1 - (i + 1) * 0.045}) rotate(${(i % 2 ? -1 : 1) * (i + 1) * 2.4}deg)`, zIndex: 9 - i, opacity: 1 - i * 0.18 }}>
            <CardFace c={cards[idx]} />
          </div>
        ))}
        <TopCard key={`${top.id}-${turn.current}`} c={top} onDecide={decide} forced={forced} />
      </div>

      {/* explicit buttons, same outcome as swiping */}
      <div className="mt-6 flex items-center gap-5 max-[559px]:mt-4">
        <button onClick={() => setForced("skip")} aria-label="Skip"
          className="grid h-11 w-11 place-items-center rounded-full border border-white/15 text-muted transition hover:border-white/40 hover:text-ink">
          <X size={18} />
        </button>
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-faint">swipe or ← →</span>
        <button onClick={() => setForced("keep")} aria-label="Add to graph"
          className="grid h-11 w-11 place-items-center rounded-full border border-accent/50 text-accent transition hover:bg-accent/10">
          <Plus size={18} />
        </button>
      </div>

      {/* acknowledgement */}
      <div className="mt-4 h-8" aria-live="polite">
        <AnimatePresence mode="wait">
          {toast && (
            <motion.div key={toast.key} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.2 }}
              className="flex items-center gap-2 rounded-full border px-3 py-1.5 text-[0.78rem]"
              style={toast.d === "keep"
                ? { borderColor: `${binColor(toast.c.bin_index)}66`, color: binColor(toast.c.bin_index), background: `${binColor(toast.c.bin_index)}14` }
                : { borderColor: "rgba(238,240,246,.12)", color: "#9aa0b4" }}>
              {toast.d === "keep"
                ? <><Check size={13} /> Added to your graph · {binShort(bins[toast.c.bin_index]?.id, toast.c.bin)}</>
                : <><X size={13} /> Skipped · you'll see less like this</>}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* the user's graph so far: one dot per kept paper, coloured by bin */}
      <div className="mt-2 flex min-h-5 items-center gap-2 font-mono text-[10px] text-faint">
        <span>Your graph</span>
        <div className="flex items-center">
          {kept.length === 0 && <span className="text-faint/70">· empty</span>}
          {kept.map((c, i) => (
            <span key={c.id} className="flex items-center">
              {i > 0 && <span className="h-px w-2.5 bg-white/20" />}
              <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 18 }}
                className="h-2 w-2 rounded-full" style={{ background: binColor(c.bin_index), boxShadow: `0 0 8px ${binColor(c.bin_index)}` }} title={c.title} />
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
