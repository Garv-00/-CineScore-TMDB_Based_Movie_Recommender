import { useEffect, useMemo, useRef, useState } from "react";

const PAD = 28;
const MAX_LABEL = 26;  // longer titles are shortened on the map; the full title shows on hover
const short = (t) => (t.length > MAX_LABEL ? t.slice(0, MAX_LABEL - 1) + "…" : t);

// All catalog films drawn once on a canvas (optionally coloured by a genome tag); the searched film and its picks
// sit on top as SVG markers. Hover any dot for its title, click it to search.
export default function Constellation({ space, seed: seedMovie, results, hover, heat, heatLabel, onHover, onOpen, onPick }) {
  const box = useRef(null);
  const canvas = useRef(null);
  const [size, setSize] = useState({ w: 800, h: 520 });
  const [tip, setTip] = useState(null);

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const px = (p) => [PAD + p[0] * (size.w - 2 * PAD), PAD + (1 - p[1]) * (size.h - 2 * PAD)];

  useEffect(() => {
    if (!space) return;
    const dpr = window.devicePixelRatio || 1;
    const c = canvas.current;
    c.width = size.w * dpr;
    c.height = size.h * dpr;
    const ctx = c.getContext("2d");
    const pts = space.points.map(px);
    // t: 0 -> 1 fades the tag colouring in (and the plain dots dim) instead of switching in one frame
    const draw = (t) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size.w, size.h);
      ctx.strokeStyle = "rgba(216, 212, 195, 0.06)";
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      space.nearest.forEach((j, i) => { ctx.moveTo(...pts[i]); ctx.lineTo(...pts[j]); });
      ctx.stroke();
      ctx.fillStyle = `rgba(216, 212, 195, ${heat ? 0.45 - 0.27 * t : 0.45})`;
      pts.forEach(([x, y]) => ctx.fillRect(x - 0.75, y - 0.75, 1.5, 1.5));
      if (!heat) return;
      pts.forEach(([x, y], i) => {
        const v = heat[i];
        if (v < 0.25) return;
        const r = (0.8 + 2.4 * v) * (0.4 + 0.6 * t);
        ctx.fillStyle = `rgba(214, 166, 69, ${(0.15 + 0.85 * v * v) * t})`;
        ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
      });
    };
    if (!heat || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return draw(1);
    let raf;
    const t0 = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - t0) / 600);
      draw(1 - (1 - p) ** 3);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [space, size, heat]); // eslint-disable-line react-hooks/exhaustive-deps

  const nearestAt = (e) => {
    const rect = box.current.getBoundingClientRect();
    const mx = e.clientX - rect.left, my = e.clientY - rect.top;
    let best = -1, bd = 64;  // within 8px
    space.points.forEach((p, i) => {
      const [x, y] = px(p);
      const d = (x - mx) ** 2 + (y - my) ** 2;
      if (d < bd) { bd = d; best = i; }
    });
    return best < 0 ? null : { i: best, x: mx, y: my };
  };

  // Labels: seed first, then picks by rank. Each tries right, left, above, below of its marker and is skipped if it
  // would overlap a placed label or another marker (a skipped label still appears on hover).
  const hubs = useMemo(() => {
    if (!space || !seedMovie) return [];
    const items = [{ m: seedMovie, seed: true }, ...results.map((m) => ({ m }))]
      .map((h) => ({ ...h, text: short(h.m.title), pos: px(space.points[h.m.index]) }));
    const boxes = items.map(({ pos: [x, y] }) => ({ x: x - 10, y: y - 10, w: 20, h: 20 }));  // markers are obstacles too
    const hit = (b, o) => b.x < o.x + o.w + 3 && o.x < b.x + b.w + 3 && b.y < o.y + o.h + 2 && o.y < b.y + b.h + 2;
    return items.map((h, i) => {
      const [x, y] = h.pos;
      const w = h.text.length * 6.7 + 14, ht = 18;
      let label = null;
      for (const [dx, dy] of [[13, -9], [-13 - w, -9], [-w / 2, -30], [-w / 2, 12]]) {
        const b = { x: x + dx, y: y + dy, w, h: ht };
        const inside = b.x > 2 && b.y > 2 && b.x + w < size.w - 2 && b.y + ht < size.h - 2;
        if (inside && !boxes.some((o, j) => j !== i && hit(b, o))) {
          label = b;
          boxes.push(b);
          break;
        }
      }
      return { ...h, x, y, label: label ?? { x: x + 13, y: y - 9, w, h: ht }, hidden: !label };
    });
  }, [space, seedMovie, results, size]); // eslint-disable-line react-hooks/exhaustive-deps

  const seed = hubs[0];
  const maxSim = Math.max(...(results ?? []).map((m) => m.features.cosine), 1e-6);
  // Keep stable DOM order so React never moves hovered <g> nodes under the cursor
  const order = seed ? [...hubs.slice(1), seed] : [];

  return (
    <div className="constellation" ref={box}
         onMouseMove={(e) => {
           if (!space) return;
           if (e.target.closest(".hub")) {
             if (tip) setTip(null);
             return;
           }
           if (hover != null) onHover(null);
           setTip(nearestAt(e));
         }}
         onMouseLeave={() => { setTip(null); onHover(null); }}
         onClick={(e) => { if (!space || e.target.closest(".hub")) return; const t = nearestAt(e); if (t) onPick(space.titles[t.i]); }}>
      <canvas ref={canvas} style={{ width: size.w, height: size.h }} aria-hidden="true" />
      {!space && <p className="dim loading">Loading the movie map…</p>}
      {seed && (
        <svg width={size.w} height={size.h} role="img"
             aria-label={`${seedMovie.title} and its ${results.length} picks on the movie map`}>
          {hubs.slice(1).map((h) => {
            const isHot = hover === h.m.index;
            const hasHover = hover != null;
            return (
              <line key={h.m.index} x1={seed.x} y1={seed.y} x2={h.x} y2={h.y} className="ray" pointerEvents="none"
                    stroke={hasHover && !isHot ? "#6e6b60" : "var(--amber)"}
                    strokeWidth={isHot ? 2 : 1}
                    strokeOpacity={hasHover ? (isHot ? 1 : 0.28) : 0.32 + 0.68 * Math.max(0, h.m.features.cosine / maxSim)} />
            );
          })}
          {order.map((h, i) => (
            <Hub key={h.m.index} h={h} hot={hover === h.m.index} delay={h.seed ? 0 : 300 + i * 60}
                 onEnter={() => onHover(h.m.index)} onLeave={() => onHover(null)} onClick={() => onOpen(h.m.index)} />
          ))}
        </svg>
      )}
      {tip && (
        <div className="tip" style={{ left: Math.min(tip.x + 14, size.w - 260), top: tip.y + 14 }}>
          {space.titles[tip.i]}
          {heat && <span className="dim"> · {heat[tip.i] < 0 ? "no tag data" : `${heatLabel} ${Math.round(heat[tip.i] * 100)}%`}</span>}
        </div>
      )}
    </div>
  );
}

function Hub({ h, hot, delay, onEnter, onLeave, onClick }) {
  const { x, y, label, hidden, seed, m, text } = h;
  const interactive = !seed;
  return (
    <g transform={`translate(${x},${y})`}>
      <g className={`hub pop ${seed ? "seed" : ""} ${hot ? "hot" : ""}`} style={{ animationDelay: `${delay}ms` }}
         onMouseEnter={onEnter} onMouseLeave={onLeave} onClick={onClick}
         tabIndex={interactive ? 0 : undefined} role={interactive ? "button" : undefined}
         aria-label={interactive ? `${m.title}: show details` : undefined}
         onKeyDown={interactive ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } } : undefined}>
        <title>{m.title}</title>
        <circle r={seed ? 9 : 6} />
        <path d={seed ? "M-14 0H-5M5 0H14M0 -14V-5M0 5V14" : "M-10 0H-4M4 0H10M0 -10V-4M0 4V10"} />
        {(!hidden || hot || seed) && (
          <g transform={`translate(${label.x - x},${label.y - y})`}>
            <rect width={label.w} height={label.h} rx={2} />
            <text x={7} y={13}>{text}</text>
          </g>
        )}
      </g>
    </g>
  );
}
