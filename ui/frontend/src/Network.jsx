// Every film the finders came up with, around the searched film.
// Top picks orbit the gold seed in a balanced 360° spiral (closer = higher rank),
// while the rest of the candidate pool forms a sleek outer sector halo.
import { MULTI_COLOR, SOURCE_COLOR, SOURCE_LABEL } from "./sources.js";

export const COLOR = SOURCE_COLOR;
export const LABEL = SOURCE_LABEL;

const color = (sources) => (sources.length > 1 ? MULTI_COLOR : SOURCE_COLOR[sources[0]] ?? MULTI_COLOR);

export default function Network({ data, hover, filter, onHover, onOpen, onPick }) {
  const W = 640, H = 520, cx = W / 2, cy = H / 2, R = 228;
  const k = data.results.length;
  const pool = data.pool;

  // Separate top k picks from the outer candidate pool so top picks never cram into one narrow sector
  const topPicks = pool.filter((m) => m.rank <= k).sort((a, b) => a.rank - b.rank);
  const restPool = pool.filter((m) => m.rank > k);

  // Group outer pool by primary/combined source for clean radial sectors
  const bySector = {};
  restPool.forEach((m) => (bySector[m.sources.join("+") || "popular"] ??= []).push(m));
  const sectors = Object.keys(bySector).sort((a, b) => {
    const da = a.includes("+") ? 1 : 0;
    const db = b.includes("+") ? 1 : 0;
    return da - db || a.localeCompare(b);
  });

  const pos = {};
  const angles = {};

  // Top picks: golden-angle distribution around 360° so every rank badge has breathing room
  const pickMinR = 44;
  const pickMaxR = Math.min(148, 52 + k * 5.2);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5)); // ~137.5°
  topPicks.forEach((m, idx) => {
    const a = idx * goldenAngle - Math.PI / 2;
    const t = k > 1 ? (m.rank - 1) / (k - 1) : 0;
    const r = pickMinR + t * (pickMaxR - pickMinR);
    pos[m.index] = [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    angles[m.index] = a;
  });

  // Outer pool: sleek sector arcs between inner halo and outer boundary R
  const haloInner = pickMaxR + 24;
  const span = (2 * Math.PI) / Math.max(sectors.length, 1);
  sectors.forEach((s, si) => {
    const list = bySector[s] ?? [];
    list.forEach((m, i) => {
      const a = si * span + ((i + 0.5) / Math.max(list.length, 1)) * span * 0.82 - Math.PI / 2;
      const r = haloInner + (R - haloInner) * Math.sqrt((m.rank - k) / Math.max(pool.length - k, 1));
      pos[m.index] = [cx + r * Math.cos(a), cy + r * Math.sin(a)];
      angles[m.index] = a;
    });
  });

  const dotScale = k <= 10 ? 1 : Math.max(0.72, 10 / (k * 0.75));
  const topR = 5.5 * dotScale;
  const restR = 2 * dotScale;
  const hoveredMovie = hover != null ? pool.find((m) => m.index === hover) : null;

  return (
    <>
      <svg className="network" viewBox={`0 0 ${W} ${H}`} role="img"
           aria-label={`${pool.length} candidate films around ${data.seed.title}`}
           onMouseMove={(e) => { if (!e.target.closest(".nnode") && hover != null) onHover(null); }}
           onMouseLeave={() => onHover(null)}>
        {/* Orbital HUD reticle: subtle rings + cardinal ticks */}
        {[pickMinR, pickMaxR, haloInner, R].map((r, i) => (
          <circle key={r} cx={cx} cy={cy} r={r} className="guide-ring"
                  style={{ animationDelay: `${i * 90}ms` }} />
        ))}
        {[0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2].map((a) => (
          <line key={a}
                x1={cx + (R - 6) * Math.cos(a)} y1={cy + (R - 6) * Math.sin(a)}
                x2={cx + (R + 6) * Math.cos(a)} y2={cy + (R + 6) * Math.sin(a)}
                className="guide-tick" />
        ))}

        {/* Curved filaments */}
        {pool.map((m) => {
          const [x, y] = pos[m.index];
          const top = m.rank <= k;
          const dim = filter && !m.sources.includes(filter);
          const isHot = hover === m.index;
          const hasHover = hover != null;
          const muted = dim || (hasHover && !isHot);
          const curve = top ? 0.18 : 0.24;
          const d = `M${cx},${cy} Q${(cx + x) / 2 - (y - cy) * curve},${(cy + y) / 2 + (x - cx) * curve} ${x},${y}`;
          return <path key={`l${m.index}`} d={d} fill="none" pointerEvents="none"
                       stroke={muted ? "#58564d" : color(m.sources)}
                       className="spoke"
                       strokeWidth={isHot ? 2 : top ? 1.15 : 0.65}
                       strokeOpacity={dim ? 0.04 : isHot ? 1 : hasHover ? (top ? 0.16 : 0.04) : top ? 0.45 : 0.1} />;
        })}

        {/* Candidate nodes */}
        {pool.map((m) => {
          const [x, y] = pos[m.index];
          const a = angles[m.index];
          const top = m.rank <= k;
          const dim = filter && !m.sources.includes(filter);
          const isHot = hover === m.index;
          const labelOffset = topR + 9;
          const lx = Math.cos(a) * labelOffset;
          const ly = Math.sin(a) * labelOffset;
          return (
            <g key={m.index} transform={`translate(${x},${y})`}>
              <g className={`nnode fly ${isHot ? "hot" : ""} ${dim ? "dim" : ""}`}
                 style={{ "--fx": `${cx - x}px`, "--fy": `${cy - y}px`, animationDelay: `${Math.min(m.rank, 150) * 5}ms` }}
                 onClick={() => (top ? onOpen(m.index) : onPick(m.title))}
                 onMouseEnter={() => onHover(m.index)}
                 onMouseLeave={() => onHover(null)}
                 role="button" tabIndex={top ? 0 : -1} aria-label={`#${m.rank} ${m.title}`}
                 onKeyDown={(e) => e.key === "Enter" && (top ? onOpen(m.index) : onPick(m.title))}>
                <title>{`#${m.rank} ${m.title}${m.year ? ` (${m.year})` : ""} · ${top ? "click for details" : "click to search"}`}</title>
                {isHot && <circle className="ring" r={top ? topR + 5 : restR + 4} />}
                <circle r={top ? topR : restR}
                        fill={color(m.sources)}
                        fillOpacity={top ? 0.95 : 0.5}
                        className={isHot ? "glow" : ""}
                        style={{ color: color(m.sources) }} />
                {top && (
                  <text x={lx} y={ly} textAnchor="middle" dominantBaseline="central"
                        className={`rank-num ${isHot ? "hot" : ""}`}
                        style={k > 15 ? { fontSize: "9.5px" } : undefined}>
                    {m.rank}
                  </text>
                )}
              </g>
            </g>
          );
        })}

        {/* Center seed reticle */}
        <g className="seed-reticle">
          <circle cx={cx} cy={cy} r={17} className="seed-halo" />
          <circle cx={cx} cy={cy} r={10} className="seeddot"><title>{data.seed.title}</title></circle>
        </g>

        {/* Live HUD readout on hover */}
        {hoveredMovie && (
          <g transform={`translate(12, ${H - 18})`} className="hud-readout" pointerEvents="none">
            <text x={0} y={0}>
              <tspan className="hud-rank">#{hoveredMovie.rank}</tspan>
              <tspan> · {hoveredMovie.title}{hoveredMovie.year ? ` (${hoveredMovie.year})` : ""}</tspan>
            </text>
          </g>
        )}
      </svg>
      <p className="legend">
        {Object.entries(LABEL).map(([key, l]) => <span key={key}><i style={{ background: COLOR[key] }} />{l}</span>)}
        <span><i style={{ background: MULTI_COLOR }} />found more than one way</span>
      </p>
    </>
  );
}
