import type { CSSProperties } from "react";

type Star = {
  left: number;
  top: number;
  size: number;
  spike: number;
  base: number;
  max: number;
  duration: number;
  delay: number;
  hue: "white" | "indigo" | "cyan" | "gold";
};

function createStars(count: number): Star[] {
  let seed = 48271;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const hues: Star["hue"][] = ["white", "white", "white", "indigo", "cyan", "gold"];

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

const stars = createStars(72);

export default function Starfield() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      <div className="starfield-nebula absolute inset-0" />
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
    </div>
  );
}
