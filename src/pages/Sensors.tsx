import { useEffect, useMemo, useState } from "react";
import { MainHeader } from "@/components/layout/MainHeader";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { useFactory } from "@/store/factoryStore";
import { DeviceEditor } from "@/components/dashboard/DeviceEditor";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Activity, AlertTriangle, CheckCircle2, Search, Thermometer, Zap, Gauge, Droplets, Weight, Radio, Wind, Cpu, GitBranch } from "lucide-react";
import PinEditor from "@/components/schematic/PinEditor";

const TYPE_ICON: Record<string, React.ElementType> = {
  temperature: Thermometer, current: Zap, voltage: Zap,
  pressure: Gauge, flow: Droplets, level: Droplets,
  weight: Weight, vibration: Activity, count: Radio,
  speed: Wind, proximity: Radio,
};

const STATUS_CFG = {
  ok:      { color: "text-emerald-400 border-emerald-500/30 bg-emerald-500/5", icon: CheckCircle2 },
  warning: { color: "text-amber-400 border-amber-500/30 bg-amber-500/5",     icon: AlertTriangle },
  error:   { color: "text-red-400 border-red-500/30 bg-red-500/5",           icon: AlertTriangle },
};

export default function SensorsPage() {
  const { devices } = useFactory();
  const [search, setSearch] = useState("");

  useEffect(() => { document.title = "Componentes — Arduino Eye"; }, []);

  // Flatten all sensors and actuators from all devices
  const allComponents = useMemo(() =>
    devices.flatMap(d => [
      ...d.sensors.map(s => ({ ...s, deviceName: d.name, deviceId: d.id, kind: "sensor" as const })),
      ...d.actuators.map(a => ({ ...a, deviceName: d.name, deviceId: d.id, kind: "actuator" as const, status: (a.active ? "ok" : "warning") as any, unit: (a.type === "servo" ? "°" : "") }))
    ]),
    [devices]
  );

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return q ? allComponents.filter(c =>
      c.name.toLowerCase().includes(q) ||
      c.type.toLowerCase().includes(q) ||
      c.deviceName.toLowerCase().includes(q) ||
      c.deviceId.toLowerCase().includes(q)
    ) : allComponents;
  }, [allComponents, search]);

  const stats = useMemo(() => ({
    total: allComponents.length,
    sensors: allComponents.filter(c => c.kind === "sensor").length,
    actuators: allComponents.filter(c => c.kind === "actuator").length,
  }), [allComponents]);

  const [selectedDeviceForEditor, setSelectedDeviceForEditor] = useState<string | undefined>(undefined);

  return (
    <div className="min-h-screen bg-background">
      <MainHeader />
      <main className="container mx-auto px-4 py-6 space-y-6">

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black text-white flex items-center gap-3">
              <Cpu className="h-6 w-6 text-cyan-400" /> Componentes do Sistema
            </h1>
            <p className="text-xs text-zinc-500 font-mono mt-1 uppercase tracking-widest">
              {stats.total} componentes ativos · {stats.sensors} sensores · {stats.actuators} atuadores
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
            <Input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar componente, tipo, ID..."
              className="pl-9 bg-black/40 border-white/10"
            />
          </div>
        </div>

        <Tabs defaultValue="lista">
          <TabsList className="bg-black/40 border border-white/5 h-9">
            <TabsTrigger value="lista" className="text-[10px] font-black uppercase tracking-widest data-[state=active]:text-cyan-400 data-[state=active]:bg-cyan-500/10">
              <Activity className="h-3 w-3 mr-1.5" /> Lista de Componentes
            </TabsTrigger>
            <TabsTrigger value="pinagem" className="text-[10px] font-black uppercase tracking-widest data-[state=active]:text-violet-400 data-[state=active]:bg-violet-500/10">
              <GitBranch className="h-3 w-3 mr-1.5" /> Editor de Pinagem
            </TabsTrigger>
          </TabsList>

          {/* ── Tab: Component List ── */}
          <TabsContent value="lista" className="mt-4">
        {/* Listagem por Máquina */}
        <div className="space-y-6">
          {devices.map(device => {
            const deviceComponents = filtered.filter(c => c.deviceId === device.id);
            if (deviceComponents.length === 0 && search) return null;
            
            return (
              <div key={device.id} className="rounded-xl border border-white/5 overflow-hidden bg-black/20">
                <div className="px-4 py-3 border-b border-white/5 bg-white/[0.02] flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-black text-white/90">{device.name}</span>
                    <Badge variant="outline" className="text-[9px] font-mono border-white/10 text-zinc-500">{device.id}</Badge>
                  </div>
                  <DeviceEditor device={device} />
                </div>
                
                {deviceComponents.length === 0 ? (
                  <div className="text-center py-6 text-zinc-600">
                    <p className="text-xs font-mono">Nenhum componente encontrado</p>
                  </div>
                ) : (
                  <div>
                    <div className="grid grid-cols-[30px_1fr_100px_80px_160px_80px] gap-4 text-[10px] uppercase font-mono font-black text-zinc-600 px-4 py-2 border-b border-white/5 bg-black/40">
                      <span></span>
                      <span>componente</span>
                      <span className="text-right">tipo</span>
                      <span className="text-right">valor</span>
                      <span className="text-center">ações</span>
                      <span className="text-right">classe</span>
                    </div>
                    {deviceComponents.map(c => {
                      const Icon = TYPE_ICON[c.type] ?? Activity;
                      const isActuator = c.kind === "actuator";
                      
                      return (
                        <div
                          key={`${c.deviceId}-${c.id}`}
                          className="grid grid-cols-[30px_1fr_100px_80px_160px_80px] gap-4 px-4 py-3 border-b border-white/[0.04] hover:bg-white/[0.03] transition-colors items-center group"
                        >
                          <div className="flex justify-center">
                            <Icon className={`h-4 w-4 ${isActuator ? "text-cyan-400" : "text-amber-400"}`} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-white group-hover:text-cyan-400 transition-colors">{c.name}</p>
                            <p className="text-[10px] font-mono text-zinc-600">{c.id}</p>
                          </div>
                          <div className="text-right text-[10px] font-mono text-zinc-500 uppercase tracking-widest">
                            {c.type}
                          </div>
                          <div className="text-right font-mono">
                            <span className="text-sm font-black text-white">
                              {typeof c.value === "number" ? c.value.toFixed(1) : (isActuator ? (c.active ? "ON" : "OFF") : "—")}
                            </span>
                            <span className="text-[10px] text-zinc-600 ml-1">{c.unit}</span>
                          </div>
                          <div className="flex items-center justify-center gap-1.5">
                            <Button size="sm" variant="outline" className="h-6 px-2 text-[8px] font-black border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10" 
                              onClick={() => {
                                if (isActuator) dispatch({ type: "SET_ACTUATOR", payload: { actuatorId: c.id, active: true }});
                                else toast.success(`Leitura ativada para o sensor ${c.name}`);
                                dispatch({ type: "PUSH_LOG", payload: `[MANUAL] ${c.deviceId} (${c.name}): LIGADO` });
                              }}
                            >
                              ON
                            </Button>
                            <Button size="sm" variant="outline" className="h-6 px-2 text-[8px] font-black border-red-500/30 text-red-400 hover:bg-red-500/10" 
                              onClick={() => {
                                if (isActuator) dispatch({ type: "SET_ACTUATOR", payload: { actuatorId: c.id, active: false }});
                                else toast.success(`Leitura desativada para o sensor ${c.name}`);
                                dispatch({ type: "PUSH_LOG", payload: `[MANUAL] ${c.deviceId} (${c.name}): DESLIGADO` });
                              }}
                            >
                              OFF
                            </Button>
                            <Button size="sm" className="h-6 px-2 text-[8px] font-black bg-cyan-500 hover:bg-cyan-600 text-black ml-1" 
                              onClick={() => {
                                toast(`Testando ${isActuator ? 'atuador' : 'sensor'} ${c.name}`);
                                dispatch({ type: "PUSH_LOG", payload: `[TESTE MANUAL] ${c.deviceId}: ${c.name}` });
                                if (!isActuator) {
                                  // Simular uma leitura aleatória se for sensor
                                  const min = c.thresholds?.min ?? 0;
                                  const max = c.thresholds?.max ?? 100;
                                  const randomVal = min + Math.random() * (max - min);
                                  dispatch({ type: "SET_SENSOR_VALUE", payload: { sensorId: c.id, value: randomVal } });
                                }
                              }}
                            >
                              TEST
                            </Button>
                          </div>
                          <div className="text-right">
                            <Badge className={`text-[8px] font-black border px-2 py-0 ${isActuator ? "text-cyan-400 border-cyan-500/30 bg-cyan-500/5" : "text-amber-400 border-amber-500/30 bg-amber-500/5"}`}>
                              {isActuator ? "ATUADOR" : "SENSOR"}
                            </Badge>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
          </TabsContent>

          {/* ── Tab: Pin Editor ── */}
          <TabsContent value="pinagem" className="mt-4">
            <div className="mb-4 flex items-center gap-3">
              <p className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest">Dispositivo:</p>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setSelectedDeviceForEditor(undefined)}
                  className={`px-2 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest border transition-all ${!selectedDeviceForEditor ? "border-violet-500/40 bg-violet-500/10 text-violet-400" : "border-white/10 text-zinc-500 hover:border-white/20"}`}
                >
                  Canvas Livre
                </button>
                {devices.map(d => (
                  <button
                    key={d.id}
                    onClick={() => setSelectedDeviceForEditor(d.id)}
                    className={`px-2 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest border transition-all ${selectedDeviceForEditor === d.id ? "border-cyan-500/40 bg-cyan-500/10 text-cyan-400" : "border-white/10 text-zinc-500 hover:border-white/20"}`}
                  >
                    {d.id} · {d.name}
                  </button>
                ))}
              </div>
            </div>
            <PinEditor
              key={selectedDeviceForEditor ?? "free"}
              initialDeviceFilter={selectedDeviceForEditor}
              height="680px"
            />
          </TabsContent>
        </Tabs>

      </main>
    </div>
  );
}
