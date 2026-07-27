import { useEffect, useState, useMemo, useCallback } from "react";
import { Link } from "react-router-dom";
import { MainHeader } from "@/components/layout/MainHeader";
import { ProductionChart } from "@/components/dashboard/ProductionChart";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Activity, AlertTriangle, CheckCircle2, ChevronRight,
  Clock, Cpu, Target, TrendingUp, Wifi, WifiOff, Zap, ArrowRight,
  Loader2, Lightbulb
} from "lucide-react";
import { useFactory, type Device, type DeviceStatus } from "@/store/factoryStore";
import { SECTIONS } from "@/data/devices";
import { arduinoService } from "@/services/arduino";

// ─── Helpers ─────────────────────────────────────────────────────────────────
const STATUS_CONFIG: Record<DeviceStatus, { label: string; color: string; bg: string; ring: string; dot: string }> = {
  running:     { label: "OPERANDO",    color: "text-emerald-400", bg: "bg-emerald-500/10", ring: "ring-emerald-500/40", dot: "bg-emerald-400" },
  idle:        { label: "STAND-BY",    color: "text-slate-400",   bg: "bg-slate-500/10",   ring: "ring-slate-500/30",   dot: "bg-slate-400" },
  warning:     { label: "ATENÇÃO",     color: "text-amber-400",   bg: "bg-amber-500/10",   ring: "ring-amber-500/40",   dot: "bg-amber-400 animate-pulse" },
  fault:       { label: "FALHA",       color: "text-red-400",     bg: "bg-red-500/10",     ring: "ring-red-500/50",     dot: "bg-red-400 animate-ping" },
  maintenance: { label: "MANUTENÇÃO",  color: "text-violet-400",  bg: "bg-violet-500/10",  ring: "ring-violet-500/40",  dot: "bg-violet-400" },
  offline:     { label: "OFF-LINE",    color: "text-zinc-600",    bg: "bg-zinc-800/50",    ring: "ring-zinc-700/30",    dot: "bg-zinc-600" },
};

function DeviceCard({ device }: { device: Device }) {
  const cfg = STATUS_CONFIG[device.status];
  const criticalSensor = device.sensors.find(s => s.status === "error");
  const warnSensor = device.sensors.find(s => s.status === "warning");
  const primarySensor = criticalSensor ?? warnSensor ?? device.sensors[0];

  return (
    <Link to={`/devices/${device.id}`} className="group">
      <div className={`relative rounded-xl border ring-1 ${cfg.ring} ${cfg.bg} p-4 h-full transition-all duration-200 hover:scale-[1.02] hover:shadow-lg hover:shadow-black/30 cursor-pointer overflow-hidden`}>
        {/* Subtle scanline overlay */}
        <div className="absolute inset-0 bg-scanline opacity-[0.015] pointer-events-none" />
        
        {/* Header */}
        <div className="flex items-start justify-between mb-3">
          <div className="flex-1 min-w-0">
            <p className="text-[10px] font-black font-mono uppercase tracking-[0.25em] text-zinc-500 mb-0.5">{device.id}</p>
            <p className="text-sm font-bold text-white/90 leading-tight truncate">{device.name}</p>
          </div>
          <div className={`flex items-center gap-1.5 px-2 py-1 rounded-full text-[9px] font-black uppercase tracking-wider ${cfg.bg} ring-1 ${cfg.ring} ml-2 flex-none`}>
            <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
            <span className={cfg.color}>{cfg.label}</span>
          </div>
        </div>

        {/* Primary Sensor Value */}
        {primarySensor && (
          <div className="flex items-baseline gap-2 mb-3">
            <span className={`text-2xl font-black font-mono tracking-tight ${primarySensor.status === "error" ? "text-red-400" : primarySensor.status === "warning" ? "text-amber-400" : "text-white"}`}>
              {typeof primarySensor.value === "number" ? primarySensor.value.toFixed(primarySensor.unit === "°C" || primarySensor.unit === "bar" ? 1 : 0) : "—"}
            </span>
            <span className="text-xs font-mono text-zinc-500 uppercase">{primarySensor.unit}</span>
            <span className="text-[10px] text-zinc-600 truncate ml-auto">{primarySensor.name}</span>
          </div>
        )}

        {/* Sensor Status Dots */}
        <div className="flex items-center gap-1.5 mb-3">
          {device.sensors.map(s => (
            <div key={s.id} title={`${s.name}: ${s.value} ${s.unit}`}
              className={`h-2 w-2 rounded-full flex-none ${s.status === "error" ? "bg-red-400 animate-pulse" : s.status === "warning" ? "bg-amber-400" : "bg-emerald-400/60"}`} />
          ))}
          <span className="text-[9px] text-zinc-600 ml-1">{device.sensors.length} sensores</span>
        </div>

        {/* Mode + Actuators */}
        <div className="flex items-center justify-between pt-2 border-t border-white/5">
          <span className={`text-[9px] font-black font-mono uppercase tracking-wider ${device.mode === "auto" ? "text-sky-400" : "text-violet-400"}`}>
            {device.mode === "auto" ? "AUTO" : "MANUAL"}
          </span>
          <span className="text-[9px] text-zinc-600 font-mono">{device.actuators.length} atuadores</span>
          <ChevronRight className="h-3 w-3 text-zinc-600 group-hover:text-zinc-300 transition-colors" />
        </div>
      </div>
    </Link>
  );
}

function KPICard({ label, value, unit, color, icon: Icon, sublabel }: {
  label: string; value: number; unit?: string; color: string; icon: any; sublabel?: string;
}) {
  return (
    <Card className={`glass-cyber border-white/10 overflow-hidden relative`}>
      <div className={`absolute top-0 left-0 w-1 h-full ${color}`} />
      <CardContent className="p-5">
        <div className="flex items-start justify-between mb-2">
          <p className="text-[10px] font-black uppercase tracking-[0.25em] text-zinc-400">{label}</p>
          <Icon className={`h-4 w-4 ${color.replace("bg-", "text-")}`} />
        </div>
        <div className={`text-4xl font-black font-mono tracking-tight ${color.replace("bg-", "text-")}`}>
          {value.toFixed(1)}<span className="text-lg ml-1 font-bold opacity-60">{unit}</span>
        </div>
        {sublabel && <p className="text-[10px] font-mono text-zinc-500 mt-1 uppercase tracking-wider">{sublabel}</p>}
        <Progress value={value} className="h-1 mt-3 bg-white/5" />
      </CardContent>
    </Card>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
const Index = () => {
  const { devices, alarms, kpis, production, connection, control } = useFactory();
  const [now, setNow] = useState(new Date());
  const connectWebSocket = useCallback((customUrl?: string) => {
    arduinoService.connectWS("ESP_MASTER", customUrl || "ws://192.168.2.104:81");
  }, []);
  const [wsUrl, setWsUrl] = useState(() => {
    const saved = localStorage.getItem("arduino_ws_url");
    if (saved && (saved.includes("192.168.2.100") || saved.includes("192.168.2.101"))) {
      const migrated = saved.replace(/192\.168\.2\.10[01]/, "192.168.2.104");
      localStorage.setItem("arduino_ws_url", migrated);
      return migrated;
    }
    return saved || "ws://192.168.2.104:81";
  });
  const [blinking, setBlinking] = useState(false);

  useEffect(() => {
    document.title = "SCADA Industrial — Monitor Geral";
    const iv = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(iv);
  }, []);

  const handleConnect = () => {
    localStorage.setItem("arduino_ws_url", wsUrl);
    arduinoService.connectWS(wsUrl);
  };

  const handleDisconnect = () => {
    arduinoService.disconnect();
  };

  const handleBlink = async () => {
    setBlinking(true);
    await arduinoService.send({ type: "CMD", cmd: "ON", target: "ESP_MASTER", req_id: `on-${Date.now()}` });
    setTimeout(() => setBlinking(false), 5000);
  };

  const statusCounts = useMemo(() => ({
    running: devices.filter(d => d.status === "running").length,
    warning: devices.filter(d => d.status === "warning").length,
    fault: devices.filter(d => d.status === "fault").length,
    idle: devices.filter(d => d.status === "idle").length,
  }), [devices]);

  const criticalAlarms = alarms.active.filter(a => a.level === "critical" && !a.acknowledged);
  const shiftProgress = production.shiftTarget > 0 ? Math.min(100, (production.partsProduced / production.shiftTarget) * 100) : 0;

  return (
    <div className="min-h-screen bg-background relative">
      <div className="pointer-events-none fixed inset-0 z-0 bg-scanline opacity-[0.02]" />
      <MainHeader />

      <main className="container mx-auto px-4 py-6 relative z-10 space-y-6">
        <h1 className="sr-only">SCADA Industrial — Monitor Geral em Tempo Real</h1>

        {/* ── Critical Alarm Banner ─────────────────────────────────────────── */}
        {criticalAlarms.length > 0 && (
          <div className="rounded-xl border-2 border-red-500/60 bg-red-500/10 p-4 flex items-center gap-4 animate-pulse">
            <AlertTriangle className="h-6 w-6 text-red-400 flex-none" />
            <div className="flex-1">
              <p className="text-sm font-black text-red-400 uppercase tracking-wider">
                {criticalAlarms.length} ALARME(S) CRÍTICO(S) ATIVO(S)
              </p>
              <p className="text-xs text-red-300/70 font-mono mt-0.5">
                {criticalAlarms[0]?.message} — {criticalAlarms[0]?.deviceName ?? criticalAlarms[0]?.deviceId}
              </p>
            </div>
            <Link to="/alarms" className="text-[10px] font-black uppercase tracking-widest text-red-400 hover:text-red-300 border border-red-500/40 px-3 py-1.5 rounded-lg transition-colors">
              VER ALARMES →
            </Link>
          </div>
        )}

        {/* ── Top Bar: Connection + Time + Quick Stats ─────────────────────── */}
        <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl border border-primary/20 bg-black/35 backdrop-blur-md shadow-lg shadow-black/20 relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-r from-primary/5 to-transparent pointer-events-none" />
          
          <div className="flex flex-wrap items-center gap-6 z-10">
            {/* Connection Display / Form */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                {connection.status === "connected" ? (
                  <Wifi className="h-4 w-4 text-emerald-400 drop-shadow-[0_0_8px_rgba(52,211,153,0.5)]" />
                ) : connection.status === "connecting" ? (
                  <Loader2 className="h-4 w-4 text-amber-400 animate-spin" />
                ) : (
                  <WifiOff className="h-4 w-4 text-zinc-500" />
                )}
                <span className={`text-xs font-black font-mono uppercase tracking-wider ${
                  connection.status === "connected" ? "text-emerald-400" : connection.status === "connecting" ? "text-amber-400" : "text-zinc-500"
                }`}>
                  {connection.status === "connected" ? "ESP32 ONLINE" : connection.status === "connecting" ? "CONECTANDO..." : "OFFLINE"}
                </span>
              </div>

              {/* Visor / Controls */}
              {connection.status === "connected" ? (
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono text-zinc-500 bg-white/5 border border-white/5 px-2 py-0.5 rounded">
                    {connection.info || "ws://192.168.2.100:81"}
                  </span>
                  
                  {/* Blink Test Button */}
                  <button 
                    onClick={handleBlink} 
                    disabled={blinking}
                    className={`flex items-center gap-1.5 h-7 px-2.5 rounded-lg border text-[9px] font-black uppercase tracking-wider transition-all ${
                      blinking 
                        ? "border-amber-400 bg-amber-400/10 text-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.3)]" 
                        : "border-primary/30 bg-primary/5 text-primary hover:bg-primary/15"
                    }`}
                  >
                    <Lightbulb className="h-3.5 w-3.5" />
                    ON (5s)
                  </button>

                  <button 
                    onClick={handleDisconnect}
                    className="h-7 px-2.5 rounded-lg border border-red-500/30 bg-red-500/5 hover:bg-red-500/15 text-red-400 transition-all text-[9px] font-black uppercase"
                  >
                    Desconectar
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <input
                    value={wsUrl}
                    onChange={e => setWsUrl(e.target.value)}
                    disabled={connection.status === "connecting"}
                    className="h-7 w-44 rounded-lg border border-white/10 bg-black/60 px-2.5 text-[10px] font-mono text-zinc-300 focus:outline-none focus:border-primary/50 disabled:opacity-50"
                    placeholder="ws://192.168.2.102:81"
                  />
                  <button 
                    onClick={handleConnect}
                    disabled={connection.status === "connecting"}
                    className="h-7 px-3 rounded-lg border border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 transition-all text-[9px] font-black uppercase disabled:opacity-50"
                  >
                    {connection.status === "connecting" ? "Conectando..." : "Conectar"}
                  </button>
                </div>
              )}
            </div>

            {/* Status counts badge row */}
            <div className="hidden md:flex items-center gap-3 text-[10px] font-mono text-zinc-500 border-l border-white/5 pl-6">
              <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> {statusCounts.running} rodando</span>
              <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" /> {statusCounts.warning} atenção</span>
              <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-red-400 animate-ping" /> {statusCounts.fault} falha</span>
              <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-zinc-500" /> {statusCounts.idle} stand-by</span>
            </div>
          </div>
          
          <div className="text-right z-10">
            <p className="text-xs font-black font-mono text-white/70 tabular-nums">{now.toLocaleTimeString()}</p>
            <p className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider">{now.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "short" })}</p>
          </div>
        </div>

        {/* ── KPI Row ──────────────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <KPICard label="OEE" value={kpis.oee} unit="%" color="bg-cyan-500" icon={Activity} sublabel="Eficiência Global" />
          <KPICard label="Disponibilidade" value={kpis.availability} unit="%" color="bg-emerald-500" icon={CheckCircle2} sublabel="Disponibilidade" />
          <KPICard label="Performance" value={kpis.performance} unit="%" color="bg-amber-500" icon={TrendingUp} sublabel="Performance" />
          <KPICard label="Qualidade" value={kpis.quality} unit="%" color="bg-violet-500" icon={Zap} sublabel="Qualidade do Lote" />
        </div>

        {/* ── Produção Live (Monitor Numérico) ─────────────────────────────── */}
        {production.queue && production.queue.length > 0 && (
          <Card className="glass-cyber border-cyan-500/20 overflow-hidden relative">
            <div className="absolute top-0 right-0 h-full w-[20%] bg-gradient-to-l from-cyan-500/[0.01] to-transparent pointer-events-none" />
            <CardHeader className="pb-2 border-b border-white/5 flex flex-row items-center justify-between">
              <CardTitle className="text-[10px] font-black text-cyan-400 uppercase tracking-widest flex items-center gap-2">
                <Package className="h-3.5 w-3.5 text-cyan-400" /> Fila de Produção
              </CardTitle>
              <Link to="/producao" className="text-[9px] font-mono text-cyan-400 hover:underline">
                Gerenciar Fila →
              </Link>
            </CardHeader>
            <CardContent className="p-4 bg-zinc-950/20">
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {production.queue.map((j, idx) => (
                  <div key={j.id} className={`p-3 rounded-xl border flex flex-col justify-between transition-all duration-300 ${
                    j.status === "running" 
                      ? "bg-gradient-to-br from-cyan-950/80 to-black border-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.05)]" 
                      : "bg-zinc-900/90 border-zinc-800"
                  }`}>
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-[10px] font-black text-zinc-500 font-mono uppercase tracking-wider">LOTE #{(idx + 1).toString().padStart(2, '0')}</span>
                      {j.status === "running" && <Activity className="h-3 w-3 text-cyan-400 animate-pulse" />}
                    </div>
                    <div className="flex-1">
                      <p className="text-xs font-bold text-white truncate mb-0.5">{j.name}</p>
                      <p className="text-[9px] font-mono text-zinc-500 uppercase">{j.isSalgado ? "Salgado" : "Pão"}</p>
                    </div>
                    <div className="mt-3 pt-2 border-t border-white/5 flex justify-between items-baseline">
                      <span className="text-[10px] font-mono text-zinc-500">QTD</span>
                      <span className="text-xl font-black font-mono text-white tracking-tight">{j.qty}</span>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* ── Production Summary ─────────────────────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card className="glass-cyber border-white/10">
            <CardHeader className="pb-2">
              <CardTitle className="text-[10px] font-black uppercase tracking-[0.25em] text-zinc-400 flex items-center gap-2">
                <Target className="h-3.5 w-3.5 text-cyan-400" /> Produção do Turno
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-baseline gap-2">
                <span className="text-5xl font-black font-mono tracking-tight text-white">{production.partsProduced}</span>
                <span className="text-zinc-500 font-mono text-sm">/ {production.shiftTarget} pç</span>
              </div>
              <Progress value={shiftProgress} className="h-2 bg-white/5" />
              <div className="flex justify-between text-[10px] font-mono text-zinc-500">
                <span>{shiftProgress.toFixed(1)}% da meta</span>
                <span className="text-red-400">{production.partsRejected} rejeitadas</span>
              </div>
            </CardContent>
          </Card>

          <Card className="glass-cyber border-white/10">
            <CardHeader className="pb-2">
              <CardTitle className="text-[10px] font-black uppercase tracking-[0.25em] text-zinc-400 flex items-center gap-2">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-400" /> Alarmes Ativos
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-baseline gap-2 mb-2">
                <span className={`text-5xl font-black font-mono ${alarms.active.length > 0 ? "text-amber-400" : "text-zinc-600"}`}>
                  {alarms.active.length.toString().padStart(2, "0")}
                </span>
              </div>
              <div className="flex gap-3 text-[10px] font-mono">
                <span className="text-red-400">{alarms.active.filter(a => a.level === "critical").length} críticos</span>
                <span className="text-amber-400">{alarms.active.filter(a => a.level === "warning").length} avisos</span>
                <span className="text-zinc-500">{alarms.active.filter(a => a.acknowledged).length} ack</span>
              </div>
            </CardContent>
          </Card>

          <Card className="glass-cyber border-white/10">
            <CardHeader className="pb-2">
              <CardTitle className="text-[10px] font-black uppercase tracking-[0.25em] text-zinc-400 flex items-center gap-2">
                <Clock className="h-3.5 w-3.5 text-violet-400" /> Ciclo / Takt
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-5xl font-black font-mono tracking-tight text-white tabular-nums">
                {formatTakt(production.shiftStartMs, production.partsProduced)}
              </div>
              <p className="text-[10px] font-mono text-zinc-500 mt-2 uppercase">segundos por peça</p>
            </CardContent>
          </Card>
        </div>

        {/* ── Machines by Section ────────────────────────────────────────── */}
        {SECTIONS.map(section => {
          const sectionDevices = devices.filter(d => d.sectionId === section.id);
          const sectionRunning = sectionDevices.filter(d => d.status === "running").length;
          const sectionFaults = sectionDevices.filter(d => d.status === "fault" || d.status === "warning").length;

          return (
            <section key={section.id} className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-black uppercase tracking-[0.3em] text-zinc-400 flex items-center gap-2">
                  <Cpu className="h-3.5 w-3.5 text-cyan-400" />
                  <span className="text-primary/80">SEC-{section.order}</span> {section.name}
                  <span className="text-zinc-600">({sectionDevices.length})</span>
                </h2>
                <div className="flex items-center gap-3 text-[10px] font-mono">
                  {sectionRunning > 0 && <span className="text-emerald-400">{sectionRunning} rodando</span>}
                  {sectionFaults > 0 && <span className="text-amber-400">{sectionFaults} atenção</span>}
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-3">
                {sectionDevices.map(d => <DeviceCard key={d.id} device={d} />)}
              </div>
            </section>
          );
        })}

        {/* ── Production Chart ──────────────────────────────────────────────── */}
        <section className="rounded-xl border border-white/5 bg-black/30 p-1">
          <div className="bg-black/40 rounded-lg p-5 border border-white/5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xs font-black uppercase tracking-widest text-cyan-400">Produção em Tempo Real</h3>
              <div className="flex items-center gap-2">
                <div className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-ping" />
                <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider">Live Feed</span>
              </div>
            </div>
            <ProductionChart />
          </div>
        </section>
      </main>
    </div>
  );
};

// ─── Helpers ──────────────────────────────────────────────────────────────────
function arduinoTransport(t: string) {
  if (t === "mock") return "Simulador";
  if (t === "websocket") return "WiFi ESP32";
  return "USB Serial";
}

function formatTakt(shiftStartMs: number, produced: number) {
  if (produced === 0) return "—";
  const elapsedSec = (Date.now() - shiftStartMs) / 1000;
  const takt = elapsedSec / produced;
  return takt.toFixed(1);
}

export default Index;
