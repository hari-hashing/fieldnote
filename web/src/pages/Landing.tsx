import { useEffect, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { ArrowRight, Hand, Move3d } from "lucide-react";
import Field from "./landing/Field";
import SwipeDeck from "./landing/SwipeDeck";
import Waitlist from "./landing/Waitlist";
import useSettle from "./landing/useSettle";
import { fade } from "./landing/motion";
import { useLandingData, type LandingData } from "@/lib/landing";
import BackgroundPaths from "@/components/kokonutui/background-paths";
import BlurText from "@/components/reactbits/BlurText";
import RotatingText from "@/components/reactbits/RotatingText";
import ShinyText from "@/components/reactbits/ShinyText";
import ScrollReveal from "@/components/reactbits/ScrollReveal";
import CountUp from "@/components/reactbits/CountUp";
import SpotlightCard from "@/components/reactbits/SpotlightCard";

// The original atlas site, served next to the landing page (scripts/build_site.py). A real
// link, not a router route: relative to the page, so it works under /fieldnote/ too.
const ATLAS_URL = "./atlas/";

const LANDING_FONTS =
  "https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap";
const FONTS_ID = "fieldnote-landing-fonts";

/**
 * Landing-only page chrome, fully undone on unmount so the atlas is untouched:
 * - html.landing-active scopes Tailwind preflight, the page background, the body
 *   font and the short-screen font-size media queries (see index.css);
 * - the landing fonts stylesheet;
 * - the scroll position: any in-flight settle glide is cancelled and the next
 *   route starts at the top, as a fresh page load would.
 */
function useLandingChrome() {
  useEffect(() => {
    const html = document.documentElement;
    let link = document.getElementById(FONTS_ID) as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement("link");
      link.id = FONTS_ID;
      link.rel = "stylesheet";
      link.href = LANDING_FONTS;
      document.head.appendChild(link);
    }
    html.classList.add("landing-active");
    return () => {
      html.classList.remove("landing-active");
      document.getElementById(FONTS_ID)?.remove();
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    };
  }, []);
}

// Used if landing.json can't be loaded: the ribbon still renders, the deck shows a notice.
const EMPTY: LandingData = { stats: { papers: 0, bins: 0, opps: 0 }, cards: [], bins: [], bridges: [] };

function Eyebrow({ children }: { children: string }) {
  return (
    <motion.div {...fade} className="mb-6 font-mono text-xs uppercase tracking-[0.18em] text-accent">
      {children}
    </motion.div>
  );
}

function Section({ shape, children, className = "" }: { shape: number; children: ReactNode; className?: string }) {
  return (
    <section data-shape={shape} className={`relative flex h-svh flex-col justify-end overflow-hidden px-[7vw] py-[7vh] min-[560px]:justify-center min-[560px]:px-[8vw] ${className}`}>
      {children}
    </section>
  );
}

const PAIRS = [
  ["Non-equilibrium thermodynamics", "Diffusion models"],
  ["Ant colonies", "Information in markets"],
  ["Sentences", "Numbers (Gödel)"],
];

const ROADMAP: [string, string, string][] = [
  ["next", "Swipe to build your graph", "Swipe through paper abstracts. What you keep builds a graph of your research interests."],
  ["next", "Directions across fields", "Get research directions that link your main field to the secondary and tertiary fields you care about, and steer them yourself."],
  ["later", "Reproduction pipeline", "Go from a paper to a runnable baseline."],
  ["later", "autoResearch hub", "Tools and resources for automated research workflows."],
  ["later", "Per-prompt inference", "Run reasoning models and pay per prompt, no subscription."],
];

function SpinHint() {
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const off = () => setGone(true);
    window.addEventListener("fieldnote:spun", off, { once: true });
    return () => window.removeEventListener("fieldnote:spun", off);
  }, []);
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: gone ? 0 : 1 }} transition={{ delay: gone ? 0 : 2.2, duration: 0.8 }}
      className="pointer-events-none absolute bottom-[12vh] right-[14vw] hidden items-center gap-2 font-mono text-[0.68rem] uppercase tracking-[0.14em] text-faint md:flex">
      <Move3d size={14} /> drag to spin
    </motion.div>
  );
}

export default function Landing() {
  useLandingChrome();
  useSettle();
  const landing = useLandingData();
  const data = landing.status === "ready" ? landing.data : landing.status === "error" ? EMPTY : null;
  const stats = landing.status === "ready" ? landing.data.stats : null;

  return (
    <>
      {/* Mounted once the (small) landing.json has arrived, so the ribbon is built once with real bins. */}
      {data && <Field data={data} />}
      {/* veil keeps the copy readable over the particles */}
      <div className="pointer-events-none fixed inset-0 z-[1] bg-[linear-gradient(180deg,rgba(7,8,12,.1)_0%,rgba(7,8,12,.55)_45%,rgba(7,8,12,.92)_75%)] min-[560px]:bg-[linear-gradient(90deg,rgba(7,8,12,.92)_0%,rgba(7,8,12,.65)_38%,rgba(7,8,12,0)_70%)]" />

      {/* pointer-events-none so the ribbon behind can be grabbed; content blocks opt back in */}
      <main className="pointer-events-none relative z-[2]">
        {/* 0 · Hero */}
        <Section shape={0}>
          <SpinHint />
          <div className="pointer-events-auto max-w-xl min-[560px]:max-md:max-w-[52%]">
            <div className="mb-6 font-mono text-xs uppercase tracking-[0.18em]">
              <ShinyText text="Fieldnote · Beta" color="#ffb86b" shineColor="#fff4e6" speed={3} />
            </div>
            <BlurText text="Hello," animateBy="letters" trigger="load" delay={60}
              className="font-serif text-[clamp(3.2rem,8vw,6.5rem)] leading-[0.95] text-ink" />
            <BlurText text="researcher." animateBy="letters" trigger="load" delay={60}
              className="font-serif italic text-[clamp(3.2rem,8vw,6.5rem)] leading-[0.95] text-accent" />
            <motion.p {...fade} className="mt-7 max-w-md text-[1.06rem] leading-relaxed text-muted">
              Fieldnote is a research atlas today and a map between fields tomorrow: a place to find where
            </motion.p>
            <motion.div {...fade} className="mt-2 flex h-9 items-center text-[1.06rem]">
              <RotatingText
                texts={["thermodynamics meets diffusion models", "ant colonies meet markets", "sentences meet numbers", "your field meets the next one"]}
                effect="blur" rotationInterval={2600} staggerDuration={0.015} splitBy="words"
                mainClassName="overflow-hidden rounded-md bg-accent/12 px-2.5 py-1 text-accent"
              />
            </motion.div>
            <div className="mt-12 flex items-center gap-3 font-mono text-[0.72rem] uppercase tracking-[0.14em] text-faint">
              <span className="h-9 w-px animate-pulse bg-gradient-to-b from-accent to-transparent" /> Scroll
            </div>
          </div>
        </Section>

        {/* 1 · Our story */}
        <Section shape={1}>
          <div className="pointer-events-auto max-w-2xl min-[560px]:max-md:max-w-[56%]">
            <Eyebrow>01 · Our story</Eyebrow>
            <ScrollReveal baseOpacity={0.12} enableBlur blurStrength={6} baseRotation={2}
              textClassName="font-serif !font-normal !text-[clamp(2rem,4.4vw,3.4rem)] !leading-[1.08] text-ink">
              We're two friends who keep running into the same thing: problems in fields that never cite each other turn out to be the same problem in different notation.
            </ScrollReveal>
            <motion.p {...fade} className="mt-6 max-w-lg text-[1.06rem] leading-relaxed text-muted">
              Chasing those links became a habit, then a side project, and now this.
            </motion.p>
          </div>
        </Section>

        {/* 2 · The idea */}
        <Section shape={2}>
          <div className="pointer-events-auto max-w-xl min-[560px]:max-md:max-w-[52%]">
            <Eyebrow>02 · The idea</Eyebrow>
            <h2 className="font-serif text-[clamp(2.3rem,5vw,3.8rem)] leading-[1.02]">
              <BlurText text="Different representations." className="text-ink" delay={40} />
              <BlurText text="Same structure." className="italic text-accent" delay={40} />
            </h2>
            <motion.p {...fade} className="mt-5 text-[1.06rem] leading-relaxed text-muted">
              Domains that look unrelated are often one idea seen from two sides. Go one level deeper, or find the right mapping, and the boundary starts to disappear.
            </motion.p>
            <div className="mt-7 grid gap-3">
              {PAIRS.map(([a, b], i) => (
                <motion.div key={a} {...fade} transition={{ ...fade.transition, delay: 0.1 * i }}>
                  <SpotlightCard spotlightColor="rgba(255,184,107,0.22)" theme="dark" className="!rounded-xl !p-0">
                    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-5 py-4 text-[0.95rem]">
                      <span className="text-ink">{a}</span>
                      <span className="font-mono text-xs text-accent">↔</span>
                      <span className="text-right text-muted">{b}</span>
                    </div>
                  </SpotlightCard>
                </motion.div>
              ))}
            </div>
            <motion.div {...fade} className="mt-5 font-mono text-[0.72rem] tracking-[0.08em] text-faint">
              ↳ a Möbius strip looks two-sided. It has one side.
            </motion.div>
          </div>
        </Section>

        {/* 3 · Live today */}
        <Section shape={3}>
          <div className="pointer-events-auto max-w-xl min-[560px]:max-md:max-w-[52%]">
            <Eyebrow>03 · Live today</Eyebrow>
            <h2 className="font-serif text-[clamp(2.3rem,5vw,3.8rem)] leading-[1.02]">
              <BlurText text="An atlas of" className="text-ink" delay={40} />
              <BlurText text="embodied AI." className="italic text-accent" delay={40} />
            </h2>
            <motion.p {...fade} className="mt-5 text-[1.06rem] leading-relaxed text-muted">
              Vision-language models, vision-language-action models, world models and robotics, sorted by the problem each paper tackles. A daily arXiv pipeline keeps it current and flags thinly covered areas.
            </motion.p>
            <div className="mt-7 grid grid-cols-3 gap-3">
              {([[stats?.papers, "papers indexed"], [stats?.bins, "research bins"], [stats?.opps, "open research leads"]] as const).map(([n, label]) => (
                <SpotlightCard key={label} spotlightColor="rgba(127,214,255,0.2)" theme="dark" className="!rounded-xl !p-4">
                  {n === undefined ? (
                    <span className="font-serif text-[2.2rem] leading-none text-ink">—</span>
                  ) : (
                    <CountUp to={n} separator="," duration={1.6} className="font-serif text-[2.2rem] leading-none text-ink" />
                  )}
                  <div className="mt-2 text-[0.75rem] leading-snug text-muted">{label}</div>
                </SpotlightCard>
              ))}
            </div>
            <motion.a {...fade} href={ATLAS_URL}
              className="mt-8 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.03] px-5 py-3 text-[0.95rem] font-medium text-ink transition hover:border-accent hover:bg-accent/10">
              Open the atlas <ArrowRight size={16} />
            </motion.a>
          </div>
        </Section>

        {/* 4 · What's coming (compacted below 768px: roadmap bodies hidden; below 560px the list is hidden) */}
        <Section shape={4}>
          <div className="grid max-w-6xl items-center gap-6 min-[560px]:grid-cols-2 md:grid-cols-[1.05fr_1fr] md:gap-12">
            <div className="pointer-events-auto order-2 min-[560px]:order-1">
              <Eyebrow>04 · What's coming</Eyebrow>
              <h2 className="mb-6 font-serif text-[clamp(1.9rem,5vw,3.8rem)] leading-[1.02] max-[559px]:mb-0">
                <BlurText text="From what you read" className="text-ink" delay={40} />
                <BlurText text="to where to go next." className="italic text-accent" delay={40} />
              </h2>
              <ul className="hidden min-[560px]:block">
                {ROADMAP.map(([tag, title, body], i) => (
                  <motion.li key={title} {...fade} transition={{ ...fade.transition, delay: 0.06 * i }}
                    className="border-b border-white/10 py-3.5 first:border-t">
                    <span className={`mr-2.5 rounded px-2 py-0.5 align-[2px] font-mono text-[0.62rem] uppercase tracking-[0.14em] ${tag === "next" ? "bg-accent text-bg" : "border border-white/15 text-muted"}`}>{tag}</span>
                    <strong className="font-medium text-ink">{title}</strong>
                    <p className="mt-1 hidden text-[0.9rem] leading-relaxed text-muted md:block">{body}</p>
                  </motion.li>
                ))}
              </ul>
            </div>
            <motion.div {...fade} className="pointer-events-auto order-1 flex flex-col items-center min-[560px]:order-2">
              <div className="mb-5 flex items-center gap-2 font-mono text-[0.7rem] uppercase tracking-[0.14em] text-accent max-[559px]:mb-3">
                <Hand size={14} /> Try it: right adds to your graph, left skips
              </div>
              {data ? (
                <SwipeDeck cards={data.cards} bins={data.bins} />
              ) : (
                <div className="flex h-[330px] w-[min(310px,80vw)] items-center justify-center rounded-2xl border border-white/10 bg-[#11131b] p-6 text-center font-mono text-[0.72rem] text-faint min-[560px]:h-[380px]">
                  Loading research index…
                </div>
              )}
              <div className="mt-4 hidden max-w-xs text-center text-[0.75rem] text-faint md:block">
                Real abstracts from the atlas. Every paper you keep lights up its field on the map.
              </div>
            </motion.div>
          </div>
        </Section>

        {/* 5 · Join */}
        <Section shape={5} className="!p-0">
          <BackgroundPaths count={34} speed={0.6} angle={-6} interactive={false} className="pointer-events-none h-svh min-h-0 w-full !items-end !justify-start bg-transparent px-[7vw] py-[7vh] text-ink min-[560px]:!items-center min-[560px]:px-[8vw]">
            <div className="pointer-events-auto max-w-xl min-[560px]:max-md:max-w-[52%]">
              <Eyebrow>05 · Join the beta</Eyebrow>
              <h2 className="font-serif text-[clamp(2.3rem,5vw,3.8rem)] leading-[1.02]">
                <BlurText text="Help us" className="inline-flex text-ink" delay={40} />{" "}
                <BlurText text="map it." className="inline-flex italic text-accent" delay={40} />
              </h2>
              {/* Not the zip's "Nothing else.": joining subscribes to the weekly digest, so the copy says so. */}
              <motion.p {...fade} className="mt-5 text-[1.06rem] leading-relaxed text-muted">
                Leave your email and we'll tell you when swiping opens. Until then you'll get the weekly research digest; unsubscribe any time.
              </motion.p>
              <Waitlist />
              <motion.a {...fade} href={ATLAS_URL}
                className="mt-2 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/[0.04] px-6 py-3.5 text-base font-semibold text-ink transition hover:border-accent hover:bg-accent/10">
                Go to the website <ArrowRight size={18} />
              </motion.a>
              <footer className="mt-16 font-mono text-[0.72rem] tracking-[0.06em] text-faint">Built by two friends · Fieldnote © 2026</footer>
            </div>
          </BackgroundPaths>
        </Section>
      </main>
    </>
  );
}
