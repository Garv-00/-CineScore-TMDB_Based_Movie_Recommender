import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Constellation from "./Constellation.jsx";
import Pipeline from "./Pipeline.jsx";
import Network from "./Network.jsx";
import { FINDERS, SOURCE_COLOR as COLOR, SOURCE_LABEL as LABEL } from "./sources.js";

const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const DEFAULT_SEEDS = [
  "Iron Man", "The Dark Knight", "Inception", "Interstellar", "Toy Story",
  "The Matrix", "Spider-Man", "Avatar", "Jurassic Park", "Titanic",
  "The Avengers", "Parasite", "Dune", "Finding Nemo", "The Lion King",
  "Gladiator", "Pulp Fiction", "Forrest Gump", "The Godfather", "Frozen",
  "Spirited Away", "Mad Max: Fury Road", "Shutter Island", "Coco",
];

function randomSeed(exclude) {
  const pool = exclude ? DEFAULT_SEEDS.filter((t) => t !== exclude) : DEFAULT_SEEDS;
  return pool[Math.floor(Math.random() * pool.length)];
}

function Panel({ id, i, title, hint, accent, className = "", children }) {
  return (
    <section id={id} className={`panel rise ${accent ? "accent" : ""} ${className}`} style={{ "--i": i }}>
      <h2>{title}{hint && <span className="hint">{hint}</span>}</h2>
      {children}
    </section>
  );
}

const STEPS = {
  q: ["What you typed. Change it in the search box at the top.", "q"],
  found: ["We matched your text to a film in our catalog, typos included. Its details are on the left.", "seed"],
  semantic: ["Films whose plot summaries mean similar things, compared by an AI text model. Showing only these below.", "picks"],
  tfidf: ["Films that share uncommon words in their keywords, genres and descriptions. Showing only these below.", "picks"],
  bm25: ["Films matching full plot and overview text via BM25 length-normalised scoring. Showing only these below.", "picks"],
  collaborative: ["Films the same people watched, from KION and MovieLens viewing history. Showing only these below.", "picks"],
  pool: ["All four retriever lists merged with duplicates removed. Every dot in the candidate web is one of these films.", "web"],
  rank: ["A debiased LambdaMART model scores every film by story, franchise, studio, genre, and co-watch fit.", "picks"],
  top: ["The highest scores become your picks. Click any pick to see what it's about.", "picks"],
};

function scrollTo(id) {
  if (id === "q") return document.getElementById("q")?.focus();
  document.getElementById(id)?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
}

const normTitle = (s) => s.toLowerCase().replace(/-/g, " ").replace(/\s+/g, " ").trim();

const get = (url, signal) => fetch(url, { signal }).then(async (r) => {
  const body = await r.json();
  if (!r.ok) throw new Error(typeof body.detail === "string" ? body.detail : "Something went wrong.");
  return body;
});

export default function App() {
  const [space, setSpace] = useState(null);
  const [q, setQ] = useState("");
  const [k, setK] = useState(10);
  const [data, setData] = useState(null);
  const [run, setRun] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [hover, setHover] = useState(null);
  const [tag, setTag] = useState(null);
  const [heat, setHeat] = useState(null);
  const [suggest, setSuggest] = useState([]);
  const [step, setStep] = useState(null);
  const [open, setOpen] = useState(null);
  const [kOpen, setKOpen] = useState(false);
  const [bursts, setBursts] = useState([]);
  const ctl = useRef(null);
  const kRef = useRef(null);
  const typing = useRef(false);
  const filter = FINDERS.includes(step) ? step : null;
  const activeHover = hover ?? open;
  const catalogIndex = useMemo(
    () => (space?.titles ?? []).map((title, index) => ({ index, title, norm: normTitle(title) })),
    [space?.titles]
  );

  const search = useCallback(async (query, kk, scrollTop = false) => {
    query = query.trim();
    if (!query) return;
    typing.current = false;
    setQ(query);
    setSuggest([]);
    ctl.current?.abort();
    ctl.current = new AbortController();
    setLoading(true);
    setError("");
    try {
      const body = await get(`/api/recommend?q=${encodeURIComponent(query)}&k=${kk}`, ctl.current.signal);
      setData(body);
      setRun((r) => r + 1);
      setTag(null);
      setStep(null);
      setOpen(null);
      setHover(null);
      if (scrollTop) window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
    } catch (err) {
      if (err.name !== "AbortError") setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const goHome = useCallback(() => {
    setTag(null);
    setStep(null);
    setOpen(null);
    setHover(null);
    search(randomSeed(data?.seed?.title), k);
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  }, [k, search, data?.seed?.title]);

  useEffect(() => {
    get("/api/space").then(setSpace).catch(() => {});
    search(randomSeed(), 10);
  }, [search]);

  useEffect(() => {
    if (!typing.current || !q.trim() || q === data?.query) return setSuggest([]);
    const nq = normTitle(q);
    let local = [];
    if (catalogIndex.length > 0 && nq) {
      const exact = [], prefix = [], word = [], sub = [];
      for (const item of catalogIndex) {
        if (item.norm === nq) exact.push(item);
        else if (item.norm.startsWith(nq)) prefix.push(item);
        else if (item.norm.includes(` ${nq}`)) word.push(item);
        else if (item.norm.includes(nq)) sub.push(item);
      }
      local = [...exact, ...prefix, ...word, ...sub].slice(0, 8);
      setSuggest(local);
      if (local.length >= 8) return;
    }
    const c = new AbortController();
    const t = setTimeout(() => get(`/api/search?q=${encodeURIComponent(q)}`, c.signal)
      .then((s) => {
        if (!typing.current || !Array.isArray(s)) return;
        const seen = new Set(local.map((m) => m.index));
        const merged = [...local, ...s.filter((m) => !seen.has(m.index))].slice(0, 8);
        setSuggest(merged);
      }).catch(() => {}), 150);
    return () => { clearTimeout(t); c.abort(); };
  }, [q, data?.query, catalogIndex]);

  useEffect(() => {
    if (tag == null) return setHeat(null);
    const c = new AbortController();
    get(`/api/tag/${tag.id}`, c.signal).then((t) => setHeat(t.values)).catch(() => {});
    return () => c.abort();
  }, [tag]);

  useEffect(() => {
    if (!kOpen) return;
    const onDown = (e) => { if (!kRef.current?.contains(e.target)) setKOpen(false); };
    const onKey = (e) => { if (e.key === "Escape") setKOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [kOpen]);

  const pick = (title, scrollTop = false) => search(title, k, scrollTop);
  const scores = data?.results.map((m) => m.score) ?? [];
  const strength = (m) => (m.score - Math.min(...scores)) / Math.max(Math.max(...scores) - Math.min(...scores), 1e-6);
  const onStep = (id) => {
    if (step === id) return setStep(null);
    setStep(id);
    if (!FINDERS.includes(id)) scrollTo(STEPS[id][1]);
  };
  const openPick = (index) => {
    setOpen(index);
    document.getElementById(`pick-${index}`)?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "nearest" });
  };
  const seed = data?.seed;

  return (
    <div className="app">
      <header className="top">
        <button type="button" className="brand" onClick={goHome} title="Back to CineScore home">
          <b>CINESCORE</b>
          <span>find your next movie</span>
        </button>
        <form onSubmit={(e) => { e.preventDefault(); search(q, k); }} role="search">
          <div className="combo">
            <label className="sr" htmlFor="q">Movie you liked</label>
            <input id="q" value={q} onChange={(e) => { typing.current = true; setQ(e.target.value); }} placeholder="Type a movie you liked…" autoComplete="off"
                   required aria-autocomplete="list" aria-controls="suggest" onKeyDown={(e) => { if (e.key === "Escape") { typing.current = false; setSuggest([]); } }} />
            {suggest.length > 0 && (
              <ul id="suggest" className="suggest" role="listbox">
                {suggest.map((s, i) => (
                  <li key={s.index} role="option" aria-selected="false" style={{ animationDelay: `${i * 25}ms` }}>
                    <button type="button" onClick={() => pick(s.title)}>{s.title} {s.year ? <em>({s.year})</em> : null}</button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="kselect" ref={kRef}>
            <button type="button" id="k" className={`kbtn ${kOpen ? "open" : ""}`}
                    aria-haspopup="listbox" aria-expanded={kOpen} aria-label="How many picks"
                    onClick={() => setKOpen((o) => !o)}>
              <span>{k} picks</span>
              <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
                <path fill="none" stroke="currentColor" strokeWidth="1.4" d="M2.5 4.5 6 8l3.5-3.5" />
              </svg>
            </button>
            {kOpen && (
              <ul className="kmenu" role="listbox" aria-label="Number of picks">
                {[5, 10, 15, 20].map((v) => (
                  <li key={v} role="option" aria-selected={v === k}>
                    <button type="button" className={v === k ? "on" : ""}
                            onClick={() => { setKOpen(false); if (v !== k) { setK(v); if (data?.query) search(data.query, v); } }}>
                      {v} picks
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <button type="button" disabled={loading} onClick={() => {
            if (loading) return;
            const titles = data?.pool?.map(m => m.title) ?? [];
            if (titles.length === 0) { search("Iron Man", k); return; }
            const random = titles[Math.floor(Math.random() * titles.length)];
            search(random, k);
          }} title="Pick a random movie from the catalog and explore it">
            {loading ? "Finding…" : "Surprise Me ✦"}
          </button>
        </form>
      </header>
      {loading && <div className="progress" aria-hidden="true" />}
      {error && <p className="note err" role="alert">{error}</p>}

      {data && data.decision !== "match" && (
        <Panel i={1} title={data.decision === "ambiguous" ? "Did you mean…" : `We couldn't find "${data.query}"`}>
          {data.decision === "ambiguous"
            ? <p className="chips">{data.candidates.map((c) => (
                <button key={c.index} onClick={() => pick(c.title)}>{c.title}{c.year ? ` (${c.year})` : ""}</button>))}</p>
            : <p className="dim">Check the spelling, or try another title.</p>}
        </Panel>
      )}

      {seed && data.decision === "match" && (
        <div className="stack">
          <div className="row-hero">
            <Panel id="seed" i={1} title="Because you liked" accent>
              <div key={seed.index} className="seed-body">
                <p className="big">{seed.title} {seed.year ? <span className="dim">({seed.year})</span> : null}</p>
                <p className="dim small seed-line" style={{ "--sd": "260ms" }}>{[seed.genres.join(" · "), seed.runtime ? `${seed.runtime} min` : "", seed.director.replaceAll("|", ", ")].filter(Boolean).join(" · ")}</p>
                {seed.cast.length > 0 && <p className="small seed-line" style={{ "--sd": "360ms" }}>Starring {seed.cast.join(", ")}</p>}
                <p className="small clamp seed-line" style={{ "--sd": "460ms" }}>{seed.overview}</p>
              </div>
            </Panel>
            <Panel i={2} title="How we found these" hint={`${data.ms} ms · click any step`}>
              <Pipeline data={data} run={run} active={step} onPick={onStep} />
              <p className="explain" key={step ?? "none"}>
                {step ? STEPS[step][0] : "Your search goes through four item-to-item retrievers, then a debiased ranker scores every candidate."}
              </p>
            </Panel>
          </div>

          <div className="row2">
            <Panel id="picks" i={3} title={`Your ${data.results.length} picks`}
                   hint={filter ? null : "click a movie to see what it's about"}>
              {filter && (
                <p className="filterbar">
                  <i style={{ background: COLOR[filter] }} />
                  {data.results.filter((m) => m.sources.includes(filter)).length} of {data.results.length} were found by "{LABEL[filter]}"
                  <button className="chip" onClick={() => setStep(null)}>show all ✕</button>
                </p>
              )}
              <ol className="picks" key={run}>
                {data.results.map((m, i) => {
                  const d = m.details;
                  const isOpen = open === m.index;
                  const delay = `${150 + i * 45}ms`;
                  return (
                    <li key={m.index} id={`pick-${m.index}`}
                        className={`${hover === m.index ? "hot" : ""} ${isOpen ? "open" : ""} ${filter && !m.sources.includes(filter) ? "dim" : ""}`}
                        style={{ animationDelay: delay, "--pd": delay }}
                        onMouseEnter={() => setHover(m.index)} onMouseLeave={() => setHover(null)}>
                      <button className="pickhead" onClick={() => setOpen(isOpen ? null : m.index)} aria-expanded={isOpen}>
                        <span className="rank">{i + 1}</span>
                        <span>
                          <span className="pick-wipe">
                            <span className="title">{m.title}</span>
                            {m.year ? <span className="dim small pick-year">{m.year}</span> : null}
                          </span>
                          <span className="reasons pick-wipe">{(m.reasons ?? []).map((r) => <span key={r}>{r}</span>)}</span>
                          <span className="match" title="Match strength relative to your other picks">
                            <i style={{ width: `${25 + 75 * strength(m)}%`, animationDelay: `${300 + i * 60}ms` }} />
                          </span>
                        </span>
                        <span className="dots" aria-label={`Found by: ${m.sources.map((s) => LABEL[s]).join(", ")}`}>
                          {m.sources.map((s) => <i key={s} style={{ background: COLOR[s] }} title={LABEL[s]} />)}
                        </span>
                        <span className="chev" aria-hidden="true">›</span>
                      </button>
                      <div className="more" aria-hidden={!isOpen}>
                        <div>
                          <p className="dim small">{[d.genres.join(" · "), d.runtime ? `${d.runtime} min` : "", d.director.replaceAll("|", ", ")].filter(Boolean).join(" · ")}</p>
                          {d.cast.length > 0 && <p className="small">Starring {d.cast.join(", ")}</p>}
                          {d.overview && <p className="small">{d.overview}</p>}
                          {d.tags.length > 0 && <p className="reasons">{d.tags.slice(0, 6).map((t) => <span key={t.id}>{t.tag}</span>)}</p>}
                          <button className="cta" tabIndex={isOpen ? 0 : -1} onClick={() => pick(m.title, true)}>More like {m.title} →</button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </Panel>
            <Panel id="web" i={4} title="The candidate web" hint={`${seed.title} is the gold dot · closer to it = better match`}>
              <Network data={data} hover={activeHover} filter={filter} onHover={setHover} onOpen={openPick} onPick={pick} />
            </Panel>
          </div>

          <Panel i={5} title="Movie map" className="main"
                 hint="every film we know, placed by what it's about · hover a dot, click to search">
            {seed.tags.length > 0 && (
              <p className="chips">
                <span className="dim small">Light up movies about:</span>
                {seed.tags.map((t) => (
                  <button key={t.id} className={tag?.id === t.id ? "on" : ""} onClick={() => setTag(tag?.id === t.id ? null : t)}>{t.tag}</button>
                ))}
              </p>
            )}
            <Constellation space={space} seed={seed} results={data.results} hover={activeHover} heat={heat} heatLabel={tag?.tag}
                           onHover={setHover} onOpen={openPick} onPick={pick} />
          </Panel>
        </div>
      )}

      <footer className="foot">
        <span className="foot-copy">
          <span className="author-wrap">
            <button type="button" className="author-name" onClick={(e) => {
              const el = e.currentTarget;
              el.classList.remove("author-anim");
              void el.offsetWidth;
              el.classList.add("author-anim");
              const id = Date.now() + Math.random();
              const chars = ["✦", "◆", "✧", "★", "·"];
              const sparks = Array.from({ length: 8 }, (_, idx) => {
                const angle = (idx / 8) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
                const dist = 22 + Math.random() * 18;
                return {
                  k: `${id}-${idx}`,
                  ch: chars[idx % chars.length],
                  dx: `${Math.round(Math.cos(angle) * dist)}px`,
                  dy: `${Math.round(Math.sin(angle) * dist - 6)}px`,
                };
              });
              setBursts((prev) => [...prev.slice(-16), ...sparks]);
              setTimeout(() => setBursts((prev) => prev.filter((s) => !s.k.startsWith(`${id}-`))), 750);
            }} title="✦ Built by Garv Sharma">
              Garv Sharma
            </button>
            {bursts.map((b) => (
              <span key={b.k} className="author-spark" style={{ "--dx": b.dx, "--dy": b.dy }} aria-hidden="true">
                {b.ch}
              </span>
            ))}
          </span>
          <span className="dot-sep" aria-hidden="true">·</span>
          <span className="mit-badge" title="MIT License">
            <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
              <path fill="currentColor" d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1Zm0 1.2a5.8 5.8 0 1 1 0 11.6A5.8 5.8 0 0 1 8 2.2ZM5 5.2v5.6h1.2V7.1l1.8 2 1.8-2v3.7H11V5.2H9.8L8 7.3 6.2 5.2H5Z" />
            </svg>
            MIT
          </span>
        </span>
        <nav className="socials" aria-label="Author links">
          <a href="https://linkedin.com/in/garv-sharma-157796395" target="_blank" rel="noopener noreferrer" aria-label="LinkedIn — Garv Sharma" title="LinkedIn">
            <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
              <path fill="currentColor" d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77Z" />
            </svg>
            <span>LinkedIn</span>
          </a>
          <a href="https://github.com/Garv-00" target="_blank" rel="noopener noreferrer" aria-label="GitHub — Garv-00" title="GitHub">
            <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
              <path fill="currentColor" d="M12 2A10 10 0 0 0 2 12c0 4.42 2.87 8.17 6.84 9.5.5.08.66-.23.66-.5v-1.69c-2.77.6-3.36-1.34-3.36-1.34-.46-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.87 1.52 2.34 1.07 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.92 0-1.11.38-2 1.03-2.71-.1-.25-.45-1.29.1-2.64 0 0 .84-.27 2.75 1.02.79-.22 1.65-.33 2.5-.33.85 0 1.71.11 2.5.33 1.91-1.29 2.75-1.02 2.75-1.02.55 1.35.2 2.39.1 2.64.65.71 1.03 1.6 1.03 2.71 0 3.82-2.34 4.66-4.57 4.91.36.31.69.92.69 1.85V21c0 .27.16.59.67.5C19.14 20.16 22 16.42 22 12A10 10 0 0 0 12 2Z" />
            </svg>
            <span>GitHub</span>
          </a>
        </nav>
      </footer>
    </div>
  );
}
