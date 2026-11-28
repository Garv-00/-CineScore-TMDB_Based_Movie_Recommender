import { memo, useEffect, useRef, useState } from "react";
import { Handle, Position, ReactFlow } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { MULTI_COLOR, SOURCE_COLOR, SOURCE_LABEL } from "./sources.js";

// How a search becomes recommendations. Stages light up left to right on every search; each one is clickable.
const Stage = memo(function Stage({ data }) {
  const delay = `${data.col * 140}ms`;
  return (
    <div key={data.run} className={`stage ${data.kind ?? ""} ${data.active ? "active" : ""}`}
         style={{ animationDelay: delay, "--sd": delay }}
         role="button" tabIndex={0} aria-pressed={data.active} aria-label={`${data.label}: ${data.value}`}
         onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), data.onPick())}>
      {data.in !== false && <Handle type="target" position={Position.Left} isConnectable={false} />}
      <b>{data.label}</b>
      <span>{data.value}</span>
      {data.out !== false && <Handle type="source" position={Position.Right} isConnectable={false} />}
    </div>
  );
});
const nodeTypes = { stage: Stage };

const COLS = [0, 178, 362, 558, 744, 930];

export default function Pipeline({ data, run, active, onPick }) {
  const wrapRef = useRef(null);
  const [rf, setRf] = useState(null);

  useEffect(() => {
    if (!rf || !wrapRef.current) return;
    const ro = new ResizeObserver(() => {
      rf.fitView({ padding: 0.03, duration: 0 });
    });
    ro.observe(wrapRef.current);
    return () => ro.disconnect();
  }, [rf]);

  const n = (id, col, y, d) => ({
    id, type: "stage", position: { x: COLS[col], y }, draggable: false,
    data: { run, col, active: active === id, onPick: () => onPick(id), ...d },
  });
  const nodes = [
    n("q", 0, 102, { label: "You searched", value: `"${data.query}"`, in: false }),
    n("found", 1, 102, { label: "We found", value: data.seed.title }),
    n("semantic", 2, 0, { label: SOURCE_LABEL.semantic, value: `${data.retrievers.semantic ?? 0} films`, kind: "c-sem" }),
    n("tfidf", 2, 68, { label: SOURCE_LABEL.tfidf, value: `${data.retrievers.tfidf ?? 0} films`, kind: "c-tf" }),
    n("bm25", 2, 136, { label: SOURCE_LABEL.bm25, value: `${data.retrievers.bm25 ?? 0} films`, kind: "c-bm25" }),
    n("collaborative", 2, 204, { label: SOURCE_LABEL.collaborative, value: `${data.retrievers.collaborative ?? 0} films`, kind: "c-cf" }),
    n("pool", 3, 102, { label: "Combined", value: `${data.pool.length} unique films` }),
    n("rank", 4, 102, { label: "Ranked by", value: "CineScore" }),
    n("top", 5, 102, { label: "Your picks", value: `top ${data.results.length}`, out: false }),
  ];
  const lit = (s, t) => active && (active === s || active === t);
  const e = (s, t, col) => ({
    id: `${s}-${t}`, source: s, target: t,
    className: `ecol-${col} erun-${run % 2} ${lit(s, t) ? "lit" : ""}`,
    style: { stroke: SOURCE_COLOR[s] ?? SOURCE_COLOR[t] ?? MULTI_COLOR },
  });
  const edges = [
    e("q", "found", 0),
    e("found", "semantic", 1), e("found", "tfidf", 1), e("found", "bm25", 1), e("found", "collaborative", 1),
    e("semantic", "pool", 2), e("tfidf", "pool", 2), e("bm25", "pool", 2), e("collaborative", "pool", 2),
    e("pool", "rank", 3), e("rank", "top", 4),
  ];

  return (
    <div className="pipeline" ref={wrapRef}>
      <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView fitViewOptions={{ padding: 0.03 }}
                 onInit={setRf}
                 onNodeClick={(_, node) => onPick(node.id)}
                 nodesConnectable={false} elementsSelectable={false} panOnDrag={false} zoomOnScroll={false}
                 zoomOnPinch={false} zoomOnDoubleClick={false} preventScrolling={false} proOptions={{ hideAttribution: true }} />
    </div>
  );
}
