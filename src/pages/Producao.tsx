import { useEffect, useMemo, useState } from "react";
import { MainHeader } from "@/components/layout/MainHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { useFactory } from "@/store/factoryStore";
import { Package, TrendingUp, AlertTriangle, CheckCircle2, Clock, Trash2, Plus, Minus, Cpu, Activity, ArrowRight, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { products } from "@/data/products";

import { QueueJob } from "@/store/factoryStore";

const STATUS_CFG = {
  queued:  { label: "Na Fila",   color: "text-zinc-400 border-zinc-700",   icon: Clock },
  running: { label: "Produzindo", color: "text-cyan-400 border-cyan-700",   icon: TrendingUp },
  done:    { label: "Concluído", color: "text-emerald-400 border-emerald-700", icon: CheckCircle2 },
};

function ProductCard({ name, isSalgado, onAdd }: { name: string; isSalgado: boolean; onAdd: (qty: number) => void }) {
  const [qty, setQty] = useState(0);
  return (
    <div className={`rounded-xl border p-4 transition-all hover:bg-white/[0.03] ${isSalgado ? "border-amber-500/20 bg-amber-500/5" : "border-cyan-500/20 bg-cyan-500/5"}`}>
      <div className="flex items-center justify-between mb-3">
        <p className="text-sm font-bold text-white/90">{name}</p>
        {isSalgado && <Badge className="text-[9px] border-amber-500/30 text-amber-400 bg-transparent font-black">SALGADO</Badge>}
      </div>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="icon" className="h-8 w-8 border-white/10 text-zinc-400" onClick={() => setQty(q => Math.max(0, q - 1))}><Minus className="h-3 w-3" /></Button>
        <Input
          type="number" min={0} value={qty}
          onChange={e => setQty(Math.max(0, Number(e.target.value)))}
          className="w-20 text-center bg-black/40 border-white/10 h-8 text-sm font-bold"
        />
        <Button variant="outline" size="icon" className="h-8 w-8 border-white/10 text-zinc-400" onClick={() => setQty(q => Math.min(9999, q + 1))}><Plus className="h-3 w-3" /></Button>
        <Button
          size="sm" disabled={qty === 0}
          className={`ml-auto text-xs font-black ${isSalgado ? "bg-amber-500 hover:bg-amber-600 text-black" : "bg-cyan-500 hover:bg-cyan-600 text-black"}`}
          onClick={() => { if (qty > 0) { onAdd(qty); setQty(0); } }}
        >
          Enfileirar
        </Button>
      </div>
    </div>
  );
}

export default function ProducaoPage() {
  const { production, dispatch } = useFactory();
  const queue = production.queue || [];

  useEffect(() => { document.title = "Produção — SCADA Industrial"; }, []);

  const paes = useMemo(() => products.filter(p => p.category === "paes"), []);
  const salgados = useMemo(() => products.filter(p => p.category === "salgados"), []);

  const shiftElapsed = Date.now() - production.shiftStartMs;
  const shiftHours = shiftElapsed / 3600000;
  const throughput = shiftHours > 0 ? Math.round(production.partsProduced / shiftHours) : 0;
  const progress = Math.min(100, (production.partsProduced / production.shiftTarget) * 100);

  const handleAdd = (code: string, name: string, qty: number, isSalgado: boolean) => {
    const job: QueueJob = {
      id: crypto.randomUUID(), code, name, qty,
      status: "queued",
      timestamp: Date.now(),
      isSalgado,
    };
    dispatch({ type: "PRODUCTION_QUEUE_ADD", payload: job });
    toast.success(`${qty}x ${name} adicionado à fila da máquina!`);
  };

  const updateJob = (id: string, status: QueueJob["status"]) => {
    dispatch({ type: "PRODUCTION_QUEUE_UPDATE", payload: { id, status } });
    if (status === "running") {
      dispatch({ type: "PRODUCTION_SET_ACTIVE_BATCH", payload: { jobId: id, startTime: Date.now(), currentStepIndex: 0, stepStartTime: Date.now() } });
      toast.success("Lote iniciado e adicionado à linha ativa da máquina!");
    } else if (status === "done") {
      const job = queue.find(j => j.id === id);
      if (job) dispatch({ type: "INCREMENT_PRODUCTION", payload: { count: job.qty } });
      dispatch({ type: "PRODUCTION_SET_ACTIVE_BATCH", payload: null });
      toast.success("Lote de produção finalizado com sucesso!");
    }
  };

  const removeJob = (id: string) => {
    dispatch({ type: "PRODUCTION_QUEUE_REMOVE", payload: id });
    if (production.activeBatch?.jobId === id) {
      dispatch({ type: "PRODUCTION_SET_ACTIVE_BATCH", payload: null });
    }
    toast.error("Lote removido da máquina.");
  };

  return (
    <div className="min-h-screen bg-background">
      <MainHeader />
      <main className="container mx-auto px-4 py-6 space-y-6">
        <div>
          <h1 className="text-2xl font-black text-white flex items-center gap-3">
            <Package className="h-6 w-6 text-cyan-400" /> Linha de Produção & Fila
          </h1>
          <p className="text-xs text-zinc-500 font-mono mt-1">Gestão de lotes, esteira de alimentação e robôs dispensadores do turno</p>
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: "Produzidos", value: production.partsProduced, color: "text-emerald-400" },
            { label: "Rejeitados",  value: production.partsRejected, color: "text-red-400" },
            { label: "Meta Turno",  value: production.shiftTarget, color: "text-cyan-400" },
            { label: "Unid/hora",   value: throughput, color: "text-amber-400" },
          ].map(k => (
            <Card key={k.label} className="glass-cyber border-white/10">
              <CardContent className="p-4 text-center">
                <p className={`text-3xl font-black font-mono ${k.color}`}>{k.value}</p>
                <p className="text-[10px] uppercase font-mono text-zinc-500 mt-1">{k.label}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Progress Bar */}
        <div className="space-y-2">
          <div className="flex justify-between text-[10px] font-mono text-zinc-500">
            <span>Progresso do Turno</span>
            <span>{progress.toFixed(1)}%</span>
          </div>
          <Progress value={progress} className="h-3 bg-white/5 [&>div]:bg-gradient-to-r [&>div]:from-cyan-500 [&>div]:to-emerald-500" />
        </div>

        {/* VISUAL CONVEYOR BELT (ESTEIRA FÍSICA DE ALIMENTAÇÃO DA MÁQUINA) */}
        <Card className="glass-cyber border-cyan-500/20 overflow-hidden relative">
          <div className="absolute top-0 right-0 h-full w-[20%] bg-gradient-to-l from-cyan-500/[0.02] to-transparent pointer-events-none" />
          <CardHeader className="pb-2 border-b border-white/5">
            <CardTitle className="text-xs font-black text-cyan-400 uppercase tracking-widest flex items-center gap-2">
              <Cpu className="h-4 w-4 text-cyan-400 animate-pulse" /> Alimentador Físico da Máquina (Esteira Rolante)
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 bg-zinc-950/20">
            {queue.filter(j => j.status === "queued" || j.status === "running").length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <p className="text-xs font-mono text-zinc-600 italic">Nenhum pão enfileirado na esteira da máquina. Use os seletores abaixo para carregar a máquina.</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500">
                  <span>Carga da Máquina (Entrada de Insumos)</span>
                  <span className="flex items-center gap-1 text-emerald-400 font-bold">
                    <Sparkles className="h-3 w-3" /> PRONTA NO PRODUTOR
                  </span>
                </div>
                
                {/* Horizontal Conveyor Visual Representation */}
                <div className="relative border border-white/5 bg-zinc-950/80 rounded-xl p-4 overflow-x-auto scrollbar-thin">
                  {/* Conveyor rollers visual bg */}
                  <div className="absolute inset-y-2 left-0 right-0 flex justify-between px-4 pointer-events-none opacity-[0.03]">
                    {Array.from({ length: 15 }).map((_, i) => (
                      <div key={i} className="h-full w-2 border-r border-white bg-white rounded-full animate-pulse" style={{ animationDelay: `${i * 100}ms` }} />
                    ))}
                  </div>

                  <div className="flex items-center gap-4 relative z-10 min-w-max">
                    {queue.filter(j => j.status === "queued" || j.status === "running").map((j, idx) => (
                      <div key={j.id} className="flex items-center gap-2">
                        {/* Physical item container */}
                        <div className={`p-3 rounded-lg border flex flex-col justify-between w-40 min-h-[90px] shadow-lg transition-all duration-300 ${
                          j.status === "running" 
                            ? "bg-gradient-to-br from-cyan-950/80 to-black border-cyan-400 shadow-cyan-500/5 animate-pulse" 
                            : "bg-zinc-900/90 border-zinc-800"
                        }`}>
                          <div className="flex items-start justify-between gap-1">
                            <div className="flex flex-col">
                              <span className="text-[10px] font-black text-zinc-500 font-mono tracking-wider">LOTE #{idx + 1}</span>
                              <Badge className={`text-[8px] font-black px-1.5 py-0 mt-0.5 w-max ${
                                j.status === "running" ? "bg-cyan-500 text-black" : "bg-zinc-800 text-zinc-400 border border-zinc-700"
                              }`}>
                                {j.status === "running" ? "PROCESSO" : "ESTEIRA"}
                              </Badge>
                            </div>
                            <Button 
                              variant="ghost" 
                              size="icon" 
                              onClick={() => removeJob(j.id)}
                              className="h-6 w-6 text-zinc-500 hover:text-red-400 hover:bg-red-500/10 rounded-md -mt-1 -mr-1 transition-colors"
                              title="Remover da Esteira"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                          
                          <div className="my-2">
                            {/* Bread physical indicators (mini icon representation of bread count) */}
                            <div className="flex gap-0.5 mb-1 flex-wrap">
                              {Array.from({ length: Math.min(6, j.qty) }).map((_, i) => (
                                <span key={i} className="text-[11px] select-none animate-bounce" style={{ animationDelay: `${i * 150}ms` }}>
                                  {j.isSalgado ? "🥐" : "🥖"}
                                </span>
                              ))}
                              {j.qty > 6 && <span className="text-[8px] font-mono text-zinc-500 font-black self-end">+{j.qty - 6}</span>}
                            </div>
                            <p className="text-xs font-bold text-white leading-none mt-1 truncate">{j.name}</p>
                          </div>

                          <div className="flex justify-between items-center text-[9px] font-mono text-zinc-500 border-t border-white/5 pt-1.5 mt-1">
                            <span>Qtd: <strong className="text-white font-bold">{j.qty}</strong></span>
                            <span className="text-[8px] text-zinc-600">ID: {j.code}</span>
                          </div>
                        </div>

                        {idx < queue.filter(j => j.status === "queued" || j.status === "running").length - 1 && (
                          <div className="flex items-center justify-center text-zinc-700 animate-pulse">
                            <ArrowRight className="h-5 w-5" />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {/* Pães */}
          <Card className="glass-cyber border-white/10">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-black text-cyan-400 uppercase tracking-widest">Pães e Temperos</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {paes.map(p => (
                <ProductCard key={p.code} name={p.name} isSalgado={false} onAdd={(qty) => handleAdd(p.code, p.name, qty, false)} />
              ))}
            </CardContent>
          </Card>

          {/* Salgados */}
          <Card className="glass-cyber border-white/10">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-black text-amber-400 uppercase tracking-widest">Salgados</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {salgados.map(p => (
                <ProductCard key={p.code} name={p.name} isSalgado={true} onAdd={(qty) => handleAdd(p.code, p.name, qty, true)} />
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Queue */}
        <Card className="glass-cyber border-white/10">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-black text-white uppercase tracking-widest flex items-center gap-2">
              <Clock className="h-4 w-4 text-zinc-400" /> Fila Completa de Execução
              <Badge className="ml-auto text-[9px] bg-zinc-800 text-zinc-400 font-black">{queue.length} lotes</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {queue.length === 0 && (
              <p className="text-sm text-zinc-600 font-mono text-center py-6">Nenhum lote na fila. Adicione produtos acima.</p>
            )}
            <div className="space-y-2">
              {queue.map(j => {
                const S = STATUS_CFG[j.status];
                const SIcon = S.icon;
                return (
                  <div key={j.id} className={`flex flex-col gap-3 p-3 rounded-xl border ${j.isSalgado ? "border-amber-500/10 bg-amber-500/5" : "border-white/5 bg-white/[0.02]"}`}>
                    <div className="flex items-center gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-white/90">{j.qty}x {j.name}</span>
                          {j.isSalgado && <Badge className="text-[9px] border-amber-500/30 text-amber-400 bg-transparent font-black px-1.5 py-0">SALGADO</Badge>}
                        </div>
                        <div className="flex items-center gap-1.5 mt-1">
                          <SIcon className={`h-3 w-3 ${S.color.split(" ")[0]}`} />
                          <span className={`text-[10px] font-mono ${S.color.split(" ")[0]}`}>{S.label}</span>
                          <span className="text-[10px] text-zinc-600">· {new Date(j.timestamp).toLocaleTimeString("pt-BR")}</span>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        {j.status === "queued" && (
                          <Button size="sm" className="text-[10px] bg-cyan-600 hover:bg-cyan-700 font-black h-7 px-3" onClick={() => updateJob(j.id, "running")}>Iniciar Lote</Button>
                        )}
                        {j.status === "running" && (
                          <Button size="sm" className="text-[10px] bg-emerald-600 hover:bg-emerald-700 font-black h-7 px-3" onClick={() => updateJob(j.id, "done")}>Finalizar Manual</Button>
                        )}
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-zinc-600 hover:text-red-400 hover:bg-red-500/10" onClick={() => removeJob(j.id)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>

                    {/* Batch Execution UI */}
                    {j.status === "running" && (
                      <div className="mt-2 p-3 bg-black/40 rounded-lg border border-cyan-500/20 relative overflow-hidden">
                        <div className="absolute top-0 left-0 h-full w-[45%] bg-cyan-500/10 animate-pulse pointer-events-none" />
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[10px] font-mono font-black text-cyan-400 uppercase tracking-widest flex items-center gap-2">
                            <Activity className="h-3 w-3 animate-spin" /> Batch Execution Engine
                          </span>
                          <span className="text-[10px] font-mono text-zinc-400">Tempo Decorrido: 00:45</span>
                        </div>
                        <div className="space-y-1.5 mt-3">
                          <div className="flex justify-between items-center text-xs">
                            <span className="text-emerald-400 flex items-center gap-2"><CheckCircle2 className="h-3 w-3" /> Preparação da Linha</span>
                            <span className="text-zinc-600 font-mono text-[9px]">100%</span>
                          </div>
                          <div className="flex justify-between items-center text-xs">
                            <span className="text-emerald-400 flex items-center gap-2"><CheckCircle2 className="h-3 w-3" /> Dispensar Massa Principal</span>
                            <span className="text-zinc-600 font-mono text-[9px]">100%</span>
                          </div>
                          <div className="flex justify-between items-center text-xs bg-white/5 p-1 rounded">
                            <span className="text-white flex items-center gap-2"><div className="h-2 w-2 rounded-full bg-cyan-400 animate-ping" /> {j.isSalgado ? "Injetando Recheio (Slot B)" : "Laminando Massa"}</span>
                            <span className="text-cyan-400 font-mono text-[9px]">45%</span>
                          </div>
                          <div className="flex justify-between items-center text-xs opacity-40">
                            <span className="text-zinc-400 flex items-center gap-2"><div className="h-1 w-1 rounded-full bg-zinc-600" /> Forneamento e Selagem</span>
                            <span className="text-zinc-600 font-mono text-[9px]">Aguardando</span>
                          </div>
                        </div>
                        <div className="mt-3 h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
                          <div className="h-full bg-cyan-500 rounded-full w-[45%] transition-all duration-1000" />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}

