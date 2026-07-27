/**
 * SchematicNode — Wokwi-style nodes with CORRECT React Flow handle positioning.
 * Handles are at node borders (not inline), enabling proper wire routing.
 */
import { memo, useState, CSSProperties } from "react";
import { ProtoboardNode } from "./ProtoboardNode";
import { Handle, Position, type NodeProps, NodeResizer, useUpdateNodeInternals } from "reactflow";
import type { SchematicComponent, ComponentPin } from "@/store/pinEditorStore";
import { useEffect } from "react";

export const PIN_COL: Record<string,string> = {
  power:"#ef4444", gnd:"#374151", digital:"#22d3ee", analog:"#fbbf24",
  pwm:"#a78bfa", i2c_sda:"#34d399", i2c_scl:"#34d399", spi:"#fb923c",
  uart:"#f472b6", nc:"#94a3b8",
};

/** Evenly-spaced handle at a border edge */
function PinHandle({ pin, index, total, side }: {
  pin: ComponentPin; index: number; total: number;
  side: "left"|"right"|"top"|"bottom";
}) {
  const pos = { left:Position.Left, right:Position.Right, top:Position.Top, bottom:Position.Bottom }[side];
  const isSrc = ["output","power","bidirectional"].includes(pin.direction);
  const col = PIN_COL[pin.type] ?? "#64748b";
  const pct = total === 1 ? 50 : 10 + (index / (total-1)) * 80;

  const posStyle: CSSProperties = {
    ...(side==="left"  ? {left:-5,  top:`${pct}%`, transform:"translateY(-50%)"} : {}),
    ...(side==="right" ? {right:-5, top:`${pct}%`, transform:"translateY(-50%)"} : {}),
    ...(side==="top"   ? {top:-5,   left:`${pct}%`,transform:"translateX(-50%)"} : {}),
    ...(side==="bottom"? {bottom:-5,left:`${pct}%`,transform:"translateX(-50%)"} : {}),
  };

  return (
    <Handle
      type={isSrc?"source":"target"} position={pos} id={pin.id}
      title={`${pin.label} · ${pin.type} · ${pin.direction}`}
      style={{
        background:col, width:10, height:10, borderRadius:"50%",
        border:"2px solid rgba(255,255,255,0.6)", boxShadow:`0 0 5px ${col}cc`,
        cursor:"crosshair", zIndex:10, ...posStyle,
      }}
    >
      <span className="absolute text-[6px] font-mono font-bold pointer-events-none select-none whitespace-nowrap"
        style={{
          color:col,
          ...(side==="left"  ? {left:12, top:"50%",transform:"translateY(-50%)"} : {}),
          ...(side==="right" ? {right:12,top:"50%",transform:"translateY(-50%)"} : {}),
          ...(side==="top"   ? {top:10,  left:"50%",transform:"translateX(-50%)"} : {}),
          ...(side==="bottom"? {bottom:10,left:"50%",transform:"translateX(-50%)"} : {}),
        }}
      >{pin.label}</span>
    </Handle>
  );
}

/** Delete overlay shown on hover */
function DeleteBtn({ onDelete }: { onDelete: () => void }) {
  return (
    <button
      onMouseDown={e => e.stopPropagation()}
      onClick={e => { e.stopPropagation(); onDelete(); }}
      className="nodrag absolute -top-3 -right-3 z-50 w-5 h-5 rounded-full bg-red-500 text-white text-[9px] font-black
        flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-600 shadow-md"
      title="Deletar componente"
    >✕</button>
  );
}

/* ── Wrapper adds group + delete btn ── */
function NodeWrap({ children, onDelete, style }: {
  children: React.ReactNode; onDelete: () => void; style?: CSSProperties;
}) {
  return (
    <div className="group relative" style={style}>
      <DeleteBtn onDelete={onDelete} />
      {children}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   JUMPER — resizable + angle selector
══════════════════════════════════════════════════════════════════════ */
type JumperAngle = 0 | 45 | -45 | 90;

function JumperNode({ data, selected, id }: NodeProps<SchematicComponent> & { id: string }) {
  const [angle, setAngle] = useState<JumperAngle>(0);
  const updateNodeInternals = useUpdateNodeInternals();
  const col = data.color;
  const p1 = data.pins.find(p => p.id === "P1");
  const p2 = data.pins.find(p => p.id === "P2");

  // Recalculate handles when angle changes
  useEffect(() => {
    updateNodeInternals(id);
  }, [angle, updateNodeInternals, id]);

  const ANGLES: { val: JumperAngle; label: string }[] = [
    { val: 0,   label: "—" },
    { val: 45,  label: "↗" },
    { val: -45, label: "↘" },
    { val: 90,  label: "|" },
  ];

  return (
    <div className="group relative" style={{ width: "100%", height: "100%", minWidth: 80, minHeight: 20 }}>
      <DeleteBtn onDelete={() => {
        window.dispatchEvent(new CustomEvent("schematic:delete-node", { detail: id }));
      }} />

      {/* Angle toolbar */}
      <div className="absolute -top-7 left-0 flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity z-50 nodrag">
        {ANGLES.map(a => (
          <button
            key={a.val}
            onMouseDown={e => e.stopPropagation()}
            onClick={e => { e.stopPropagation(); setAngle(a.val); }}
            className={`w-5 h-5 text-[9px] font-black rounded border transition-all ${angle===a.val ? "bg-white text-black border-white" : "bg-black/70 text-white border-white/30 hover:border-white"}`}
          >{a.label}</button>
        ))}
        <span className="text-[7px] font-mono text-white/40 self-center ml-1">← arrastar extremos para esticar</span>
      </div>

      {/* NodeResizer for stretching */}
      <NodeResizer
        minWidth={60} minHeight={20}
        isVisible={selected}
        lineStyle={{ border:"1px dashed #06b6d4" }}
        handleStyle={{ width:8, height:8, background:"#06b6d4", borderRadius:2 }}
      />

      {/* Cable body */}
      <div
        style={{
          width: "100%", height: "100%",
          transform: `rotate(${angle}deg)`,
          transformOrigin: "center center",
          display:"flex", alignItems:"center",
          padding: "6px 0",
        }}
      >
        {p1 && (
          <Handle type="source" position={Position.Left} id="P1"
            style={{ left:-6, top:"50%", transform:"translateY(-50%)",
              background:col, width:14, height:14, borderRadius:"50%",
              border:`2.5px solid ${col}`, boxShadow:`0 0 8px ${col}, 0 0 2px #fff3`,
              cursor:"crosshair", zIndex:10,
            }}
            title="Pino 1 — arraste para conectar"
          />
        )}
        {/* Wire */}
        <div style={{
          flex:1, height:6, borderRadius:3, position:"relative", overflow:"hidden",
          background:`linear-gradient(90deg, ${col}cc, ${col}, ${col}cc)`,
          boxShadow:`0 2px 8px ${col}55`,
        }}>
          {[15,30,45,60,75].map(p => (
            <div key={p} style={{ position:"absolute", top:0, left:`${p}%`, width:1, height:"100%", background:"rgba(0,0,0,0.2)" }}/>
          ))}
        </div>
        {p2 && (
          <Handle type="target" position={Position.Right} id="P2"
            style={{ right:-6, top:"50%", transform:"translateY(-50%)",
              background:col, width:14, height:14, borderRadius:"50%",
              border:`2.5px solid ${col}`, boxShadow:`0 0 8px ${col}, 0 0 2px #fff3`,
              cursor:"crosshair", zIndex:10,
            }}
            title="Pino 2 — arraste para conectar"
          />
        )}
      </div>
      <div className="text-center" style={{ marginTop:2 }}>
        <span className="text-[6px] font-mono" style={{ color:col }}>{data.type.replace("JUMPER_","")} · {data.label}</span>
      </div>
    </div>
  );
}

/* ═══ ESP32 ═══════════════════════════════════════════════════════════ */
function ESP32Node({ data, selected, id }: NodeProps<SchematicComponent>) {
  const left  = data.pins.filter(p => p.position==="left");
  const right = data.pins.filter(p => p.position==="right");
  const top   = data.pins.filter(p => p.position==="top");
  const h = Math.max(left.length, right.length) * 16 + 64;
  return (
    <NodeWrap onDelete={() => window.dispatchEvent(new CustomEvent("schematic:delete-node", { detail: id }))} style={{ width:200, height:h, position:"relative" }}>
      {left.map((p,i)  => <PinHandle key={p.id} pin={p} index={i} total={left.length}  side="left" />)}
      {right.map((p,i) => <PinHandle key={p.id} pin={p} index={i} total={right.length} side="right"/>)}
      {top.map((p,i)   => <PinHandle key={p.id} pin={p} index={i} total={top.length}   side="top"  />)}
      <div className="absolute inset-1 rounded-lg overflow-visible" style={{ background:"#1a1a2e", border:`2px solid ${selected?"#0ea5e9":"#16213e"}`, boxShadow:selected?"0 0 20px #0ea5e988":"0 4px 12px rgba(0,0,0,.6)" }}>
        <div className="flex items-center gap-2 px-3 py-1.5" style={{ background:"linear-gradient(90deg,#0ea5e9,#0284c7)" }}>
          <span className="text-[8px] font-black text-white tracking-widest">ESP32 DEVKIT V1</span>
          <div className="ml-auto h-2 w-2 rounded-full bg-green-400" style={{ boxShadow:"0 0 4px #4ade80" }}/>
        </div>
        <div className="absolute" style={{ top:32, left:-10, width:18, height:12, background:"#b0b0b0", borderRadius:"3px 0 0 3px", border:"1px solid #888" }}/>
        <div className="absolute" style={{ top:"40%", left:"50%", transform:"translate(-50%,-50%)", width:48, height:48, background:"#111", border:"1px solid #444", borderRadius:4, display:"flex", alignItems:"center", justifyContent:"center" }}>
          <span className="text-[6px] text-zinc-600 font-mono">ESP32</span>
        </div>
        <div className="absolute" style={{ top:16, right:8, width:20, height:28, border:"1.5px solid #333", borderRadius:"0 0 6px 6px", background:"#111" }}/>
        <div className="absolute bottom-1 inset-x-0 text-center"><span className="text-[6px] text-blue-400/60 font-mono">{data.label}</span></div>
      </div>
    </NodeWrap>
  );
}

/* ═══ ARDUINO UNO ═════════════════════════════════════════════════════ */
function ArduinoNode({ data, selected, id }: NodeProps<SchematicComponent>) {
  const left  = data.pins.filter(p => p.position==="left");
  const right = data.pins.filter(p => p.position==="right");
  const top   = data.pins.filter(p => p.position==="top");
  const h = Math.max(left.length, right.length) * 16 + 64;
  return (
    <NodeWrap onDelete={() => window.dispatchEvent(new CustomEvent("schematic:delete-node", { detail: id }))} style={{ width:240, height:h, position:"relative" }}>
      {left.map((p,i)  => <PinHandle key={p.id} pin={p} index={i} total={left.length}  side="left" />)}
      {right.map((p,i) => <PinHandle key={p.id} pin={p} index={i} total={right.length} side="right"/>)}
      {top.map((p,i)   => <PinHandle key={p.id} pin={p} index={i} total={top.length}   side="top"  />)}
      <div className="absolute inset-1 rounded-lg overflow-hidden" style={{ background:"#1565a0", border:`2px solid ${selected?"#60a5fa":"#0d47a1"}`, boxShadow:selected?"0 0 20px #60a5fa88":"0 4px 12px rgba(0,0,0,.6)" }}>
        <div className="flex items-center gap-2 px-3 py-1.5" style={{ background:"linear-gradient(90deg,#0d47a1,#1976d2)" }}>
          <span className="text-[8px] font-black text-white tracking-widest">ARDUINO UNO</span>
          <span className="text-[6px] text-white/40 ml-1">R3</span>
        </div>
        <div className="absolute" style={{ top:34, left:-12, width:22, height:16, background:"#c0c0c0", borderRadius:"3px 0 0 3px", border:"1px solid #999" }}>
          <div style={{ width:12, height:8, margin:"3px auto", background:"#333", borderRadius:1 }}/>
        </div>
        <div className="absolute" style={{ top:"45%", left:"50%", transform:"translate(-50%,-50%)", width:56, height:24, background:"#111", border:"1px solid #444", borderRadius:3, display:"flex", alignItems:"center", justifyContent:"center" }}>
          <span className="text-[5px] text-zinc-600 font-mono">ATmega328P</span>
        </div>
        <div className="absolute" style={{ top:50, right:12, width:10, height:10, borderRadius:5, background:"#ef4444", border:"1px solid #b91c1c" }}/>
        <div className="absolute bottom-1 inset-x-0 text-center"><span className="text-[6px] text-blue-200/50 font-mono">{data.label}</span></div>
      </div>
    </NodeWrap>
  );
}

/* ═══ PROTOBOARD → delegated to dedicated component ══════════════════ */
// ProtoboardNode is imported at top — handles every hole individually.

/* ═══ LED ══════════════════════════════════════════════════════════════ */
function LEDNode({ data, selected, id }: NodeProps<SchematicComponent>) {
  const left  = data.pins.filter(p => p.position==="left");
  const right = data.pins.filter(p => p.position==="right");
  return (
    <NodeWrap onDelete={() => window.dispatchEvent(new CustomEvent("schematic:delete-node", { detail: id }))} style={{ width:60, height:72, position:"relative" }}>
      {left.map((p,i)  => <PinHandle key={p.id} pin={p} index={i} total={left.length}  side="left" />)}
      {right.map((p,i) => <PinHandle key={p.id} pin={p} index={i} total={right.length} side="right"/>)}
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1">
        <div style={{ width:32, height:32, borderRadius:"50% 50% 40% 40%", background:`radial-gradient(circle at 35% 35%, ${data.color}ff, ${data.color}44)`, boxShadow:selected?`0 0 20px ${data.color}`:`0 0 8px ${data.color}66`, border:`2px solid ${data.color}` }}/>
        <div style={{ display:"flex", gap:6 }}>
          <div style={{ width:2, height:14, background:"#888" }}/>
          <div style={{ width:2, height:18, background:"#888", marginTop:-4 }}/>
        </div>
        <span className="text-[6px] font-mono" style={{ color:data.color }}>{data.label}</span>
      </div>
    </NodeWrap>
  );
}

/* ═══ RESISTOR ═════════════════════════════════════════════════════════ */
function ResistorNode({ data, selected, id }: NodeProps<SchematicComponent>) {
  const left  = data.pins.filter(p => p.position==="left");
  const right = data.pins.filter(p => p.position==="right");
  return (
    <NodeWrap onDelete={() => window.dispatchEvent(new CustomEvent("schematic:delete-node", { detail: id }))} style={{ width:90, height:28, position:"relative" }}>
      {left.map((p,i)  => <PinHandle key={p.id} pin={p} index={i} total={left.length}  side="left" />)}
      {right.map((p,i) => <PinHandle key={p.id} pin={p} index={i} total={right.length} side="right"/>)}
      <div className="absolute inset-0 flex items-center px-3">
        <div style={{ flex:1, height:16, borderRadius:3, background:"#d4b896", border:"1px solid #b8a080", display:"flex", alignItems:"center", justifyContent:"center", gap:1.5, overflow:"hidden", boxShadow:selected?"0 0 8px #f59e0b55":"0 2px 4px rgba(0,0,0,.3)" }}>
          {["#c0392b","#f39c12","#27ae60","#2980b9","gold"].map((c,i)=>(
            <div key={i} style={{ width:4, height:"100%", background:c }}/>
          ))}
        </div>
      </div>
    </NodeWrap>
  );
}

/* ═══ GENERIC MODULE ═════════════════════════════════════════════════════ */
function GenericNode({ data, selected, id }: NodeProps<SchematicComponent>) {
  const left  = data.pins.filter(p => p.position==="left");
  const right = data.pins.filter(p => p.position==="right");
  const top   = data.pins.filter(p => p.position==="top");
  const bot   = data.pins.filter(p => p.position==="bottom");
  const h = Math.max(left.length, right.length, 2) * 16 + 48;
  const col = data.color;
  return (
    <NodeWrap onDelete={() => window.dispatchEvent(new CustomEvent("schematic:delete-node", { detail: id }))} style={{ width:180, height:h, position:"relative" }}>
      {left.map((p,i)  => <PinHandle key={p.id} pin={p} index={i} total={left.length}  side="left" />)}
      {right.map((p,i) => <PinHandle key={p.id} pin={p} index={i} total={right.length} side="right"/>)}
      {top.map((p,i)   => <PinHandle key={p.id} pin={p} index={i} total={top.length}   side="top"  />)}
      {bot.map((p,i)   => <PinHandle key={p.id} pin={p} index={i} total={bot.length}   side="bottom"/>)}
      <div className="absolute inset-2 rounded-lg overflow-hidden" style={{ background:"#0a0f1e", border:`2px solid ${selected?col:col+"55"}`, boxShadow:selected?`0 0 14px ${col}66`:"0 4px 12px rgba(0,0,0,.5)" }}>
        <div className="px-3 py-1.5 flex items-center gap-2" style={{ background:`${col}20`, borderBottom:`1px solid ${col}33` }}>
          <div style={{ width:6, height:6, borderRadius:3, background:col, boxShadow:`0 0 4px ${col}` }}/>
          <span className="text-[8px] font-black tracking-widest" style={{ color:col }}>{data.type}</span>
        </div>
        <div className="absolute bottom-2 inset-x-0 text-center">
          <span className="text-[6px] font-mono" style={{ color:col+"88" }}>{data.label}</span>
        </div>
      </div>
    </NodeWrap>
  );
}

/* ═══ Router ════════════════════════════════════════════════════════════ */
const BODY: Record<string, React.FC<NodeProps<SchematicComponent>>> = {
  ESP32: ESP32Node, ARDUINO_UNO: ArduinoNode,
  PROTOBOARD: ProtoboardNode as React.FC<NodeProps<SchematicComponent>>,
  LED: LEDNode, RESISTOR: ResistorNode,
  JUMPER_MM: JumperNode, JUMPER_MF: JumperNode, JUMPER_FF: JumperNode,
};

function SchematicNode(props: NodeProps<SchematicComponent>) {
  const Body = BODY[props.data.type] ?? GenericNode;
  return <Body {...props} />;
}

export default memo(SchematicNode);
