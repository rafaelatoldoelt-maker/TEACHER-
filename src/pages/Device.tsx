import { useEffect, useMemo } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { MainHeader } from "@/components/layout/MainHeader";
import { SensorChart } from "@/components/dashboard/SensorChart";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Progress } from "@/components/ui/progress";
import {
  ArrowLeft, AlertTriangle, CheckCircle2, Fan, Flame, Gauge,
  Power, Settings, Thermometer, Zap, Activity, ShieldAlert
} from "lucide-react";
import { useFactory, type DeviceStatus, type DeviceActuator, type DeviceSensor } from "@/store/factoryStore";
import { arduinoService } from "@/services/arduino";
import { toast } from "@/components/ui/sonner";
import { DeviceEditor } from "@/components/dashboard/DeviceEditor";
import { useAuth } from "@/store/AuthContext";

const STATUS_COLORS: Record<DeviceStatus, string> = {
  running: "text-emerald-400 border-emerald-500/40 bg-emerald-500/10",
  idle: "text-zinc-400 border-zinc-500/30 bg-zinc-800/40",
  warning: "text-amber-400 border-amber-500/40 bg-amber-500/10",
  fault: "text-red-400 border-red-500/50 bg-red-500/10",
  maintenance: "text-violet-400 border-violet-500/40 bg-violet-500/10",
  offline: "text-zinc-600 border-zinc-700/30 bg-zinc-800/50",
};

const STATUS_LABELS: Record<DeviceStatus, string> = {
  running: "OPERANDO", idle: "STAND-BY", warning: "ATENÇÃO",
  fault: "FALHA", maintenance: "MANUTENÇÃO", offline: "OFF-LINE",
};

const ACTUATOR_ICONS: Record<string, any> = {
  motor: Activity, relay: Power, servo: Settings, valve: Gauge,
  pump: Activity, heater: Flame, fan: Fan, solenoid: Zap,
};

function SensorRow({ sensor }: { sensor: DeviceSensor }) {
  const range = sensor.thresholds.max - sensor.thresholds.min;
  const pct = range > 0 ? Math.max(0, Math.min(100, ((sensor.value - sensor.thresholds.min) / range) * 100)) : 0;

  return (
    <div className={`rounded-xl border p-4 transition-all ${
      sensor.status === "error" ? "border-red-500/40 bg-red-500/5" :
      sensor.status === "warning" ? "border-amber-500/40 bg-amber-500/5" :
      "border-white/5 bg-white/[0.02]"
    }`}>
      <div className="flex items-start justify-between mb-3">
        <div>
          <p className="text-[10px] font-black font-mono uppercase tracking-[0.2em] text-zinc-500">{sensor.id}</p>
          <p className="text-sm font-bold text-white/90">{sensor.name}</p>
        </div>
        <div className="flex items-baseline gap-1.5 ml-4">
          <span className={`text-2xl font-black font-mono tabular-nums ${
            sensor.status === "error" ? "text-red-400" :
            sensor.status === "warning" ? "text-amber-400" : "text-white"
          }`}>
            {sensor.value.toFixed(sensor.unit === "°C" || sensor.unit === "bar" ? 1 : 0)}
          </span>
          <span className="text-xs font-mono text-zinc-500">{sensor.unit}</span>
        </div>
      </div>
      <div className="space-y-1">
        <Progress
          value={pct}
          className={`h-1.5 bg-white/5 ${
            sensor.status === "error" ? "[&>div]:bg-red-400" :
            sensor.status === "warning" ? "[&>div]:bg-amber-400" : "[&>div]:bg-emerald-400"
          }`}
        />
        <div className="flex justify-between text-[9px] font-mono text-zinc-600">
          <span>{sensor.thresholds.min} {sensor.unit}</span>
          <span>{sensor.thresholds.max} {sensor.unit}</span>
        </div>
      </div>
      {sensor.history.length > 1 && (
        <div className="mt-3 h-12">
          <SensorChart data={sensor.history} status={sensor.status} />
        </div>
      )}
    </div>
  );
}

function ActuatorCard({ act, deviceId, running, canControl }: { act: DeviceActuator; deviceId: string; running: boolean; canControl: boolean }) {
  const { dispatch } = useFactory();
  const Icon = ACTUATOR_ICONS[act.type] ?? Power;

  const toggle = () => {
    const newState = !act.active;
    dispatch({ type: "SET_ACTUATOR", payload: { actuatorId: act.id, active: newState } });
    dispatch({ type: "PUSH_LOG", payload: `${deviceId} › ${act.name}: ${newState ? "LIGADO" : "DESLIGADO"} @ ${new Date().toLocaleTimeString()}` });
    arduinoService.send({ type: "cmd", device: deviceId, actuator: act.id, active: newState });
    toast(newState ? `✅ ${act.name} ligado` : `⭕ ${act.name} desligado`);
  };

  const setSpeed = (v: number) => {
    dispatch({ type: "SET_ACTUATOR", payload: { actuatorId: act.id, active: act.active, value: v } });
    arduinoService.send({ type: "cmd", device: deviceId, actuator: act.id, active: act.active, value: v });
  };

  return (
    <div className={`rounded-xl border p-4 transition-all duration-200 ${
      act.active ? "border-cyan-500/40 bg-cyan-500/5" : "border-white/5 bg-white/[0.02]"
    }`}>
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-3">
          <div className={`h-8 w-8 rounded-lg flex items-center justify-center ${act.active ? "bg-cyan-500/20" : "bg-white/5"}`}>
            <Icon className={`h-4 w-4 ${act.active ? "text-cyan-400" : "text-zinc-500"}`} />
          </div>
          <div>
            <p className="text-sm font-bold text-white/90">{act.name}</p>
            <p className="text-[10px] font-mono text-zinc-500 uppercase">{act.type}</p>
          </div>
        </div>
        <Switch
          checked={act.active}
          onCheckedChange={toggle}
          disabled={!running || !canControl}
          className="data-[state=checked]:bg-cyan-500"
        />
      </div>
      {act.value !== undefined && act.active && (
        <div className="space-y-2 pt-2 border-t border-white/5">
          <div className="flex justify-between text-[10px] font-mono text-zinc-400">
            <span>Velocidade</span>
            <span className="text-cyan-400 font-black">{act.value}%</span>
          </div>
          <Slider
            value={[act.value]}
            onValueChange={v => setSpeed(v[0] ?? 0)}
            max={100} step={5}
            className="[&>span]:bg-cyan-500"
          />
        </div>
      )}
    </div>
  );
}

// ─── Device Detail Page ───────────────────────────────────────────────────────
export default function DevicePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { devices, alarms, dispatch, control } = useFactory();
  const { role } = useAuth();
  const device = devices.find(d => d.id === id);
  const canControl = role === "admin" || role === "supervisor";

  useEffect(() => {
    if (device) document.title = `${device.name} — SCADA Industrial`;
  }, [device]);

  const deviceAlarms = useMemo(() =>
    alarms.active.filter(a => a.deviceId === device?.id),
    [alarms.active, device]
  );

  if (!device) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <MainHeader />
        <div className="text-center">
          <p className="text-4xl font-black text-zinc-600 font-mono">404</p>
          <p className="text-zinc-400 mt-2">Dispositivo não encontrado</p>
          <Button onClick={() => navigate("/")} className="mt-4">← Voltar</Button>
        </div>
      </div>
    );
  }

  const cfg = STATUS_COLORS[device.status];
  const sensorErrors = device.sensors.filter(s => s.status === "error").length;
  const sensorWarnings = device.sensors.filter(s => s.status === "warning").length;

  const setDeviceStatus = (status: DeviceStatus) => {
    dispatch({ type: "SET_DEVICE_STATUS", payload: { id: device.id, status } });
    toast(`${device.name}: status → ${STATUS_LABELS[status]}`);
  };

  const setMode = (auto: boolean) => {
    dispatch({ type: "SET_DEVICE_MODE", payload: { id: device.id, mode: auto ? "auto" : "manual" } });
    toast(`${device.name}: modo ${auto ? "AUTOMÁTICO" : "MANUAL"}`);
  };

  return (
    <div className="min-h-screen bg-background relative">
      <div className="pointer-events-none fixed inset-0 z-0 bg-scanline opacity-[0.02]" />
      <MainHeader />

      <main className="container mx-auto px-4 py-6 relative z-10 space-y-6">
        {/* ── Breadcrumb ────────────────────────────────────────────────────── */}
        <div className="flex items-center gap-2">
          <Link to="/" className="text-[10px] font-mono text-zinc-500 hover:text-zinc-300 transition-colors uppercase tracking-wider">
            Monitor
          </Link>
          <span className="text-zinc-700">/</span>
          <span className="text-[10px] font-mono text-zinc-400 uppercase tracking-wider">{device.id}</span>
        </div>

        {/* ── Device Header ─────────────────────────────────────────────────── */}
        <div className="flex flex-col md:flex-row md:items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)} className="h-9 w-9 border border-white/5 flex-none self-start">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-3 mb-1">
              <h1 className="text-2xl font-black tracking-tight text-white">{device.name}</h1>
              <Badge className={`border font-black text-[10px] uppercase tracking-widest px-3 py-1 ${cfg}`}>
                {STATUS_LABELS[device.status]}
              </Badge>
              <Badge variant="outline" className={`border font-black text-[10px] uppercase tracking-widest px-3 py-1 ${device.mode === "auto" ? "text-sky-400 border-sky-500/30" : "text-violet-400 border-violet-500/30"}`}>
                {device.mode === "auto" ? "AUTO" : "MANUAL"}
              </Badge>
            </div>
            <p className="text-xs text-zinc-500 font-mono">{device.id} · {device.description}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {deviceAlarms.length > 0 && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-500/30 bg-red-500/5 text-red-400 text-[10px] font-black uppercase">
                <AlertTriangle className="h-3 w-3" /> {deviceAlarms.length} alarme(s)
              </div>
            )}
            <DeviceEditor device={device} />
            <Button
              variant="outline"
              size="sm"
              className={`text-[10px] font-black uppercase tracking-wider border-sky-500/30 ${device.mode === "auto" ? "text-sky-400 bg-sky-500/5" : "text-zinc-400"}`}
              onClick={() => setMode(device.mode !== "auto")}
            >
              {device.mode === "auto" ? "AUTO" : "MANUAL"}
            </Button>
            <Button
              variant={device.status === "running" ? "outline" : "default"}
              size="sm"
              className="text-[10px] font-black uppercase tracking-wider"
              onClick={() => setDeviceStatus(device.status === "running" ? "idle" : "running")}
            >
              {device.status === "running" ? "PARAR" : "INICIAR"}
            </Button>
          </div>
        </div>

        {/* ── Status Summary ─────────────────────────────────────────────────── */}
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-xl border border-white/5 bg-white/[0.02] p-4 text-center">
            <p className="text-2xl font-black font-mono text-white">{device.sensors.length}</p>
            <p className="text-[10px] font-mono text-zinc-500 uppercase mt-1">Componentes</p>
          </div>
          <div className={`rounded-xl border p-4 text-center ${sensorErrors > 0 ? "border-red-500/30 bg-red-500/5" : "border-white/5 bg-white/[0.02]"}`}>
            <p className={`text-2xl font-black font-mono ${sensorErrors > 0 ? "text-red-400" : "text-zinc-600"}`}>{sensorErrors}</p>
            <p className="text-[10px] font-mono text-zinc-500 uppercase mt-1">Em Falha</p>
          </div>
          <div className={`rounded-xl border p-4 text-center ${sensorWarnings > 0 ? "border-amber-500/30 bg-amber-500/5" : "border-white/5 bg-white/[0.02]"}`}>
            <p className={`text-2xl font-black font-mono ${sensorWarnings > 0 ? "text-amber-400" : "text-zinc-600"}`}>{sensorWarnings}</p>
            <p className="text-[10px] font-mono text-zinc-500 uppercase mt-1">Em Atenção</p>
          </div>
        </div>

        {/* ── Sensors + Actuators ────────────────────────────────────────────── */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {/* Sensors */}
          <div className="space-y-3">
            <h2 className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-400 flex items-center gap-2">
              <Activity className="h-3.5 w-3.5 text-emerald-400" /> Sensores ({device.sensors.length})
            </h2>
            {device.sensors.map(s => <SensorRow key={s.id} sensor={s} />)}
          </div>

          {/* Actuators */}
          <div className="space-y-3">
            <h2 className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-400 flex items-center gap-2">
              <Zap className="h-3.5 w-3.5 text-cyan-400" /> Atuadores ({device.actuators.length})
            </h2>
            {device.actuators.length === 0 ? (
              <div className="rounded-xl border border-white/5 bg-white/[0.02] p-6 text-center text-zinc-600">
                <p className="text-sm font-mono">Nenhum atuador neste dispositivo</p>
              </div>
            ) : (
              device.actuators.map(a => (
                <ActuatorCard key={a.id} act={a} deviceId={device.id} running={device.status === "running" || device.mode === "manual"} canControl={canControl} />
              ))
            )}

            {/* Device Alarms */}
            {deviceAlarms.length > 0 && (
              <div className="space-y-2 mt-4">
                <h3 className="text-[10px] font-black uppercase tracking-[0.25em] text-red-400 flex items-center gap-2">
                  <ShieldAlert className="h-3 w-3" /> Alarmes Ativos
                </h3>
                {deviceAlarms.map(a => (
                  <div key={a.id} className="rounded-lg border border-red-500/30 bg-red-500/5 p-3 flex items-start gap-2">
                    <AlertTriangle className="h-3 w-3 text-red-400 flex-none mt-0.5" />
                    <div>
                      <p className="text-xs font-bold text-red-300">{a.message}</p>
                      <p className="text-[10px] font-mono text-zinc-500 mt-0.5">
                        {a.code} · {new Date(a.timestamp).toLocaleTimeString()}
                        {a.value !== undefined && ` · Valor: ${a.value.toFixed(1)}`}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
