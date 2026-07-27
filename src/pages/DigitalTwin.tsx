import { useState, useEffect, useCallback } from "react";
import { MainHeader } from "@/components/layout/MainHeader";
import { useFactory } from "@/store/factoryStore";
import { SECTIONS } from "@/data/devices";
import { CONTROLLERS, controllerForMachine } from "@/data/controllers";
import { X, Zap, Activity, Thermometer, Gauge, Droplets, Weight, Wind, Radio, Settings2, Wifi } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "@/components/ui/sonner";
import { arduinoService } from "@/services/arduino";

// ─── Layout constants ──────────────────────────────────────────────────────────
const CELL_W = 176;
const CELL_H = 220;
const PAD_X  = 80;
const PAD_Y  = 100;
const CARD_W = 150;
const CARD_H = 185;

// Two-row snake layout: Row 0 = M-01..M-07 (left→right), Row 1 = M-08..M-15 (left→right)
const DEVICE_LAYOUT: Record<string, { col: number; row: number }> = {
  "M-01": { col: 0, row: 0 }, "M-02": { col: 1, row: 0 }, "M-03": { col: 2, row: 0 },
  "M-04": { col: 3, row: 0 }, "M-05": { col: 4, row: 0 }, "M-06": { col: 5, row: 0 },
  "M-07": { col: 6, row: 0 },
  "M-08": { col: 0, row: 1 }, "M-09": { col: 1, row: 1 }, "M-10": { col: 2, row: 1 },
  "M-11": { col: 3, row: 1 }, "M-12": { col: 4, row: 1 }, "M-13": { col: 5, row: 1 },
  "M-14": { col: 6, row: 1 }, "M-15": { col: 7, row: 1 },
};

const FLOW_SEQUENCE = [
  "M-01","M-02","M-03","M-04","M-05","M-06","M-07",
  "M-08","M-09","M-10","M-11","M-12","M-13","M-14","M-15",
];
const FLOW_EDGES: [string,string][] = FLOW_SEQUENCE.slice(0,-1).map((id,i) => [id, FLOW_SEQUENCE[i+1]]);

const CANVAS_W = PAD_X * 2 + 8 * CELL_W + 40;
const CANVAS_H = PAD_Y * 2 + 2 * CELL_H + 60;

function cellPos(id: string) {
  const l = DEVICE_LAYOUT[id] ?? { col: 0, row: 0 };
  return {
    x:  PAD_X + l.col * CELL_W,
    y:  PAD_Y + l.row * CELL_H,
    cx: PAD_X + l.col * CELL_W + CARD_W / 2,
    cy: PAD_Y + l.row * CELL_H + CARD_H / 2,
  };
}

// ─── Status palette ────────────────────────────────────────────────────────────
const S: Record<string, { color: string; track: string; glow: string; dot: string }> = {
  running:     { color: "#10b981", track: "rgba(16,185,129,0.55)",  glow: "rgba(16,185,129,0.6)", dot: "#10b981" },
  idle:        { color: "#334155", track: "rgba(51,65,85,0.2)",     glow: "none",                 dot: "#334155" },
  warning:     { color: "#f59e0b", track: "rgba(245,158,11,0.55)",  glow: "rgba(245,158,11,0.5)", dot: "#f59e0b" },
  fault:       { color: "#ef4444", track: "rgba(239,68,68,0.55)",   glow: "rgba(239,68,68,0.6)",  dot: "#ef4444" },
  maintenance: { color: "#8b5cf6", track: "rgba(139,92,246,0.4)",   glow: "rgba(139,92,246,0.5)", dot: "#8b5cf6" },
  offline:     { color: "#1e293b", track: "rgba(15,23,42,0.3)",     glow: "none",                 dot: "#1e1e1e" },
};

const SENSOR_ICON: Record<string,React.ElementType> = {
  temperature: Thermometer, current: Zap, voltage: Zap, pressure: Gauge,
  flow: Droplets, level: Droplets, weight: Weight, vibration: Activity,
  count: Radio, speed: Wind, proximity: Radio,
};

const EMOJI: Record<string,string> = {
  dispenser:"⚗️",mixer:"🌀",conveyor:"➡️",fermentation:"🫧",press:"🔩",
  laminator:"📋",cutter:"✂️",molder:"🟦",oven:"🔥",sealer:"🔒",packer:"📦",
};

const ESP_COLOR: Record<string, string> = { ESP1: "#a78bfa", ESP2: "#38bdf8" };

// ─── Build SVG path between two nodes ─────────────────────────────────────────
function buildPath(from: string, to: string): string {
  const f = cellPos(from);
  const t = cellPos(to);

  // Wrap edge: M-07 → M-08 (row 0 → row 1)
  if (from === "M-07" && to === "M-08") {
    const x1 = f.cx + CARD_W / 2 - 4;
    const x2 = t.cx - CARD_W / 2 + 4;
    const midX = PAD_X + 7 * CELL_W + CARD_W + 20;
    const midY = f.cy + CARD_H / 2 + 30;
    const midY2 = t.cy - CARD_H / 2 - 30;
    return `M ${x1} ${f.cy} L ${midX} ${f.cy} Q ${midX+20} ${f.cy} ${midX+20} ${midY} L ${midX+20} ${midY2} Q ${midX+20} ${t.cy} ${midX} ${t.cy} L ${x2} ${t.cy}`;
  }

  // Same row: smooth bezier
  const fx = f.cx + CARD_W / 2 - 4;
  const tx = t.cx - CARD_W / 2 + 4;
  const fy = f.cy;
  const ty = t.cy;
  const cp = (fx + tx) / 2;
  return `M ${fx} ${fy} C ${cp} ${fy} ${cp} ${ty} ${tx} ${ty}`;
}

// ─── Animated Flow Edge ────────────────────────────────────────────────────────
function FlowEdge({ from, to, fromStatus, toStatus }: {
  from: string; to: string; fromStatus: string; toStatus: string;
}) {
  const active = fromStatus === "running" || toStatus === "running";
  const fault  = fromStatus === "fault"   || toStatus === "fault";
  const color  = fault ? S.fault.color : active ? S.running.color : S.idle.color;
  const trackOpacity = fault ? 0.6 : active ? 0.5 : 0.1;
  const d = buildPath(from, to);

  return (
    <g>
      {/* Base pipe — always visible but dim when idle */}
      <path d={d} fill="none" stroke={color} strokeWidth={2.5}
        strokeLinecap="round" opacity={trackOpacity} />

      {/* Glow layer when active */}
      {active && (
        <path d={d} fill="none" stroke={color} strokeWidth={6}
          strokeLinecap="round" opacity={0.15}
          style={{ filter: `blur(4px)` }} />
      )}

      {/* Animated particles — 3 staggered dots */}
      {active && !fault && [0, 0.33, 0.66].map((offset, i) => (
        <circle key={i} r={3.5} fill={color} opacity={0.9}
          style={{ filter: `drop-shadow(0 0 4px ${color})` }}>
          <animateMotion dur="1.6s" begin={`${offset * 1.6}s`} repeatCount="indefinite" path={d} />
        </circle>
      ))}

      {/* Fault pulsing dot */}
      {fault && (
        <circle r={4} fill={S.fault.color} opacity={0.9}
          style={{ filter: `drop-shadow(0 0 6px ${S.fault.color})` }}>
          <animateMotion dur="2s" begin="0s" repeatCount="indefinite" path={d} />
        </circle>
      )}
    </g>
  );
}

// ─── Component Dot ─────────────────────────────────────────────────────────────
function CompDot({ name, active, color, value, unit }: {
  name: string; active: boolean; color: string; value?: number | string; unit?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative" onMouseEnter={() => setShow(true)} onMouseLeave={() => setShow(false)}>
      <div className="h-3 w-3 rounded-full border border-black/60 cursor-pointer transition-all duration-300"
        style={{
          background: active ? color : "#0f172a",
          boxShadow: active ? `0 0 8px ${color}, 0 0 2px ${color}` : "none",
          border: `1px solid ${active ? color : "#334155"}`,
          animation: active ? "pulse 2s ease-in-out infinite" : "none",
        }} />
      {show && (
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-50 pointer-events-none bg-black/95 border border-white/10 rounded-lg px-2.5 py-1.5 text-[8px] font-mono text-white whitespace-nowrap shadow-xl">
          <p className="font-black text-white/90">{name}</p>
          {value !== undefined && <p style={{ color }}>{value} {unit}</p>}
          <p className="text-zinc-600">{active ? "● ATIVO" : "○ INATIVO"}</p>
        </div>
      )}
    </div>
  );
}

// ─── Machine Node ─────────────────────────────────────────────────────────────
function MachineNode({ device, isSelected, onClick }: {
  device: any; isSelected: boolean; onClick: () => void;
}) {
  const st    = device.status as string;
  const cfg   = S[st] ?? S.idle;
  const pos   = cellPos(device.id);
  const ctrl  = controllerForMachine(device.id);
  const espColor = ctrl?.masteredBy ? ESP_COLOR[ctrl.masteredBy] ?? "#94a3b8" : "#475569";
  const ardColor = ctrl?.type === "arduino" ? "#22d3ee" : "#a78bfa";
  const isRunning = st === "running";

  const actuators: any[] = device.actuators ?? [];
  const sensors:   any[] = device.sensors   ?? [];

  return (
    <foreignObject x={pos.x} y={pos.y} width={CARD_W} height={CARD_H} style={{ overflow: "visible" }}>
      <div
        className="relative cursor-pointer select-none"
        style={{ width: CARD_W, height: CARD_H }}
        onClick={onClick}
      >
        <div
          className="absolute inset-0 rounded-2xl flex flex-col overflow-hidden border-2 transition-all duration-300"
          style={{
            background: "linear-gradient(160deg, #0a1628 0%, #020712 100%)",
            borderColor: isSelected ? cfg.color : `${cfg.color}44`,
            boxShadow: isSelected
              ? `0 0 30px ${cfg.glow}, inset 0 0 20px ${cfg.glow}40`
              : isRunning
              ? `0 0 14px ${cfg.glow}`
              : "none",
            transform: isSelected ? "scale(1.05)" : "scale(1)",
          }}
        >
          {/* Scan line animation */}
          {isRunning && (
            <div className="absolute inset-0 pointer-events-none overflow-hidden rounded-2xl">
              <div className="absolute left-0 right-0 h-px"
                style={{ background: `linear-gradient(90deg,transparent,${cfg.color}40,transparent)`, animation: "scan 2s linear infinite" }} />
            </div>
          )}

          {/* Top header — ESP → ARD → Machine chain */}
          <div className="flex flex-col flex-none border-b border-white/5" style={{ background: `${espColor}0a` }}>
            {/* Hierarchy line */}
            <div className="flex items-center gap-1 px-2.5 pt-1.5 pb-1">
              {/* ESP badge */}
              {ctrl?.masteredBy && (
                <span className="text-[6px] font-black font-mono px-1.5 py-0.5 rounded"
                  style={{ background: `${espColor}22`, color: espColor, border: `1px solid ${espColor}44` }}>
                  {ctrl.masteredBy}
                </span>
              )}
              {ctrl?.masteredBy && <span className="text-[6px] text-zinc-700 font-mono">›</span>}
              {/* Arduino badge */}
              {ctrl && (
                <span className="text-[6px] font-black font-mono px-1.5 py-0.5 rounded"
                  style={{ background: `${ardColor}18`, color: ardColor, border: `1px solid ${ardColor}33` }}>
                  {ctrl.id}
                </span>
              )}
              {ctrl && <span className="text-[6px] text-zinc-700 font-mono">›</span>}
              <span className="text-[6px] font-mono text-zinc-600">{device.id}</span>
              {/* Status dot */}
              <div className="ml-auto flex items-center gap-1">
                <div className="h-1.5 w-1.5 rounded-full"
                  style={{ background: cfg.color, boxShadow: isRunning ? `0 0 5px ${cfg.color}` : "none", animation: isRunning ? "pulse 1.5s ease-in-out infinite" : "none" }} />
                <span className="text-[6px] font-black uppercase font-mono" style={{ color: cfg.color }}>{st}</span>
              </div>
            </div>
          </div>

          {/* Icon + name */}
          <div className="flex items-center gap-2 px-2.5 pb-1.5 flex-none border-b border-white/5">
            <span className="text-xl leading-none flex-none">{EMOJI[device.type] ?? "⚙️"}</span>
            <div className="min-w-0">
              <p className="text-[10px] font-black text-white/90 leading-tight truncate">{device.name}</p>
              <p className="text-[7px] font-mono text-zinc-600 uppercase">{device.type}</p>
            </div>
          </div>

          {/* Primary sensor value */}
          {sensors[0] ? (
            <div className="mx-2.5 mt-2 rounded-xl px-2.5 py-2 flex-none"
              style={{ background: `${cfg.color}0a`, border: `1px solid ${cfg.color}22` }}>
              <div className="flex justify-between items-baseline">
                <span className="text-[7px] font-mono text-zinc-600 truncate">{sensors[0].name}</span>
                <div className="flex items-baseline gap-0.5">
                  <span className="text-base font-black font-mono leading-none"
                    style={{ color: sensors[0].status === "error" ? "#ef4444" : cfg.color }}>
                    {typeof sensors[0].value === "number" ? sensors[0].value.toFixed(1) : "—"}
                  </span>
                  <span className="text-[6px] font-mono text-zinc-600">{sensors[0].unit}</span>
                </div>
              </div>
              <div className="mt-1.5 h-1 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.05)" }}>
                <div className="h-full rounded-full transition-all duration-700"
                  style={{
                    width: sensors[0].thresholds
                      ? `${Math.min(100,Math.max(0,(sensors[0].value-sensors[0].thresholds.min)/Math.max(1,sensors[0].thresholds.max-sensors[0].thresholds.min)*100))}%`
                      : "0%",
                    background: cfg.color,
                  }} />
              </div>
            </div>
          ) : (
            <div className="mx-2.5 mt-2 rounded-xl py-2 flex-none border border-white/5 bg-white/[0.02] flex items-center justify-center">
              <span className="text-[7px] font-mono text-zinc-700">SEM SENSOR</span>
            </div>
          )}

          {/* Component dots — actuators + extra sensors */}
          <div className="flex-1 px-2.5 pt-2 pb-2.5 flex flex-col justify-end">
            {(actuators.length > 0 || sensors.length > 1) && (
              <>
                <p className="text-[6px] font-black font-mono uppercase text-zinc-700 mb-1.5 tracking-widest">ATUADORES · SENSORES</p>
                <div className="flex flex-wrap gap-2">
                  {actuators.map((a: any) => (
                    <CompDot key={a.id} name={a.name} active={!!a.active} color={cfg.color} />
                  ))}
                  {sensors.slice(1).map((s: any) => (
                    <CompDot key={s.id} name={s.name} active={s.value > 0}
                      color={s.status === "ok" ? "#10b981" : s.status === "warning" ? "#f59e0b" : "#ef4444"}
                      value={typeof s.value === "number" ? s.value.toFixed(1) : undefined} unit={s.unit} />
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </foreignObject>
  );
}

// ─── ESP Network Zone overlay ──────────────────────────────────────────────────
function EspZone({ espId, machineIds, color, devices }: {
  espId: string; machineIds: string[]; color: string; devices: any[];
}) {
  if (machineIds.length === 0) return null;
  const positions = machineIds.map(id => cellPos(id));
  const minX = Math.min(...positions.map(p => p.x)) - 16;
  const maxX = Math.max(...positions.map(p => p.x)) + CARD_W + 16;
  const minY = Math.min(...positions.map(p => p.y)) - 38;
  const maxY = Math.max(...positions.map(p => p.y)) + CARD_H + 12;
  const anyRunning = machineIds.some(id => devices.find(d => d.id === id)?.status === "running");

  return (
    <g>
      <rect x={minX} y={minY} width={maxX - minX} height={maxY - minY}
        rx={16} ry={16} fill={`${color}04`}
        stroke={anyRunning ? `${color}30` : `${color}12`}
        strokeWidth={1.5} strokeDasharray={anyRunning ? "none" : "5,5"} />
      {/* ESP label */}
      <text x={minX + 10} y={minY + 14}
        fill={anyRunning ? color : `${color}55`}
        fontSize={8} fontFamily="monospace" fontWeight="bold"
        style={{ letterSpacing: "0.15em" }}>
        {espId} ZONE
      </text>
      {/* Tiny dot */}
      <circle cx={minX + 4} cy={minY + 11} r={2.5}
        fill={anyRunning ? color : `${color}44`}
        style={{ animation: anyRunning ? "pulse 1.5s ease-in-out infinite" : "none" }} />
    </g>
  );
}

// ─── Section label ─────────────────────────────────────────────────────────────
function SectionBracket({ sec, devices }: { sec: any; devices: any[] }) {
  const sectionDevices = (sec.deviceIds as string[]).map((id: string) => devices.find(d => d.id === id)).filter(Boolean);
  if (sectionDevices.length === 0) return null;
  const positions = (sec.deviceIds as string[]).map((id: string) => cellPos(id));
  const minX = Math.min(...positions.map(p => p.x));
  const maxX = Math.max(...positions.map(p => p.x)) + CARD_W;
  const anyRunning = sectionDevices.some((d: any) => d?.status === "running");
  const color = anyRunning ? "#10b981" : "#334155";
  const midX = (minX + maxX) / 2;

  // Find the y position of this section's devices
  const minY = Math.min(...positions.map(p => p.y));

  return (
    <g>
      {/* Label above section */}
      <text x={midX} y={minY - 12}
        textAnchor="middle" fill={color}
        fontSize={7} fontFamily="monospace" fontWeight="bold"
        style={{ letterSpacing: "0.12em", textTransform: "uppercase" }}>
        {sec.order.toString().padStart(2,"0")} · {sec.name.toUpperCase()}
      </text>
      {/* Underline */}
      <line x1={minX} y1={minY - 5} x2={maxX} y2={minY - 5}
        stroke={color} strokeWidth={1} opacity={anyRunning ? 0.4 : 0.1} />
    </g>
  );
}

// ─── Side Detail Panel ─────────────────────────────────────────────────────────
function DetailPanel({ device, onClose, dispatch }: { device: any; onClose: () => void; dispatch: any }) {
  const cfg  = S[device.status] ?? S.idle;
  const ctrl = controllerForMachine(device.id);
  const espColor = ctrl?.masteredBy ? ESP_COLOR[ctrl.masteredBy] ?? "#94a3b8" : "#475569";

  return (
    <aside className="w-72 flex-none border-l border-white/5 flex flex-col overflow-hidden"
      style={{ background: "rgba(2,7,18,0.92)", backdropFilter: "blur(24px)" }}>
      {/* Header */}
      <div className="px-4 py-3 border-b border-white/5 flex items-center justify-between"
        style={{ background: `${cfg.color}07` }}>
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            {ctrl && (
              <>
                <div className="h-3 w-1 rounded-full" style={{ background: espColor }} />
                <span className="text-[7px] font-mono" style={{ color: espColor }}>{ctrl.masteredBy} → {ctrl.id}</span>
              </>
            )}
          </div>
          <p className="text-[8px] font-mono text-zinc-600">{device.id} · {device.type}</p>
          <p className="text-sm font-black text-white">{device.name}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[8px] font-black uppercase font-mono px-2 py-1 rounded border"
            style={{ color: cfg.color, borderColor: `${cfg.color}40`, background: `${cfg.color}10` }}>
            {device.status}
          </span>
          <button onClick={onClose} className="text-zinc-600 hover:text-white"><X className="h-4 w-4" /></button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Quick controls */}
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { l: "ON",   c: "text-emerald-400 border-emerald-500/30 bg-emerald-500/08 hover:bg-emerald-500/15", fn: () => { dispatch({ type: "SET_DEVICE_STATUS", payload: { id: device.id, status: "running" } }); toast.success(`${device.name} → LIGADO`); } },
            { l: "OFF",  c: "text-red-400 border-red-500/30 bg-red-500/08 hover:bg-red-500/15",                fn: () => { dispatch({ type: "SET_DEVICE_STATUS", payload: { id: device.id, status: "idle" } }); toast(`${device.name} → DESLIGADO`); } },
            { l: "TEST", c: "bg-cyan-500 hover:bg-cyan-600 text-black border-transparent",                     fn: () => { toast(`Testando ${device.name}`); dispatch({ type: "PUSH_LOG", payload: `[TESTE] ${device.id}` }); } },
          ].map(b => (
            <button key={b.l} onClick={b.fn}
              className={`h-9 rounded-xl border text-[9px] font-black uppercase tracking-widest transition-all ${b.c}`}>
              {b.l}
            </button>
          ))}
        </div>

        {/* Sensors */}
        {device.sensors.length > 0 && (
          <div>
            <p className="text-[8px] font-black uppercase tracking-[0.2em] text-amber-400 mb-2 flex items-center gap-1.5">
              <Activity className="h-3 w-3" /> Sensores
            </p>
            <div className="space-y-2">
              {device.sensors.map((s: any) => {
                const Icon = SENSOR_ICON[s.type] ?? Activity;
                const pct = s.thresholds ? Math.min(100, Math.max(0, (s.value - s.thresholds.min) / Math.max(1, s.thresholds.max - s.thresholds.min) * 100)) : 0;
                const sc = s.status === "ok" ? "#10b981" : s.status === "warning" ? "#f59e0b" : "#ef4444";
                return (
                  <div key={s.id} className="bg-white/[0.02] border border-white/5 rounded-xl p-2.5">
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-1.5">
                        <div className="h-2 w-2 rounded-full" style={{ background: sc, boxShadow: `0 0 5px ${sc}` }} />
                        <Icon className="h-3 w-3 text-zinc-600" />
                        <span className="text-[9px] font-bold text-white/70">{s.name}</span>
                      </div>
                      <span className="text-sm font-black font-mono" style={{ color: sc }}>
                        {typeof s.value === "number" ? s.value.toFixed(1) : "—"}
                        <span className="text-[8px] text-zinc-600 ml-0.5">{s.unit}</span>
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full overflow-hidden bg-white/5">
                      <div className="h-full rounded-full transition-all duration-700" style={{ width: `${pct}%`, background: sc }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Actuators */}
        {device.actuators.length > 0 && (
          <div>
            <p className="text-[8px] font-black uppercase tracking-[0.2em] text-cyan-400 mb-2 flex items-center gap-1.5">
              <Zap className="h-3 w-3" /> Atuadores
            </p>
            <div className="space-y-1.5">
              {device.actuators.map((a: any) => (
                <div key={a.id} className="flex items-center justify-between gap-2 bg-white/[0.02] border border-white/5 rounded-xl px-3 py-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="h-2.5 w-2.5 rounded-full flex-none transition-all duration-300"
                      style={{ background: a.active ? cfg.color : "#1e293b", boxShadow: a.active ? `0 0 8px ${cfg.color}` : "none" }} />
                    <div className="min-w-0">
                      <p className="text-[9px] font-bold text-white/70 truncate">{a.name}</p>
                      <p className="text-[7px] font-mono text-zinc-700">{a.id} · {a.type}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => dispatch({ type: "SET_ACTUATOR", payload: { actuatorId: a.id, active: !a.active } })}
                    className="relative h-5 w-9 rounded-full flex-none transition-all border"
                    style={{ background: a.active ? cfg.color : "rgba(255,255,255,0.05)", borderColor: a.active ? cfg.color : "rgba(255,255,255,0.1)" }}>
                    <div className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${a.active ? "translate-x-4" : "translate-x-0.5"}`} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <Link to={`/devices/${device.id}`}>
          <button className="w-full h-8 rounded-xl border border-white/10 text-[9px] font-black uppercase tracking-widest text-zinc-500 hover:bg-white/5 hover:text-white transition-all flex items-center justify-center gap-1.5 mt-2">
            <Settings2 className="h-3 w-3" /> Página Completa
          </button>
        </Link>
      </div>
    </aside>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function DigitalTwinPage() {
  const { devices, production, alarms, kpis, dispatch } = useFactory();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    document.title = "Digital Twin — Arduino Eye";
    const iv = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(iv);
  }, []);

  const selectedDevice = selectedId ? devices.find(d => d.id === selectedId) : null;
  const activeJob = production.activeBatch
    ? production.queue.find(j => j.id === production.activeBatch!.jobId) : null;

  const runningCount = devices.filter(d => d.status === "running").length;
  const faultCount   = devices.filter(d => d.status === "fault" || d.status === "warning").length;
  const alarmCount   = alarms.active.filter(a => !a.acknowledged).length;

  // Build ESP zones (which machines each ESP masters)
  const ESP1_MACHINES = CONTROLLERS.filter(c => c.masteredBy === "ESP1").flatMap(c => c.machineIds);
  const ESP2_MACHINES = CONTROLLERS.filter(c => c.masteredBy === "ESP2").flatMap(c => c.machineIds);

  const statusOf = useCallback((id: string) => devices.find(d => d.id === id)?.status ?? "offline", [devices]);

  return (
    <div className="min-h-screen bg-background flex flex-col font-mono overflow-hidden">
      <style>{`
        @keyframes scan { 0%{top:-2px;opacity:0} 10%{opacity:1} 90%{opacity:1} 100%{top:100%;opacity:0} }
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.35} }
      `}</style>

      <MainHeader />

      {/* ── Top status bar ─────────────────────────────────────────────────── */}
      <div className="flex items-center gap-3 px-5 py-2.5 border-b border-white/5 bg-black/70 backdrop-blur flex-none z-10">
        <span className="text-[10px] font-black text-white uppercase tracking-wider">Digital Twin</span>
        <div className="h-4 w-px bg-white/10" />

        {[
          { l: "OEE",     v: `${kpis.oee.toFixed(1)}%`, c: "#06b6d4" },
          { l: "RODANDO", v: runningCount,               c: runningCount > 0 ? "#10b981" : "#475569" },
          { l: "FALHAS",  v: faultCount,                 c: faultCount  > 0 ? "#ef4444" : "#475569" },
          { l: "ALARMES", v: alarmCount,                 c: alarmCount  > 0 ? "#f59e0b" : "#475569" },
        ].map(k => (
          <div key={k.l} className="flex items-center gap-1.5 bg-white/[0.03] border border-white/5 rounded-lg px-2.5 py-1">
            <span className="text-[7px] font-mono text-zinc-600">{k.l}</span>
            <span className="text-sm font-black" style={{ color: k.c }}>{k.v}</span>
          </div>
        ))}

        {activeJob && (
          <div className="flex items-center gap-2 bg-cyan-500/10 border border-cyan-500/20 rounded-lg px-3 py-1 ml-2">
            <div className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-pulse" />
            <span className="text-[9px] font-black text-cyan-400">{activeJob.qty}× {activeJob.name}</span>
            <span className="text-[9px] font-mono text-cyan-600">
              {Math.floor((now - production.activeBatch!.startTime) / 60000).toString().padStart(2,"0")}:
              {Math.floor(((now - production.activeBatch!.startTime) % 60000) / 1000).toString().padStart(2,"0")}
            </span>
          </div>
        )}

        <div className="flex-1" />

        {/* ESP zone legend */}
        <div className="flex items-center gap-3">
          {[
            { id: "ESP1", color: ESP_COLOR.ESP1, ards: "ARD-1, 2, 3" },
            { id: "ESP2", color: ESP_COLOR.ESP2, ards: "ARD-4, 5, 6" },
          ].map(e => (
            <div key={e.id} className="flex items-center gap-1.5">
              <div className="h-3 w-1 rounded-full" style={{ background: e.color }} />
              <span className="text-[8px] font-black font-mono" style={{ color: e.color }}>{e.id}</span>
              <span className="text-[7px] font-mono text-zinc-700">{e.ards}</span>
            </div>
          ))}
        </div>

        <div className="h-4 w-px bg-white/10" />
        <span className="text-[7px] font-mono text-zinc-700">Dots = componentes · Hover para ver valor</span>
      </div>

      {/* ── Main area ──────────────────────────────────────────────────────── */}
      <div className="flex flex-1 overflow-hidden">

        {/* SVG Canvas */}
        <div className="flex-1 overflow-auto relative"
          style={{ background: "#030712" }}>
          {/* Fine grid */}
          <div className="absolute inset-0 pointer-events-none"
            style={{ backgroundImage: "linear-gradient(rgba(255,255,255,0.018) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,0.018) 1px,transparent 1px)", backgroundSize: "44px 44px" }} />
          <div className="absolute inset-0 pointer-events-none"
            style={{ backgroundImage: "linear-gradient(rgba(6,182,212,0.05) 1px,transparent 1px),linear-gradient(90deg,rgba(6,182,212,0.05) 1px,transparent 1px)", backgroundSize: "220px 220px" }} />
          {/* Radial ambiance */}
          <div className="absolute inset-0 pointer-events-none"
            style={{ background: "radial-gradient(ellipse at 40% 25%,rgba(139,92,246,0.04) 0%,transparent 60%), radial-gradient(ellipse at 65% 75%,rgba(6,182,212,0.04) 0%,transparent 55%)" }} />

          <svg width={CANVAS_W + 80} height={CANVAS_H + 60} style={{ minWidth: CANVAS_W + 80 }}>
            <defs>
              <filter id="glow-green"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
            </defs>

            {/* ESP network zones */}
            <EspZone espId="ESP1" machineIds={ESP1_MACHINES} color={ESP_COLOR.ESP1} devices={devices} />
            <EspZone espId="ESP2" machineIds={ESP2_MACHINES} color={ESP_COLOR.ESP2} devices={devices} />

            {/* Section labels */}
            {SECTIONS.map(sec => (
              <SectionBracket key={sec.id} sec={sec} devices={devices} />
            ))}

            {/* Flow edges — drawn first (below nodes) */}
            {FLOW_EDGES.map(([from, to]) => (
              <FlowEdge key={`${from}-${to}`}
                from={from} to={to}
                fromStatus={statusOf(from)}
                toStatus={statusOf(to)} />
            ))}

            {/* Machine nodes */}
            {devices.map(device => (
              <MachineNode
                key={device.id}
                device={device}
                isSelected={selectedId === device.id}
                onClick={() => setSelectedId(prev => prev === device.id ? null : device.id)}
              />
            ))}
          </svg>
        </div>

        {/* Detail Panel */}
        {selectedDevice && (
          <DetailPanel device={selectedDevice} onClose={() => setSelectedId(null)} dispatch={dispatch} />
        )}
      </div>
    </div>
  );
}
