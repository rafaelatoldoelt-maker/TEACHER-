import { useEffect } from "react";
import { Link } from "react-router-dom";
import { MainHeader } from "@/components/layout/MainHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
  Activity, AlertTriangle, ChevronRight, Cpu, History,
  Power, ShieldAlert
} from "lucide-react";
import { useFactory } from "@/store/factoryStore";
import type { DeviceStatus } from "@/store/factoryStore";
import { arduinoService } from "@/services/arduino";
import { toast } from "@/components/ui/sonner";

const STATUS_DOT: Record<DeviceStatus, string> = {
  running: "bg-emerald-400",
  idle: "bg-zinc-500",
  warning: "bg-amber-400 animate-pulse",
  fault: "bg-red-400 animate-ping",
  maintenance: "bg-violet-400",
  offline: "bg-zinc-700",
};

export default function Control() {
  const { control, devices, alarms, dispatch } = useFactory();

  useEffect(() => { document.title = "Controle — SCADA Industrial"; }, []);

  const setRun = (running: boolean) => {
    if (control.eStopActive && running) { toast.error("E-STOP ativo! Reset necessário."); return; }
    dispatch({ type: "SET_CONTROL", payload: { running } });
    const msg = running ? "LINHA INICIADA" : "LINHA PARADA";
    dispatch({ type: "PUSH_LOG", payload: `[${new Date().toLocaleTimeString()}] ${msg}` });
    arduinoService.send({ type: running ? "start" : "stop" });
    toast(running ? "✅ Linha iniciada" : "⭕ Linha parada");
    devices.forEach(d => {
      dispatch({ type: "SET_DEVICE_STATUS", payload: { id: d.id, status: running ? "running" : "idle" } });
    });
  };

  const handleEStop = () => {
    dispatch({ type: "SET_CONTROL", payload: { running: false, eStopActive: true } });
    dispatch({ type: "PUSH_LOG", payload: `[${new Date().toLocaleTimeString()}] !!! PARADA DE EMERGÊNCIA ATIVADA !!!` });
    arduinoService.send({ type: "estop" });
    devices.forEach(d => dispatch({ type: "SET_DEVICE_STATUS", payload: { id: d.id, status: "fault" } }));
    toast.error("🚨 E-STOP ATIVADO — Todos os dispositivos parados");
  };

  const resetEStop = () => {
    dispatch({ type: "SET_CONTROL", payload: { eStopActive: false } });
    devices.forEach(d => dispatch({ type: "SET_DEVICE_STATUS", payload: { id: d.id, status: "idle" } }));
    arduinoService.send({ type: "estop_reset" });
    toast("🔄 E-STOP resetado — Sistema em Stand-by");
  };

  const setSpeed = (v: number) => {
    dispatch({ type: "SET_CONTROL", payload: { speed: v } });
    arduinoService.send({ type: "speed", value: v });
  };

  return (
    <div className="min-h-screen bg-background relative">
      <div className="pointer-events-none fixed inset-0 z-0 bg-scanline opacity-[0.02]" />
      <MainHeader />

      <main className="container mx-auto px-4 py-6 relative z-10 space-y-6">
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-black tracking-tighter text-white">
              Centro de <span className="text-cyan-400">Comando</span>
            </h1>
            <p className="text-xs font-mono text-zinc-500 uppercase tracking-widest mt-1">
              Interface de Controle Bidirecional — Terminal C-01
            </p>
          </div>
          <div className={`px-4 py-2 rounded-xl border font-mono text-xs font-black uppercase tracking-widest ${
            control.eStopActive ? "border-red-500/60 bg-red-500/10 text-red-400" :
            control.running ? "border-emerald-500/40 bg-emerald-500/5 text-emerald-400" :
            "border-zinc-700 bg-zinc-800/40 text-zinc-500"
          }`}>
            {control.eStopActive ? "⛔ E-STOP ATIVO" : control.running ? "● Linha em Operação" : "○ Stand-by"}
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* ── Master Control Panel ─────────────────────────────────────── */}
          <div className="lg:col-span-8 space-y-5">

            {/* Power + E-STOP */}
            <Card className={`overflow-hidden border-2 ${control.eStopActive ? "border-red-500/60 bg-red-500/5" : "border-white/5 glass-cyber"}`}>
              <CardContent className="p-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
                  <Button
                    size="lg"
                    className="h-16 font-black text-base uppercase tracking-widest bg-emerald-600 hover:bg-emerald-500 shadow-[0_0_20px_rgba(16,185,129,0.3)] hover:shadow-[0_0_30px_rgba(16,185,129,0.5)] transition-all"
                    onClick={() => setRun(true)}
                    disabled={control.running || control.eStopActive}
                  >
                    <Power className="mr-2 h-5 w-5" /> INICIAR LINHA
                  </Button>
                  <Button
                    size="lg"
                    variant="outline"
                    className="h-16 font-black text-base uppercase tracking-widest border-zinc-600 hover:bg-zinc-800"
                    onClick={() => setRun(false)}
                    disabled={!control.running}
                  >
                    PARAR LINHA
                  </Button>
                </div>

                {!control.eStopActive ? (
                  <Button
                    variant="destructive"
                    size="lg"
                    className="w-full h-20 text-xl font-black uppercase tracking-[0.2em] border-4 border-red-500/30 shadow-[0_0_25px_rgba(239,68,68,0.3)] hover:shadow-[0_0_40px_rgba(239,68,68,0.5)] active:scale-[0.98] transition-all"
                    onClick={handleEStop}
                  >
                    <ShieldAlert className="mr-3 h-7 w-7" /> PARADA DE EMERGÊNCIA (E-STOP)
                  </Button>
                ) : (
                  <Button
                    size="lg"
                    className="w-full h-20 text-xl font-black uppercase tracking-[0.2em] bg-amber-600 hover:bg-amber-500 border-4 border-amber-500/30 shadow-[0_0_25px_rgba(245,158,11,0.4)] transition-all"
                    onClick={resetEStop}
                  >
                    🔄 RESET E-STOP — REATIVAR SISTEMA
                  </Button>
                )}
              </CardContent>
            </Card>

            {/* Speed + Mode */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Card className="glass-cyber border-white/5">
                <CardHeader className="pb-2 border-b border-white/5">
                  <CardTitle className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-400">
                    Velocidade Global / PWM
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-4 space-y-4">
                  <div className="flex justify-between text-sm font-mono">
                    <span className="text-zinc-400">Modulação</span>
                    <span className="font-black text-cyan-400">{control.speed}%</span>
                  </div>
                  <Slider
                    value={[control.speed]}
                    onValueChange={v => setSpeed(v[0] ?? 0)}
                    max={100} step={5}
                    disabled={!control.running}
                  />
                  <p className="text-[10px] font-mono text-zinc-600 uppercase">Frequência de modulação em tempo real</p>
                </CardContent>
              </Card>

              <Card className="glass-cyber border-white/5">
                <CardHeader className="pb-2 border-b border-white/5">
                  <CardTitle className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-400">
                    Modo de Operação Global
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-4">
                  <div className="flex items-center justify-between p-3 rounded-lg border border-white/5">
                    <div>
                      <p className="text-sm font-bold text-white">
                        {control.mode === "auto" ? "Automático" : "Manual"}
                      </p>
                      <p className="text-[10px] font-mono text-zinc-500">
                        {control.mode === "auto" ? "Controlado pelo Arduino/ESP32" : "Override manual ativo"}
                      </p>
                    </div>
                    <Switch
                      checked={control.mode === "auto"}
                      onCheckedChange={v => {
                        dispatch({ type: "SET_CONTROL", payload: { mode: v ? "auto" : "manual" } });
                        dispatch({ type: "PUSH_LOG", payload: `[${new Date().toLocaleTimeString()}] Modo: ${v ? "AUTOMÁTICO" : "MANUAL"}` });
                      }}
                      className="data-[state=checked]:bg-cyan-500"
                    />
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* 13 Devices Quick Control */}
            <Card className="glass-cyber border-white/5">
              <CardHeader className="border-b border-white/5 pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-400 flex items-center gap-2">
                    <Cpu className="h-3.5 w-3.5 text-cyan-400" /> Controle Individual de Componentes
                  </CardTitle>
                  <Link to="/" className="text-[10px] font-mono text-zinc-500 hover:text-cyan-400 transition-colors uppercase">
                    Ver dashboard →
                  </Link>
                </div>
              </CardHeader>
              <CardContent className="p-4">
                <div className="space-y-2">
                  {devices.map(d => {
                    const devAlarms = alarms.active.filter(a => a.deviceId === d.id && !a.acknowledged);
                    return (
                      <div
                        key={d.id}
                        className="flex flex-col sm:flex-row items-center justify-between gap-3 px-3 py-2.5 rounded-lg bg-black/40 border border-white/5 hover:border-white/10 transition-colors"
                      >
                        {/* Info Part */}
                        <div className="flex items-center gap-3 w-full sm:w-auto">
                          <span className={`h-2 w-2 rounded-full flex-none ${STATUS_DOT[d.status]}`} />
                          <span className="text-[10px] font-black font-mono text-zinc-600 w-10">{d.id}</span>
                          <span className="text-sm font-medium text-white/80 truncate w-32 md:w-48">{d.name}</span>
                          <span className={`hidden md:inline-block text-[9px] font-black font-mono uppercase ${d.mode === "auto" ? "text-sky-400/60" : "text-violet-400/60"}`}>
                            {d.mode}
                          </span>
                          {devAlarms.length > 0 && (
                            <span className="flex items-center gap-1 text-[9px] text-red-400 font-black">
                              <AlertTriangle className="h-3 w-3" /> {devAlarms.length}
                            </span>
                          )}
                        </div>
                        
                        {/* Controls Part */}
                        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                          <Button 
                            size="sm" 
                            variant="outline"
                            onClick={() => {
                              dispatch({ type: "SET_DEVICE_STATUS", payload: { id: d.id, status: "running" } });
                              dispatch({ type: "PUSH_LOG", payload: `[${new Date().toLocaleTimeString()}] ${d.id} LIGADO individualmente` });
                            }}
                            className="h-7 text-[9px] font-black tracking-widest uppercase border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-300"
                          >
                            ON
                          </Button>
                          <Button 
                            size="sm" 
                            variant="outline"
                            onClick={() => {
                              dispatch({ type: "SET_DEVICE_STATUS", payload: { id: d.id, status: "idle" } });
                              dispatch({ type: "PUSH_LOG", payload: `[${new Date().toLocaleTimeString()}] ${d.id} DESLIGADO individualmente` });
                            }}
                            className="h-7 text-[9px] font-black tracking-widest uppercase border-red-500/30 text-red-400 hover:bg-red-500/10 hover:text-red-300"
                          >
                            OFF
                          </Button>
                          <Button 
                            size="sm" 
                            className="h-7 text-[9px] font-black tracking-widest uppercase bg-cyan-500 hover:bg-cyan-600 text-black ml-2"
                            onClick={() => {
                              dispatch({ type: "PUSH_LOG", payload: `[${new Date().toLocaleTimeString()}] TESTE INICIADO: ${d.id}...` });
                              toast(`Iniciando rotina de teste em ${d.id}`);
                              setTimeout(() => {
                                dispatch({ type: "PUSH_LOG", payload: `[${new Date().toLocaleTimeString()}] TESTE CONCLUÍDO: ${d.id}` });
                              }, 1500);
                            }}
                          >
                            TESTE
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* ── System Log ─────────────────────────────────────────────────── */}
          <div className="lg:col-span-4">
            <Card className="glass-cyber border-white/5 h-full flex flex-col">
              <CardHeader className="flex-none border-b border-white/5 pb-3">
                <CardTitle className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-400 flex items-center gap-2">
                  <History className="h-3.5 w-3.5 text-cyan-400" /> Log do Sistema
                </CardTitle>
              </CardHeader>
              <CardContent className="flex-1 p-0 overflow-hidden">
                <div className="bg-black/60 h-[600px] overflow-y-auto font-mono text-[11px] p-4 space-y-1.5">
                  {control.log.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-zinc-700 space-y-2">
                      <Activity className="h-8 w-8" />
                      <p className="italic text-xs uppercase tracking-widest">Aguardando eventos...</p>
                    </div>
                  ) : (
                    control.log.map((line, i) => (
                      <div
                        key={i}
                        className={`pb-1 border-b border-white/5 ${
                          line.includes("EMERGÊNCIA") || line.includes("!!!") ? "text-red-400" :
                          line.includes("INICIADA") ? "text-emerald-400" :
                          line.includes("PARADA") ? "text-amber-400" : "text-zinc-400"
                        }`}
                      >
                        {line}
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
