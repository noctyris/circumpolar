"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { usePathname } from "next/navigation";

type StarHue = "white" | "indigo" | "cyan" | "gold";

type Star = {
  left: number;
  top: number;
  size: number;
  spike: number;
  base: number;
  max: number;
  duration: number;
  delay: number;
  hue: StarHue;
};

type MilkyStar = {
  left: number;
  top: number;
  size: number;
  base: number;
  max: number;
  duration: number;
  delay: number;
  hue: "white" | "indigo" | "cyan";
};

type ShootingStar = {
  left: number;
  top: number;
  length: number;
  duration: number;
  delay: number;
  angle: number;
  travelX: number;
  travelY: number;
  opacity: number;
};

function createRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function createStars(count: number): Star[] {
  const random = createRandom(48271);
  const hues: StarHue[] = ["white", "white", "white", "indigo", "cyan", "gold"];

  return Array.from({ length: count }, () => {
    const size = 1.3 + random() * random() * 3.4;
    const base = 0.3 + random() * 0.32;
    return {
      left: random() * 100,
      top: random() * 100,
      size,
      spike: size * (3.4 + random() * 2.6),
      base,
      max: Math.min(1, base + 0.35 + random() * 0.35),
      duration: 2.4 + random() * 4.8,
      delay: -random() * 8,
      hue: hues[Math.floor(random() * hues.length)],
    };
  });
}

function createMilkyStars(count: number): MilkyStar[] {
  const random = createRandom(9127);
  const hues: MilkyStar["hue"][] = ["white", "white", "white", "indigo", "cyan"];

  return Array.from({ length: count }, () => {
    const spread = (random() + random() + random() - 1.5) / 1.5;
    const base = 0.26 + random() * 0.46;
    return {
      left: 3 + random() * 94,
      top: 50 + spread * 24,
      size: 0.7 + random() * random() * 1.6,
      base,
      max: Math.min(0.95, base + 0.28),
      duration: 3.2 + random() * 5.4,
      delay: -random() * 8,
      hue: hues[Math.floor(random() * hues.length)],
    };
  });
}

const stars = createStars(72);
const milkyStars = createMilkyStars(68);

// Décalages négatifs : la première étoile filante passe après quelques secondes.
const shootingStars: ShootingStar[] = [
  {
    left: 68,
    top: 12,
    length: 78,
    duration: 13,
    delay: -8.9,
    angle: 152,
    travelX: -190,
    travelY: 102,
    opacity: 0.85,
  },
  {
    left: 24,
    top: 18,
    length: 60,
    duration: 19,
    delay: -10.6,
    angle: 148,
    travelX: -150,
    travelY: 94,
    opacity: 0.75,
  },
  {
    left: 84,
    top: 40,
    length: 86,
    duration: 24,
    delay: -10.9,
    angle: 156,
    travelX: -215,
    travelY: 96,
    opacity: 0.8,
  },
  {
    left: 48,
    top: 6,
    length: 64,
    duration: 31,
    delay: -12.6,
    angle: 150,
    travelX: -165,
    travelY: 95,
    opacity: 0.7,
  },
];

export default function Starfield() {
  const sceneRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;

    const update = () => {
      frame = 0;
      if (reducedMotion.matches) {
        scene.style.setProperty("--scroll-progress", "0");
        return;
      }

      const maxScroll =
        document.documentElement.scrollHeight - window.innerHeight;
      const progress =
        maxScroll > 0
          ? Math.min(1, Math.max(0, window.scrollY / maxScroll))
          : 0;
      scene.style.setProperty("--scroll-progress", progress.toFixed(4));
    };

    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    reducedMotion.addEventListener("change", schedule);

    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      reducedMotion.removeEventListener("change", schedule);
    };
  }, [pathname]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      <div ref={sceneRef} className="starfield-scene absolute -inset-[11rem]">
        <div className="starfield-nebula absolute inset-0" />

        <div className="starfield-milky-way">
          {milkyStars.map((star, index) => (
            <span
              key={index}
              className={`starfield-milky-star starfield-milky-star-${star.hue}`}
              style={
                {
                  left: `${star.left}%`,
                  top: `${star.top}%`,
                  width: `${star.size}px`,
                  height: `${star.size}px`,
                  "--star-base": star.base,
                  "--star-max": star.max,
                  "--star-duration": `${star.duration}s`,
                  "--star-delay": `${star.delay}s`,
                } as CSSProperties
              }
            />
          ))}
        </div>

        <div className="starfield-star-layer absolute inset-0">
          {stars.map((star, index) => (
            <span
              key={index}
              className={`starfield-star starfield-star-${star.hue}`}
              style={
                {
                  left: `${star.left}%`,
                  top: `${star.top}%`,
                  width: `${star.size}px`,
                  height: `${star.size}px`,
                  "--star-spike": `${star.spike}px`,
                  "--star-base": star.base,
                  "--star-max": star.max,
                  "--star-duration": `${star.duration}s`,
                  "--star-delay": `${star.delay}s`,
                } as CSSProperties
              }
            />
          ))}

          {shootingStars.map((star, index) => (
            <span
              key={index}
              className="starfield-shooting-star"
              style={
                {
                  left: `${star.left}%`,
                  top: `${star.top}%`,
                  width: `${star.length}px`,
                  "--shoot-angle": `${star.angle}deg`,
                  "--shoot-x": `${star.travelX}px`,
                  "--shoot-y": `${star.travelY}px`,
                  "--shoot-duration": `${star.duration}s`,
                  "--shoot-delay": `${star.delay}s`,
                  "--shoot-opacity": star.opacity,
                } as CSSProperties
              }
            />
          ))}
        </div>
      </div>
    </div>
  );
}
