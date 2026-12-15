import { useEffect, useRef, useState, useContext } from "react";
import { motion, AnimatePresence } from "framer-motion";
import MinecraftDisc3D from "./3d/MinecraftDisc3D";
import { API_URL } from "@/config";
import { LoadingContext } from "@/App";

const EASE = [0.16, 1, 0.3, 1] as const;
const SOFT = [0.22, 1, 0.36, 1] as const;

/*
 * Poster geometry, expressed in "title em" units (1em = title font-size).
 * The disc, badge and title share the same em, so the composition scales as
 * one piece and the disc always overlaps the end of the title.
 */
const DISC_SIZE = 1.7;
const DISC_OVERLAP = 0.54;
const MIN_LOAD_MS = 2200;

const Hero = () => {
  const { isLoading, setIsLoading } = useContext(LoadingContext);
  const [dataLoaded, setDataLoaded] = useState(false);
  const [fontsReady, setFontsReady] = useState(false);
  const [progress, setProgress] = useState(0);
  const show = !isLoading;

  // Warm up the API (never blocks longer than 2s)
  useEffect(() => {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 2000);
    (async () => {
      try {
        await fetch(`${API_URL}/api/projects?_limit=6&t=${Date.now()}`, { signal: controller.signal });
      } catch {
        /* local fallback data renders immediately */
      } finally {
        clearTimeout(timeoutId);
        setDataLoaded(true);
      }
    })();
    return () => {
      clearTimeout(timeoutId);
      controller.abort();
    };
  }, []);

  // Wait for Anton so the title width (and therefore disc position) never jumps
  useEffect(() => {
    let done = false;
    const finish = () => {
      if (!done) {
        done = true;
        setFontsReady(true);
      }
    };
    const fallback = window.setTimeout(finish, 1500);
    (document as any).fonts?.load?.('400 100px "Anton"').then(finish, finish) ?? finish();
    return () => clearTimeout(fallback);
  }, []);

  // Loader progress: eased over a minimum duration, held at 90% until everything is ready
  const readyRef = useRef(false);
  readyRef.current = dataLoaded && fontsReady;

  useEffect(() => {
    const start = performance.now();
    let current = 0;
    let shown = -1;
    let raf = 0;
    let finishTimer = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / MIN_LOAD_MS);
      const eased = 1 - Math.pow(1 - t, 2.2);
      const target = readyRef.current ? eased : Math.min(0.9, eased);
      current += (target - current) * 0.12;
      if (t >= 1 && readyRef.current && 1 - current < 0.004) current = 1;

      const rounded = Math.round(current * 100) / 100;
      if (rounded !== shown) {
        shown = rounded;
        setProgress(rounded);
      }

      if (current >= 1) {
        finishTimer = window.setTimeout(() => setIsLoading(false), 220);
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(finishTimer);
    };
  }, [setIsLoading]);

  return (
    <section className="relative h-[100svh] min-h-[600px] overflow-hidden bg-[#2D2B32] text-[#ECE8F1]">
      <div
        aria-hidden
        className="absolute inset-0 pointer-events-none"
        style={{
          background: "linear-gradient(116deg, #2D2B32 0%, #2D2B32 62%, #37343E 62%, #37343E 100%)",
        }}
      />
      <div aria-hidden className="moody-grain absolute inset-0 opacity-[0.04] mix-blend-overlay pointer-events-none" />

      <div className="relative z-10 h-full flex flex-col px-[max(20px,4vw)] pt-[84px] pb-[max(20px,3.5vh)]">
        {/* Poster stage */}
        <div className="flex-1 min-h-0 flex items-center">
          <div className="relative w-fit" style={{ fontSize: "min(24vw, 38vh)" }}>
            <h1 className="relative z-10 font-display font-normal uppercase leading-[0.88] tracking-[-0.005em] text-[#6E5D87] origin-center scale-y-[1.1] select-none pointer-events-none">
              {["WOLVER", "WOLV"].map((word, i) => (
                <span key={word} className="block overflow-hidden">
                  <motion.span
                    className="block"
                    initial={{ y: "105%" }}
                    animate={{ y: show ? "0%" : "105%" }}
                    transition={{ duration: 0.95, delay: show ? 0.15 + i * 0.1 : 0, ease: EASE }}
                  >
                    {word}
                  </motion.span>
                </span>
              ))}
            </h1>

            {/* The disc is the loader: visible from the start, spinning fast, then easing down */}
            <motion.div
              className="absolute z-20"
              style={{
                width: `${DISC_SIZE}em`,
                height: `${DISC_SIZE}em`,
                left: `calc(100% - ${DISC_OVERLAP}em)`,
                top: "50%",
                marginTop: `-${DISC_SIZE / 2}em`,
              }}
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: fontsReady ? 1 : 0, scale: fontsReady ? 1 : 0.92 }}
              transition={{ duration: 0.7, ease: SOFT }}
            >
              <MinecraftDisc3D className="w-full h-full" loading={isLoading} progress={progress} />
            </motion.div>

            {/* Round stamp badge */}
            <motion.a
              href="#contact"
              onClick={(e) => {
                e.preventDefault();
                document.getElementById("contact")?.scrollIntoView({ behavior: "smooth" });
              }}
              className="absolute z-30 hidden sm:flex items-center justify-center rounded-full bg-[#A595BF] hover:bg-[#B3A4CB] text-[#26232C] transition-colors cursor-target"
              style={{
                width: "0.36em",
                height: "0.36em",
                left: "calc(100% + 0.76em)",
                top: "calc(50% + 0.67em)",
                boxShadow: "0 0.03em 0.08em rgba(0,0,0,0.35)",
                pointerEvents: show ? "auto" : "none",
              }}
              initial={{ opacity: 0, scale: 0.6, rotate: -30 }}
              animate={{ opacity: show ? 1 : 0, scale: show ? 1 : 0.6, rotate: show ? -10 : -30 }}
              transition={{ duration: 0.8, delay: show ? 0.55 : 0, ease: SOFT }}
            >
              <span
                className="flex flex-col items-center text-center font-bold uppercase leading-[1.1]"
                style={{ fontSize: "0.046em", letterSpacing: "0.08em" }}
              >
                <span>Open</span>
                <span>For Work</span>
              </span>
            </motion.a>
          </div>
        </div>

        {/* Bottom row: loading readout, then the info columns */}
        <div className="relative h-[34px] sm:h-[38px]">
          <AnimatePresence mode="wait">
            {isLoading ? (
              <motion.div
                key="loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.4, ease: SOFT }}
                className="absolute left-0 bottom-0 text-[10px] sm:text-[11px] uppercase tracking-[0.16em] leading-relaxed text-[#ECE8F1]/55"
              >
                <p className="font-semibold text-[#ECE8F1]/85">Dropping the needle</p>
                <div className="flex items-center gap-3 mt-1">
                  <div className="w-36 sm:w-44 h-px bg-[#ECE8F1]/15 overflow-hidden">
                    <div
                      className="h-full w-full origin-left bg-[#A595BF]"
                      style={{ transform: `scaleX(${progress})` }}
                    />
                  </div>
                  <span className="tabular-nums">{String(Math.round(progress * 100)).padStart(2, "0")}%</span>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="info"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, delay: 0.35, ease: SOFT }}
                className="absolute left-0 bottom-0 flex flex-wrap gap-x-16 gap-y-3 text-[10px] sm:text-[11px] uppercase tracking-[0.16em] leading-relaxed text-[#ECE8F1]/55"
              >
                <div>
                  <p className="font-semibold text-[#ECE8F1]/85">Server Setup · Plugins</p>
                  <p>Optimization & Custom Systems</p>
                </div>
                <div>
                  <p className="font-semibold text-[#ECE8F1]/85">Blockbench · Textures</p>
                  <p>Custom Models & GUIs</p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
};

export default Hero;
