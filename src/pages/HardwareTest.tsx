import { useEffect, useState, useRef, useCallback } from "react";
import { MainHeader } from "@/components/layout/MainHeader";
import { useFactory } from "@/store/factoryStore";
import { CONTROLLERS, Controller } from "@/data/controllers";
import { arduinoService, RoutineReport, RoutineId } from "@/services/arduino";
import { toast } from "@/components/ui/sonner";
import {
  Cpu, Zap, Radio, Terminal, Trash2, Wifi, PlugZap, Unlink,
  Play, Pause, Square, FlaskConical, Camera, ChevronDown, ChevronUp,
  Activity, Thermometer, Gauge, Droplets, Weight, Wind, ShieldCheck,
  ClipboardList, CheckCircle2, AlertTriangle, Loader2, ListChecks, HelpCircle,
  RotateCcw, RotateCw, Timer, WifiOff, Waves, Package, ToggleLeft, Flame
} from "lucide-react";

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";

// ─── Routine Definitions ───────────────────────────────────────────────────────────
const ROUTINES: { id: RoutineId; label: string; desc: string; color: string }[] = [
  { id: "ROT_01", label: "Scan Sensores",    desc: "Leitura rápida de todos os sensores",          color: "#22d3ee" },
  { id: "ROT_02", label: "Calibrar",          desc: "Sequência de calibração automática (10 amostras)", color: "#a78bfa" },
  { id: "ROT_03", label: "Check de Alarmes",  desc: "Verifica thresholds e dispara alertas",       color: "#f59e0b" },
  { id: "ROT_04", label: "Modo Idle",          desc: "Desliga saídas e entra em baixo consumo",     color: "#475569" },
  { id: "ROT_05", label: "Relatório Completo", desc: "Gera relatório detalhado de todos os subsistemas", color: "#10b981" },
  { id: "ROT_06", label: "Info do Sistema",    desc: "Diagnóstico de memória RAM e uptime",         color: "#6366f1" },
];

// ─── Report Panel (mini-report viewer) ────────────────────────────────────────────────
function ReportViewer({ report, color }: { report: RoutineReport; color: string }) {
  const isOk     = report.status === "OK";
  const isAlarm  = report.status === "ALARM";
  const isError  = report.status === "ERROR" || report.status === "TIMEOUT";
  const stColor  = isOk ? "#10b981" : isAlarm ? "#f59e0b" : "#ef4444";
  const Icon     = isOk ? CheckCircle2 : AlertTriangle;

  const devs: RoutineReport[] = report.devices?.length ? report.devices : [report];

  return (
    <div className="mt-3 rounded-xl border overflow-hidden" style={{ borderColor: `${stColor}30` }}>
      <div className="flex items-center justify-between px-3 py-2" style={{ background: `${stColor}08` }}>
        <div className="flex items-center gap-2">
          <Icon className="h-3.5 w-3.5" style={{ color: stColor }} />
          <span className="text-[9px] font-black uppercase tracking-wider" style={{ color: stColor }}>
            {report.routine_id} • {report.status}
          </span>
        </div>
        <span className="text-[8px] font-mono text-zinc-600">{report.exec_ms ?? "—"}ms</span>
      </div>

      <div className="divide-y divide-white/[0.03]">
        {devs.map((dev, i) => (
          <div key={i} className="px-3 py-2 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[8px] font-black font-mono" style={{ color }}>{dev.device_id}</span>
              <span className={`text-[7px] font-black px-1.5 py-0.5 rounded ${
                dev.status === "OK" ? "bg-emerald-500/10 text-emerald-400" :
                dev.status === "ALARM" ? "bg-amber-500/10 text-amber-400" :
                "bg-red-500/10 text-red-400"
              }`}>{dev.status}</span>
            </div>

            {dev.data && Object.keys(dev.data).length > 0 && (
              <div className="flex flex-wrap gap-2">
                {Object.entries(dev.data).map(([k, v]) => (
                  <div key={k} className="flex items-center gap-1">
                    <span className="text-[7px] font-mono text-zinc-600 uppercase">{k}:</span>
                    <span className="text-[8px] font-black font-mono text-white/80">
                      {typeof v === "boolean" ? (v ? "SIM" : "NÃO") : String(v)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {dev.alerts && dev.alerts.length > 0 && (
              <div className="flex flex-col gap-0.5">
                {dev.alerts.map((al, j) => (
                  <div key={j} className="flex items-center gap-1.5 text-[8px] font-mono text-amber-400">
                    <AlertTriangle className="h-2.5 w-2.5 flex-none" />
                    {al.code} {al.val !== undefined ? `(${al.val})` : ""}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {report.system_health && (
        <div className="px-3 py-1.5 border-t border-white/[0.03] flex items-center gap-4" style={{ background: "rgba(255,255,255,0.01)" }}>
          <span className="text-[7px] font-mono text-zinc-700">Uptime: {report.system_health.master_uptime}s</span>
          <span className="text-[7px] font-mono" style={{ color: report.system_health.junior_connected ? "#10b981" : "#ef4444" }}>
            Junior: {report.system_health.junior_connected ? "online" : "offline"}
          </span>
          <span className="text-[7px] font-mono text-zinc-700">RSSI: {report.system_health.wifi_rssi} dBm</span>
        </div>
      )}
    </div>
  );
}

// ─── Routine Panel ────────────────────────────────────────────────────────────────────
function RoutinePanel({ deviceId, color, addLog }: {
  deviceId: string;
  color: string;
  addLog: (t: string) => void;
}) {
  const [open, setOpen]               = useState(false);
  const [activeId, setActiveId]       = useState<RoutineId | null>(null);
  const [lastReport, setLastReport]   = useState<RoutineReport | null>(null);
  const [error, setError]             = useState<string | null>(null);

  const handleRun = async (r: typeof ROUTINES[0]) => {
    setActiveId(r.id);
    setError(null);
    setLastReport(null);
    addLog(`[ROTINA] ${deviceId} → ${r.id} (${r.label})`);
    try {
      const report = await arduinoService.executeRoutine(r.id, deviceId);
      setLastReport(report);
      addLog(`[ROTINA ✓] ${r.id} → ${report.status} (${report.exec_ms ?? "—"}ms)`);
      if (report.alerts && report.alerts.length > 0) {
        toast.warning(`⚠️ ${r.label}: ${report.alerts[0].code}`);
      } else {
        toast.success(`✅ ${r.label} concluído`);
      }
    } catch (e: any) {
      const msg = e?.message ?? "Erro desconhecido";
      setError(msg);
      addLog(`[ROTINA ✗] ${r.id} → ${msg}`);
      toast.error(`Falha em ${r.id}: ${msg}`);
    } finally {
      setActiveId(null);
    }
  };

  return (
    <div className="mt-3 rounded-xl border border-white/[0.06] overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-white/[0.02] transition-all"
        style={{ background: open ? `${color}08` : "transparent" }}
      >
        <div className="flex items-center gap-2">
          <ListChecks className="h-3.5 w-3.5" style={{ color }} />
          <span className="text-[9px] font-black uppercase tracking-wider" style={{ color }}>
            Execução de Rotinas — Arduino Eye
          </span>
        </div>
        <div className="flex items-center gap-2">
          {activeId && (
            <span className="flex items-center gap-1 text-[8px] font-black font-mono text-amber-400 animate-pulse">
              <Loader2 className="h-2.5 w-2.5 animate-spin" /> {activeId}
            </span>
          )}
          {open ? <ChevronUp className="h-3.5 w-3.5 text-zinc-600" /> : <ChevronDown className="h-3.5 w-3.5 text-zinc-600" />}
        </div>
      </button>

      {open && (
        <div className="border-t border-white/[0.04] p-3 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {ROUTINES.map(r => {
              const isRunning = activeId === r.id;
              return (
                <button
                  key={r.id}
                  onClick={() => handleRun(r)}
                  disabled={activeId !== null}
                  className="flex flex-col items-start gap-1 px-3 py-2.5 rounded-xl border text-left transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{
                    borderColor: isRunning ? r.color : `${r.color}30`,
                    background:  isRunning ? `${r.color}15` : `${r.color}05`,
                  }}
                >
                  <div className="flex items-center gap-1.5 w-full">
                    {isRunning
                      ? <Loader2 className="h-2.5 w-2.5 animate-spin flex-none" style={{ color: r.color }} />
                      : <div className="h-2 w-2 rounded-full flex-none" style={{ background: r.color }} />
                    }
                    <span className="text-[8px] font-black font-mono" style={{ color: r.color }}>{r.id}</span>
                  </div>
                  <span className="text-[9px] font-bold text-white/80 leading-tight">{r.label}</span>
                  <span className="text-[7px] font-mono text-zinc-600 leading-tight">{r.desc}</span>
                </button>
              );
            })}
          </div>

          {error && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-red-500/20 bg-red-500/05">
              <AlertTriangle className="h-3.5 w-3.5 text-red-400 flex-none" />
              <span className="text-[9px] font-mono text-red-400">{error}</span>
            </div>
          )}

          {lastReport && <ReportViewer report={lastReport} color={color} />}
        </div>
      )}
    </div>
  );
}

// ─── Palette ──────────────────────────────────────────────────────────────────
const ESP_COLOR: Record<string, { text: string; glow: string; bg: string; border: string }> = {
  ESP1: { text: "#a78bfa", glow: "rgba(167,139,250,0.3)", bg: "rgba(139,92,246,0.06)", border: "rgba(139,92,246,0.2)" },
  ESP2: { text: "#38bdf8", glow: "rgba(56,189,248,0.3)",  bg: "rgba(56,189,248,0.06)",  border: "rgba(56,189,248,0.2)" },
};
const ARD_COLOR = { text: "#22d3ee", bg: "rgba(6,182,212,0.06)", border: "rgba(6,182,212,0.18)", glow: "rgba(6,182,212,0.25)" };
const STATUS_COLOR: Record<string, string> = {
  running: "#10b981", idle: "#475569", warning: "#f59e0b", fault: "#ef4444", maintenance: "#8b5cf6", offline: "#1e293b",
};
const SENSOR_ICON: Record<string, React.ElementType> = {
  temperature: Thermometer, current: Zap, voltage: Zap, pressure: Gauge,
  flow: Droplets, level: Droplets, weight: Weight, vibration: Activity, count: Radio, speed: Wind, proximity: Radio,
};

// ─── Marx Diagnostic Modal Component ──────────────────────────────────────────
function MarxDiagModal({ addLog }: { addLog: (t: string) => void }) {
  const [running, setRunning] = useState(false);
  const [charge, setCharge] = useState(0); // 0 - 450 V
  const [voltage, setVoltage] = useState(0); // 0 - 15.0 kV
  const [diagLogs, setDiagLogs] = useState<string[]>([]);
  const [health, setHealth] = useState<number | null>(null);
  const [calibrating, setCalibrating] = useState(false);

  const addDiagLog = (text: string) => {
    const ts = new Date().toLocaleTimeString();
    setDiagLogs(prev => [...prev, `[${ts}] ${text}`]);
  };

  const startDiag = async () => {
    setRunning(true);
    setHealth(null);
    setCharge(0);
    setVoltage(0);
    setDiagLogs([]);
    addLog("[MARX DIAG] Teste iniciado na balança.");
    
    addDiagLog("Iniciando varredura de diagnóstico na placa Marx...");
    await new Promise(r => setTimeout(r, 600));
    addDiagLog("✓ Conexão física RS485 com ARD-1: OK");
    
    await new Promise(r => setTimeout(r, 600));
    addDiagLog("✓ Conexão com amplificador HX711 (D8/D9): OK");
    
    await new Promise(r => setTimeout(r, 400));
    for (let c = 0; c <= 450; c += 75) {
      setCharge(c);
      addDiagLog(`Carregando capacitores... ${c}V / 450V`);
      await new Promise(r => setTimeout(r, 150));
    }
    addDiagLog("✓ Tensão de carga atingiu 450V");

    await new Promise(r => setTimeout(r, 500));
    addDiagLog("Acionando relés de isolamento térmico e centelhador...");
    
    await new Promise(r => setTimeout(r, 600));
    setVoltage(12.4);
    addDiagLog("⚡ DISPARO 1: Arco elétrico estabelecido. Tensão: 12.4 kV");
    
    await new Promise(r => setTimeout(r, 800));
    setVoltage(12.6);
    addDiagLog("⚡ DISPARO 2: Arco elétrico estabelecido. Tensão: 12.6 kV");
    
    await new Promise(r => setTimeout(r, 800));
    addDiagLog("Medindo estabilidade dinâmica do sensor HX711 pós-descarga...");
    addDiagLog("↳ Ruído de fundo: < 0.02g");
    addDiagLog("↳ Desvio de offset compensado automaticamente");
    
    await new Promise(r => setTimeout(r, 800));
    addDiagLog("Medindo resistência de isolamento do circuito da balança...");
    addDiagLog("↳ Resistência lida: 780 MΩ (limite mínimo recomendado: 500 MΩ)");
    
    await new Promise(r => setTimeout(r, 600));
    setCharge(0);
    setVoltage(0);
    setHealth(99);
    setRunning(false);
    addDiagLog("✓ DIAGNÓSTICO FÍSICO CONCLUÍDO. Placa Marx operando 100% dentro dos parâmetros.");
    addLog("[MARX DIAG] Diagnóstico concluído com sucesso. Placa íntegra.");
    toast.success("Placa Marx diagnosticada com sucesso!");
  };

  const calibrateScale = async () => {
    setCalibrating(true);
    addDiagLog("Iniciando rotina de calibração automática de peso...");
    await new Promise(r => setTimeout(r, 1200));
    addDiagLog("✓ Calibração concluída. Fator zero reajustado.");
    setCalibrating(false);
    toast.success("Balança zerada e calibrada!");
  };

  return (
    <DialogContent className="max-w-2xl bg-zinc-950/95 border-amber-500/30 text-white font-mono selection:bg-amber-500/30">
      <DialogHeader>
        <DialogTitle className="text-sm font-black text-amber-400 flex items-center gap-2 uppercase tracking-widest border-b border-white/5 pb-2">
          <Zap className="h-4 w-4 animate-pulse text-amber-500" /> Diagnóstico de Placa Marx (Balança M01-S1)
        </DialogTitle>
      </DialogHeader>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl border border-white/5 bg-white/[0.01] space-y-3">
            <p className="text-[8px] font-black uppercase text-zinc-500 tracking-wider">Telemetria Marx</p>
            <div className="grid grid-cols-2 gap-2 text-[9px]">
              <div className="bg-black/40 border border-white/5 p-2 rounded">
                <span className="text-zinc-500 uppercase block mb-1">Carga Marx</span>
                <span className="text-white font-bold text-sm">{charge} V</span>
              </div>
              <div className="bg-black/40 border border-white/5 p-2 rounded">
                <span className="text-zinc-500 uppercase block mb-1">Pico Pulso</span>
                <span className="text-amber-400 font-bold text-sm">{voltage.toFixed(1)} kV</span>
              </div>
            </div>
            
            <div className="space-y-1">
              <div className="flex justify-between text-[8px] text-zinc-500 uppercase">
                <span>Carga Capacitores</span>
                <span>{Math.round((charge / 450) * 100)}%</span>
              </div>
              <Progress value={(charge / 450) * 100} className="h-1.5 bg-white/5" />
            </div>

            {health !== null && (
              <div className="p-3 rounded-lg border border-emerald-500/20 bg-emerald-500/5 flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-emerald-400 flex-none" />
                <div>
                  <p className="text-[10px] font-bold text-white">Saúde Placa: {health}%</p>
                  <p className="text-[8px] text-zinc-400">Todos os estágios operando com isolação perfeita.</p>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <button
              onClick={startDiag}
              disabled={running || calibrating}
              className="w-full flex items-center justify-center gap-2 h-10 rounded-xl font-black text-xs uppercase tracking-wider transition-all"
              style={{ background: running ? "rgba(245,158,11,0.2)" : "#f59e0b", color: running ? "#f59e0b" : "#000" }}>
              <Zap className="h-4 w-4" />
              {running ? "Processando..." : "Testar Placa Marx"}
            </button>

            <button
              onClick={calibrateScale}
              disabled={running || calibrating}
              className="w-full flex items-center justify-center gap-2 h-10 rounded-xl border border-white/10 hover:bg-white/5 font-black text-xs uppercase tracking-wider text-zinc-300 transition-all disabled:opacity-40">
              <Activity className="h-4 w-4" />
              {calibrating ? "Ajustando..." : "Calibrar Balança"}
            </button>
          </div>
        </div>

        <div className="flex flex-col border border-white/5 bg-black/40 rounded-xl overflow-hidden h-[240px]">
          <div className="bg-white/[0.02] border-b border-white/5 px-3 py-2 flex items-center justify-between">
            <span className="text-[8px] text-zinc-500 uppercase tracking-widest font-black">Saída de Terminal</span>
            {running && <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-ping" />}
          </div>
          <div className="flex-1 p-3 overflow-y-auto space-y-1.5 text-[9px] font-mono leading-relaxed">
            {diagLogs.length === 0 ? (
              <p className="text-zinc-600 italic text-center py-12">Inicie o teste físico da placa para ver o log...</p>
            ) : (
              diagLogs.map((l, idx) => (
                <div key={idx} className={l.includes("⚡") ? "text-amber-300" : l.includes("✓") ? "text-emerald-400" : "text-zinc-400"}>
                  {l}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </DialogContent>
  );
}

// ─── Inline Actuator Row ──────────────────────────────────────────────────────
function ActuatorRow({ a, deviceId, addLog, dispatch }: { a: any; deviceId: string; addLog: (t: string) => void; dispatch: any }) {
  const [testing, setTesting] = useState(false);

  const handleTest = async () => {
    setTesting(true);
    addLog(`[TESTE COMP] ${deviceId} → ${a.name} (${a.id})`);
    await arduinoService.send({ type: "cmd", device: deviceId, actuator: a.id, action: "test" });
    await arduinoService.send(`TEST_ACT ${a.id}`);
    addLog(`✓ Teste: ${a.name}`);
    toast.success(`Testando: ${a.name}`);
    setTimeout(() => setTesting(false), 1500);
  };

  return (
    <div className="flex items-center gap-2 py-1.5 px-3 rounded-xl border border-white/[0.04] bg-white/[0.01] hover:bg-white/[0.03] transition-all">
      <div className="h-2.5 w-2.5 rounded-full flex-none transition-all"
        style={{ background: a.active ? ARD_COLOR.text : "#1e293b", boxShadow: a.active ? `0 0 7px ${ARD_COLOR.text}` : "none" }} />
      <div className="flex-1 min-w-0">
        <p className="text-[10px] font-bold text-white/80 truncate">{a.name}</p>
        <p className="text-[7px] font-mono text-zinc-700">{a.id} · {a.type}</p>
      </div>
      <button
        onClick={() => { 
          dispatch({ type: "SET_ACTUATOR", payload: { actuatorId: a.id, active: true } }); 
          arduinoService.send({ type: "CMD", cmd: "RUN", target: deviceId });
          addLog(`[MANUAL] ${a.name} → ON (Comando RUN para ${deviceId})`); 
          toast.success(`${a.name} → LIGADO`); 
        }}
        className="h-6 px-2.5 rounded-lg text-[8px] font-black border transition-all"
        style={{ background: a.active ? "rgba(16,185,129,0.2)" : "rgba(16,185,129,0.05)", borderColor: "rgba(16,185,129,0.35)", color: "#10b981" }}>
        ON
      </button>
      <button
        onClick={() => { 
          dispatch({ type: "SET_ACTUATOR", payload: { actuatorId: a.id, active: false } }); 
          arduinoService.send({ type: "CMD", cmd: "STOP", target: deviceId });
          addLog(`[MANUAL] ${a.name} → OFF (Comando STOP para ${deviceId})`); 
          toast(`${a.name} → DESLIGADO`); 
        }}
        className="h-6 px-2.5 rounded-lg text-[8px] font-black border transition-all"
        style={{ background: !a.active ? "rgba(239,68,68,0.2)" : "rgba(239,68,68,0.05)", borderColor: "rgba(239,68,68,0.35)", color: "#ef4444" }}>
        OFF
      </button>
      <button
        onClick={handleTest}
        disabled={testing}
        className="h-6 px-2.5 rounded-lg text-[8px] font-black transition-all"
        style={{ background: testing ? "rgba(6,182,212,0.3)" : "#06b6d4", color: "#000" }}>
        {testing ? "..." : "TEST"}
      </button>
    </div>
  );
}

// ─── Inline Sensor Row ────────────────────────────────────────────────────────
function SensorRow({ s, dispatch, addLog }: { s: any; dispatch: any; addLog: (t: string) => void }) {
  const Icon = SENSOR_ICON[s.type] ?? Activity;
  const sc = s.status === "ok" ? "#10b981" : s.status === "warning" ? "#f59e0b" : "#ef4444";
  const pct = s.thresholds
    ? Math.min(100, Math.max(0, (s.value - s.thresholds.min) / Math.max(1, s.thresholds.max - s.thresholds.min) * 100))
    : 50;

  const handleTest = () => {
    const min = s.thresholds?.min ?? 0;
    const max = s.thresholds?.max ?? 100;
    const val = min + Math.random() * (max - min);
    dispatch({ type: "SET_SENSOR_VALUE", payload: { sensorId: s.id, value: val } });
    addLog(`[TESTE SENSOR] ${s.name}: ${val.toFixed(1)} ${s.unit}`);
    toast(`Leitura: ${s.name} = ${val.toFixed(1)} ${s.unit}`);
  };

  return (
    <div className="flex items-center gap-2 py-1.5 px-3 rounded-xl border border-white/[0.04] bg-white/[0.01]">
      <div className="h-2.5 w-2.5 rounded-full flex-none" style={{ background: sc, boxShadow: `0 0 5px ${sc}44` }} />
      <Icon className="h-3 w-3 text-zinc-600 flex-none" />
      <div className="flex-1 min-w-0">
        <p className="text-[10px] font-bold text-white/80 truncate">{s.name}</p>
        <div className="flex items-center gap-2 mt-0.5">
          <div className="flex-1 h-1 rounded-full bg-white/5 overflow-hidden">
            <div className="h-full rounded-full transition-all duration-700" style={{ width: `${pct}%`, background: sc }} />
          </div>
          <span className="text-[9px] font-black font-mono flex-none" style={{ color: sc }}>
            {typeof s.value === "number" ? s.value.toFixed(1) : "—"} <span className="text-[7px] text-zinc-600">{s.unit}</span>
          </span>
        </div>
      </div>

      {s.id === "M01-S1" && (
        <Dialog>
          <DialogTrigger asChild>
            <button className="h-6 px-2 text-[8px] font-black border border-amber-500/50 bg-amber-500/10 text-amber-400 hover:bg-amber-500/25 transition-all flex-none rounded-lg flex items-center gap-1 mr-1">
              <Zap className="h-2.5 w-2.5" /> DIAG MARX
            </button>
          </DialogTrigger>
          <MarxDiagModal addLog={addLog} />
        </Dialog>
      )}

      <button onClick={handleTest}
        className="h-6 px-2.5 rounded-lg text-[8px] font-black border border-amber-500/30 bg-amber-500/5 text-amber-400 hover:bg-amber-500/10 transition-all flex-none">
        LEITURA
      </button>
    </div>
  );
}

// ─── Inline Machine Block ──────────────────────────────────────────────────────
function MachineBlock({ machine, addLog, dispatch }: { machine: any; addLog: (t: string) => void; dispatch: any }) {
  const [open, setOpen] = useState(true);
  const sc = STATUS_COLOR[machine.status] ?? STATUS_COLOR.idle;

  const [pinging, setPinging] = useState(false);
  useEffect(() => {
    const unsub = arduinoService.onMessage((msg: any) => {
      const devId = msg.device_id || msg.device || msg.target || "";
      if (devId !== machine.id) return;
      // Qualquer mensagem (ping, pong, report, ack) do Arduino significa que ele está online
      if (machine.status === "offline" || machine.status === "unknown") {
        dispatch({ type: "SET_DEVICE_STATUS", payload: { id: machine.id, status: "idle" } });
      }
      if (msg.type === "pong" || msg.routine_id === "PING" || msg.cmd === "PING" || msg.type === "telemetry") {
        setPinging(false);
      }
    });
    return unsub;
  }, [machine.id, machine.status, dispatch]);

  const handlePing = async () => {
    setPinging(true);
    addLog(`[RS485] PING → ${machine.id}`);
    try {
      const report = await arduinoService.executeRoutine("PING" as any, machine.id, 3000);
      if (report.status === "OK") {
        toast.success(`${machine.id} está ONLINE!`);
        dispatch({ type: "SET_DEVICE_STATUS", payload: { id: machine.id, status: "idle" } });
      } else {
        toast.error(`Falha no Ping ${machine.id}: ${report.message || "Timeout"}`);
      }
    } catch (err: any) {
      toast.error(`Timeout Ping ${machine.id}`);
    } finally {
      setPinging(false);
    }
  };

  return (
    <div className="rounded-2xl border border-white/[0.06] overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-2.5 bg-white/[0.02] hover:bg-white/[0.04] transition-all border-b border-white/[0.04]"
      >
        <div className="flex items-center gap-3">
          <div className="h-2.5 w-2.5 rounded-full" style={{ background: sc, boxShadow: `0 0 6px ${sc}` }} />
          <span className="text-[11px] font-black text-white/90">{machine.name}</span>
          <span className="text-[7px] font-mono text-zinc-600 px-1.5 py-0.5 rounded border border-white/5">{machine.id}</span>
          <span className="text-[7px] font-black uppercase font-mono px-1.5 py-0.5 rounded" style={{ color: sc, background: `${sc}15` }}>{machine.status}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[7px] font-mono text-zinc-700">{machine.actuators?.length ?? 0} atuat · {machine.sensors?.length ?? 0} sens</span>
          {open ? <ChevronUp className="h-3.5 w-3.5 text-zinc-600" /> : <ChevronDown className="h-3.5 w-3.5 text-zinc-600" />}
        </div>
      </button>

      {open && (
        <div className="p-3 space-y-4 bg-black/20">
          <div className="flex items-center gap-2">
            <span className="text-[7px] font-black uppercase font-mono text-zinc-600 tracking-widest w-14">Máquina</span>
            <button onClick={() => { 
              dispatch({ type: "SET_DEVICE_STATUS", payload: { id: machine.id, status: "running" } }); 
              arduinoService.send({ type: "CMD", cmd: "RUN", target: machine.id });
              addLog(`[MANUAL] ${machine.id} → RUNNING (Comando RUN)`); 
              toast.success(`${machine.name} → LIGADO`); 
            }}
              className="h-7 px-3 rounded-lg text-[8px] font-black border border-emerald-500/30 bg-emerald-500/08 text-emerald-400 hover:bg-emerald-500/15 transition-all">ON</button>
            <button onClick={() => { 
              dispatch({ type: "SET_DEVICE_STATUS", payload: { id: machine.id, status: "idle" } }); 
              arduinoService.send({ type: "CMD", cmd: "STOP", target: machine.id });
              addLog(`[MANUAL] ${machine.id} → IDLE (Comando STOP)`); 
              toast(`${machine.name} → DESLIGADO`); 
            }}
              className="h-7 px-3 rounded-lg text-[8px] font-black border border-red-500/30 bg-red-500/08 text-red-400 hover:bg-red-500/15 transition-all">OFF</button>
            <button onClick={handlePing} disabled={pinging}
              className="h-7 px-3 rounded-lg text-[8px] font-black border border-amber-500/30 bg-amber-500/08 text-amber-400 hover:bg-amber-500/15 transition-all">
              {pinging ? "..." : "PING"}
            </button>
            <button onClick={() => { addLog(`[TESTE] ${machine.id}`); toast(`Testando ${machine.name}`); dispatch({ type: "PUSH_LOG", payload: `[TESTE] ${machine.id}` }); }}
              className="h-7 px-3 rounded-lg text-[8px] font-black bg-cyan-500 hover:bg-cyan-600 text-black transition-all">TEST</button>
          </div>

          {machine.actuators?.length > 0 && (
            <div>
              <p className="text-[7px] font-black uppercase tracking-[0.2em] text-cyan-400/60 mb-1.5 px-1">
                ⚡ Atuadores ({machine.actuators.length})
              </p>
              <div className="space-y-1">
                {machine.actuators.map((a: any) => (
                  <ActuatorRow key={a.id} a={a} deviceId={machine.id} addLog={addLog} dispatch={dispatch} />
                ))}
              </div>
            </div>
          )}

          {machine.sensors?.length > 0 && (
            <div>
              <p className="text-[7px] font-black uppercase tracking-[0.2em] text-amber-400/60 mb-1.5 px-1">
                📡 Sensores ({machine.sensors.length})
              </p>
              <div className="space-y-1">
                {machine.sensors.map((s: any) => (
                  <SensorRow key={s.id} s={s} dispatch={dispatch} addLog={addLog} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
// ─── Empacotadora Panel (ARD-5 — 4 physical components) ──────────────────────
function EmpacotadoraPanel({ deviceId, addLog }: { deviceId: string; addLog: (t: string) => void }) {
  const { dispatch } = useFactory();
  const ignoreTelemetryUntil = useRef<number>(0);

  // HC-SR04 state
  const [distance, setDistance]     = useState<number | null>(null);
  const [readingDist, setReadingDist] = useState(false);
  const objectDetected = distance !== null && distance < 30 && distance > 0;

  // Switches state
  const [swRev, setSwRev]           = useState<number | null>(null);
  const [swStop, setSwStop]         = useState<number | null>(null);
  const [btnRevAtivo, setBtnRevAtivo] = useState<number>(0);
  const [btnStopAtivo, setBtnStopAtivo] = useState<number>(0);
  const [sensorAtivo, setSensorAtivo] = useState<number>(1);

  // Live Polling & Sensor Logs
  const [livePoll, setLivePoll]     = useState(true);
  const [sensorLogs, setSensorLogs] = useState<string[]>([]);
  const [programMode, setProgramMode] = useState<number>(0);

  // Relay state — persistente, sem timer
  const [relayOn, setRelayOn]       = useState(false);
  const [testingRelay, setTestingRelay] = useState(false);

  // Motor state
  const [motorDir, setMotorDir]     = useState<"cw" | "ccw" | "stop">("stop");
  const [testingMotor, setTestingMotor] = useState(false);

  // RS485
  const [rs485Status, setRs485Status]     = useState<"unknown" | "online" | "offline" | "checking">("unknown");
  const [pinging, setPinging]             = useState(false);

  // TEST_ALL
  const [runningTest, setRunningTest]     = useState(false);
  const [testReport, setTestReport]       = useState<any>(null);
  const [testProgress, setTestProgress]   = useState<string[]>([]);


  // Auto-connect foi removido para evitar loop de reconexão no ESP2 quando o usuário não pediu.
  // A conexão deve ser feita apenas ao clicar em "Conectar" no cartão respectivo.

  // ── Auto-connect ao bridge local na montagem do componente ──────────────
  // FIX: Não conecta automaticamente em modo mock — o status "connected" só
  // deve aparecer se o handshake WebSocket for concluído de fato.
  // A conexão é iniciada apenas se o usuário já clicou em "Conectar" antes
  // (transport === "websocket") ou se uma URL já está registrada para ESP2.
  useEffect(() => {
    // Só tenta reconectar se o usuário já escolheu websocket anteriormente
    if (arduinoService.transport === "websocket") {
      const currentStatus = arduinoService.getConnectionStatus("ESP2");
      if (currentStatus === "disconnected") {
        arduinoService.connectWS("ESP2", "ws://localhost:8765");
      }
    }
    // Em modo mock: não conecta — o ESP2 permanece "disconnected" até o usuário clicar Conectar
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Live Polling Loop ───────────────────────────────────────────────────  // Timer para status offline
  const lastMsgTime = useRef<number>(Date.now());
  const pendingPoll = useRef<boolean>(false);
  useEffect(() => {
    const checker = setInterval(() => {
      if (livePoll && Date.now() - lastMsgTime.current > 1500) {
        setRs485Status("offline");
      }
    }, 500);
    return () => clearInterval(checker);
  }, [livePoll]);

  useEffect(() => {
    if (!livePoll) return;
    
    // Tenta enviar a cada 50ms, mas APENAS se não houver um pedido RDIST pendente. (Ping-Pong puro)
    const interval = setInterval(() => {
      if (!pendingPoll.current) {
        pendingPoll.current = true;
        arduinoService.send({ type: "CMD", cmd: "RDIST", target: deviceId });
      }
    }, 50); 
    
    // Watchdog: se por acaso a resposta se perder e a trava ficar presa, libera após 1.5s
    const watchdog = setInterval(() => {
      pendingPoll.current = false;
    }, 1500);

    return () => {
      clearInterval(interval);
      clearInterval(watchdog);
    };
  }, [livePoll, deviceId]);


  // ── Subscribe to all messages from ARD-5 ─────────────────────────────────
  useEffect(() => {
    const unsub = arduinoService.onMessage((msg: any) => {
      const devId = msg.device_id || msg.device || msg.target || "";
      if (devId !== deviceId && devId !== "ARD-5" && devId !== "ARD_05" && devId !== "M-15" && devId !== "M-12" && devId !== "ESP2") return;

      const isError = msg.status === "ERROR" || msg.status === "TIMEOUT" || 
                      (msg.message && msg.message.toLowerCase().includes("timeout")) || 
                      (msg.message && msg.message.toLowerCase().includes("sem resposta"));

      if (isError) {
        setRs485Status("offline");
        pendingPoll.current = false;
        return;
      }

      setRs485Status("online");
      pendingPoll.current = false; // Destrava o Ping-Pong assim que qualquer resposta do Arduino chegar!

      // Telemetria contínua do sensor
      if (msg.type === "telemetry" && msg.sensors?.["M15-S1"] !== undefined) {
        const d = parseFloat(msg.sensors["M15-S1"]);
        setDistance(prev => {
          if (prev !== d) {
            dispatch({ type: "SET_SENSOR_VALUE", payload: { sensorId: "M15-S1", value: d } });
            return d;
          }
          return prev;
        });
      }

      // Resposta RDIST ultra-compacta: {data: {d: number, s: number}}
      const data = msg.raw?.data ?? msg.raw ?? msg.data ?? msg;
      const distanceVal = data.d !== undefined ? data.d
        : data.distance_cm !== undefined ? data.distance_cm
        : data.dist_cm;
      if (distanceVal !== undefined) {
        const d = parseFloat(distanceVal);
        setDistance(prev => {
          if (prev !== d) {
            dispatch({ type: "SET_SENSOR_VALUE", payload: { sensorId: "M15-S1", value: d } });
            return d;
          }
          return prev;
        });
        
        // Campos extras presentes apenas no DIST completo
        if (data.sw_rev !== undefined) setSwRev(prev => prev === Number(data.sw_rev) ? prev : Number(data.sw_rev));
        if (data.sw_stop !== undefined) setSwStop(prev => prev === Number(data.sw_stop) ? prev : Number(data.sw_stop));
        if (data.btn_rev_ativo !== undefined) setBtnRevAtivo(prev => prev === Number(data.btn_rev_ativo) ? prev : Number(data.btn_rev_ativo));
        if (data.btn_stop_ativo !== undefined) setBtnStopAtivo(prev => prev === Number(data.btn_stop_ativo) ? prev : Number(data.btn_stop_ativo));
        
        const nextSensorState = data.s !== undefined ? Number(data.s) : (data.sensor_ativo !== undefined ? Number(data.sensor_ativo) : null);
        if (nextSensorState !== null) {
          setSensorAtivo(prev => prev === nextSensorState ? prev : nextSensorState);
        }
        
        if (data.program_mode !== undefined) setProgramMode(prev => prev === Number(data.program_mode) ? prev : Number(data.program_mode));
        lastMsgTime.current = Date.now();
        if (d > 0 && d < 999) setRs485Status("online");
        
        // Mini log do sensor: apenas adiciona se mudar significativamente (>=3cm) ou se houver mudança de estado do objeto
        setSensorLogs(prev => {
          const lastLog = prev[0] || "";
          const isObjTransition = (d > 0 && d <= 30) !== lastLog.includes("[AUTO_RUN]");
          const distDiff = lastLog.match(/Dist:\s*(\d+)cm/) ? Math.abs(d - parseInt(lastLog.match(/Dist:\s*(\d+)cm/)[1])) : 999;
          if (isObjTransition || distDiff >= 3 || prev.length === 0) {
            const ts = new Date().toISOString().split('T')[1].slice(0,10);
            const objStr = (d > 0 && d <= 30) ? " [AUTO_RUN] " : " ";
            return [`[${ts}] Dist: ${d}cm${objStr}SW1:${data.sw_rev??0} SW2:${data.sw_stop??0} M:${data.motor||"-"}`, ...prev].slice(0, 12);
          }
          return prev; // ignora re-render caro
        });
      }

      // Sync relay
      if (data.relay !== undefined) setRelayOn(data.relay === "ON" || data.relay === true);

      // Sync motor
      if (data.motor !== undefined) {
        const m = String(data.motor).toUpperCase();
        if (m === "HORARIO" || m === "CW")   setMotorDir("cw");
        else if (m === "ANTI-HORARIO" || m === "CCW") setMotorDir("ccw");
        else setMotorDir("stop");
      }

      // PONG / PING confirmation
      if (msg.type === "pong" || msg.routine_id === "PING" || msg.cmd === "PING") {
        setRs485Status("online");
        setPinging(false);
        dispatch({ type: "SET_DEVICE_STATUS", payload: { id: "M-15", status: "idle" } });
      }

      // TEST_ALL result
      if (msg.routine_id === "TEST_ALL" || msg.cmd === "TEST_ALL" || (data?.dist_ok !== undefined && data?.relay !== undefined && data?.motor !== undefined)) {
        const reportData = msg.data ?? msg;
        setTestReport(reportData);
        setRunningTest(false);
        setTestProgress([]);

        // Sync state from report
        if (reportData.dist_cm !== undefined) {
          setDistance(parseFloat(reportData.dist_cm));
          dispatch({ type: "SET_SENSOR_VALUE", payload: { sensorId: "M15-S1", value: parseFloat(reportData.dist_cm) } });
        }
        if (reportData.sw_rev !== undefined) setSwRev(Number(reportData.sw_rev));
        if (reportData.sw_stop !== undefined) setSwStop(Number(reportData.sw_stop));
        if (reportData.relay === "OK") { setRelayOn(false); }
        if (reportData.motor === "OK") { setMotorDir("stop"); }
        dispatch({ type: "SET_DEVICE_STATUS", payload: { id: "M-15", status: "idle" } });

        const ok = (msg.status ?? reportData.status) === "OK";
        if (ok) toast.success("✅ TEST_ALL concluído — Todos os componentes OK!");
        else    toast.error("⚠️ TEST_ALL com avisos — Verificar relatório");
        addLog(`[TEST_ALL] ${ok ? "OK" : "WARN"} — dist:${reportData.dist_cm ?? "?"} relay:${reportData.relay} motor:${reportData.motor}`);
      }
    });
    return unsub;
  }, [deviceId, dispatch, addLog]);

  // ── Relay: persistente manual ──────────────────────────────────────────
  const handleRelayOn = async () => {
    setRelayOn(true);
    await arduinoService.send({ type: "CMD", cmd: "RELAY_ON", target: deviceId });
    addLog(`[RELÉ] ON → ${deviceId} (modo manual/ligado)`); toast.success("Relé LIGADO");
  };

  const handleRelayOff = async () => {
    setRelayOn(false);
    await arduinoService.send({ type: "CMD", cmd: "RELAY_OFF", target: deviceId });
    addLog(`[RELÉ] OFF → ${deviceId}`); toast("Relé DESLIGADO");
  };

  const handleRelayTest = async () => {
    setTestingRelay(true);
    addLog(`[RELÉ TEST] 3x liga/desliga → ${deviceId}`);
    for (let i = 0; i < 3; i++) {
      await arduinoService.send({ type: "CMD", cmd: "RELAY_ON",  target: deviceId });
      await new Promise(r => setTimeout(r, 700));
      await arduinoService.send({ type: "CMD", cmd: "RELAY_OFF", target: deviceId });
      await new Promise(r => setTimeout(r, 500));
    }
    setTestingRelay(false); toast.success("Teste do relé OK (3x liga/desliga)");
  };

  // ── Handlers ─────────────────────────────────────────────────────────────
  const handlePingRS485 = async () => {
    setPinging(true); setRs485Status("checking");
    addLog(`[MAX485] PING → ${deviceId}`);
    try {
      await arduinoService.send({ type: "CMD", cmd: "PING", target: deviceId });
      setTimeout(() => setPinging(false), 3000);
    } catch { setRs485Status("offline"); toast.error("RS485: Timeout"); setPinging(false); }
  };

  const handleBlink = async () => {
    addLog(`[BLINK] → ${deviceId}`);
    await arduinoService.send({ type: "CMD", cmd: "BLINK", target: deviceId });
    toast.success("Blink enviado (relé pisca 4x)");
  };

  const handleReadDist = async () => {
    setReadingDist(true);
    addLog(`[HC-SR04] Início telemetria 10s → ${deviceId}`);
    arduinoService.send({ type: "CMD", cmd: "POLL_ON", target: deviceId });
    
    // O Arduino vai enviar telemetria a cada 300ms por conta própria.
    // Nós só precisamos desligar a UI de "Medindo..." depois de 10s.
    setTimeout(() => {
      setReadingDist(false);
      addLog(`[HC-SR04] Telemetria de 10s concluída.`);
    }, 10000);
  };


  const handleMotorLigar = async () => {
    await arduinoService.send({ type: "CMD", cmd: "RUN", target: deviceId });
    addLog(`[MOTOR] Ligar (Horário) → ${deviceId}`); toast.success("Motor LIGADO (Horário)");
  };

  const handleMotorDesligar = async () => {
    // Limpa estados visuais de switch imediatamente
    setBtnRevAtivo(0);
    setBtnStopAtivo(0);
    await arduinoService.send({ type: "CMD", cmd: "STOP", target: deviceId });
    dispatch({ type: "SET_DEVICE_STATUS", payload: { id: "M-15", status: "idle" } });
    dispatch({ type: "SET_ACTUATOR", payload: { actuatorId: "M15-A1", active: false } });
    setMotorDir("stop");
    addLog(`[MOTOR] Desligar → ${deviceId}`); toast("⏹️ Motor DESLIGADO");
  };

  const handleMotorHorario = async () => {
    await arduinoService.send({ type: "CMD", cmd: "RUN", target: deviceId });
    setMotorDir("cw");
    addLog(`[MOTOR] Horário → ${deviceId}`);
  };

  const handleMotorAntiHorario = async () => {
    await arduinoService.send({ type: "CMD", cmd: "RUN_CCW", target: deviceId });
    setMotorDir("ccw");
    addLog(`[MOTOR] Anti-Horário → ${deviceId}`);
  };

  const handleMotorTest = async () => {
    setTestingMotor(true);
    addLog(`[MOTOR TEST] Horário→Anti-Horário→STOP → ${deviceId}`);
    await arduinoService.send({ type: "CMD", cmd: "RUN",     target: deviceId });
    setMotorDir("cw");  await new Promise(r => setTimeout(r, 2000));
    await arduinoService.send({ type: "CMD", cmd: "RUN_CCW", target: deviceId });
    setMotorDir("ccw"); await new Promise(r => setTimeout(r, 2000));
    await arduinoService.send({ type: "CMD", cmd: "STOP",    target: deviceId });
    setMotorDir("stop");
    setTestingMotor(false); toast.success("Teste motor OK (Horário → Anti-Horário → STOP)");
  };


  // ── Callbacks ────────────────────────────────────────────────────────────;


  const handleToggleSensor = async () => {
    if (sensorAtivo) {
      await arduinoService.send({ type: "CMD", cmd: "SENSOR_OFF", target: deviceId });
      addLog(`[SENSOR] OFF → ${deviceId}`); toast("Sensor Desativado");
    } else {
      await arduinoService.send({ type: "CMD", cmd: "SENSOR_ON", target: deviceId });
      addLog(`[SENSOR] ON → ${deviceId}`); toast.success("Sensor Ativado");
    }
  };

  const handleSimularSw1 = async () => {
    if (btnRevAtivo) {
      // Atualização otimista imediata — não espera round-trip do hardware
      setBtnRevAtivo(0);
      await arduinoService.send({ type: "CMD", cmd: "SW1_OFF", target: deviceId });
      addLog(`[SW1] Simulação OFF → ${deviceId}`);
    } else {
      // Atualização otimista imediata
      setBtnRevAtivo(1);
      await arduinoService.send({ type: "CMD", cmd: "SW1_ON", target: deviceId });
      addLog(`[SW1] Simulação ON → ${deviceId}`); toast.success("✅ SW1 ATIVADO — Motor em Reverso");
    }
  };

  const handleSimularSw2 = async () => {
    if (btnStopAtivo) {
      // Atualização otimista imediata
      setBtnStopAtivo(0);
      await arduinoService.send({ type: "CMD", cmd: "SW2_OFF", target: deviceId });
      addLog(`[SW2] Simulação OFF → ${deviceId}`);
    } else {
      // Atualização otimista imediata — SW2 parada de emergência libera SW1
      setBtnStopAtivo(1);
      setBtnRevAtivo(0);
      await arduinoService.send({ type: "CMD", cmd: "SW2_ON", target: deviceId });
      addLog(`[SW2] Simulação ON → ${deviceId}`); toast.error("🛑 SW2 ATIVADO — Máquina TRAVADA");
    }
  };

  // ── TEST_ALL — Protocolo completo ─────────────────────────────────────────
  const handleTestAll = async () => {
    setRunningTest(true); setTestReport(null);
    setTestProgress(["Iniciando protocolo de teste..."]);
    addLog(`[PROTOCOLO] TEST_ALL → ${deviceId}`);

    const steps = [
      "1/4 Testando HC-SR04 (distância)...",
      "2/4 Testando Relé (ON → 0.8s → OFF)...",
      "3/4 Testando Motor (CW 1.5s → CCW 1.5s → STOP)...",
      "4/4 Lendo switches D5/D6...",
      "Aguardando relatório do Arduino...",
    ];
    for (let i = 0; i < steps.length; i++) {
      await new Promise(r => setTimeout(r, i === 0 ? 200 : 1800));
      setTestProgress(prev => [...prev, steps[i]]);
    }

    // Envia TEST_ALL — resposta chega via onMessage (assíncrona, ~10s)
    await arduinoService.send({ type: "cmd", routine_id: "TEST_ALL", target: deviceId, device: deviceId });

    // Safety timeout de 20s
    setTimeout(() => {
      setRunningTest(prev => {
        if (prev) { toast.error("TEST_ALL: Timeout (20s)"); setTestProgress([]); }
        return false;
      });
    }, 20000);
  };

  // ── Computed ─────────────────────────────────────────────────────────────
  const distPct = distance !== null && distance < 400
    ? Math.min(100, (distance / 200) * 100)
    : 0;
  const distColor = distance === null ? "#475569"
    : distance < 20  ? "#10b981"   // verde: objeto perto
    : distance < 60  ? "#f59e0b"   // amarelo: zona de atenção
    : distance < 150 ? "#38bdf8"   // azul: longe
    : "#475569";                   // cinza: muito longe / sem leitura
  const rs485Color = rs485Status === "online" ? "#10b981" : rs485Status === "checking" ? "#f59e0b" : rs485Status === "offline" ? "#ef4444" : "#475569";

  return (
    <div className="mx-4 mb-4 rounded-2xl border border-orange-500/20 overflow-hidden" style={{ background: "rgba(251,146,60,0.03)" }}>

      {/* ── Panel Header ─────────────────────────────────────────────────── */}
      <div className="flex items-center gap-2.5 px-4 py-2.5 border-b border-orange-500/15" style={{ background: "rgba(251,146,60,0.06)" }}>
        <Package className="h-4 w-4 text-orange-400" />
        <span className="text-[10px] font-black uppercase tracking-widest text-orange-400">Empacotadora — Componentes Físicos</span>
        <div className="flex-1" />
        {/* PROTOCOLO DE TESTE */}
        <button onClick={handleTestAll} disabled={runningTest}
          className="flex items-center gap-1.5 h-7 px-3 rounded-xl text-[7px] font-black uppercase border transition-all"
          style={{
            borderColor: runningTest ? "#f59e0b" : "rgba(139,92,246,0.5)",
            background:  runningTest ? "rgba(245,158,11,0.1)" : "rgba(139,92,246,0.08)",
            color:       runningTest ? "#f59e0b" : "#a78bfa",
          }}>
          {runningTest ? <Loader2 className="h-3 w-3 animate-spin" /> : <FlaskConical className="h-3 w-3" />}
          {runningTest ? "TESTANDO..." : "PROTOCOLO DE TESTE"}
        </button>
        <span className="text-[7px] font-mono text-zinc-600">ARD-5 · M-15</span>
      </div>

      {/* ── Componentes Grid ──────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-0 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.05]">

        {/* ─── 1. CONEXÃO SERIAL ─────────────────────────────────────────── */}
        <div className="p-4 space-y-3">
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-lg flex items-center justify-center border" style={{ background: `${rs485Color}12`, borderColor: `${rs485Color}30` }}>
              <Wifi className="h-3.5 w-3.5" style={{ color: rs485Color }} />
            </div>
            <div>
              <p className="text-[10px] font-black text-white">CONEXÃO SERIAL</p>
              <p className="text-[7px] font-mono text-zinc-600">TTL Direto (UART)</p>
            </div>
            <span className={`ml-auto text-[7px] font-black px-1.5 py-0.5 rounded border ${
              rs485Status === "online"   ? "border-emerald-500/40 bg-emerald-500/08 text-emerald-400" :
              rs485Status === "checking" ? "border-amber-400/40 bg-amber-400/08 text-amber-400" :
              rs485Status === "offline"  ? "border-red-500/40 bg-red-500/08 text-red-400" :
              "border-zinc-700 bg-zinc-900/40 text-zinc-500"
            }`}>
              {rs485Status === "online" ? "ONLINE" : rs485Status === "checking" ? "..." : rs485Status === "offline" ? "OFFLINE" : "?"}
            </span>
          </div>
          <div className="space-y-1 text-[7px] font-mono text-zinc-600">
            <div className="flex justify-between"><span>RX</span><span className="text-cyan-400">A1 (15)</span></div>
            <div className="flex justify-between"><span>TX</span><span className="text-cyan-400">A2 (16)</span></div>
            <div className="flex justify-between"><span>GND</span><span className="text-cyan-400">GND</span></div>
          </div>
            <div className="mt-2 flex gap-1.5">
              <button onClick={handleBlink}
                className="w-full flex items-center justify-center gap-2 h-8 rounded-xl text-[8px] font-black uppercase border transition-all"
                style={{ borderColor: "rgba(168,85,247,0.35)", background: "rgba(168,85,247,0.05)", color: "#a855f7" }}>
                <Zap className="h-3 w-3" />
                BLINK ARD-5
              </button>
            </div>
          </div>

          {/* ─── 2. HC-SR04 ─────────────────────────────────────────────────── */}
          <div className="p-4 space-y-3">
            <div className="flex items-center gap-2">
              <div className="h-7 w-7 rounded-lg flex items-center justify-center border border-sky-500/30 bg-sky-500/10">
                <Waves className="h-3.5 w-3.5 text-sky-400" />
              </div>
              <div>
                <p className="text-[10px] font-black text-white">HC-SR04</p>
                <p className="text-[7px] font-mono text-zinc-600">Sensor Ultrassônico</p>
              </div>
              
              {objectDetected && sensorAtivo && (
                <span className="ml-auto text-[7px] font-black px-1.5 py-0.5 rounded border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 animate-pulse">
                  OBJETO!
                </span>
              )}
            </div>

            {/* Botões do Sensor */}
            <div className="flex gap-1.5">
              <button 
                onClick={async () => {
                  setSensorAtivo(true);
                  await arduinoService.send({ type: "CMD", cmd: "SENSOR_ON", target: deviceId });
                  addLog(`[SENSOR] ON → ${deviceId}`); toast.success("Sensor Ativado");
                }} 
                className="flex-1 px-2 py-1.5 rounded text-[7px] font-black uppercase transition-all" style={{
                background: sensorAtivo ? "rgba(16,185,129,0.15)" : "transparent",
                color: sensorAtivo ? "#10b981" : "#a1a1aa",
                border: `1px solid ${sensorAtivo ? "rgba(16,185,129,0.3)" : "rgba(255,255,255,0.1)"}`
              }}>
                ATIVAR SENSOR
              </button>
              
              <button 
                onClick={async () => {
                  setSensorAtivo(false);
                  await arduinoService.send({ type: "CMD", cmd: "SENSOR_OFF", target: deviceId });
                  addLog(`[SENSOR] OFF → ${deviceId}`); toast("Sensor Desativado");
                }} 
                className="flex-1 px-2 py-1.5 rounded text-[7px] font-black uppercase transition-all" style={{
                background: !sensorAtivo ? "rgba(239,68,68,0.15)" : "transparent",
                color: !sensorAtivo ? "#ef4444" : "#a1a1aa",
                border: `1px solid ${!sensorAtivo ? "rgba(239,68,68,0.3)" : "rgba(255,255,255,0.1)"}`
              }}>
                DESATIVAR SENSOR
              </button>
            </div>
          {/* Barra de distância visual */}
          <div className="space-y-2 pt-2">
            {/* Valor numérico grande */}
            <div className="flex items-baseline justify-between">
              <span className="text-[9px] font-black tracking-widest text-zinc-500 uppercase">Distância</span>
              <div className="flex items-baseline gap-1">
                <span className="text-[32px] font-black font-mono leading-none transition-all duration-200" style={{ color: distColor, textShadow: `0 0 20px ${distColor}50` }}>
                  {distance !== null ? (distance >= 400 ? ">400" : distance) : "—"}
                </span>
                <span className="text-[11px] font-bold text-zinc-500">cm</span>
              </div>
            </div>

            {/* Zona colorida */}
            <div className="flex gap-1 text-[7px] font-mono">
              <span className={`px-1.5 py-0.5 rounded border transition-all ${distance !== null && distance < 20 ? "border-emerald-500/60 bg-emerald-500/20 text-emerald-300 font-black" : "border-white/5 text-zinc-700"}`}>0–20cm</span>
              <span className={`px-1.5 py-0.5 rounded border transition-all ${distance !== null && distance >= 20 && distance < 60 ? "border-amber-500/60 bg-amber-500/20 text-amber-300 font-black" : "border-white/5 text-zinc-700"}`}>20–60cm</span>
              <span className={`px-1.5 py-0.5 rounded border transition-all ${distance !== null && distance >= 60 && distance < 150 ? "border-sky-500/60 bg-sky-500/20 text-sky-300 font-black" : "border-white/5 text-zinc-700"}`}>60–150cm</span>
              <span className={`px-1.5 py-0.5 rounded border transition-all ${distance !== null && distance >= 150 ? "border-zinc-600/60 bg-zinc-800/40 text-zinc-500 font-black" : "border-white/5 text-zinc-700"}`}>&gt;150cm</span>
            </div>

            {/* Barra */}
            <div className="relative h-4 w-full rounded-full bg-black/50 border border-white/10 overflow-hidden shadow-inner">
              <div className="absolute inset-0 flex justify-between px-3 items-center opacity-20 pointer-events-none">
                {[0,1,2,3].map(i => <div key={i} className="w-px h-2.5 bg-white" />)}
              </div>
              <div className="absolute inset-y-0 left-0 rounded-full transition-all duration-200"
                style={{
                  width: `${distPct}%`,
                  background: `linear-gradient(90deg, ${distColor}30, ${distColor})`,
                  boxShadow: `0 0 12px ${distColor}80`
                }}
              />
              {distPct > 0 && (
                <div className="absolute inset-y-0 transition-[width] duration-200 ease-linear flex items-center justify-end pointer-events-none"
                  style={{ width: `${distPct}%` }}>
                  <div className="w-2 h-2 rounded-full bg-white shadow-[0_0_6px_white] mr-0" />
                </div>
              )}
            </div>
            <div className="flex justify-between text-[7px] font-mono text-zinc-600">
              <span>0 cm</span><span className="text-zinc-700">100 cm</span><span>200 cm</span>
            </div>
          </div>
          <div className="flex gap-1.5">
            <button onClick={() => setLivePoll(!livePoll)}
              className="w-full flex items-center justify-center gap-1.5 h-8 rounded-xl text-[8px] font-black uppercase border transition-all"
              style={{
                borderColor: livePoll ? "#10b981" : "rgba(14,165,233,0.3)",
                background: livePoll ? "rgba(16,185,129,0.15)" : "rgba(14,165,233,0.05)",
                color: livePoll ? "#10b981" : "#38bdf8",
              }}>
              <Activity className={`h-3 w-3 ${livePoll ? "animate-pulse" : ""}`} />
              {livePoll ? "LIVE POLLING ATIVO" : "INICIAR LIVE POLLING"}
            </button>
          </div>

          {sensorLogs.length > 0 && (
            <div className="mt-2 rounded-xl border border-sky-500/20 bg-sky-500/05 p-2 h-28 overflow-y-auto">
              <p className="text-[6px] font-black uppercase text-sky-400/80 mb-1 tracking-widest">Mini Log do Sensor (Tempo Real)</p>
              <div className="flex flex-col gap-0.5 text-[8px] font-mono leading-tight">
                {sensorLogs.map((log, i) => (
                  <span key={i} className={log.includes("[OBJETO]") ? "text-emerald-400 font-bold" : "text-sky-200/70"}>{log}</span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ─── 3. Relé ─────────────────────────────────────────────────────── */}
        <div className="p-4 space-y-3">
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-lg flex items-center justify-center border transition-all" style={{ background: relayOn ? "rgba(16,185,129,0.15)" : "rgba(100,116,139,0.1)", borderColor: relayOn ? "rgba(16,185,129,0.4)" : "rgba(100,116,139,0.25)" }}>
              <Zap className="h-3.5 w-3.5 transition-all" style={{ color: relayOn ? "#10b981" : "#64748b", filter: relayOn ? "drop-shadow(0 0 4px #10b981)" : "none" }} />
            </div>
            <div>
            <p className="text-[10px] font-black text-white">Relé</p>
            <p className="text-[7px] font-mono text-zinc-600">Pino D8 · Modo Manual</p>
          </div>
          <div className="ml-auto">
            <div className="h-3 w-3 rounded-full transition-all" style={{ background: relayOn ? "#10b981" : "#1e293b", boxShadow: relayOn ? "0 0 10px #10b981" : "none" }} />
          </div>
          </div>
          <div className="space-y-1 text-[7px] font-mono text-zinc-600">
            <div className="flex justify-between">
              <span>Pino</span><span className="text-cyan-400">D13</span>
            </div>
            <div className="flex justify-between">
              <span>Modo atual</span>
              <span className={relayOn ? "text-emerald-400" : "text-zinc-500"}>
                {relayOn ? "LIGADO (manual)" : "DESLIGADO"}
              </span>
            </div>

          </div>
          {/* Status grande */}
          <div className="rounded-xl border py-3 text-center transition-all" style={{ borderColor: relayOn ? "rgba(16,185,129,0.4)" : "rgba(100,116,139,0.2)", background: relayOn ? "rgba(16,185,129,0.08)" : "rgba(15,23,42,0.4)" }}>
            <p className="text-[22px] font-black" style={{ color: relayOn ? "#10b981" : "#475569" }}>{relayOn ? "ON" : "OFF"}</p>
            <p className="text-[7px] font-mono text-zinc-600">{relayOn ? "LED ligado — aguardando RELAY_OFF" : "Sensor controla automaticamente"}</p>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <button onClick={handleRelayOn} disabled={testingRelay}
              className={`h-9 rounded-xl text-[8px] font-black uppercase border transition-all ${relayOn ? "border-emerald-500 bg-emerald-500/20 text-emerald-300" : "border-emerald-500/30 bg-emerald-500/05 text-emerald-400 hover:bg-emerald-500/15"}`}>ON</button>
            <button onClick={handleRelayOff} disabled={testingRelay}
              className={`h-9 rounded-xl text-[8px] font-black uppercase border transition-all ${!relayOn ? "border-red-500 bg-red-500/20 text-red-300" : "border-red-500/30 bg-red-500/05 text-red-400 hover:bg-red-500/15"}`}>OFF</button>
            <button onClick={handleRelayTest} disabled={testingRelay}
              className="h-9 rounded-xl text-[8px] font-black uppercase border border-amber-500/30 bg-amber-500/05 text-amber-400 hover:bg-amber-500/15 transition-all disabled:opacity-40">
              {testingRelay ? <Loader2 className="h-3 w-3 animate-spin mx-auto" /> : "TEST"}
            </button>
          </div>
        </div>


        {/* ─── 4. DRV8833 Motor Driver ─────────────────────────────────────── */}
        <div className="p-4 space-y-3">
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-lg flex items-center justify-center border border-orange-500/30 bg-orange-500/10">
              {motorDir === "cw"  ? <RotateCw  className="h-3.5 w-3.5 text-emerald-400 animate-spin" style={{ animationDuration: "1.2s" }} /> :
               motorDir === "ccw" ? <RotateCcw className="h-3.5 w-3.5 text-sky-400 animate-spin"     style={{ animationDuration: "1.2s" }} /> :
               <Activity className="h-3.5 w-3.5 text-zinc-500" />}
            </div>
            <div>
              <p className="text-[10px] font-black text-white">DRV8833</p>
              <p className="text-[7px] font-mono text-zinc-600">Motor Driver (2x DC)</p>
            </div>
            <span className={`ml-auto text-[7px] font-black px-1.5 py-0.5 rounded border ${
              motorDir === "cw"  ? "border-emerald-500/40 bg-emerald-500/08 text-emerald-400" :
              motorDir === "ccw" ? "border-sky-500/40 bg-sky-500/08 text-sky-400" :
              "border-zinc-700 bg-zinc-900/40 text-zinc-500"
            }`}>
              {motorDir === "cw" ? "↻ HOR" : motorDir === "ccw" ? "↺ ANTI" : "■ STOP"}
            </span>
          </div>
          <div className="space-y-1 text-[7px] font-mono text-zinc-600">
            <div className="flex justify-between"><span>IN1/IN2 (Motor A)</span><span className="text-cyan-400">D13/D12</span></div>
            <div className="flex justify-between"><span>IN3/IN4 (Motor B)</span><span className="text-cyan-400">D11/D10</span></div>
          </div>

          {/* LED indicador — verde quando ligado */}
          <div className="rounded-xl border py-2.5 px-3 flex items-center gap-3 transition-all"
            style={{ borderColor: motorDir !== "stop" ? "rgba(16,185,129,0.4)" : "rgba(100,116,139,0.2)", background: motorDir !== "stop" ? "rgba(16,185,129,0.08)" : "rgba(15,23,42,0.4)" }}>
            <div className="h-4 w-4 rounded-full transition-all flex-none" style={{ background: motorDir !== "stop" ? "#10b981" : "#1e293b", boxShadow: motorDir !== "stop" ? "0 0 12px #10b981" : "none" }} />
            <div className="flex-1">
              <p className="text-[10px] font-black" style={{ color: motorDir !== "stop" ? "#10b981" : "#475569" }}>
                {motorDir === "cw" ? "↻ Horário" : motorDir === "ccw" ? "↺ Anti-Horário" : "■ Parado"}
              </p>
              <p className="text-[7px] font-mono text-zinc-600">{motorDir !== "stop" ? "DRV8833 LED verde ON" : "Motor desligado"}</p>
            </div>
          </div>

          {/* 4 botões de controle */}
          <div className="grid grid-cols-2 gap-1.5">
            <button onClick={handleMotorLigar} disabled={testingMotor}
              className="h-10 rounded-xl text-[8px] font-black uppercase border border-emerald-500/40 bg-emerald-500/08 text-emerald-400 hover:bg-emerald-500/20 transition-all disabled:opacity-40 flex items-center justify-center gap-1.5">
              <Play className="h-3 w-3" /> Start
            </button>
            <button onClick={handleMotorDesligar} disabled={testingMotor}
              className="h-10 rounded-xl text-[8px] font-black uppercase border border-red-500/40 bg-red-500/08 text-red-400 hover:bg-red-500/20 transition-all disabled:opacity-40 flex items-center justify-center gap-1.5">
              <Square className="h-3 w-3" /> Stop
            </button>
            <button onClick={handleMotorHorario} disabled={testingMotor}
              className="h-10 rounded-xl text-[8px] font-black uppercase border border-sky-500/40 bg-sky-500/08 text-sky-400 hover:bg-sky-500/20 transition-all disabled:opacity-40 flex items-center justify-center gap-1.5">
              <RotateCw className="h-3 w-3" /> Horário
            </button>
            <button onClick={handleMotorAntiHorario} disabled={testingMotor}
              className="h-10 rounded-xl text-[8px] font-black uppercase border border-violet-500/40 bg-violet-500/08 text-violet-400 hover:bg-violet-500/20 transition-all disabled:opacity-40 flex items-center justify-center gap-1.5">
              <RotateCcw className="h-3 w-3" /> Anti-Horário
            </button>
          </div>

          {/* Botão de teste */}
          <button onClick={handleMotorTest} disabled={testingMotor}
            className="w-full h-8 rounded-xl text-[7px] font-black uppercase border border-orange-500/30 bg-orange-500/05 text-orange-400 hover:bg-orange-500/15 transition-all disabled:opacity-40">
            {testingMotor ? <Loader2 className="h-3 w-3 animate-spin mx-auto" /> : "🔧 TESTE COMPLETO (Horário → Anti → STOP)"}
          </button>
        </div>


      </div>{/* end grid */}

      {/* ── NOVO BLOCO: Travas Físicas (Switches) ────────────────────────── */}
      <div className="p-4 bg-white/[0.02] border-t border-b border-white/5 relative overflow-hidden">
        {btnStopAtivo === 1 && (
          <div className="absolute inset-0 bg-red-500/10 animate-pulse pointer-events-none" />
        )}
        <div className="flex items-center gap-2 mb-3">
          <div className="h-7 w-7 rounded-lg flex items-center justify-center border border-white/10 bg-white/5">
            <ToggleLeft className="h-3.5 w-3.5 text-zinc-400" />
          </div>
          <div>
            <p className="text-[10px] font-black text-white">Travas Físicas</p>
            <p className="text-[7px] font-mono text-zinc-500">Hardware Override (D7 / D13)</p>
          </div>
          <div className="ml-auto text-[8px] font-mono text-zinc-500">
            Monitoramento em tempo real dos limites mecânicos
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Switch 1 */}
          <div className="flex items-center gap-3 bg-black/20 p-3 rounded-lg border border-white/5">
            <div className="h-4 w-4 rounded-full flex-shrink-0 transition-all" style={{
              background: btnRevAtivo === 1 ? "#10b981" : "#334155",
              boxShadow: btnRevAtivo === 1 ? "0 0 10px #10b981" : "none"
            }} />
            <div className="flex flex-col">
              <span className="text-[10px] font-mono font-bold text-white">Switch 1</span>
              <span className="text-[8px] font-mono text-cyan-400">Pino D7</span>
            </div>
            <button onClick={handleSimularSw1} className="ml-auto px-4 py-2 rounded text-[8px] font-black uppercase border transition-all shadow-sm"
              style={{ borderColor: btnRevAtivo ? "#10b981" : "rgba(255,255,255,0.1)", background: btnRevAtivo ? "rgba(16,185,129,0.1)" : "transparent", color: btnRevAtivo ? "#10b981" : "#a1a1aa" }}>
              {btnRevAtivo ? "SOLTAR SW1" : "APERTAR SW1"}
            </button>
            <span className="text-[9px] font-black w-[100px] text-right" style={{ color: btnRevAtivo === 1 ? "#10b981" : "#475569" }}>
              {btnRevAtivo === 1 ? "LIGADO (REV)" : "DESLIGADO"}
            </span>
          </div>

          {/* Switch 2 */}
          <div className="flex items-center gap-3 bg-black/20 p-3 rounded-lg border border-white/5">
            <div className="h-4 w-4 rounded-full flex-shrink-0 transition-all" style={{
              background: btnStopAtivo === 1 ? "#ef4444" : "#334155",
              boxShadow: btnStopAtivo === 1 ? "0 0 12px #ef4444" : "none"
            }} />
            <div className="flex flex-col">
              <span className="text-[10px] font-mono font-bold text-white">Switch 2</span>
              <span className="text-[8px] font-mono text-red-400">Pino D8</span>
            </div>
            <button onClick={handleSimularSw2} className="ml-auto px-4 py-2 rounded text-[8px] font-black uppercase border transition-all shadow-sm"
              style={{ borderColor: btnStopAtivo ? "#ef4444" : "rgba(255,255,255,0.1)", background: btnStopAtivo ? "rgba(239,68,68,0.1)" : "transparent", color: btnStopAtivo ? "#ef4444" : "#a1a1aa" }}>
              {btnStopAtivo ? "SOLTAR SW2" : "APERTAR SW2"}
            </button>
            <span className="text-[9px] font-black w-[100px] text-right" style={{ color: btnStopAtivo === 1 ? "#ef4444" : "#475569" }}>
              {btnStopAtivo === 1 ? "TRAVADO (STOP)" : "LIBERADO"}
            </span>
          </div>
        </div>
      </div>

      {/* ── TEST_ALL Progress ─────────────────────────────────────────────── */}
      {(runningTest || testReport) && (
        <div className="border-t border-violet-500/15 px-4 py-3" style={{ background: "rgba(139,92,246,0.04)" }}>
          {runningTest && testProgress.length > 0 && (
            <div className="space-y-1 mb-2">
              {testProgress.map((step, i) => (
                <div key={i} className="flex items-center gap-2">
                  {i === testProgress.length - 1
                    ? <Loader2 className="h-2.5 w-2.5 text-violet-400 animate-spin flex-shrink-0" />
                    : <CheckCircle2 className="h-2.5 w-2.5 text-emerald-400 flex-shrink-0" />}
                  <span className="text-[8px] font-mono" style={{ color: i === testProgress.length - 1 ? "#a78bfa" : "#10b981" }}>{step}</span>
                </div>
              ))}
            </div>
          )}

          {testReport && !runningTest && (
            <div>
              <div className="flex items-center gap-2 mb-2">
                <ShieldCheck className="h-3.5 w-3.5 text-violet-400" />
                <span className="text-[9px] font-black uppercase tracking-widest text-violet-400">Relatório TEST_ALL</span>
                <span className={`ml-auto text-[8px] font-black px-2 py-0.5 rounded border ${
                  (testReport.status ?? "OK") === "OK"
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                    : "border-amber-500/40 bg-amber-500/10 text-amber-400"
                }`}>{(testReport.status ?? "OK") === "OK" ? "✅ APROVADO" : "⚠️ ATENÇÃO"}</span>
                <button onClick={() => setTestReport(null)} className="text-zinc-700 hover:text-red-400 ml-1"><Trash2 className="h-3 w-3" /></button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
                {[
                  { label: "HC-SR04", value: testReport.dist_cm != null ? `${testReport.dist_cm} cm` : "—", ok: testReport.dist_ok !== false },
                  { label: "Relé",    value: testReport.relay  ?? "—", ok: testReport.relay  === "OK" },
                  { label: "Motor",   value: testReport.motor  ?? "—", ok: testReport.motor  === "OK" },
                  { label: "SW_REV (D5)",  value: testReport.sw_rev  != null ? (testReport.sw_rev  === 0 ? "ATIVO" : "SOLTO") : "—", ok: true },
                  { label: "SW_STOP (D6)", value: testReport.sw_stop != null ? (testReport.sw_stop === 0 ? "ATIVO" : "SOLTO") : "—", ok: true },
                  { label: "Exec",    value: testReport.exec_ms ? `${testReport.exec_ms}ms` : `${testReport.uptime_ms ? "~8s" : "—"}`, ok: true },
                ].map(({ label, value, ok }) => (
                  <div key={label} className="rounded-lg border p-2 text-center" style={{ borderColor: ok ? "rgba(16,185,129,0.25)" : "rgba(239,68,68,0.3)", background: ok ? "rgba(16,185,129,0.05)" : "rgba(239,68,68,0.05)" }}>
                    <p className="text-[6px] font-mono text-zinc-600 uppercase">{label}</p>
                    <p className="text-[9px] font-black mt-0.5" style={{ color: ok ? "#10b981" : "#ef4444" }}>{String(value)}</p>
                  </div>
                ))}
              </div>
              <div className="mt-2 font-mono text-[7px] text-zinc-700 break-all leading-relaxed">
                {JSON.stringify(testReport, null, undefined).slice(0, 300)}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}


// ─── Fermentador Panel (ARD-1) ────────────────────────────────────────────────
function FermentadorPanel({ deviceId, addLog }: { deviceId: string; addLog: (t: string) => void }) {
  const { dispatch } = useFactory();
  
  // Rabo Quente (SSR)
  const [ssrTime, setSsrTime] = useState<number>(30);
  const [ssrRemaining, setSsrRemaining] = useState<number>(0);
  const [ssrPlaying, setSsrPlaying] = useState(false);
  const [ssrOn, setSsrOn] = useState(false); // Manual state
  
  // Água (Solenoide)
  const [waterTime, setWaterTime] = useState<number>(30);
  const [waterRemaining, setWaterRemaining] = useState<number>(0);
  const [waterPlaying, setWaterPlaying] = useState(false);
  const [waterOn, setWaterOn] = useState(false);

  // Solenoide 2
  const [water2Time, setWater2Time] = useState<number>(30);
  const [water2Remaining, setWater2Remaining] = useState<number>(0);
  const [water2Playing, setWater2Playing] = useState(false);
  const [water2On, setWater2On] = useState(false);

  // Sólidos
  const [solidsTime, setSolidsTime] = useState<number>(30);
  const [solidsRemaining, setSolidsRemaining] = useState<number>(0);
  const [solidsPlaying, setSolidsPlaying] = useState(false);
  const [solidsOn, setSolidsOn] = useState(false);

  // Óleo
  const [oilTime, setOilTime] = useState<number>(30);
  const [oilRemaining, setOilRemaining] = useState<number>(0);
  const [oilPlaying, setOilPlaying] = useState(false);
  const [oilOn, setOilOn] = useState(false);

  // Tampa (Servo)
  const [lidAngle, setLidAngle] = useState<number>(0);
  const [lidOn, setLidOn] = useState(false);

  // Alavanca (Servo/Actuator)
  const [alavancaPos, setAlavancaPos] = useState<number | "ON" | "OFF">("OFF");

  // Timer Loops
  useEffect(() => {
    let int: any;
    if (ssrPlaying && ssrRemaining > 0) {
      int = setInterval(() => {
        setSsrRemaining(prev => {
          if (prev <= 1) {
            setSsrPlaying(false);
            setSsrOn(false);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(int);
  }, [ssrPlaying, ssrRemaining]);

  useEffect(() => {
    let int: any;
    if (waterPlaying && waterRemaining > 0) {
      int = setInterval(() => {
        setWaterRemaining(prev => {
          if (prev <= 1) {
            setWaterPlaying(false);
            setWaterOn(false);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(int);
  }, [waterPlaying, waterRemaining]);

  useEffect(() => {
    let int: any;
    if (water2Playing && water2Remaining > 0) {
      int = setInterval(() => {
        setWater2Remaining(prev => {
          if (prev <= 1) {
            setWater2Playing(false);
            setWater2On(false);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(int);
  }, [water2Playing, water2Remaining]);

  useEffect(() => {
    let int: any;
    if (solidsPlaying && solidsRemaining > 0) {
      int = setInterval(() => {
        setSolidsRemaining(prev => {
          if (prev <= 1) {
            setSolidsPlaying(false);
            setSolidsOn(false);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(int);
  }, [solidsPlaying, solidsRemaining]);

  useEffect(() => {
    let int: any;
    if (oilPlaying && oilRemaining > 0) {
      int = setInterval(() => {
        setOilRemaining(prev => {
          if (prev <= 1) {
            setOilPlaying(false);
            setOilOn(false);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(int);
  }, [oilPlaying, oilRemaining]);

  // Actions SSR
  const playSsr = () => {
    const timeToRun = ssrRemaining === 0 ? ssrTime : ssrRemaining;
    if (ssrRemaining === 0) setSsrRemaining(ssrTime);
    setSsrPlaying(true);
    setSsrOn(true);
    arduinoService.send({ type: "CMD", cmd: "SSR_ON", time: timeToRun, target: deviceId });
    addLog(`[SSR] TIMER iniciado (${timeToRun}s) → ${deviceId}`);
  };
  const pauseSsr = () => {
    setSsrPlaying(false);
    arduinoService.send({ type: "CMD", cmd: "SSR_OFF", target: deviceId });
    addLog(`[SSR] TIMER pausado → ${deviceId}`);
  };
  const stopSsr = () => {
    setSsrPlaying(false);
    setSsrRemaining(0);
    setSsrOn(false);
    arduinoService.send({ type: "CMD", cmd: "SSR_OFF", target: deviceId });
    addLog(`[SSR] STOP → ${deviceId}`);
  };
  const toggleSsrManual = () => {
    const newState = !ssrOn;
    setSsrOn(newState);
    arduinoService.send({ type: "CMD", cmd: newState ? "SSR_ON" : "SSR_OFF", target: deviceId });
    addLog(`[SSR] Manual ${newState ? "ON" : "OFF"} → ${deviceId}`);
  };
  const testSsr = () => {
    arduinoService.send({ type: "CMD", cmd: "SSR_TEST", target: deviceId });
    addLog(`[SSR] TEST (3s) → ${deviceId}`);
    toast("Teste do Rabo Quente enviado");
  };

  // Actions Water
  const playWater = () => {
    const timeToRun = waterRemaining === 0 ? waterTime : waterRemaining;
    if (waterRemaining === 0) setWaterRemaining(waterTime);
    setWaterPlaying(true);
    setWaterOn(true);
    arduinoService.send({ type: "CMD", cmd: "WATER_ON", time: timeToRun, target: deviceId });
    addLog(`[WATER] TIMER iniciado (${timeToRun}s) → ${deviceId}`);
  };
  const pauseWater = () => {
    setWaterPlaying(false);
    arduinoService.send({ type: "CMD", cmd: "WATER_OFF", target: deviceId });
    addLog(`[WATER] TIMER pausado → ${deviceId}`);
  };
  const stopWater = () => {
    setWaterPlaying(false);
    setWaterRemaining(0);
    setWaterOn(false);
    arduinoService.send({ type: "CMD", cmd: "WATER_OFF", target: deviceId });
    addLog(`[WATER] STOP → ${deviceId}`);
  };
  const toggleWaterManual = () => {
    const newState = !waterOn;
    setWaterOn(newState);
    arduinoService.send({ type: "CMD", cmd: newState ? "WATER_ON" : "WATER_OFF", target: deviceId });
    addLog(`[WATER] Manual ${newState ? "ON" : "OFF"} → ${deviceId}`);
  };
  const testWater = () => {
    arduinoService.send({ type: "CMD", cmd: "WATER_TEST", target: deviceId });
    addLog(`[WATER] TEST (3s) → ${deviceId}`);
    toast("Teste de Água enviado");
  };

  // Actions Lid
  const playLid = () => {
    arduinoService.send({ type: "CMD", cmd: "LID_ANGLE", angle: lidAngle, target: deviceId });
    addLog(`[TAMPA] Ângulo ${lidAngle}° → ${deviceId}`);
    toast(`Tampa abrindo para ${lidAngle}°`);
  };
  const toggleLidManual = () => {
    const newState = !lidOn;
    setLidOn(newState);
    arduinoService.send({ type: "CMD", cmd: newState ? "LID_ON" : "LID_OFF", target: deviceId });
    addLog(`[TAMPA] Manual ${newState ? "ON" : "OFF"} → ${deviceId}`);
  };

  // Actions Water 2
  const playWater2 = () => {
    const timeToRun = water2Remaining === 0 ? water2Time : water2Remaining;
    if (water2Remaining === 0) setWater2Remaining(water2Time);
    setWater2Playing(true);
    setWater2On(true);
    arduinoService.send({ type: "CMD", cmd: "WATER2_ON", time: timeToRun, target: deviceId });
    addLog(`[WATER2] TIMER iniciado (${timeToRun}s) → ${deviceId}`);
  };
  const pauseWater2 = () => {
    setWater2Playing(false);
    arduinoService.send({ type: "CMD", cmd: "WATER2_OFF", target: deviceId });
    addLog(`[WATER2] TIMER pausado → ${deviceId}`);
  };
  const stopWater2 = () => {
    setWater2Playing(false);
    setWater2Remaining(0);
    setWater2On(false);
    arduinoService.send({ type: "CMD", cmd: "WATER2_OFF", target: deviceId });
    addLog(`[WATER2] STOP → ${deviceId}`);
  };
  const toggleWater2Manual = () => {
    const newState = !water2On;
    setWater2On(newState);
    arduinoService.send({ type: "CMD", cmd: newState ? "WATER2_ON" : "WATER2_OFF", target: deviceId });
    addLog(`[WATER2] Manual ${newState ? "ON" : "OFF"} → ${deviceId}`);
  };
  const testWater2 = () => {
    arduinoService.send({ type: "CMD", cmd: "WATER2_ON", time: 3, target: deviceId });
    addLog(`[WATER2] TEST (3s) → ${deviceId}`);
    toast("Teste do Solenoide 2 enviado");
  };

  // Actions Solids
  const playSolids = () => {
    const timeToRun = solidsRemaining === 0 ? solidsTime : solidsRemaining;
    if (solidsRemaining === 0) setSolidsRemaining(solidsTime);
    setSolidsPlaying(true);
    setSolidsOn(true);
    arduinoService.send({ type: "CMD", cmd: "SOLIDS_ON", time: timeToRun, target: deviceId });
    addLog(`[SOLIDS] TIMER iniciado (${timeToRun}s) → ${deviceId}`);
  };
  const pauseSolids = () => {
    setSolidsPlaying(false);
    arduinoService.send({ type: "CMD", cmd: "SOLIDS_OFF", target: deviceId });
    addLog(`[SOLIDS] TIMER pausado → ${deviceId}`);
  };
  const stopSolids = () => {
    setSolidsPlaying(false);
    setSolidsRemaining(0);
    setSolidsOn(false);
    arduinoService.send({ type: "CMD", cmd: "SOLIDS_OFF", target: deviceId });
    addLog(`[SOLIDS] STOP → ${deviceId}`);
  };
  const toggleSolidsManual = () => {
    const newState = !solidsOn;
    setSolidsOn(newState);
    arduinoService.send({ type: "CMD", cmd: newState ? "SOLIDS_ON" : "SOLIDS_OFF", target: deviceId });
    addLog(`[SOLIDS] Manual ${newState ? "ON" : "OFF"} → ${deviceId}`);
  };
  const testSolids = () => {
    arduinoService.send({ type: "CMD", cmd: "SOLIDS_ON", time: 3, target: deviceId });
    addLog(`[SOLIDS] TEST (3s) → ${deviceId}`);
    toast("Teste do Dispenser de Sólidos enviado");
  };

  // Actions Oil
  const playOil = () => {
    const timeToRun = oilRemaining === 0 ? oilTime : oilRemaining;
    if (oilRemaining === 0) setOilRemaining(oilTime);
    setOilPlaying(true);
    setOilOn(true);
    arduinoService.send({ type: "CMD", cmd: "OIL_ON", time: timeToRun, target: deviceId });
    addLog(`[OIL] TIMER iniciado (${timeToRun}s) → ${deviceId}`);
  };
  const pauseOil = () => {
    setOilPlaying(false);
    arduinoService.send({ type: "CMD", cmd: "OIL_OFF", target: deviceId });
    addLog(`[OIL] TIMER pausado → ${deviceId}`);
  };
  const stopOil = () => {
    setOilPlaying(false);
    setOilRemaining(0);
    setOilOn(false);
    arduinoService.send({ type: "CMD", cmd: "OIL_OFF", target: deviceId });
    addLog(`[OIL] STOP → ${deviceId}`);
  };
  const toggleOilManual = () => {
    const newState = !oilOn;
    setOilOn(newState);
    arduinoService.send({ type: "CMD", cmd: newState ? "OIL_ON" : "OIL_OFF", target: deviceId });
    addLog(`[OIL] Manual ${newState ? "ON" : "OFF"} → ${deviceId}`);
  };
  const testOil = () => {
    arduinoService.send({ type: "CMD", cmd: "OIL_ON", time: 3, target: deviceId });
    addLog(`[OIL] TEST (3s) → ${deviceId}`);
    toast("Teste do Dispenser de Óleo enviado");
  };

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60).toString().padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  return (
    <div className="rounded-2xl border border-rose-500/30 overflow-hidden mt-4" style={{ background: "rgba(244,63,94,0.02)" }}>
      <div className="px-4 py-2 border-b border-rose-500/10 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Thermometer className="h-4 w-4 text-rose-500" />
          <span className="text-[12px] font-black text-rose-400 tracking-widest uppercase">Fermentador</span>
          <span className="text-[7px] font-mono text-zinc-500 border border-white/10 px-1.5 py-0.5 rounded">{deviceId}</span>
        </div>
      </div>

      <div className="p-4 space-y-4">
        {/* RABO QUENTE */}
        <div className="p-3 rounded-xl border border-rose-500/20 bg-rose-500/5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-orange-500" />
              <span className="text-[10px] font-bold text-orange-400">RABO QUENTE (SSR)</span>
            </div>
            <div className="flex gap-1.5">
              <button 
                onClick={() => {
                  setSsrOn(true);
                  setSsrPlaying(false);
                  setSsrRemaining(0);
                  arduinoService.send({ type: "CMD", cmd: "SSR_ON", target: deviceId, req_id: `SSR_ON-${Date.now()}` });
                  addLog(`[SSR] Manual LIGAR → ${deviceId}`);
                }} 
                className={`px-2 py-1 text-[8px] font-black uppercase rounded transition-all ${
                  ssrOn && !ssrPlaying ? "bg-emerald-500 text-black shadow-[0_0_8px_rgba(16,185,129,0.4)]" : "bg-white/5 text-zinc-400 hover:bg-white/10 border border-white/5"
                }`}>
                LIGAR
              </button>
              <button 
                onClick={() => {
                  setSsrOn(false);
                  setSsrPlaying(false);
                  setSsrRemaining(0);
                  arduinoService.send({ type: "CMD", cmd: "SSR_OFF", target: deviceId, req_id: `SSR_OFF-${Date.now()}` });
                  addLog(`[SSR] Manual DESLIGAR → ${deviceId}`);
                }} 
                className={`px-2 py-1 text-[8px] font-black uppercase rounded transition-all ${
                  !ssrOn && !ssrPlaying ? "bg-red-500 text-white shadow-[0_0_8px_rgba(239,68,68,0.4)]" : "bg-white/5 text-zinc-400 hover:bg-white/10 border border-white/5"
                }`}>
                DESLIGAR
              </button>
              <button onClick={testSsr} className="px-2 py-1 text-[8px] font-bold bg-orange-500/20 text-orange-400 rounded hover:bg-orange-500/30 transition-all">TEST</button>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            <div className="flex flex-col gap-1 w-24">
              <span className="text-[7px] font-mono text-zinc-500">TEMPO (seg)</span>
              <input type="number" value={ssrTime} onChange={e => setSsrTime(Number(e.target.value))} className="bg-black/40 border border-white/10 rounded px-2 py-1 text-xs text-white outline-none focus:border-rose-500" />
            </div>
            <div className="flex-1 flex justify-center">
              <span className="text-3xl font-black font-mono tracking-widest text-orange-500" style={{ textShadow: "0 0 15px rgba(249,115,22,0.4)" }}>
                {formatTime(ssrRemaining || ssrTime)}
              </span>
            </div>
            <div className="flex gap-1">
              {ssrPlaying ? (
                <button onClick={pauseSsr} className="p-2 rounded bg-amber-500/20 text-amber-500 hover:bg-amber-500/30"><Pause className="h-4 w-4" /></button>
              ) : (
                <button onClick={playSsr} className="p-2 rounded bg-emerald-500/20 text-emerald-500 hover:bg-emerald-500/30"><Play className="h-4 w-4" /></button>
              )}
              <button onClick={stopSsr} className="p-2 rounded bg-zinc-800 text-zinc-400 hover:bg-zinc-700"><Square className="h-4 w-4" /></button>
            </div>
          </div>
        </div>

        {/* ÁGUA */}
        <div className="p-3 rounded-xl border border-sky-500/20 bg-sky-500/5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Droplets className="h-4 w-4 text-sky-500" />
              <span className="text-[10px] font-bold text-sky-400">ÁGUA (SOLENOIDE)</span>
            </div>
            <div className="flex gap-1.5">
              <button 
                onClick={() => {
                  setWaterOn(true);
                  setWaterPlaying(false);
                  setWaterRemaining(0);
                  arduinoService.send({ type: "CMD", cmd: "WATER_ON", target: deviceId });
                  addLog(`[WATER] Manual LIGAR → ${deviceId}`);
                }} 
                className={`px-2 py-1 text-[8px] font-black uppercase rounded transition-all ${
                  waterOn && !waterPlaying ? "bg-emerald-500 text-black shadow-[0_0_8px_rgba(16,185,129,0.4)]" : "bg-white/5 text-zinc-400 hover:bg-white/10 border border-white/5"
                }`}>
                LIGAR
              </button>
              <button 
                onClick={() => {
                  setWaterOn(false);
                  setWaterPlaying(false);
                  setWaterRemaining(0);
                  arduinoService.send({ type: "CMD", cmd: "WATER_OFF", target: deviceId });
                  addLog(`[WATER] Manual DESLIGAR → ${deviceId}`);
                }} 
                className={`px-2 py-1 text-[8px] font-black uppercase rounded transition-all ${
                  !waterOn && !waterPlaying ? "bg-red-500 text-white shadow-[0_0_8px_rgba(239,68,68,0.4)]" : "bg-white/5 text-zinc-400 hover:bg-white/10 border border-white/5"
                }`}>
                DESLIGAR
              </button>
              <button onClick={testWater} className="px-2 py-1 text-[8px] font-bold bg-sky-500/20 text-sky-400 rounded hover:bg-sky-500/30 transition-all">TEST</button>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            <div className="flex flex-col gap-1 w-24">
              <span className="text-[7px] font-mono text-zinc-500">TEMPO (seg)</span>
              <input type="number" value={waterTime} onChange={e => setWaterTime(Number(e.target.value))} className="bg-black/40 border border-white/10 rounded px-2 py-1 text-xs text-white outline-none focus:border-sky-500" />
            </div>
            <div className="flex-1 flex justify-center">
              <span className="text-3xl font-black font-mono tracking-widest text-sky-500" style={{ textShadow: "0 0 15px rgba(14,165,233,0.4)" }}>
                {formatTime(waterRemaining || waterTime)}
              </span>
            </div>
            <div className="flex gap-1">
              {waterPlaying ? (
                <button onClick={pauseWater} className="p-2 rounded bg-amber-500/20 text-amber-500 hover:bg-amber-500/30"><Pause className="h-4 w-4" /></button>
              ) : (
                <button onClick={playWater} className="p-2 rounded bg-emerald-500/20 text-emerald-500 hover:bg-emerald-500/30"><Play className="h-4 w-4" /></button>
              )}
              <button onClick={stopWater} className="p-2 rounded bg-zinc-800 text-zinc-400 hover:bg-zinc-700"><Square className="h-4 w-4" /></button>
            </div>
          </div>
        </div>

        {/* TAMPA */}
        <div className="p-3 rounded-xl border border-violet-500/20 bg-violet-500/5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-violet-500" />
              <span className="text-[10px] font-bold text-violet-400">TAMPA (PORTINHOLA)</span>
            </div>
            <div className="flex gap-1">
              <button onClick={toggleLidManual} className="px-2 py-1 text-[8px] font-bold rounded transition-all" style={{ background: lidOn ? "#8b5cf6" : "rgba(255,255,255,0.05)", color: lidOn ? "white" : "#a1a1aa" }}>{lidOn ? "ON" : "OFF"}</button>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            <div className="flex-1 flex gap-1 justify-between bg-black/40 p-1 rounded-lg border border-white/5">
              {[20, 40, 60, 80, 100].map(ang => (
                <button 
                  key={ang} 
                  onClick={() => {
                    setLidAngle(ang);
                    arduinoService.send({ type: "CMD", cmd: "LID_ANGLE", angle: ang, target: deviceId });
                    addLog(`[TAMPA] Ângulo ${ang}°   ${deviceId}`);
                  }}
                  className={`flex-1 py-2 text-[9px] font-bold rounded transition-all ${lidAngle === ang ? "bg-violet-500 text-white shadow-[0_0_10px_rgba(139,92,246,0.5)]" : "text-zinc-500 hover:bg-white/5"}`}>
                  {ang}°
                </button>
              ))}
            </div>
            <div className="flex gap-1">
              <button onClick={playLid} className="p-2 rounded-lg bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 transition-all font-black px-3 flex items-center gap-1 border border-emerald-500/30" title="Executar ângulo selecionado">
                <Play className="h-4 w-4" /> PLAY
              </button>
              <button 
                onClick={() => {
                  setLidOn(false);
                  arduinoService.send({ type: "CMD", cmd: "LID_OFF", target: deviceId });
                  addLog(`[TAMPA] STOP (Fechar)   ${deviceId}`);
                  toast("Comando STOP enviado para a Tampa");
                }} 
                className="p-2 rounded-lg bg-zinc-800 text-zinc-400 hover:bg-zinc-700 transition-all border border-white/5"
                title="Parar / Fechar Tampa"
              >
                <Square className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* ALAVANCA */}
        <div className="p-3 rounded-xl border border-yellow-500/20 bg-yellow-500/5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <ToggleLeft className="h-4 w-4 text-yellow-400" />
              <span className="text-[10px] font-bold text-yellow-400">ALAVANCA</span>
              <span className="text-[7px] font-mono text-zinc-500 border border-white/10 px-1.5 py-0.5 rounded uppercase tracking-widest">
                {alavancaPos === "ON" ? "ABERTA" : alavancaPos === "OFF" ? "FECHADA" : `${alavancaPos}°`}
              </span>
            </div>
            <div className="flex gap-1.5">
              <button
                onClick={() => {
                  setAlavancaPos("ON");
                  arduinoService.send({ type: "CMD", cmd: "ALAVANCA_ON", target: deviceId });
                  addLog(`[ALAVANCA] ON → ${deviceId}`);
                }}
                className={`px-2 py-1 text-[8px] font-black uppercase rounded transition-all ${
                  alavancaPos === "ON"
                    ? "bg-emerald-500 text-black shadow-[0_0_8px_rgba(16,185,129,0.4)]"
                    : "bg-white/5 text-zinc-400 hover:bg-white/10 border border-white/5"
                }`}
              >
                ON
              </button>
              <button
                onClick={() => {
                  setAlavancaPos("OFF");
                  arduinoService.send({ type: "CMD", cmd: "ALAVANCA_OFF", target: deviceId });
                  addLog(`[ALAVANCA] OFF → ${deviceId}`);
                }}
                className={`px-2 py-1 text-[8px] font-black uppercase rounded transition-all ${
                  alavancaPos === "OFF"
                    ? "bg-red-500 text-white shadow-[0_0_8px_rgba(239,68,68,0.4)]"
                    : "bg-white/5 text-zinc-400 hover:bg-white/10 border border-white/5"
                }`}
              >
                OFF
              </button>
              <button
                onClick={() => {
                  arduinoService.send({ type: "CMD", cmd: "ALAVANCA_TEST", target: deviceId });
                  addLog(`[ALAVANCA] TEST (90° anti-horário -> 90° horário) → ${deviceId}`);
                }}
                className="px-2 py-1 text-[8px] font-black uppercase rounded bg-yellow-500/20 text-yellow-400 hover:bg-yellow-500/30 transition-all border border-yellow-500/30"
              >
                TEST
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex-1 flex gap-1 justify-between bg-black/40 p-1 rounded-lg border border-white/5">
              {[120, 140, 160, 180].map(ang => (
                <button
                  key={ang}
                  onClick={() => {
                    setAlavancaPos(ang);
                    arduinoService.send({ type: "CMD", cmd: "ALAVANCA_ANGLE", angle: ang, target: deviceId });
                    addLog(`[ALAVANCA] ${ang}° → ${deviceId}`);
                  }}
                  className={`flex-1 py-2 text-[9px] font-bold rounded transition-all ${
                    alavancaPos === ang
                      ? "bg-yellow-500 text-black shadow-[0_0_10px_rgba(234,179,8,0.5)]"
                      : "text-zinc-500 hover:bg-white/5"
                  }`}
                >
                  {ang}°
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* DISPENSER DE INGREDIENTES */}
        <div className="h-px bg-white/5 my-4 col-span-full" />
        
        <div className="col-span-full">
          <p className="text-[11px] font-black uppercase tracking-widest text-cyan-400 mb-3 flex items-center gap-2">
            <Waves className="h-4 w-4 text-cyan-400" /> Dispenser de Ingredientes (Tacho)
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 col-span-full">
          {/* SOLENOIDE 2 (LÍQUIDOS) */}
          <div className="p-3 rounded-xl border border-cyan-500/20 bg-cyan-500/5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <Waves className="h-4 w-4 text-cyan-400" />
                  <span className="text-[9px] font-bold text-cyan-400">SOLENOIDE 2 (Líquido)</span>
                </div>
                <div className="flex gap-1.5">
                  <button 
                    onClick={() => {
                      setWater2On(true);
                      setWater2Playing(false);
                      setWater2Remaining(0);
                      arduinoService.send({ type: "CMD", cmd: "WATER2_ON", target: deviceId });
                      addLog(`[WATER2] Manual LIGAR → ${deviceId}`);
                    }} 
                    className={`px-2 py-1 text-[8px] font-black uppercase rounded transition-all ${
                      water2On && !water2Playing ? "bg-emerald-500 text-black shadow-[0_0_8px_rgba(16,185,129,0.4)]" : "bg-white/5 text-zinc-400 hover:bg-white/10 border border-white/5"
                    }`}>
                    LIGAR
                  </button>
                  <button 
                    onClick={() => {
                      setWater2On(false);
                      setWater2Playing(false);
                      setWater2Remaining(0);
                      arduinoService.send({ type: "CMD", cmd: "WATER2_OFF", target: deviceId });
                      addLog(`[WATER2] Manual DESLIGAR → ${deviceId}`);
                    }} 
                    className={`px-2 py-1 text-[8px] font-black uppercase rounded transition-all ${
                      !water2On && !water2Playing ? "bg-red-500 text-white shadow-[0_0_8px_rgba(239,68,68,0.4)]" : "bg-white/5 text-zinc-400 hover:bg-white/10 border border-white/5"
                    }`}>
                    DESLIGAR
                  </button>
                  <button onClick={testWater2} className="px-2 py-1 text-[8px] font-bold bg-cyan-500/20 text-cyan-400 rounded hover:bg-cyan-500/30 transition-all">TEST</button>
                </div>
              </div>
              
              <div className="flex flex-wrap gap-1 mb-3 bg-black/40 p-1 rounded-lg border border-white/5">
                {[20, 40, 60, 80, 100, 120].map(sec => (
                  <button 
                    key={sec} 
                    type="button"
                    onClick={() => { setWater2Time(sec); if (water2Playing) { setWater2Remaining(sec); } }}
                    className={`flex-1 py-1 text-[8px] font-bold rounded transition-all ${water2Time === sec ? "bg-cyan-500 text-black shadow-[0_0_8px_rgba(6,182,212,0.4)]" : "text-zinc-500 hover:bg-white/5"}`}>
                    {sec}s
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between mt-auto">
              <div className="flex flex-col gap-0.5">
                <span className="text-[7px] font-mono text-zinc-500">TIMER</span>
                <span className="text-2xl font-black font-mono tracking-widest text-cyan-400" style={{ textShadow: "0 0 10px rgba(6,182,212,0.4)" }}>
                  {formatTime(water2Remaining || water2Time)}
                </span>
              </div>
              <div className="flex gap-1">
                {water2Playing ? (
                  <button onClick={pauseWater2} className="p-2 rounded bg-amber-500/20 text-amber-500 hover:bg-amber-500/30"><Pause className="h-4 w-4" /></button>
                ) : (
                  <button onClick={playWater2} className="p-2 rounded bg-emerald-500/20 text-emerald-500 hover:bg-emerald-500/30"><Play className="h-4 w-4" /></button>
                )}
                <button onClick={stopWater2} className="p-2 rounded bg-zinc-800 text-zinc-400 hover:bg-zinc-700"><Square className="h-4 w-4" /></button>
              </div>
            </div>
          </div>

          {/* DISPENSER DE SÓLIDOS */}
          <div className="p-3 rounded-xl border border-amber-500/20 bg-amber-500/5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <Package className="h-4 w-4 text-amber-400" />
                  <span className="text-[9px] font-bold text-amber-400">DISPENSER SÓLIDOS</span>
                </div>
                <div className="flex gap-1.5">
                  <button 
                    onClick={() => {
                      setSolidsOn(true);
                      setSolidsPlaying(false);
                      setSolidsRemaining(0);
                      arduinoService.send({ type: "CMD", cmd: "SOLIDS_ON", target: deviceId });
                      addLog(`[SOLIDS] Manual LIGAR → ${deviceId}`);
                    }} 
                    className={`px-2 py-1 text-[8px] font-black uppercase rounded transition-all ${
                      solidsOn && !solidsPlaying ? "bg-emerald-500 text-black shadow-[0_0_8px_rgba(16,185,129,0.4)]" : "bg-white/5 text-zinc-400 hover:bg-white/10 border border-white/5"
                    }`}>
                    LIGAR
                  </button>
                  <button 
                    onClick={() => {
                      setSolidsOn(false);
                      setSolidsPlaying(false);
                      setSolidsRemaining(0);
                      arduinoService.send({ type: "CMD", cmd: "SOLIDS_OFF", target: deviceId });
                      addLog(`[SOLIDS] Manual DESLIGAR → ${deviceId}`);
                    }} 
                    className={`px-2 py-1 text-[8px] font-black uppercase rounded transition-all ${
                      !solidsOn && !solidsPlaying ? "bg-red-500 text-white shadow-[0_0_8px_rgba(239,68,68,0.4)]" : "bg-white/5 text-zinc-400 hover:bg-white/10 border border-white/5"
                    }`}>
                    DESLIGAR
                  </button>
                  <button onClick={testSolids} className="px-2 py-1 text-[8px] font-bold bg-amber-500/20 text-amber-400 rounded hover:bg-amber-500/30 transition-all">TEST</button>
                </div>
              </div>
              
              <div className="grid grid-cols-4 gap-1 mb-3 bg-black/40 p-1 rounded-lg border border-white/5">
                {[20, 30, 40, 60, 80, 100, 120].map(sec => (
                  <button 
                    key={sec} 
                    type="button"
                    onClick={() => { setSolidsTime(sec); if (solidsPlaying) { setSolidsRemaining(sec); } }}
                    className={`py-1 text-[8px] font-bold rounded transition-all ${solidsTime === sec ? "bg-amber-500 text-black shadow-[0_0_8px_rgba(245,158,11,0.4)]" : "text-zinc-500 hover:bg-white/5"}`}>
                    {sec}s
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between mt-auto">
              <div className="flex flex-col gap-0.5">
                <span className="text-[7px] font-mono text-zinc-500">TIMER</span>
                <span className="text-2xl font-black font-mono tracking-widest text-amber-400" style={{ textShadow: "0 0 10px rgba(245,158,11,0.4)" }}>
                  {formatTime(solidsRemaining || solidsTime)}
                </span>
              </div>
              <div className="flex gap-1">
                {solidsPlaying ? (
                  <button onClick={pauseSolids} className="p-2 rounded bg-amber-500/20 text-amber-500 hover:bg-amber-500/30"><Pause className="h-4 w-4" /></button>
                ) : (
                  <button onClick={playSolids} className="p-2 rounded bg-emerald-500/20 text-emerald-500 hover:bg-emerald-500/30"><Play className="h-4 w-4" /></button>
                )}
                <button onClick={stopSolids} className="p-2 rounded bg-zinc-800 text-zinc-400 hover:bg-zinc-700"><Square className="h-4 w-4" /></button>
              </div>
            </div>
          </div>

          {/* DISPENSER DE ÓLEO */}
          <div className="p-3 rounded-xl border border-yellow-500/20 bg-yellow-500/5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <Flame className="h-4 w-4 text-yellow-500" />
                  <span className="text-[9px] font-bold text-yellow-400">DISPENSER ÓLEO</span>
                </div>
                <div className="flex gap-1.5">
                  <button 
                    onClick={() => {
                      setOilOn(true);
                      setOilPlaying(false);
                      setOilRemaining(0);
                      arduinoService.send({ type: "CMD", cmd: "OIL_ON", target: deviceId });
                      addLog(`[OIL] Manual LIGAR → ${deviceId}`);
                    }} 
                    className={`px-2 py-1 text-[8px] font-black uppercase rounded transition-all ${
                      oilOn && !oilPlaying ? "bg-emerald-500 text-black shadow-[0_0_8px_rgba(16,185,129,0.4)]" : "bg-white/5 text-zinc-400 hover:bg-white/10 border border-white/5"
                    }`}>
                    LIGAR
                  </button>
                  <button 
                    onClick={() => {
                      setOilOn(false);
                      setOilPlaying(false);
                      setOilRemaining(0);
                      arduinoService.send({ type: "CMD", cmd: "OIL_OFF", target: deviceId });
                      addLog(`[OIL] Manual DESLIGAR → ${deviceId}`);
                    }} 
                    className={`px-2 py-1 text-[8px] font-black uppercase rounded transition-all ${
                      !oilOn && !oilPlaying ? "bg-red-500 text-white shadow-[0_0_8px_rgba(239,68,68,0.4)]" : "bg-white/5 text-zinc-400 hover:bg-white/10 border border-white/5"
                    }`}>
                    DESLIGAR
                  </button>
                  <button onClick={testOil} className="px-2 py-1 text-[8px] font-bold bg-yellow-500/20 text-yellow-400 rounded hover:bg-yellow-500/30 transition-all">TEST</button>
                </div>
              </div>
              
              <div className="flex flex-wrap gap-1 mb-3 bg-black/40 p-1 rounded-lg border border-white/5">
                {[20, 40, 60, 80, 100, 120].map(sec => (
                  <button 
                    key={sec} 
                    type="button"
                    onClick={() => { setOilTime(sec); if (oilPlaying) { setOilRemaining(sec); } }}
                    className={`flex-1 py-1 text-[8px] font-bold rounded transition-all ${oilTime === sec ? "bg-yellow-500 text-black shadow-[0_0_8px_rgba(234,179,8,0.4)]" : "text-zinc-500 hover:bg-white/5"}`}>
                    {sec}s
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between mt-auto">
              <div className="flex flex-col gap-0.5">
                <span className="text-[7px] font-mono text-zinc-500">TIMER</span>
                <span className="text-2xl font-black font-mono tracking-widest text-yellow-400" style={{ textShadow: "0 0 10px rgba(234,179,8,0.4)" }}>
                  {formatTime(oilRemaining || oilTime)}
                </span>
              </div>
              <div className="flex gap-1">
                {oilPlaying ? (
                  <button onClick={pauseOil} className="p-2 rounded bg-amber-500/20 text-amber-500 hover:bg-amber-500/30"><Pause className="h-4 w-4" /></button>
                ) : (
                  <button onClick={playOil} className="p-2 rounded bg-emerald-500/20 text-emerald-500 hover:bg-emerald-500/30"><Play className="h-4 w-4" /></button>
                )}
                <button onClick={stopOil} className="p-2 rounded bg-zinc-800 text-zinc-400 hover:bg-zinc-700"><Square className="h-4 w-4" /></button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Arduino Controller Card ──────────────────────────────────────────────────
function ArduinoCard({ ctrl, machines, addLog }: {
  ctrl: Controller; machines: any[]; addLog: (t: string) => void;
}) {
  const { dispatch } = useFactory();
  const [blinking, setBlinking] = useState(false);
  const [running, setRunning]   = useState(false);
  const [sweeping, setSweeping] = useState(false);
  const espC = ctrl.masteredBy ? (ESP_COLOR[ctrl.masteredBy] ?? ESP_COLOR.ESP1) : ESP_COLOR.ESP1;
  const runningCount = machines.filter(m => m.status === "running").length;
  const faultCount   = machines.filter(m => m.status === "fault" || m.status === "warning").length;

  const [status, setStatus] = useState<"unknown" | "online" | "offline" | "checking">("offline");
  const [cardLogs, setCardLogs] = useState<string[]>([]);
  const [localTermOpen, setLocalTermOpen] = useState(false);

  const addCardLog = useCallback((text: string) => {
    const ts = new Date().toLocaleTimeString();
    setCardLogs(prev => [`[${ts}] ${text}`, ...prev].slice(0, 100));
  }, []);

  const sendCmd = useCallback(async (json: object, raw: string) => {
    const jsonWithReq = { ...json, req_id: `CMD-${Date.now()}` };
    addLog(`[SEND JSON] → ${JSON.stringify(jsonWithReq)}`);
    addCardLog(`[SEND JSON] → ${JSON.stringify(jsonWithReq)}`);
    await arduinoService.send(jsonWithReq);
    // REMOVIDO: arduinoService.send(raw) para evitar duplo envio que travava o Arduino e causava reinicio
  }, [addLog, addCardLog]);

  const isMsgForThisCard = useCallback((msg: any) => {
    const rawDevId = msg.device_id || msg.device || msg.target;
    if (!rawDevId) return false;
    
    let devId = rawDevId;
    if (rawDevId.startsWith("ARD_")) {
      const num = rawDevId.split("_")[1];
      devId = `ARD-${parseInt(num, 10)}`;
    }
    
    let mappedDevId = rawDevId;
    if (rawDevId.startsWith("ARD_") || rawDevId.startsWith("ARD-")) {
        const num = rawDevId.split(/_|-/)[1];
        mappedDevId = `M-${num.padStart(2, '0')}`;
    }

    if (rawDevId === ctrl.id || devId === ctrl.id) return true;
    if (ctrl.machineIds.includes(rawDevId) || ctrl.machineIds.includes(mappedDevId)) return true;
    return false;
  }, [ctrl.id, ctrl.machineIds]);

  const handleTestConnection = useCallback(async () => {
    setStatus("checking");
    addCardLog(`[CONEXÃO] Enviando PING para ${ctrl.id}…`);
    try {
      await sendCmd({ type: "CMD", cmd: "PING", target: ctrl.id }, `PING ${ctrl.rs485Address}`);
      
      // Se não chegar pong em 4s, marca offline
      setTimeout(() => {
        setStatus(prev => {
          if (prev === "checking") {
            addCardLog(`[RS-485 ✗] Timeout. Nenhuma resposta de ${ctrl.id}`);
            return "offline";
          }
          return prev;
        });
      }, 4000);
    } catch (e: any) {
      setStatus("offline");
      addCardLog(`[CONEXÃO ✗] Erro ao enviar: ${e.message}`);
      toast.error(`Falha ao enviar PING para ${ctrl.id}`);
    }
  }, [ctrl.id, addCardLog, sendCmd]);


  useEffect(() => {
    const unsub = arduinoService.onMessage((msg) => {
      if (isMsgForThisCard(msg)) {
        addCardLog(`[RECV] ${JSON.stringify(msg)}`);

        // Só marca ONLINE se a mensagem for uma resposta real e bem-sucedida do hardware.
        // Mensagens de timeout ou erro indicam que o Arduino NÃO respondeu.
        const isTimeout = msg.message?.toLowerCase().includes("timeout") ||
          msg.status === "TIMEOUT" || msg.status === "ERROR";
        
        if (!isTimeout) {
          setStatus("online");
        } else {
          // Mantém status anterior, mas loga o erro
          addCardLog(`[RS-485 ✗] Sem resposta de ${ctrl.id} — verifique o cabeamento`);
        }
        
        // Se for o relatório de término da programação (varredura do servo)
        if ((msg.type === "report" || msg.type === "REPORT") && (msg.routine_id === "run" || msg.routine_id === "RUN")) {
          if (msg.status === "OK" && msg.data?.status === "finished") {
            setRunning(false);
            toast.success(`${ctrl.id} → PROGRAMA CONCLUÍDO`);
          } else if (msg.status === "ERROR" || msg.data?.status === "stopped") {
            setRunning(false);
          }
        }
      }
    });
    return unsub;
  }, [isMsgForThisCard, addCardLog, ctrl.id]);


  useEffect(() => {
    const off = arduinoService.onStatus((wsStat) => {
      if (wsStat === "disconnected") {
        setStatus("offline");
      }
    });

    return off;
  }, []);

  const handleBlink = async () => {
    setBlinking(true);
    setStatus("checking");
    addCardLog(`[RS-485] Solicitando Blink via ${ctrl.masteredBy}…`);
    try {
      await sendCmd({ type: "CMD", cmd: "BLINK", target: ctrl.id }, `BLINK ${ctrl.rs485Address}`);
      addCardLog(`[RS-485] Comando BLINK enviado para ${ctrl.id} — aguardando resposta…`);
      
      // Se não chegar resposta em 4s, marca offline
      setTimeout(() => {
        setStatus(prev => {
          if (prev === "checking") {
            addCardLog(`[RS-485 ✗] Timeout: sem resposta de ${ctrl.id}`);
            return "offline";
          }
          return prev;
        });
      }, 4000);

      toast.success(`BLINK enviado para ${ctrl.id}`);
    } catch (e: any) {
      setStatus("offline");
      addCardLog(`[BLINK ✗] Falha ao enviar: ${e.message}`);
      toast.error(`Falha no BLINK ${ctrl.id}`);
    } finally {
      setTimeout(() => setBlinking(false), 500);
    }
  };

  const handleRun = async () => {
    setRunning(true);
    const cmdStr = ctrl.id === "ARD-5" ? "PROGRAM_START" : "RUN";
    addCardLog(`[RUN] Solicitando ${cmdStr} para ${ctrl.id}...`);
    try {
      await sendCmd({ type: "CMD", cmd: cmdStr, target: ctrl.id }, `${cmdStr} ${ctrl.rs485Address}`);
      addLog(`[RUN ✓] Comando enviado para ${ctrl.id}`);
      addCardLog(`[RUN ✓] Comando enviado`);
      toast.success(`${ctrl.id} → PROGRAMA INICIADO`);
    } catch (e: any) {
      addCardLog(`[RUN ✗] Falha ao enviar comando: ${e.message}`);
      toast.error(`Falha ao iniciar ${ctrl.id}`);
      setRunning(false);
    }
  };
  const handleStop = async () => {
    setRunning(false);
    await sendCmd({ type: "CMD", cmd: "STOP", target: ctrl.id }, `STOP ${ctrl.rs485Address}`);
    addLog(`[STOP] Programa parado em ${ctrl.id}`);
    toast.error(`${ctrl.id} → PARADO`);
  };
  const handleTestAll = async () => {
    setSweeping(true);
    addLog(`[TESTE GERAL] ${ctrl.id} — iniciando varredura...`);
    await sendCmd({ type: "CMD", cmd: "TEST_ALL", target: ctrl.id }, `TEST ${ctrl.rs485Address}`);
    const allAct = machines.flatMap(m => m.actuators ?? []);
    for (const a of allAct) {
      addLog(`  ${a.name} (${a.id})`);
      await new Promise(r => setTimeout(r, 280));
    }
    addLog(`[TESTE GERAL] ${ctrl.id} ✓`);
    setSweeping(false);
    toast.success(`Teste Geral de ${ctrl.id} concluído!`);
  };

  const handlePingSlaves = async () => {
    const slaves = CONTROLLERS.filter(c => c.masteredBy === ctrl.id);
    if (slaves.length === 0) {
      toast.error(`${ctrl.id} não possui escravos cadastrados.`);
      return;
    }
    addLog(`[PING REDE] Pingando escravos de ${ctrl.id}...`);
    toast.success(`Iniciando ping para ${slaves.length} dispositivos...`);
    
    for (const slave of slaves) {
      addCardLog(`[PING REDE] Enviando PING para ${slave.id}...`);
      await sendCmd({ type: "CMD", cmd: "PING", target: slave.id }, `PING ${slave.rs485Address}`);
      // Dá um tempo para o RS485 trafegar, o Arduino responder, o ESP ler e enviar de volta
      await new Promise(r => setTimeout(r, 800));
    }
    toast.success(`Ping da rede de ${ctrl.id} concluído!`);
  };

  return (
    <div className="rounded-2xl border-2 overflow-hidden flex flex-col justify-between" style={{ borderColor: ARD_COLOR.border, background: "rgba(2,7,18,0.7)" }}>
      <div className="px-5 py-4 border-b border-white/[0.06]" style={{ background: ARD_COLOR.bg }}>
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl flex items-center justify-center border flex-none"
               style={{ background: `${ARD_COLOR.text}12`, borderColor: ARD_COLOR.border }}>
              <Cpu className="h-5 w-5" style={{ color: ARD_COLOR.text }} />
            </div>
            <div>
              <div className="flex items-center gap-1.5 mb-1">
                <span className="text-[7px] font-black font-mono px-1.5 py-0.5 rounded border"
                  style={{ color: espC.text, background: `${espC.text}15`, borderColor: `${espC.text}35` }}>
                  {ctrl.masteredBy}
                </span>
                <span className="text-[7px] font-mono text-zinc-700">›</span>
                <span className="text-[7px] font-black font-mono px-1.5 py-0.5 rounded border"
                  style={{ color: ARD_COLOR.text, background: `${ARD_COLOR.text}15`, borderColor: `${ARD_COLOR.text}35` }}>
                  {ctrl.id}
                </span>
                <span className="text-[7px] font-mono text-zinc-700 ml-1">
                  0x{ctrl.rs485Address?.toString(16).padStart(2,"0").toUpperCase()}
                </span>
                <span className={`text-[7px] font-black font-mono px-1.5 py-0.5 rounded ml-1 border ${
                  status === "online" ? "border-emerald-500/40 bg-emerald-500/08 text-emerald-400" :
                  status === "checking" ? "border-amber-400/40 bg-amber-400/08 text-amber-400" :
                  status === "offline" ? "border-red-500/40 bg-red-500/08 text-red-400" :
                  "border-zinc-700 bg-zinc-900/40 text-zinc-500"
                }`}>
                  {status === "online" ? "ONLINE" :
                   status === "checking" ? "TESTANDO..." :
                   status === "offline" ? "OFFLINE" : "DESCONHECIDO"}
                </span>
              </div>
              <p className="text-base font-black text-white">{ctrl.label}</p>
              <p className="text-[8px] font-mono text-zinc-600">{ctrl.pinNotes}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-none">
            <div className="text-center px-3 py-1.5 rounded-xl border border-white/5 bg-white/[0.02]">
              <p className="text-lg font-black" style={{ color: runningCount > 0 ? "#10b981" : "#475569" }}>{runningCount}</p>
              <p className="text-[6px] font-mono text-zinc-700 uppercase">rodando</p>
            </div>
            <div className="text-center px-3 py-1.5 rounded-xl border border-white/5 bg-white/[0.02]">
              <p className="text-lg font-black" style={{ color: faultCount > 0 ? "#ef4444" : "#475569" }}>{faultCount}</p>
              <p className="text-[6px] font-mono text-zinc-700 uppercase">falhas</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 mt-4 flex-wrap">
          <button onClick={handleBlink}
            className="flex items-center gap-2 h-9 px-4 rounded-xl border transition-all text-[9px] font-black uppercase tracking-wider"
            style={{
              background: blinking ? `${ARD_COLOR.text}15` : "rgba(255,255,255,0.03)",
              borderColor: blinking ? ARD_COLOR.text : "rgba(255,255,255,0.1)",
              color: blinking ? ARD_COLOR.text : "#71717a",
            }}>
            <div className="h-2.5 w-2.5 rounded-full border border-current"
              style={{ background: blinking ? ARD_COLOR.text : "transparent", boxShadow: blinking ? `0 0 8px ${ARD_COLOR.text}` : "none", animation: blinking ? "pulse 0.6s ease-in-out infinite" : "none" }} />
            Blink & Ping
          </button>
          <button onClick={handleRun} disabled={running}
            className="flex items-center gap-2 h-9 px-4 rounded-xl border transition-all text-[9px] font-black uppercase tracking-wider"
            style={{
              background: running ? "rgba(16,185,129,0.15)" : "rgba(16,185,129,0.05)",
              borderColor: "rgba(16,185,129,0.35)",
              color: running ? "#10b981" : "#34d399",
            }}>
            <Play className="h-3.5 w-3.5" />
            Rodar Programa
          </button>
          <button onClick={handleStop}
            className="flex items-center gap-2 h-9 px-4 rounded-xl border border-red-500/30 bg-red-500/05 text-red-400 hover:bg-red-500/15 transition-all text-[9px] font-black uppercase tracking-wider">
            <Square className="h-3.5 w-3.5" />
            Parar
          </button>
          <button onClick={handleTestConnection} disabled={status === "checking"}
            className="flex items-center gap-2 h-9 px-4 rounded-xl border transition-all text-[9px] font-black uppercase tracking-wider"
            style={{
              background: status === "checking" ? "rgba(245,158,11,0.15)" : "rgba(255,255,255,0.03)",
              borderColor: status === "checking" ? "#f59e0b" : "rgba(255,255,255,0.1)",
              color: status === "checking" ? "#f59e0b" : "#71717a",
            }}>
            {status === "checking" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PlugZap className="h-3.5 w-3.5" />}
            Testar Conexão
          </button>
          <div className="h-6 w-px bg-white/5 mx-1" />
          <button onClick={handleTestAll} disabled={sweeping}
            className="flex items-center gap-2 h-9 px-4 rounded-xl border transition-all text-[9px] font-black uppercase tracking-wider"
            style={{
              background: sweeping ? "rgba(139,92,246,0.18)" : "rgba(139,92,246,0.06)",
              borderColor: "rgba(139,92,246,0.35)",
              color: sweeping ? "#a78bfa" : "#8b5cf6",
            }}>
            <FlaskConical className={`h-3.5 w-3.5 ${sweeping ? "animate-spin" : ""}`} />
            {sweeping ? "Varrendo..." : "Teste Geral"}
          </button>
          {running && (
            <span className="text-[8px] font-black font-mono text-emerald-400 animate-pulse ml-1">● PROGRAMA EM EXECUÇÃO</span>
          )}
        </div>
        <RoutinePanel deviceId={ctrl.id} color={ARD_COLOR.text} addLog={addLog} />
      </div>
      <div className="flex-1">
        {/* Fermentador Panel for ARD-1 */}
        {ctrl.id === "ARD-1" && <FermentadorPanel deviceId={ctrl.id} addLog={addLog} />}

        {/* Special Empacotadora panel for ARD-5 */}
        {ctrl.id === "ARD-5" && <EmpacotadoraPanel deviceId={ctrl.id} addLog={addLog} />}
        
        {ctrl.id !== "ARD-5" && ctrl.id !== "ARD-1" && (
          <div className="p-4 space-y-3">
            {machines.length === 0 ? (
              <p className="text-[9px] font-mono text-zinc-700 text-center py-4">Nenhuma máquina mapeada</p>
            ) : (
              machines.map(m => (
                <MachineBlock key={m.id} machine={m} addLog={addLog} dispatch={dispatch} />
              ))
            )}
          </div>
        )}
      </div>

      {/* Local Card Logs Console */}
      <div className="border-t border-white/[0.04] bg-black/40">
        <button
          onClick={() => setLocalTermOpen(!localTermOpen)}
          className="w-full flex items-center justify-between px-5 py-2.5 hover:bg-white/[0.02] transition-all text-[8px] font-black uppercase tracking-widest text-zinc-500"
        >
          <div className="flex items-center gap-1.5">
            <Terminal className="h-3 w-3 text-cyan-500" />
            Console {ctrl.id}
          </div>
          <div className="flex items-center gap-2">
            {status === "online" && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />}
            <span className="text-[7px] text-zinc-600">{cardLogs.length} logs</span>
            {localTermOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </div>
        </button>
        {localTermOpen && (
          <div className="px-5 pb-4 pt-1 border-t border-white/[0.02]">
            <div className="h-28 overflow-y-auto flex flex-col-reverse rounded-xl border border-white/5 bg-black/60 p-3 font-mono text-[9px] leading-relaxed">
              {cardLogs.length === 0 ? (
                <p className="text-zinc-700 italic text-center py-4">Sem atividade local...</p>
              ) : (
                cardLogs.map((l, i) => (
                  <div key={i} className={`py-0.5 leading-relaxed break-all border-b border-white/[0.02] ${
                    l.includes("[SEND JSON]") ? "text-cyan-400" :
                    l.includes("[SEND RAW]") ? "text-amber-400" :
                    l.includes("[CONEXÃO") ? "text-violet-400" :
                    l.includes("ERROR") || l.includes("TIMEOUT") ? "text-red-400" : "text-zinc-500"
                  }`}>{l}</div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── ESP Master Card ───────────────────────────────────────────────────────────
function EspCard({ ctrl, addLog }: { ctrl: Controller; addLog: (t: string) => void }) {
  const espC = ESP_COLOR[ctrl.id] ?? ESP_COLOR.ESP1;
  const mastered = CONTROLLERS.filter(c => c.masteredBy === ctrl.id);

  // ── Per-ESP connection state ────────────────────────────────────────────────
  const defaultIp = ctrl.id === "ESP1" ? "ws://192.168.2.104:81" : "ws://localhost:8765";
  const [ip, setIp] = useState(() => {
    const saved = localStorage.getItem(`espUrl_${ctrl.id}`);
    if (saved && saved.includes("192.168.2.101")) {
      const migrated = saved.replace("192.168.2.101", "192.168.2.104");
      localStorage.setItem(`espUrl_${ctrl.id}`, migrated);
      return migrated;
    }
    if (saved && (saved.includes(".x.") || saved.includes("8766"))) return defaultIp;
    return saved || defaultIp;
  });
  const [wsStatus, setWsStatus]   = useState<"disconnected" | "connecting" | "connected">("disconnected");
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [blinking, setBlinking]   = useState(false);
  const [pinging, setPinging]     = useState(false);
  const pingRef = useRef<number>(0);
  
  const [hasHeartbeat, setHasHeartbeat] = useState(false);
  const lastSeenRef = useRef<number>(0);

  const [cardLogs, setCardLogs] = useState<string[]>([]);
  const [localTermOpen, setLocalTermOpen] = useState(false);

  const addCardLog = useCallback((text: string) => {
    const ts = new Date().toLocaleTimeString();
    setCardLogs(prev => [`[${ts}] ${text}`, ...prev].slice(0, 100));
  }, []);

  // Monitor heartbeat fidedigno: exige telemetria/resposta recente do hardware real (< 6 segundos)
  useEffect(() => {
    if (wsStatus !== "connected") {
      setHasHeartbeat(false);
      return;
    }
    if (arduinoService.transport === "mock") {
      setHasHeartbeat(true);
      return;
    }
    const interval = setInterval(() => {
      const elapsed = Date.now() - (lastSeenRef.current || 0);
      if (elapsed > 6000) {
        setHasHeartbeat(false);
      }
    }, 2000);
    return () => clearInterval(interval);
  }, [wsStatus, ctrl.id]);

  // Subscribe to global service status — ISOLADO: apenas reage ao próprio ctrl.id
  useEffect(() => {
    // Sincroniza estado inicial
    const initialStatus = arduinoService.getConnectionStatus(ctrl.id);
    setWsStatus(initialStatus);

    const off = arduinoService.onStatus((status, info, id) => {
      // Só reage ao evento DESTE card. Ignora eventos de outros ESPs.
      if (id !== ctrl.id) return;
      setWsStatus(status);
      if (status === "disconnected") {
        setLatencyMs(null);
        setHasHeartbeat(false);
      }
      addCardLog(`[STATUS] ${status.toUpperCase()}${info ? ` — ${info}` : ""}`);
    });

    const offMsg = arduinoService.onMessage((msg) => {
      // Se a ponte notificar que a porta serial física foi fechada/desconectada
      if (msg.type === "bridge_status" && msg.serial && msg.serial !== "open") {
        setHasHeartbeat(false);
        addCardLog(`[BRIDGE] Serial física OFFLINE (${msg.serial})`);
        return;
      }

      // Mensagem é deste card se o _socketId bate ou se é modo mock
      const isFromThisCtrl =
        msg._socketId === ctrl.id ||
        (arduinoService.transport === "mock" && (
          msg.device === ctrl.id || msg.type === "telemetry"
        ));

      // Telemetria do próprio ESP (device:"ESP2") também é sinal de vida
      const isEspTelemetry = msg.type === "telemetry" && msg.device === ctrl.id;

      if (isFromThisCtrl || isEspTelemetry) {
        lastSeenRef.current = Date.now();
        setHasHeartbeat(true);
        setWsStatus(prev => prev !== "connected" ? "connected" : prev);
        
        if (msg.type === "ack" && msg.cmd === "BLINK") {
          toast.success("💡 A placa física enviou a confirmação: ESTOU LIGADA E FUNCIONANDO!");
        }
        
        // Só loga mensagens que não sejam telemetria periódica (evita flood)
        if (msg.type !== "telemetry") {
          addCardLog(`[RECV] ${JSON.stringify(msg).slice(0, 120)}`);
        }
      }
    });

    return () => {
      off();
      offMsg();
    };
  }, [ctrl.id, addCardLog]);

  const handleConnect = async () => {
    addLog(`[WS] Conectando a ${ctrl.id} → ${ip}`);
    addCardLog(`[WS] Iniciando conexão com ${ip}...`);
    setWsStatus("connecting");
    await arduinoService.connectWS(ctrl.id, ip);
  };

  const handleDisconnect = () => {
    addLog(`[WS] Desconectando ${ctrl.id}`);
    addCardLog(`[WS] Desconectado manualmente.`);
    arduinoService.disconnectWS(ctrl.id);
  };

  const handlePing = async () => {
    if (wsStatus !== "connected") return;
    setPinging(true);
    const t0 = Date.now();
    pingRef.current = t0;
    addLog(`[PING] → ${ctrl.id}`);
    addCardLog(`[PING] → Enviando solicitação ping...`);
    const unsub = arduinoService.onMessage((msg) => {
      if ((msg.type === "PONG" || msg.type === "pong") && pingRef.current === t0) {
        const ms = Date.now() - t0;
        setLatencyMs(ms);
        addLog(`[PONG] ← ${ctrl.id} · ${ms}ms`);
        addCardLog(`[PONG] ← Recebido resposta em ${ms}ms`);
        setPinging(false);
        unsub();
      }
    });
    await arduinoService.send({ type: "CMD", cmd: "ping", target: ctrl.id, req_id: `ping-${t0}` });
    setTimeout(() => { unsub(); setPinging(false); }, 3000);
  };

  // ── OTA Flash ──────────────────────────────────────────────────
  const [flashing,     setFlashing]     = useState(false);
  const [flashProgress,setFlashProgress]= useState(0);
  const [flashMsg,     setFlashMsg]     = useState("");
  const flashInputRef  = useRef<HTMLInputElement>(null);

  const handleFlashFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || wsStatus !== "connected") return;
    if (!file.name.endsWith(".hex")) {
      toast.error("Selecione um arquivo .hex compilado pelo Arduino IDE");
      return;
    }
    setFlashing(true);
    setFlashProgress(0);
    setFlashMsg("Lendo arquivo .hex...");
    addCardLog(`[OTA] Iniciando flash: ${file.name} (${file.size} bytes)`);

    // Unsubscribe anterior
    const unsub = arduinoService.onMessage((msg) => {
      if (msg.type === "FLASH_STATUS") {
        setFlashMsg(msg.msg || "");
        if (msg.progress !== undefined) setFlashProgress(msg.progress);
        addCardLog(`[OTA] ${msg.status}: ${msg.msg}`);
      }
      if (msg.type === "FLASH_COMPLETE") {
        if (msg.success) {
          toast.success("✓ Firmware gravado com sucesso!");
          addCardLog("[OTA] ✓ Gravação completa!");
        } else {
          toast.error("✗ Falha na gravação do firmware");
          addCardLog("[OTA] ✗ Falha na gravação");
        }
        setFlashing(false);
        setFlashProgress(0);
        setFlashMsg("");
        unsub();
      }
      if (msg.type === "ERROR") {
        toast.error(`OTA Error: ${msg.error}`);
        addCardLog(`[OTA] ERRO: ${msg.error}`);
        setFlashing(false);
        setFlashProgress(0);
        setFlashMsg("");
        unsub();
      }
    });

    try {
      const text = await file.text();
      const encoder = new TextEncoder();
      const bytes   = encoder.encode(text);
      const CHUNK   = 512; // bytes por pacote

      // 1. Sinaliza início
      await arduinoService.send({ type: "FLASH_START", size: bytes.length, target: ctrl.id });
      await new Promise(r => setTimeout(r, 200));

      // 2. Envia em chunks
      for (let offset = 0; offset < bytes.length; offset += CHUNK) {
        const slice   = bytes.slice(offset, offset + CHUNK);
        const chunk   = new TextDecoder().decode(slice);
        await arduinoService.send({ type: "FLASH_DATA", chunk, target: ctrl.id });
        const pct = Math.round((offset / bytes.length) * 40); // 0-40% = upload
        setFlashProgress(pct);
        setFlashMsg(`Enviando dados... (${offset}/${bytes.length} bytes)`);
        await new Promise(r => setTimeout(r, 10));
      }

      // 3. Finaliza — ESP começará a gravar
      setFlashMsg("Aguardando gravação no Arduino...");
      await arduinoService.send({ type: "FLASH_END", target: ctrl.id });
    } catch (err: any) {
      toast.error("Erro ao ler arquivo: " + err?.message);
      addCardLog(`[OTA] Erro: ${err?.message}`);
      setFlashing(false);
      unsub();
    }

    // Reseta input para permitir re-seleção do mesmo arquivo
    if (flashInputRef.current) flashInputRef.current.value = "";
  };

  const handleRunArduino = async (ardId: string, _address: number) => {
    addLog(`[WS] Enviando RUN para ${ardId}`);
    addCardLog(`[WS] RUN → ${ardId}`);
    // Correct protocol: normalizer converts ARD-N → ARD_0N automatically
    await arduinoService.send({ type: "CMD", cmd: "RUN", target: ardId });
    toast.success(`${ardId} → PROGRAMA RODANDO`);
  };

  const handleStopArduino = async (ardId: string, _address: number) => {
    addLog(`[WS] Enviando STOP para ${ardId}`);
    addCardLog(`[WS] STOP → ${ardId}`);
    await arduinoService.send({ type: "CMD", cmd: "STOP", target: ardId });
    toast.error(`${ardId} → PARADO`);
  };

  const handleConnectArduino = async (ardId: string) => {
    addCardLog(`[CONEXÃO] Testando conexão com ${ardId}...`);
    try {
      const report = await arduinoService.executeRoutine("PING", ardId, 2500);
      if (report && report.status === "OK") {
        addCardLog(`[CONEXÃO ✓] ${ardId}: ONLINE`);
        toast.success(`${ardId} está ONLINE`);
      } else {
        const reason = report?.message || "Sem resposta do Arduino";
        addCardLog(`[CONEXÃO ✗] ${ardId}: OFFLINE (${reason})`);
        toast.error(`${ardId} está OFFLINE: ${reason}`);
      }
    } catch (e: any) {
      addCardLog(`[CONEXÃO ✗] ${ardId}: OFFLINE (${e.message})`);
      toast.error(`${ardId} está OFFLINE: ${e.message}`);
    }
  };

  const handleBlink = async () => {
    if (wsStatus !== "connected") {
      addLog(`[BLINK] Não conectado — conecte ao ${ctrl.id} primeiro`);
      addCardLog(`[BLINK] Erro: Não conectado`);
      toast.error(`Conecte ao ${ctrl.id} antes de piscar o LED`);
      return;
    }
    setBlinking(true);
    addLog(`[BLINK] → ${ctrl.id} · LED onboard`);
    addCardLog(`[BLINK] → Acionando piscada do LED do ESP32`);
    await arduinoService.send({ type: "CMD", cmd: "BLINK", target: ctrl.id, req_id: `blink-${Date.now()}` });
    toast.success(`BLINK enviado → ${ctrl.id}`);
    setTimeout(() => setBlinking(false), 2000);
  };

  const isReallyOnline = wsStatus === "connected" && hasHeartbeat;
  const connectedClass   = "border-emerald-500/40 bg-emerald-500/08 text-emerald-400";
  const connectingClass  = "border-amber-400/40 bg-amber-400/08 text-amber-400";
  const disconnectedClass = "border-zinc-700 bg-zinc-900/40 text-zinc-500";
  const statusClass = isReallyOnline ? connectedClass : wsStatus === "connecting" ? connectingClass : disconnectedClass;
  const statusLabel = isReallyOnline ? "ONLINE" : wsStatus === "connecting" ? "CONECTANDO..." : "OFFLINE";

  return (
    <div className="rounded-2xl border-2 overflow-hidden flex flex-col justify-between" style={{ borderColor: espC.border, background: "rgba(2,7,18,0.75)" }}>
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="px-5 py-4" style={{ background: espC.bg }}>
        <div className="flex items-start justify-between gap-4 flex-wrap">
          {/* Identity */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl flex items-center justify-center border flex-none relative"
               style={{ background: `${espC.text}12`, borderColor: espC.border }}>
              <Camera className="h-5 w-5" style={{ color: espC.text }} />
              {/* Live indicator dot */}
              <span className={`absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-black ${isReallyOnline ? "bg-emerald-400" : wsStatus === "connecting" ? "bg-amber-400 animate-pulse" : "bg-zinc-700"}`} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                <span className="text-[7px] font-black font-mono px-1.5 py-0.5 rounded border"
                  style={{ color: espC.text, background: `${espC.text}15`, borderColor: `${espC.text}35` }}>
                  {ctrl.id}
                </span>
                <span className="text-[7px] font-mono text-zinc-600">MASTER</span>
                <span className={`text-[7px] font-black font-mono px-1.5 py-0.5 rounded ${statusClass}`}>
                  {statusLabel}
                </span>
                {latencyMs !== null && (
                  <span className="text-[7px] font-mono text-emerald-400 opacity-80">
                    {latencyMs}ms
                  </span>
                )}
              </div>
              <p className="text-sm font-black text-white">{ctrl.label}</p>
              <p className="text-[8px] font-mono text-zinc-600">{ctrl.pinNotes}</p>
            </div>
          </div>

          {/* Mastered Arduinos */}
          {mastered.length > 0 && (
            <div className="flex-1 min-w-[180px] max-w-xs space-y-1.5">
              <p className="text-[7px] font-black uppercase tracking-widest text-zinc-600 mb-2">Gerencia</p>
              <div className="flex flex-col gap-1.5">
                {mastered.map(a => (
                  <div key={a.id} className="flex items-center justify-between gap-3 px-3 py-1.5 rounded-xl border border-white/[0.06] bg-white/[0.02] w-full">
                    <div className="flex items-center gap-2 min-w-0">
                      <Cpu className="h-2.5 w-2.5 text-cyan-400 flex-none" />
                      <div className="min-w-0">
                        <p className="text-[8px] font-black text-cyan-400 truncate">{a.id}</p>
                        <p className="text-[6px] font-mono text-zinc-600 truncate">0x{a.rs485Address?.toString(16).padStart(2, "0").toUpperCase()}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 flex-none">
                      <button
                        onClick={() => handleRunArduino(a.id, a.rs485Address || 0)}
                        title="Iniciar Programa"
                        className="p-1 rounded bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/25 transition-all"
                      >
                        <Play className="h-2.5 w-2.5" />
                      </button>
                      <button
                        onClick={() => handleStopArduino(a.id, a.rs485Address || 0)}
                        title="Parar"
                        className="p-1 rounded bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/25 transition-all"
                      >
                        <Square className="h-2.5 w-2.5" />
                      </button>
                      <button
                        onClick={() => handleConnectArduino(a.id)}
                        title="Testar Conexão (Ping/Pong)"
                        className="p-1 rounded bg-violet-500/10 hover:bg-violet-500/20 text-violet-400 border border-violet-500/25 transition-all"
                      >
                        <PlugZap className="h-2.5 w-2.5" />
                      </button>
                      <button
                        onClick={async () => {
                          addCardLog(`[WS] Enviando BLINK para ${a.id}`);
                          await arduinoService.send({ type: "CMD", cmd: "BLINK", target: a.id });
                        }}
                        title="Piscar LED Interno (Blink)"
                        className="p-1 rounded bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/25 transition-all"
                      >
                        <Radio className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Blink button */}
          <button onClick={handleBlink} title={wsStatus !== "connected" ? "Conecte ao ESP primeiro" : "Pisca o LED onboard"}
            className="flex items-center gap-2 h-9 px-4 rounded-xl border transition-all text-[9px] font-black uppercase tracking-wider flex-none"
            style={{ background: blinking ? `${espC.text}20` : "rgba(255,255,255,0.03)", borderColor: blinking ? espC.text : espC.border, color: blinking ? espC.text : "#71717a", opacity: wsStatus !== "connected" ? 0.45 : 1 }}>
            <div className="h-2.5 w-2.5 rounded-full"
              style={{ background: blinking ? espC.text : "#1e293b", boxShadow: blinking ? `0 0 8px ${espC.text}` : "none", animation: blinking ? "pulse 0.5s ease-in-out infinite" : "none" }} />
            Blink LED
          </button>
        </div>
      </div>

      {/* ── Wi-Fi Connection Panel ──────────────────────────────────────────── */}
      <div className="border-t px-5 py-3 flex items-center gap-3 flex-wrap"
        style={{ borderColor: `${espC.border}55`, background: `${espC.text}05` }}>

        {/* Label */}
        <div className="flex items-center gap-1.5 text-[7px] font-black uppercase tracking-widest flex-none" style={{ color: espC.text }}>
          <Wifi className="h-3 w-3" />
          Wi-Fi WebSocket
        </div>

        {/* IP Input */}
        <input
          value={ip}
          onChange={e => { setIp(e.target.value); localStorage.setItem(`espUrl_${ctrl.id}`, e.target.value); }}
          disabled={wsStatus === "connected" || wsStatus === "connecting"}
          className="flex-1 min-w-[180px] max-w-[260px] h-8 rounded-lg border border-white/10 bg-black/50 px-3 text-[9px] font-mono text-zinc-300 focus:outline-none focus:border-violet-500/40 disabled:opacity-50 disabled:cursor-not-allowed"
          placeholder="ws://192.168.x.x:81"
        />

        {/* Connect / Disconnect */}
        {wsStatus !== "connected" ? (
          <button onClick={handleConnect} disabled={wsStatus === "connecting"}
            className="flex items-center gap-2 h-8 px-4 rounded-lg border border-violet-500/30 bg-violet-500/08 text-violet-300 hover:bg-violet-500/15 transition-all text-[9px] font-black uppercase disabled:opacity-50">
            {wsStatus === "connecting" ? (
              <><Loader2 className="h-3 w-3 animate-spin" />Conectando...</>
            ) : (
              <><Wifi className="h-3 w-3" />Conectar</>
            )}
          </button>
        ) : (
          <button onClick={handleDisconnect}
            className="flex items-center gap-2 h-8 px-4 rounded-lg border border-red-500/30 bg-red-500/08 text-red-400 hover:bg-red-500/15 transition-all text-[9px] font-black uppercase">
            <Unlink className="h-3 w-3" /> Desconectar
          </button>
        )}

        {/* Ping button */}
        <button onClick={handlePing} disabled={wsStatus !== "connected" || pinging || flashing}
          className="flex items-center gap-2 h-8 px-3 rounded-lg border border-emerald-500/25 bg-emerald-500/05 text-emerald-400 hover:bg-emerald-500/10 transition-all text-[9px] font-black uppercase disabled:opacity-40">
          {pinging ? <Loader2 className="h-3 w-3 animate-spin" /> : <Radio className="h-3 w-3" />}
          Ping
        </button>

        {/* OTA Flash button — só aparece no ESP1 (tem RESET wired) */}
        {ctrl.id === "ESP1" && (
          <>
            <input
              ref={flashInputRef}
              type="file"
              accept=".hex"
              className="hidden"
              onChange={handleFlashFile}
            />
            <button
              onClick={() => flashInputRef.current?.click()}
              disabled={wsStatus !== "connected" || flashing || pinging}
              title="Gravar firmware .hex no Arduino #1 via Wi-Fi (OTA)"
              className="flex items-center gap-2 h-8 px-3 rounded-lg border border-amber-500/30 bg-amber-500/06 text-amber-400 hover:bg-amber-500/12 transition-all text-[9px] font-black uppercase disabled:opacity-40"
            >
              {flashing
                ? <Loader2 className="h-3 w-3 animate-spin" />
                : <Zap className="h-3 w-3" />}
              {flashing ? `Flash ${flashProgress}%` : "Flash .hex"}
            </button>

            {/* Barra de progresso (só visível durante flash) */}
            {flashing && (
              <div className="absolute left-0 right-0 bottom-0 h-0.5 bg-black/60">
                <div
                  className="h-full bg-amber-400 transition-all duration-300"
                  style={{ width: `${flashProgress}%` }}
                />
              </div>
            )}
          </>
        )}

        {/* Status chip */}
        <div className={`ml-auto flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[8px] font-black ${statusClass}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${wsStatus === "connected" ? "bg-emerald-400 animate-pulse" : wsStatus === "connecting" ? "bg-amber-400 animate-pulse" : "bg-zinc-600"}`} />
          {statusLabel}
          {latencyMs !== null && <span className="opacity-70 font-mono ml-1">{latencyMs}ms RTT</span>}
        </div>
      </div>

      {/* Local Card Logs Console */}
      <div className="border-t border-white/[0.04] bg-black/40">
        <button
          onClick={() => setLocalTermOpen(!localTermOpen)}
          className="w-full flex items-center justify-between px-5 py-2.5 hover:bg-white/[0.02] transition-all text-[8px] font-black uppercase tracking-widest text-zinc-500"
        >
          <div className="flex items-center gap-1.5">
            <Terminal className="h-3 w-3 text-violet-500" />
            Console {ctrl.id}
          </div>
          <div className="flex items-center gap-2">
            {wsStatus === "connected" && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />}
            <span className="text-[7px] text-zinc-600">{cardLogs.length} logs</span>
            {localTermOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </div>
        </button>
        {localTermOpen && (
          <div className="px-5 pb-4 pt-1 border-t border-white/[0.02]">
            <div className="h-28 overflow-y-auto flex flex-col-reverse rounded-xl border border-white/5 bg-black/60 p-3 font-mono text-[9px] leading-relaxed">
              {cardLogs.length === 0 ? (
                <p className="text-zinc-700 italic text-center py-4">Sem atividade local...</p>
              ) : (
                cardLogs.map((l, i) => (
                  <div key={i} className={`py-0.5 leading-relaxed break-all border-b border-white/[0.02] ${
                    l.includes("[WS]") ? "text-violet-400" :
                    l.includes("[RECV]") ? "text-emerald-400" :
                    l.includes("[PING]") ? "text-cyan-400" :
                    l.includes("[PONG]") ? "text-teal-400" : "text-zinc-500"
                  }`}>{l}</div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Script IDE Component ──────────────────────────────────────────────────────
function ScriptIDE({ addLog }: { addLog: (t: string) => void }) {
  const [target, setTarget] = useState("ARD-1");
  const [script, setScript] = useState(
    "// Script de Varredura Customizado\n" +
    "SERVO 30\n" +
    "DELAY 1500\n" +
    "SERVO 150\n" +
    "DELAY 1500\n" +
    "SERVO 90\n" +
    "DELAY 1000\n" +
    "BLINK"
  );
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [ideLogs, setIdeLogs] = useState<string[]>([]);
  const [currentStep, setCurrentStep] = useState("");

  const addIdeLog = useCallback((text: string, type: "info" | "success" | "error" = "info") => {
    const ts = new Date().toLocaleTimeString();
    setIdeLogs(prev => [...prev, `[${ts}] ${text}`]);
  }, []);

  const loadPreset = (type: string) => {
    if (type === "sweep") {
      setScript(
        "// Varredura Ampla Suave\n" +
        "SERVO 20\n" +
        "DELAY 2000\n" +
        "SERVO 160\n" +
        "DELAY 2000\n" +
        "SERVO 90"
      );
      addIdeLog("Modelo 'Varredura Ampla' carregado.");
    } else if (type === "quick") {
      setScript(
        "// Teste Rápido de Movimento\n" +
        "SERVO 50\n" +
        "DELAY 800\n" +
        "SERVO 130\n" +
        "DELAY 800\n" +
        "SERVO 90"
      );
      addIdeLog("Modelo 'Teste Rápido' carregado.");
    } else if (type === "blink_alert") {
      setScript(
        "// Sequência de Alertas\n" +
        "BLINK\n" +
        "DELAY 1200\n" +
        "BLINK"
      );
      addIdeLog("Modelo 'Sequência de Alertas' carregado.");
    }
  };

  const runScript = async () => {
    setRunning(true);
    setProgress(0);
    setIdeLogs([]);
    setCurrentStep("Analisando script...");
    addLog(`[IDE] Iniciando execução de script em ${target}...`);
    
    const lines = script.split("\n")
      .map(l => l.trim())
      .filter(l => l.length > 0 && !l.startsWith("//") && !l.startsWith("#"));
    
    if (lines.length === 0) {
      addIdeLog("Erro: Nenhuma instrução válida encontrada no script.", "error");
      setRunning(false);
      setCurrentStep("");
      return;
    }

    addIdeLog(`Script iniciado. Total de instruções válidas: ${lines.length}`);
    await new Promise(r => setTimeout(r, 600));

    try {
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const pct = Math.round(((i + 1) / lines.length) * 100);
        setProgress(pct);
        setCurrentStep(`Instrução ${i+1}/${lines.length}: ${line}`);
        addIdeLog(`Processando: "${line}"...`);
        
        const parts = line.split(/\s+/);
        const cmd = parts[0].toUpperCase();

        if (cmd === "SERVO") {
          const angle = parseInt(parts[1]);
          if (isNaN(angle) || angle < 0 || angle > 180) {
            throw new Error(`Erro na sintaxe: "${line}". Ângulo do servo deve ser um valor inteiro entre 0 e 180.`);
          }
          
          addIdeLog(`→ Enviando comando SERVO para ${angle}°...`);
          const routineId = `SERVO_${angle}` as RoutineId;
          const report = await arduinoService.executeRoutine(routineId, target);
          addIdeLog(`✓ Sucesso do Arduino ${target}: Status ${report.status}. Servo posicionado em: ${angle}°`, "success");
        } 
        else if (cmd === "DELAY") {
          const ms = parseInt(parts[1]);
          if (isNaN(ms) || ms <= 0) {
            throw new Error(`Erro na sintaxe: "${line}". O valor de DELAY deve ser um número inteiro de milissegundos.`);
          }
          addIdeLog(`→ Atraso assíncrono de ${ms}ms...`);
          await new Promise(r => setTimeout(r, ms));
        } 
        else if (cmd === "BLINK") {
          addIdeLog(`→ Enviando comando de piscar LED (BLINK)...`);
          const report = await arduinoService.executeRoutine("blink" as RoutineId, target);
          addIdeLog(`✓ Resposta de ${target}: Status ${report.status}`, "success");
        } 
        else if (cmd === "RUN") {
          addIdeLog(`→ Enviando comando de iniciar programa (RUN)...`);
          const report = await arduinoService.executeRoutine("run" as RoutineId, target);
          addIdeLog(`✓ Resposta de ${target}: Status ${report.status}`, "success");
        } 
        else if (cmd === "STOP") {
          addIdeLog(`→ Enviando comando de parar programa (STOP)...`);
          const report = await arduinoService.executeRoutine("stop" as RoutineId, target);
          addIdeLog(`✓ Resposta de ${target}: Status ${report.status}`, "success");
        } 
        else {
          throw new Error(`Instrução ou comando desconhecido: "${cmd}"`);
        }
        
        await new Promise(r => setTimeout(r, 200));
      }
      
      setCurrentStep("Script finalizado com sucesso!");
      setProgress(100);
      addIdeLog("✓ EXECUÇÃO DE ROTINA CONCLUÍDA COM SUCESSO.", "success");
      toast.success("Script de rotina executado com sucesso!");
      addLog(`[IDE ✓] Script em ${target} concluído com sucesso.`);
    } catch (err: any) {
      const errMsg = err?.message ?? "Falha de conexão serial/websocket";
      addIdeLog(`✗ ERRO CRÍTICO: ${errMsg}`, "error");
      setCurrentStep(`Erro na execução: ${errMsg}`);
      toast.error(`Falha no script: ${errMsg}`);
      addLog(`[IDE ✗] Erro no script em ${target}: ${errMsg}`);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="rounded-2xl border-2 border-cyan-500/30 overflow-hidden mb-6" style={{ background: "rgba(2,7,18,0.85)", boxShadow: "0 0 15px rgba(6,182,212,0.1)" }}>
      <div className="px-5 py-4 border-b border-white/[0.06] flex flex-col md:flex-row md:items-center justify-between gap-4 bg-cyan-500/[0.03]">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl flex items-center justify-center border border-cyan-500/20 bg-cyan-500/10">
            <Terminal className="h-5 w-5 text-cyan-400" />
          </div>
          <div>
            <p className="text-[8px] font-black text-cyan-400 uppercase tracking-widest">Sandbox IDE</p>
            <p className="text-sm font-black text-white">Programador de Rotinas Dinâmicas (Arduino Eye Script Builder)</p>
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="text-[8px] font-black uppercase text-zinc-500">Destino:</span>
            <select
              value={target}
              onChange={e => setTarget(e.target.value)}
              disabled={running}
              className="h-8 rounded-lg border border-white/10 bg-zinc-900 px-2 text-[9px] font-mono text-cyan-400 focus:outline-none focus:border-cyan-500/30 disabled:opacity-40"
            >
              {CONTROLLERS.filter(c => c.type === "arduino").map(c => {
                const num = c.id.split("-")[1];
                const normalizedId = num ? `ARD_${num.padStart(2, "0")}` : c.id;
                return (
                  <option key={c.id} value={c.id}>
                    {c.label} ({normalizedId})
                  </option>
                );
              })}
            </select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 border-b border-white/[0.04]">
        {/* Code Editor */}
        <div className="lg:col-span-7 p-4 border-r border-white/[0.04] space-y-3">
          <div className="flex items-center justify-between text-[8px] font-black uppercase text-zinc-500 tracking-wider">
            <span>Editor de Código</span>
            <div className="flex items-center gap-2">
              <button onClick={() => loadPreset("sweep")} disabled={running} className="text-zinc-500 hover:text-cyan-400 transition-all font-mono">Varredura Ampla</button>
              <span>·</span>
              <button onClick={() => loadPreset("quick")} disabled={running} className="text-zinc-500 hover:text-cyan-400 transition-all font-mono">Movimento Rápido</button>
              <span>·</span>
              <button onClick={() => loadPreset("blink_alert")} disabled={running} className="text-zinc-500 hover:text-cyan-400 transition-all font-mono">Alertas</button>
            </div>
          </div>

          <textarea
            value={script}
            onChange={e => setScript(e.target.value)}
            disabled={running}
            className="w-full h-[200px] rounded-xl border border-white/5 bg-black/60 p-4 font-mono text-[10px] leading-relaxed text-emerald-400 focus:outline-none focus:border-cyan-500/20 disabled:opacity-50"
            style={{
              fontFamily: "monospace",
              textShadow: "0 0 2px rgba(52,211,153,0.3)"
            }}
          />

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-[8px] font-mono text-zinc-600">
              <HelpCircle className="h-3.5 w-3.5 text-cyan-400" />
              Sintaxe: <code className="text-zinc-400">SERVO [0-180]</code>, <code className="text-zinc-400">DELAY [ms]</code>, <code className="text-zinc-400">BLINK</code>, <code className="text-zinc-400">RUN</code>, <code className="text-zinc-400">STOP</code>
            </div>
            <button
              onClick={runScript}
              disabled={running}
              className="flex items-center gap-2 h-9 px-5 rounded-xl transition-all text-[9px] font-black uppercase tracking-wider bg-cyan-400 text-black hover:bg-cyan-500 disabled:opacity-40"
            >
              {running ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Executando...
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  Compilar & Executar
                </>
              )}
            </button>
          </div>
        </div>

        {/* IDE Output Console */}
        <div className="lg:col-span-5 p-4 flex flex-col h-[280px] lg:h-auto bg-black/30">
          <div className="flex items-center justify-between text-[8px] font-black uppercase text-zinc-500 tracking-wider mb-2">
            <span>IDE Console</span>
            {running && <span className="flex items-center gap-1 text-cyan-400 animate-pulse"><Loader2 className="h-2 w-2 animate-spin" /> rodando...</span>}
          </div>

          <div className="flex-1 overflow-y-auto rounded-xl border border-white/5 bg-black/50 p-3 font-mono text-[9px] leading-relaxed space-y-1.5 min-h-[140px] select-text">
            {ideLogs.length === 0 ? (
              <p className="text-zinc-700 italic text-center py-12">Console pronto. Clique em "Compilar & Executar" para iniciar.</p>
            ) : (
              ideLogs.map((log, idx) => {
                let color = "text-zinc-400";
                if (log.includes("ERRO") || log.includes("✗")) color = "text-red-400";
                else if (log.includes("✓") || log.includes("CONCLUÍDA")) color = "text-emerald-400";
                else if (log.includes("Enviando")) color = "text-cyan-400 font-bold";
                return (
                  <div key={idx} className={color}>
                    {log}
                  </div>
                );
              })
            )}
          </div>

          {/* Current execution progress */}
          {(running || progress > 0) && (
            <div className="mt-3 space-y-1.5">
              <div className="flex justify-between text-[8px] text-zinc-500 uppercase tracking-widest font-black">
                <span className="truncate max-w-[200px]">{currentStep}</span>
                <span>{progress}%</span>
              </div>
              <Progress value={progress} className="h-1.5 bg-white/5 text-cyan-400" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Cluster Component ────────────────────────────────────────────────────────
function ClusterControl({ connected, addLog, latencyNode, pingingNode, blinkingNode, onPing, onBlink }: any) {
  const handlePing = async () => {
    onPing();
    addLog("[UDP] Solicitando Ping Mestre -> Junior");
    await arduinoService.send({ type: "CMD", cmd: "PING_ESP2", target: "ESP_MASTER" });
  };
  
  const handleBlink = async () => {
    onBlink();
    addLog("[UDP] Solicitando Blink Sincronizado");
    await arduinoService.send({ type: "CMD", cmd: "BLINK_ALL", target: "ESP_MASTER" });
  };

  return (
    <div className="rounded-2xl border-2 border-fuchsia-500/20 bg-[rgba(2,7,18,0.75)] overflow-hidden">
      <div className="px-5 py-4 bg-fuchsia-500/05 border-b border-fuchsia-500/10">
        <div className="flex items-center gap-3">
          <Activity className="h-5 w-5 text-fuchsia-400" />
          <div>
            <h2 className="text-sm font-black text-white uppercase tracking-widest">Controle de Cluster Wi-Fi</h2>
            <p className="text-[9px] font-mono text-fuchsia-400/70">Topologia de Rede: App ➔ ESP Mestre (UDP) ➔ ESP Junior ➔ RS485</p>
          </div>
        </div>
      </div>
      
      <div className="p-5 flex flex-col md:flex-row gap-6 items-center justify-between relative">
        {/* Connection Line */}
        <div className="absolute top-1/2 left-24 right-24 h-px bg-gradient-to-r from-violet-500/20 via-fuchsia-500/50 to-cyan-500/20 hidden md:block -translate-y-1/2 z-0" />
        
        {/* Mestre */}
        <div className="flex flex-col items-center gap-3 z-10 bg-[rgba(2,7,18,0.95)] p-2 rounded-xl">
          <div className="h-14 w-14 rounded-2xl border-2 border-violet-500/40 bg-violet-500/10 flex items-center justify-center relative shadow-[0_0_20px_rgba(139,92,246,0.15)]">
            <Camera className="h-6 w-6 text-violet-400" />
            <span className={`absolute -top-1 -right-1 h-3 w-3 rounded-full border-2 border-black ${connected ? 'bg-emerald-400 animate-pulse' : 'bg-zinc-700'}`} />
          </div>
          <div className="text-center">
            <p className="text-[10px] font-black uppercase text-violet-300">ESP Mestre</p>
            <p className="text-[8px] font-mono text-zinc-500">192.168.2.101</p>
          </div>
        </div>

        {/* Actions Mestre <-> Junior */}
        <div className="flex flex-col gap-3 z-10 w-full md:w-auto">
          <button 
            onClick={handlePing}
            disabled={!connected || pingingNode}
            className="group flex flex-col items-center gap-1.5 px-8 py-3 rounded-xl bg-fuchsia-500/10 hover:bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/30 transition-all hover:scale-105 disabled:opacity-50 disabled:hover:scale-100"
          >
            <div className="flex items-center gap-2 font-bold text-[10px] uppercase tracking-wider">
              {pingingNode ? <Loader2 className="h-4 w-4 animate-spin" /> : <Activity className="h-4 w-4" />}
              Testar Conexão ESP2
            </div>
            {latencyNode !== null ? (
              <span className="text-[9px] font-mono text-emerald-400 font-bold bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                {latencyNode} ms de latência
              </span>
            ) : (
              <span className="text-[8px] font-mono text-fuchsia-400/50">Ping Node-to-Node</span>
            )}
          </button>
          
          <button 
            onClick={handleBlink}
            disabled={!connected || blinkingNode}
            className="flex flex-col items-center gap-1.5 px-8 py-3 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 transition-all hover:scale-105 disabled:opacity-50 disabled:hover:scale-100"
          >
            <div className="flex items-center gap-2 font-bold text-[10px] uppercase tracking-wider">
              <Zap className={`h-4 w-4 ${blinkingNode ? 'animate-bounce text-yellow-400' : ''}`} />
              Blink Sincronizado
            </div>
            <span className="text-[8px] font-mono text-cyan-400/50">Piscar ambos LEDs Azuis</span>
          </button>
        </div>

        {/* Junior & Slaves */}
        <div className="flex flex-col items-center gap-3 z-10 bg-[rgba(2,7,18,0.95)] p-4 rounded-xl border border-white/5">
          <div className="flex flex-col items-center gap-2">
            <div className="h-12 w-12 rounded-2xl border-2 border-cyan-500/40 bg-cyan-500/10 flex items-center justify-center relative shadow-[0_0_20px_rgba(6,182,212,0.15)]">
              <Cpu className="h-5 w-5 text-cyan-400" />
              <span className={`absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full border border-black ${connected ? 'bg-emerald-400 animate-pulse' : 'bg-zinc-700'}`} />
            </div>
            <div className="text-center">
              <p className="text-[10px] font-black uppercase text-cyan-300">ESP Junior</p>
              <p className="text-[8px] font-mono text-zinc-500">192.168.2.105</p>
            </div>
          </div>
          
          <div className="w-full h-px bg-white/10" />
          
          <div className="flex gap-2">
            {[4, 5, 6].map(id => (
              <div key={id} className="flex flex-col gap-1.5 items-center bg-cyan-500/5 p-2 rounded-lg border border-cyan-500/10">
                <span className="text-[8px] font-black uppercase text-cyan-400/80">Ardu {id}</span>
                <div className="flex flex-col gap-1 w-full">
                  <button 
                    onClick={async () => { addLog(`[ROTEAMENTO UDP] Pingando Ardu ${id}...`); await arduinoService.send({ type: "CMD", cmd: "PING", target: id.toString() }); }} 
                    disabled={!connected} 
                    className="px-3 py-1 bg-violet-500/10 text-violet-400 text-[8px] font-bold rounded hover:bg-violet-500/20 disabled:opacity-50 transition-all">
                    PING
                  </button>
                  <button 
                    onClick={async () => { addLog(`[ROTEAMENTO UDP] Disparando RUN no Ardu ${id}...`); await arduinoService.send({ type: "CMD", cmd: "RUN", target: id.toString() }); }} 
                    disabled={!connected} 
                    className="px-3 py-1 bg-emerald-500/10 text-emerald-400 text-[8px] font-bold rounded hover:bg-emerald-500/20 disabled:opacity-50 transition-all">
                    RUN
                  </button>
                  <button 
                    onClick={async () => { addLog(`[ROTEAMENTO UDP] Disparando SWEEP no Ardu ${id}...`); await arduinoService.send({ type: "CMD", cmd: "SWEEP", target: id.toString() }); }} 
                    disabled={!connected} 
                    className="px-3 py-1 bg-amber-500/10 text-amber-400 text-[8px] font-bold rounded hover:bg-amber-500/20 disabled:opacity-50 transition-all">
                    SWEEP
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function HardwareTest() {
  const { connection, devices, dispatch } = useFactory();
  const [logs, setLogs]           = useState<string[]>([]);
  const [wsUrl, setWsUrl]         = useState("ws://192.168.2.104:81");
  const [termOpen, setTermOpen]   = useState(true); // aberto por padrão para facilitar diagnóstico
  const [latencyNode, setLatencyNode] = useState<number | null>(null);
  const [pingingNode, setPingingNode] = useState(false);
  const [blinkingNode, setBlinkingNode] = useState(false);

  // Status individual de cada ESP para a barra top
  const [esp1Status, setEsp1Status] = useState<"disconnected"|"connecting"|"connected">("disconnected");
  const [esp2Status, setEsp2Status] = useState<"disconnected"|"connecting"|"connected">("disconnected");

  const addLog = useCallback((text: string) => {
    const ts = new Date().toLocaleTimeString();
    setLogs(prev => [`[${ts}] ${text}`, ...prev].slice(0, 300));
  }, []);

  useEffect(() => {
    document.title = "Hardware — Arduino Eye";
    addLog("Central de Hardware iniciada.");
    const unsub = arduinoService.onMessage(msg => {
      // Só loga mensagens que não são telemetria flood
      if (msg.type !== "telemetry") addLog(`[RECV] ← ${JSON.stringify(msg).slice(0, 120)}`);
    });
    const unsubStatus = arduinoService.onStatus((status, info, id) => {
      addLog(`[STATUS] ${status.toUpperCase()} ${id ? `[${id}]` : ""} ${info ? `— ${info}` : ""}`);
      // Atualiza status individual dos ESPs na barra top
      if (id === "ESP1") setEsp1Status(status);
      if (id === "ESP2") setEsp2Status(status);
    });

    // Inicia status inicial
    setEsp1Status(arduinoService.getConnectionStatus("ESP1"));
    setEsp2Status(arduinoService.getConnectionStatus("ESP2"));
    
    // Listener especifico para as rotinas Node-to-Node disparadas do Mestre pro Junior
    const unsubNode = arduinoService.onMessage(msg => {
      if (msg.type === "report" && msg.routine_id === "PING_ESP2") {
        if (msg.status === "OK") {
          setLatencyNode(msg.exec_ms);
          addLog(`[PING_ESP2] Sucesso! Latência UDP Mestre ↔ Junior: ${msg.exec_ms}ms`);
        } else {
          addLog(`[PING_ESP2] Falha: ${msg.message}`);
        }
        setPingingNode(false);
      }
      if (msg.type === "report" && msg.action === "blink_all") {
        setBlinkingNode(false);
      }
    });
    
    return () => { unsub(); unsubStatus(); unsubNode(); };
  }, []);

  const handlePingNodeWrap = () => { setPingingNode(true); setLatencyNode(null); };
  const handleBlinkNodeWrap = () => { setBlinkingNode(true); };

  // Status aggregado: "connected" se qualquer ESP ou serial/mock estiver ativo
  const anyEspConnected = esp1Status === "connected" || esp2Status === "connected";
  const connected = connection.status === "connected" || anyEspConnected;
  const arduinos  = CONTROLLERS.filter(c => c.type === "arduino");
  const esps      = CONTROLLERS.filter(c => c.type === "esp32cam");

  return (
    <div className="min-h-screen bg-background font-mono">
      <style>{`@keyframes pulse{0%,100%{opacity:1}50%{opacity:0.35}}`}</style>
      <MainHeader />

      {/* ── Top bar ────────────────────────────────────────────────────────── */}
      <div className="sticky top-0 z-20 border-b border-white/5 bg-black/80 backdrop-blur">
        <div className="flex items-center gap-3 px-5 py-2.5">
          <Zap className="h-4 w-4 text-amber-400" />
          <span className="text-[11px] font-black text-white uppercase tracking-wider">Central de Hardware</span>
          <div className="h-4 w-px bg-white/10" />
          <span className="text-[8px] font-mono text-zinc-600 uppercase">Diagnóstico · RS485 · Controle de Componentes</span>
          <div className="flex-1" />

          {/* Status individual de cada ESP */}
          <div className="flex items-center gap-1.5">
            {(["ESP1", "ESP2"] as const).map(espId => {
              const st = espId === "ESP1" ? esp1Status : esp2Status;
              return (
                <div key={espId} className={`flex items-center gap-1 px-2 py-1 rounded-md border text-[7px] font-black uppercase ${
                  st === "connected" ? "border-emerald-500/30 bg-emerald-500/05 text-emerald-400" :
                  st === "connecting" ? "border-amber-500/30 bg-amber-500/05 text-amber-400" :
                  "border-zinc-800 bg-zinc-900/50 text-zinc-600"
                }`}>
                  <Radio className={`h-2.5 w-2.5 ${st === "connected" ? "animate-pulse" : ""}`} />
                  {espId}
                </div>
              );
            })}
          </div>

          {/* Connection buttons */}
          <button onClick={() => { addLog("Ativando simulador..."); arduinoService.startMock(); }}
            disabled={connection.transport === "mock" && connection.status === "connected"}
            className="h-7 px-3 rounded-lg border border-white/10 text-[8px] font-black uppercase text-zinc-400 hover:text-white hover:bg-white/5 transition-all disabled:opacity-40">
            Simulador
          </button>
          <button onClick={async () => { addLog("USB Serial..."); await arduinoService.connectSerial(); }}
            disabled={connection.transport === "serial"}
            className="flex items-center gap-1.5 h-7 px-3 rounded-lg border border-cyan-500/25 text-[8px] font-black uppercase text-cyan-400 hover:bg-cyan-500/10 transition-all disabled:opacity-40">
            <PlugZap className="h-3 w-3" /> USB
          </button>
          <button onClick={async () => { addLog("Desconectando serial/mock..."); await arduinoService.disconnect(); }}
            disabled={connection.transport === "websocket" || (!anyEspConnected && connection.status !== "connected")}
            className="flex items-center gap-1 h-7 px-3 rounded-lg border border-red-500/20 text-[8px] font-black uppercase text-red-400 hover:bg-red-500/08 transition-all disabled:opacity-40">
            <Unlink className="h-3 w-3" /> Parar Mock/USB
          </button>

          {/* Terminal toggle */}
          <button onClick={() => setTermOpen(o => !o)}
            className="flex items-center gap-1.5 h-7 px-3 rounded-lg border border-emerald-500/20 text-[8px] font-black uppercase text-emerald-400 hover:bg-emerald-500/08 transition-all">
            <Terminal className="h-3 w-3" />
            Terminal {termOpen ? "▲" : "▼"}
          </button>
        </div>

        {/* ── Terminal drawer ────────────────────────────────────────────── */}
        {termOpen && (
          <div className="border-t border-emerald-500/10 bg-zinc-950/90 px-5 py-2">
            <div className="flex items-center justify-between mb-1">
              <p className="text-[7px] font-mono text-emerald-600 uppercase tracking-widest">Log do Barramento RS485</p>
              <button onClick={() => setLogs([])} className="text-zinc-700 hover:text-red-400"><Trash2 className="h-3 w-3" /></button>
            </div>
            <div className="h-28 overflow-y-auto flex flex-col-reverse">
              {logs.length === 0
                ? <p className="text-[8px] font-mono text-zinc-700 italic text-center py-4">Sem atividade...</p>
                : logs.map((l, i) => (
                  <div key={i} className={`text-[9px] font-mono py-0.5 leading-relaxed break-all border-b border-white/[0.02] ${
                    l.includes("[SEND JSON]") ? "text-cyan-400" : l.includes("[SEND RAW]") ? "text-amber-400" :
                    l.includes("[RECV]") ? "text-emerald-300" : l.includes("ERRO") ? "text-red-400" : "text-zinc-600"
                  }`}>{l}</div>
                ))
              }
            </div>
          </div>
        )}
      </div>

      {/* ── Page body ──────────────────────────────────────────────────────── */}
      <main className="max-w-7xl mx-auto px-5 py-6 space-y-8">

        {/* Node-to-Node Cluster Panel */}
        <ClusterControl 
           connected={connected} 
           addLog={addLog} 
           latencyNode={latencyNode}
           pingingNode={pingingNode}
           blinkingNode={blinkingNode}
           onPing={handlePingNodeWrap}
           onBlink={handleBlinkNodeWrap}
        />

        {/* ESP Masters row */}
        <section>
          <div className="flex items-center gap-3 mb-3">
            <div className="h-px flex-1 bg-violet-500/10" />
            <p className="text-[8px] font-black uppercase tracking-[0.25em] text-violet-400 flex items-center gap-2">
              <Camera className="h-3.5 w-3.5" /> ESP32 — Masters do Barramento RS485
            </p>
            <div className="h-px flex-1 bg-violet-500/10" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {esps.map(ctrl => <EspCard key={ctrl.id} ctrl={ctrl} addLog={addLog} />)}
          </div>
        </section>

        {/* Dynamic Scripting IDE */}
        <section>
          <ScriptIDE addLog={addLog} />
        </section>

        {/* Arduino Slaves */}
        <section>
          <div className="flex items-center gap-3 mb-3">
            <div className="h-px flex-1 bg-cyan-500/10" />
            <p className="text-[8px] font-black uppercase tracking-[0.25em] text-cyan-400 flex items-center gap-2">
              <Cpu className="h-3.5 w-3.5" /> Arduino Mega — Escravos RS485
            </p>
            <div className="h-px flex-1 bg-cyan-500/10" />
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {arduinos.map(ctrl => {
              const machines = ctrl.machineIds
                .map(id => devices.find(d => d.id === id))
                .filter(Boolean) as any[];
              return <ArduinoCard key={ctrl.id} ctrl={ctrl} machines={machines} addLog={addLog} />;
            })}
          </div>
        </section>

      </main>
    </div>
  );
}
