import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useFactory } from "@/store/factoryStore";
import { MainHeader } from "@/components/layout/MainHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Wrench, Settings, Clock, Activity, CheckCircle2 } from "lucide-react";
import { toast } from "@/components/ui/sonner";

// Simulador de vida útil para fins de demonstração (horas de uso baseadas na ordem/id)
function computeLifespan(deviceId: string): { totalHours: number; currentHours: number; pct: number } {
  const hash = deviceId.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0);
  const totalHours = 10000;
  const currentHours = (hash * 37) % totalHours;
  const pct = (currentHours / totalHours) * 100;
  return { totalHours, currentHours, pct };
}

function lifespanLabel(pct: number): { label: string; color: string; bg: string } {
  if (pct >= 90) return { label: "CRÍTICO", color: "text-red-400", bg: "bg-red-500" };
  if (pct >= 75) return { label: "ATENÇÃO", color: "text-amber-400", bg: "bg-amber-500" };
  return { label: "OK", color: "text-emerald-400", bg: "bg-emerald-500" };
}

export default function MaintenancePage() {
  const { devices, dispatch } = useFactory();

  const maintenanceData = useMemo(() =>
    devices
      .map(d => ({ ...d, life: computeLifespan(d.id) }))
      .sort((a, b) => b.life.pct - a.life.pct),
  [devices]);

  const critical = maintenanceData.filter(d => d.life.pct >= 90);
  const warning = maintenanceData.filter(d => d.life.pct >= 75 && d.life.pct < 90);
  const ok = maintenanceData.filter(d => d.life.pct < 75);

  const handleMaintenanceDone = (id: string) => {
    toast.success(`Registro de manutenção salvo para o dispositivo ${id}`);
    dispatch({ type: "PUSH_LOG", payload: `[${new Date().toLocaleTimeString()}] Manutenção preventiva realizada: ${id}` });
  };

  return (
    <div className="min-h-screen bg-background relative">
      <div className="pointer-events-none fixed inset-0 z-0 bg-scanline opacity-[0.02]" />
      <MainHeader />
      <main className="container mx-auto px-4 py-6 relative z-10 space-y-6">
        <div>
          <h1 className="text-3xl font-black text-white flex items-center gap-3 tracking-tighter">
            <Wrench className="h-8 w-8 text-amber-400" /> Manutenção e Ciclo de Vida
          </h1>
          <p className="text-xs text-zinc-500 font-mono mt-1 uppercase tracking-widest">
            Acompanhamento de desgaste, cronograma de lubrificação e alertas de calibração
          </p>
        </div>

        {/* Summary */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="glass-cyber border-red-500/20 bg-red-500/5">
            <CardContent className="p-4 text-center">
              <p className="text-4xl font-black font-mono text-red-400">{critical.length}</p>
              <p className="text-[10px] uppercase font-mono text-zinc-500 mt-1">Intervenção Urgente</p>
            </CardContent>
          </Card>
          <Card className="glass-cyber border-amber-500/20 bg-amber-500/5">
            <CardContent className="p-4 text-center">
              <p className="text-4xl font-black font-mono text-amber-400">{warning.length}</p>
              <p className="text-[10px] uppercase font-mono text-zinc-500 mt-1">Próximos 15 dias</p>
            </CardContent>
          </Card>
          <Card className="glass-cyber border-emerald-500/20 bg-emerald-500/5">
            <CardContent className="p-4 text-center">
              <p className="text-4xl font-black font-mono text-emerald-400">{ok.length}</p>
              <p className="text-[10px] uppercase font-mono text-zinc-500 mt-1">Equipamentos OK</p>
            </CardContent>
          </Card>
        </div>

        {/* Machine List */}
        <div className="space-y-3">
          <h2 className="text-xs font-black uppercase tracking-[0.3em] text-zinc-400 flex items-center gap-2 mt-4">
            <Settings className="h-3.5 w-3.5" /> Cronograma de Revisão e Desgaste
          </h2>
          
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {maintenanceData.map(d => {
              const risk = lifespanLabel(d.life.pct);
              return (
                <Card key={d.id} className={`glass-cyber border-white/10 hover:border-white/20 transition-all ${d.life.pct >= 90 ? "border-red-500/30 bg-red-500/5" : d.life.pct >= 75 ? "border-amber-500/20 bg-amber-500/5" : ""}`}>
                  <CardContent className="p-5">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">
                      <div className="flex items-center gap-3">
                        <div className={`p-2 rounded-lg bg-black/50 border border-white/5`}>
                          <Clock className={`h-5 w-5 ${risk.color}`} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-black font-mono text-zinc-500">{d.id}</span>
                            <Badge className={`text-[9px] font-black border-0 ${risk.color} bg-transparent px-0`}>{risk.label}</Badge>
                          </div>
                          <Link to={`/devices/${d.id}`} className="text-sm font-bold text-white/90 hover:underline">{d.name}</Link>
                        </div>
                      </div>
                      <Button size="sm" variant="outline" className="h-7 text-[10px] font-black uppercase border-white/10 hover:bg-white/5" onClick={() => handleMaintenanceDone(d.id)}>
                        <CheckCircle2 className="h-3 w-3 mr-1" /> Registrar Revisão
                      </Button>
                    </div>

                    <div className="space-y-2">
                      <div className="flex justify-between text-[10px] font-mono">
                        <span className="text-zinc-500 uppercase">Vida Útil (Horas)</span>
                        <span className="text-white font-bold">{d.life.currentHours} / {d.life.totalHours} h</span>
                      </div>
                      <Progress value={d.life.pct} className={`h-2 bg-white/5 [&>div]:${risk.bg}`} />
                      <div className="flex justify-between text-[9px] font-mono text-zinc-500 pt-1">
                        <span>Revisão Recomendada: a cada 2500h</span>
                        <span className={risk.color}>{d.life.pct.toFixed(1)}% Desgaste</span>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-white/5 grid grid-cols-2 gap-2 text-[10px] font-mono">
                      <div className="bg-black/30 rounded p-2 border border-white/5 flex flex-col justify-between gap-1">
                        <span className="text-zinc-500 uppercase">Lubrificação</span>
                        <span className="text-cyan-400 font-bold flex items-center gap-1">
                          <Activity className="h-3 w-3" /> Em dia
                        </span>
                      </div>
                      <div className="bg-black/30 rounded p-2 border border-white/5 flex flex-col justify-between gap-1">
                        <span className="text-zinc-500 uppercase">Calibração Sensores</span>
                        <span className={`${d.life.pct >= 75 ? "text-amber-400" : "text-emerald-400"} font-bold flex items-center gap-1`}>
                          {d.life.pct >= 75 ? <AlertTriangle className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
                          {d.life.pct >= 75 ? "Recomendada" : "OK"}
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </main>
    </div>
  );
}
