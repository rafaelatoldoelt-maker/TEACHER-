/**
 * ProtoboardNode — Full interactive protoboard.
 * - Every hole is a React Flow Handle at exact pixel coordinates.
 * - Holes with connections show the connected pin label.
 * - Double-click any hole label to edit manually.
 * - Uses useReactFlow() to write holeAssignments back to node data.
 */
import { memo, useState, useRef, CSSProperties } from "react";
import { Handle, Position, type NodeProps, NodeResizer, useReactFlow } from "reactflow";
import type { SchematicComponent } from "@/store/pinEditorStore";

// ── Layout ────────────────────────────────────────────────────────────
const COLS = 20;   // reduced from 30 to keep handle count manageable (~440 total)
const COL_STEP = 14;
const ROW_STEP = 14;
const HOLE_D = 8;
const PAD_L = 32;
const PAD_R = 10;
const PAD_TOP = 8;
const RAIL_H = 18;
const GAP_H = 16;

const TOP_ROWS = ["a","b","c","d","e"] as const;
const BOT_ROWS = ["f","g","h","i","j"] as const;

const Y_TOP_PLUS  = PAD_TOP + RAIL_H * 0.5;
const Y_TOP_MINUS = PAD_TOP + RAIL_H * 1.5;
const Y_ROW_A     = PAD_TOP + RAIL_H * 2 + ROW_STEP * 0.5 + 5;
const Y_ROW       = (i: number) => Y_ROW_A + i * ROW_STEP;
const Y_ROW_F     = Y_ROW(4) + ROW_STEP * 0.5 + GAP_H + ROW_STEP * 0.5;
const Y_BOT_ROW   = (i: number) => Y_ROW_F + i * ROW_STEP;
const Y_BOT_PLUS  = Y_BOT_ROW(4) + ROW_STEP * 0.5 + 5 + RAIL_H * 0.5;
const Y_BOT_MINUS = Y_BOT_PLUS + RAIL_H;

export const PROTO_W = PAD_L + COLS * COL_STEP + PAD_R;
export const PROTO_H = Y_BOT_MINUS + RAIL_H * 0.5 + PAD_TOP;

const X_COL = (c: number) => PAD_L + c * COL_STEP;

// ── Pin type color from label ─────────────────────────────────────────
function pinColor(label: string): string {
  if (!label) return "#64748b";
  const up = label.toUpperCase();
  if (up.startsWith("5V") || up.startsWith("3.3") || up.startsWith("VCC")) return "#ef4444";
  if (up.startsWith("GND") || up === "GND") return "#374151";
  if (up.startsWith("PWM") || up.startsWith("~")) return "#a78bfa";
  if (up.startsWith("A")) return "#fbbf24";
  if (up.startsWith("D") || up.startsWith("PIN")) return "#22d3ee";
  if (up.includes("SDA") || up.includes("SCL")) return "#34d399";
  if (up.includes("TX") || up.includes("RX"))   return "#f472b6";
  return "#94a3b8";
}

// ── Editable hole label pill ──────────────────────────────────────────
function HoleLabel({
  holeId, label, x, y, onSave,
}: {
  holeId: string; label: string; x: number; y: number;
  onSave: (holeId: string, value: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(label);
  const inputRef = useRef<HTMLInputElement>(null);
  const col = pinColor(label);

  const commit = () => {
    onSave(holeId, val.trim());
    setEditing(false);
  };

  if (editing) {
    return (
      <div
        style={{
          position: "absolute",
          left: x, top: y - 22,
          transform: "translateX(-50%)",
          zIndex: 30,
          pointerEvents: "all",
        }}
      >
        <input
          ref={inputRef}
          autoFocus
          value={val}
          onChange={e => setVal(e.target.value)}
          onBlur={commit}
          onKeyDown={e => { if (e.key === "Enter") commit(); if (e.key === "Escape") setEditing(false); }}
          onMouseDown={e => e.stopPropagation()}
          placeholder="ex: D13"
          style={{
            width: 48, fontSize: 8, padding: "1px 3px",
            border: `1px solid ${col}`, borderRadius: 3,
            background: "#fff", color: "#111", outline: "none",
            fontFamily: "monospace", fontWeight: 700,
          }}
        />
      </div>
    );
  }

  return (
    <div
      title={`${holeId} → ${label} (duplo clique para editar)`}
      onDoubleClick={e => { e.stopPropagation(); setEditing(true); setTimeout(() => inputRef.current?.focus(), 10); }}
      onMouseDown={e => e.stopPropagation()}
      style={{
        position: "absolute",
        left: x, top: y - 20,
        transform: "translateX(-50%)",
        background: col,
        color: "#fff",
        fontSize: 7,
        fontFamily: "monospace",
        fontWeight: 700,
        padding: "1px 3px",
        borderRadius: 3,
        whiteSpace: "nowrap",
        zIndex: 20,
        cursor: "text",
        boxShadow: `0 1px 4px ${col}88`,
        pointerEvents: "all",
        userSelect: "none",
      }}
    >
      {label}
    </div>
  );
}

// ── Single hole handle ────────────────────────────────────────────────
function Hole({
  id, x, y, railColor, assigned, title,
}: {
  id: string; x: number; y: number;
  railColor?: string; assigned?: boolean; title?: string;
}) {
  const [hovered, setHovered] = useState(false);
  const base = railColor ?? "#b8b8a0";
  const col = hovered ? "#06b6d4" : assigned ? "#4ade80" : base;
  return (
    <Handle
      id={id} type="source" position={Position.Top}
      title={title ?? id}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        position: "absolute",
        left: x, top: y,
        transform: "translate(-50%, -50%)",
        width: HOLE_D, height: HOLE_D, borderRadius: "50%",
        background: col,
        border: `1.5px solid ${hovered ? "#06b6d4" : "#8a8a70"}`,
        boxShadow: hovered
          ? "0 0 8px #06b6d4, 0 0 16px #06b6d422"
          : assigned ? "0 0 5px #4ade8088"
          : "inset 0 1px 2px rgba(0,0,0,.4)",
        cursor: "crosshair", zIndex: 10,
        transition: "all 0.1s",
      } as CSSProperties}
    />
  );
}

// ── ProtoboardNode ────────────────────────────────────────────────────
type HoleAssignments = Record<string, string>;

function ProtoboardNodeInner({ data, selected, id }: NodeProps<SchematicComponent>) {
  const { setNodes } = useReactFlow();
  const assignments: HoleAssignments = (data as any).holeAssignments ?? {};

  const saveAssignment = (holeId: string, value: string) => {
    setNodes(nds => nds.map(n => {
      if (n.id !== id) return n;
      const prev: HoleAssignments = (n.data as any).holeAssignments ?? {};
      const next = value ? { ...prev, [holeId]: value } : Object.fromEntries(Object.entries(prev).filter(([k]) => k !== holeId));
      return { ...n, data: { ...n.data, holeAssignments: next } };
    }));
  };

  // Build hole list
  type HoleSpec = { id: string; x: number; y: number; railColor?: string; title?: string };
  const holes: HoleSpec[] = [];

  for (let c = 0; c < COLS; c++) {
    holes.push({ id:`rail-top-plus-${c+1}`,  x:X_COL(c), y:Y_TOP_PLUS,  railColor:"#dc2626", title:`VCC col ${c+1}` });
    holes.push({ id:`rail-top-minus-${c+1}`, x:X_COL(c), y:Y_TOP_MINUS, railColor:"#2563eb", title:`GND col ${c+1}` });
  }
  TOP_ROWS.forEach((row, ri) => {
    for (let c = 0; c < COLS; c++)
      holes.push({ id:`${row}${c+1}`, x:X_COL(c), y:Y_ROW(ri), title:`${row.toUpperCase()}${c+1}` });
  });
  BOT_ROWS.forEach((row, ri) => {
    for (let c = 0; c < COLS; c++)
      holes.push({ id:`${row}${c+1}`, x:X_COL(c), y:Y_BOT_ROW(ri), title:`${row.toUpperCase()}${c+1}` });
  });
  for (let c = 0; c < COLS; c++) {
    holes.push({ id:`rail-bot-plus-${c+1}`,  x:X_COL(c), y:Y_BOT_PLUS,  railColor:"#dc2626", title:`VCC col ${c+1}` });
    holes.push({ id:`rail-bot-minus-${c+1}`, x:X_COL(c), y:Y_BOT_MINUS, railColor:"#2563eb", title:`GND col ${c+1}` });
  }

  return (
    <div style={{ width:PROTO_W, height:PROTO_H, position:"relative", background:"#f0efe5", borderRadius:7, border:`2px solid ${selected?"#4ade80":"#c0bfb0"}`, boxShadow:selected?"0 0 20px #4ade8044":"0 4px 18px rgba(0,0,0,.22)", userSelect:"none" }}>
      <NodeResizer minWidth={PROTO_W} minHeight={PROTO_H} isVisible={selected} lineStyle={{ border:"1.5px dashed #4ade80" }} handleStyle={{ width:8, height:8, background:"#4ade80", borderRadius:2 }}/>

      {/* Top + rail */}
      <div style={{ position:"absolute", left:PAD_L-7, top:Y_TOP_PLUS-RAIL_H*.5, width:COLS*COL_STEP+6, height:RAIL_H, background:"#fee2e2", borderRadius:3, border:"1px solid #fca5a5" }}/>
      {/* Top - rail */}
      <div style={{ position:"absolute", left:PAD_L-7, top:Y_TOP_MINUS-RAIL_H*.5, width:COLS*COL_STEP+6, height:RAIL_H, background:"#dbeafe", borderRadius:3, border:"1px solid #93c5fd" }}/>
      {/* Main top half */}
      <div style={{ position:"absolute", left:PAD_L-7, top:Y_ROW(0)-ROW_STEP*.5, width:COLS*COL_STEP+6, height:ROW_STEP*TOP_ROWS.length+2, background:"#ebe9dc", borderRadius:2 }}/>
      {/* Center gap */}
      <div style={{ position:"absolute", left:PAD_L-7, top:Y_ROW(4)+ROW_STEP*.5+2, width:COLS*COL_STEP+6, height:GAP_H-4, background:"#d4d2c6", borderRadius:2, display:"flex", alignItems:"center", justifyContent:"center" }}>
        <span style={{ fontSize:5, fontFamily:"monospace", color:"#aaa", letterSpacing:2 }}>CENTER SPLIT</span>
      </div>
      {/* Main bottom half */}
      <div style={{ position:"absolute", left:PAD_L-7, top:Y_ROW_F-ROW_STEP*.5, width:COLS*COL_STEP+6, height:ROW_STEP*BOT_ROWS.length+2, background:"#ebe9dc", borderRadius:2 }}/>
      {/* Bot + rail */}
      <div style={{ position:"absolute", left:PAD_L-7, top:Y_BOT_PLUS-RAIL_H*.5, width:COLS*COL_STEP+6, height:RAIL_H, background:"#fee2e2", borderRadius:3, border:"1px solid #fca5a5" }}/>
      {/* Bot - rail */}
      <div style={{ position:"absolute", left:PAD_L-7, top:Y_BOT_MINUS-RAIL_H*.5, width:COLS*COL_STEP+6, height:RAIL_H, background:"#dbeafe", borderRadius:3, border:"1px solid #93c5fd" }}/>

      {/* Rail symbols */}
      {[[3,Y_TOP_PLUS,"#dc2626","+"],[3,Y_TOP_MINUS,"#2563eb","−"],[3,Y_BOT_PLUS,"#dc2626","+"],[3,Y_BOT_MINUS,"#2563eb","−"]].map(([lx,ly,c,s],i)=>(
        <div key={i} style={{ position:"absolute", left:Number(lx), top:Number(ly)-6, fontSize:9, fontWeight:900, color:String(c), lineHeight:1, fontFamily:"monospace" }}>{s}</div>
      ))}
      {/* Row labels */}
      {TOP_ROWS.map((r,ri)=>(
        <div key={r} style={{ position:"absolute", left:6, top:Y_ROW(ri)-6, fontSize:7, fontFamily:"monospace", fontWeight:800, color:"#777", lineHeight:1 }}>{r.toUpperCase()}</div>
      ))}
      {BOT_ROWS.map((r,ri)=>(
        <div key={r} style={{ position:"absolute", left:6, top:Y_BOT_ROW(ri)-6, fontSize:7, fontFamily:"monospace", fontWeight:800, color:"#777", lineHeight:1 }}>{r.toUpperCase()}</div>
      ))}
      {/* Column numbers every 5 */}
      {Array.from({length:Math.floor(COLS/5)}).map((_,i)=>(
        <div key={i} style={{ position:"absolute", left:X_COL(i*5+4)-3, top:1, fontSize:5, fontFamily:"monospace", color:"#bbb" }}>{(i+1)*5}</div>
      ))}

      {/* All holes */}
      {holes.map(h => (
        <Hole key={h.id} {...h} assigned={!!assignments[h.id]} />
      ))}

      {/* Assigned labels (floating above holes) */}
      {Object.entries(assignments).map(([holeId, label]) => {
        const hole = holes.find(h => h.id === holeId);
        if (!hole) return null;
        return (
          <HoleLabel
            key={holeId}
            holeId={holeId}
            label={label}
            x={hole.x}
            y={hole.y}
            onSave={saveAssignment}
          />
        );
      })}

      {/* Hint */}
      <div style={{ position:"absolute", bottom:2, right:6, fontSize:5.5, fontFamily:"monospace", color:"#bbb", pointerEvents:"none" }}>
        duplo clique no label para editar · arraste pino para conectar
      </div>
    </div>
  );
}

export const ProtoboardNode = memo(ProtoboardNodeInner);
