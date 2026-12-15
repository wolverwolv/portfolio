import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { triggerVinylScratch, unlockVinylAudio } from "@/lib/vinylScratch";

interface MinecraftDisc3DProps {
  className?: string;
  /** While true the disc spins fast as a loader and the tonearm stays lifted. */
  loading?: boolean;
  /** 0..1 loading progress — the spin gradually slows as it approaches 1. */
  progress?: number;
}

/* ------------------------------------------------------------------ */
/*  Authentic 16x16 Minecraft music-disc pixel art (moody palette)     */
/* ------------------------------------------------------------------ */

const N = 16;
const C = {
  outline: "#0B0A0E",
  body: "#19171E",
  groove: "#221F29",
  collar: "#111015",
  glint: "#4A4458",
  glintSoft: "#34303D",
  glintDim: "#2B2833",
  labelHi: "#A090BC",
  labelLight: "#8676A2",
  labelMain: "#6E5D87",
  labelDark: "#56486C",
};

const rectPath = (x: number, y: number) => `M${x} ${y}h1v1h-1z`;

function buildDisc() {
  const isOutside = (x: number, y: number) =>
    x < 0 || y < 0 || x >= N || y >= N || Math.hypot(x - 7.5, y - 7.5) > 7.0;
  const isHole = (x: number, y: number) => Math.abs(x - 7.5) <= 0.5 && Math.abs(y - 7.5) <= 0.5;

  const silhouette: string[] = [];
  const groups = new Map<string, string[]>();
  const add = (fill: string, d: string) => {
    if (!groups.has(fill)) groups.set(fill, []);
    groups.get(fill)!.push(d);
  };

  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (isOutside(x, y) || isHole(x, y)) continue;
      const dx = x - 7.5;
      const dy = y - 7.5;
      const r = Math.hypot(dx, dy);
      const d = rectPath(x, y);
      silhouette.push(d);

      const onEdge =
        isOutside(x + 1, y) || isOutside(x - 1, y) || isOutside(x, y + 1) || isOutside(x, y - 1);

      let fill = C.body;
      if (r <= 2.6) {
        const s = dx + dy;
        fill = s <= -2 ? C.labelHi : s <= -1 ? C.labelLight : s >= 2 ? C.labelDark : C.labelMain;
      } else if (onEdge) {
        fill = C.outline;
      } else if (r <= 3.6) {
        fill = C.collar;
      } else if (dx < 0 && dy < 0 && Math.abs(dx - dy) <= 1) {
        fill = dx === dy ? C.glint : C.glintSoft;
      } else if (dx > 0 && dy > 0 && dx === dy) {
        fill = C.glintDim;
      } else if (r > 4.4 && r <= 5.2) {
        fill = C.groove;
      }
      add(fill, d);
    }
  }

  return {
    silhouette: silhouette.join(""),
    layers: Array.from(groups.entries()).map(([fill, ds]) => ({ fill, d: ds.join("") })),
  };
}

const DISC = buildDisc();
const LAYERS = 10;          // stacked slices that form the item thickness
const THICKNESS = 0.055;    // total thickness as a fraction of disc size
const IDLE_SPEED = 72;      // deg/s once loaded
const LOADER_SPEED = 1080;  // deg/s at the start of loading (3 rev/s)
const BASE_TILT_X = 12;
const BASE_TILT_Y = -14;

const MinecraftDisc3D = ({ className = "", loading = false, progress = 1 }: MinecraftDisc3DProps) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const tiltRef = useRef<HTMLDivElement>(null);
  const spinRef = useRef<HTMLDivElement>(null);
  const pointer = useRef({ tx: 0, ty: 0, x: 0, y: 0 });
  const [isPlaying, setIsPlaying] = useState(true);
  const [size, setSize] = useState(500);

  const stateRef = useRef({ playing: true, loading, progress });
  stateRef.current.playing = isPlaying;
  stateRef.current.loading = loading;
  stateRef.current.progress = progress;
  const boostRef = useRef(0);
  const rubRef = useRef({ active: false, lastY: 0, moved: false });

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setSize(Math.max(1, entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let angle = 0;
    let speed = reduce ? 0 : stateRef.current.loading ? LOADER_SPEED : IDLE_SPEED;
    let lastScrollY = window.scrollY;
    let last = performance.now();
    let raf = 0;

    const isDiscInView = () => {
      const rect = rootRef.current?.getBoundingClientRect();
      return rect ? rect.bottom > 0 && rect.top < window.innerHeight : false;
    };

    const addScrollImpulse = (delta: number) => {
      if (reduce || stateRef.current.loading) return;
      const clamped = Math.max(-140, Math.min(140, delta));
      boostRef.current = Math.max(-420, Math.min(540, boostRef.current + clamped * 2.4));
      // Trigger "zk-zk" vinyl scratch when needle is down & disc is visible
      if (stateRef.current.playing && isDiscInView()) {
        triggerVinylScratch(clamped);
      }
    };

    const onWheel = (e: WheelEvent) => {
      addScrollImpulse(e.deltaY);
    };

    const onScroll = () => {
      const y = window.scrollY;
      const dy = y - lastScrollY;
      lastScrollY = y;
      if (dy !== 0) addScrollImpulse(dy * 1.4);
    };

    const onUnlock = () => unlockVinylAudio();

    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointerdown", onUnlock, { passive: true });
    window.addEventListener("keydown", onUnlock, { passive: true });

    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;

      const s = stateRef.current;
      let target: number;
      let response: number;
      if (reduce) {
        target = 0;
        response = 6;
      } else if (s.loading) {
        // Fast spin that eases off as loading approaches 100%
        const p = Math.min(1, Math.max(0, s.progress));
        target = LOADER_SPEED - (LOADER_SPEED - IDLE_SPEED * 4) * p * p;
        response = 4;
      } else {
        // Long, satisfying wind-down to the idle spin (or to a stop when paused)
        target = s.playing ? IDLE_SPEED : 0;
        response = 1.1;
      }
      speed += (target - speed) * Math.min(1, dt * response);

      // Smoothly decay scroll/rub flick momentum back to normal turntable speed
      boostRef.current *= Math.exp(-3.0 * dt);
      if (Math.abs(boostRef.current) < 0.5) boostRef.current = 0;

      angle = (angle + (speed + boostRef.current) * dt) % 360;

      const p = pointer.current;
      p.x += (p.tx - p.x) * Math.min(1, dt * 6);
      p.y += (p.ty - p.y) * Math.min(1, dt * 6);

      if (spinRef.current) spinRef.current.style.transform = `rotateZ(${angle}deg)`;
      if (tiltRef.current) {
        tiltRef.current.style.transform = `rotateX(${BASE_TILT_X - p.y * 10}deg) rotateY(${BASE_TILT_Y + p.x * 12}deg)`;
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointerdown", onUnlock);
      window.removeEventListener("keydown", onUnlock);
    };
  }, []);

  const layerGap = (size * THICKNESS) / LAYERS;
  const armDown = !loading && isPlaying;
  const toggle = () => {
    if (!loading) setIsPlaying((v) => !v);
  };

  return (
    <div
      ref={rootRef}
      className={`relative select-none ${className}`}
      onPointerDown={(e) => {
        if (loading) return;
        unlockVinylAudio();
        rubRef.current = { active: true, lastY: e.clientY, moved: false };
      }}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        pointer.current.tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
        pointer.current.ty = ((e.clientY - r.top) / r.height - 0.5) * 2;

        // Direct DJ plate rub when holding & dragging on the disc
        if (rubRef.current.active && !loading) {
          const dy = e.clientY - rubRef.current.lastY;
          if (Math.abs(dy) >= 4) {
            rubRef.current.moved = true;
            rubRef.current.lastY = e.clientY;
            const scaled = Math.max(-130, Math.min(130, dy * 3.2));
            boostRef.current = Math.max(-420, Math.min(540, boostRef.current + scaled * 2.6));
            if (stateRef.current.playing) {
              triggerVinylScratch(scaled);
            }
          }
        }
      }}
      onPointerUp={() => {
        rubRef.current.active = false;
      }}
      onPointerLeave={() => {
        pointer.current.tx = 0;
        pointer.current.ty = 0;
        rubRef.current.active = false;
      }}
    >
      {/* Depth shadows: wide ambient falloff + tight contact shadow */}
      <div
        aria-hidden
        className="absolute rounded-full pointer-events-none"
        style={{
          inset: "2%",
          background: "radial-gradient(circle, rgba(6,5,9,0.62) 0%, rgba(6,5,9,0.3) 50%, transparent 70%)",
          filter: `blur(${Math.round(size * 0.06)}px)`,
          transform: "translate(7%, 10%)",
        }}
      />
      <div
        aria-hidden
        className="absolute rounded-full pointer-events-none"
        style={{
          inset: "8%",
          background: "radial-gradient(circle, rgba(4,3,6,0.85) 0%, rgba(4,3,6,0.55) 55%, transparent 72%)",
          filter: `blur(${Math.round(size * 0.022)}px)`,
          transform: "translate(2.5%, 4%)",
        }}
      />

      {/* 3D extruded pixel disc */}
      <div
        className="absolute inset-0"
        style={{ perspective: "1400px" }}
        onClick={() => {
          if (rubRef.current.moved) {
            rubRef.current.moved = false;
            return;
          }
          toggle();
        }}
      >
        <div ref={tiltRef} className="absolute inset-0" style={{ transformStyle: "preserve-3d" }}>
          <div ref={spinRef} className="absolute inset-0" style={{ transformStyle: "preserve-3d" }}>
            {Array.from({ length: LAYERS }).map((_, i) => {
              const depth = LAYERS - i;
              const shade = Math.round(30 - (depth / LAYERS) * 20);
              return (
                <svg
                  key={i}
                  viewBox={`0 0 ${N} ${N}`}
                  className="absolute inset-0 w-full h-full"
                  style={{ transform: `translateZ(${-depth * layerGap}px)` }}
                  aria-hidden
                >
                  <path d={DISC.silhouette} fill={`rgb(${shade}, ${shade - 3}, ${shade + 6})`} />
                </svg>
              );
            })}

            <svg viewBox={`0 0 ${N} ${N}`} className="absolute inset-0 w-full h-full" aria-hidden>
              <path d={DISC.silhouette} fill={C.body} />
              {DISC.layers.map((l) => (
                <path key={l.fill} d={l.d} fill={l.fill} />
              ))}
            </svg>
          </div>

          {/* Fixed vinyl sheen — stays put so the disc reads as spinning under a light */}
          <div
            aria-hidden
            className="absolute inset-0 pointer-events-none"
            style={{
              transform: "translateZ(0.5px)",
              background:
                "conic-gradient(from -150deg, transparent 0deg, rgba(240,234,248,0.16) 22deg, transparent 46deg, transparent 180deg, rgba(240,234,248,0.09) 202deg, transparent 226deg)",
              WebkitMaskImage:
                "radial-gradient(circle closest-side, transparent 0 39%, #000 42% 70%, transparent 75%)",
              maskImage: "radial-gradient(circle closest-side, transparent 0 39%, #000 42% 70%, transparent 75%)",
            }}
          />
        </div>
      </div>

      {/* Center spindle pin — the custom cursor locks onto this, not the whole disc */}
      <button
        type="button"
        onClick={toggle}
        aria-label={isPlaying ? "Pause disc" : "Play disc"}
        className="cursor-target absolute z-10 rounded-full"
        style={{
          left: "50%",
          top: "50%",
          width: "6.5%",
          height: "6.5%",
          transform: "translate(-50%, -50%)",
          background: "radial-gradient(circle at 35% 30%, #FFFFFF 0%, #DCD5E5 45%, #8E879A 100%)",
          boxShadow: "0 2px 6px rgba(0,0,0,0.6), inset 0 -1px 2px rgba(0,0,0,0.35)",
        }}
      />

      {/* Tonearm — lifted while loading, drops onto the grooves once loaded */}
      <motion.div
        aria-hidden
        className="absolute pointer-events-none z-10"
        style={{
          left: "88%",
          top: "3%",
          width: "1.15%",
          height: "53%",
          x: "-50%",
          originX: 0.5,
          originY: 0,
          filter: "drop-shadow(4px 8px 6px rgba(0,0,0,0.45))",
        }}
        initial={{ rotate: -16 }}
        animate={{ rotate: armDown ? 25 : -16 }}
        transition={{ duration: 1.1, delay: armDown ? 0.25 : 0, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="absolute inset-0 rounded-full bg-gradient-to-r from-[#F4F1F7] to-[#CFC8D9]" />
        <div
          className="absolute rounded-[2px] bg-gradient-to-r from-[#F4F1F7] to-[#D6CFE0]"
          style={{ width: "420%", height: "13%", left: "50%", bottom: "-6%", transform: "translateX(-50%) rotate(8deg)" }}
        />
      </motion.div>

      {/* Pivot knob */}
      <div
        aria-hidden
        className="absolute rounded-full pointer-events-none z-20 shadow-[0_6px_14px_rgba(0,0,0,0.45)]"
        style={{
          left: "88%",
          top: "3%",
          width: "8%",
          height: "8%",
          transform: "translate(-50%, -50%)",
          background: "radial-gradient(circle at 35% 30%, #FFFFFF 0%, #E9E4EF 55%, #C9C1D3 100%)",
        }}
      >
        <div className="absolute inset-[34%] rounded-full bg-[#9C94A8]" />
      </div>
    </div>
  );
};

export default MinecraftDisc3D;
