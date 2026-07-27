import { useState, useMemo } from "react";
import { useFactory } from "@/store/factoryStore";
import { MainHeader } from "@/components/layout/MainHeader";
import { useAuth } from "@/store/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { ClipboardList, Plus, Wrench, CheckCircle2, Clock, AlertCircle, User } from "lucide-react";
import { toast } from "@/components/ui/sonner";

export interface WorkOrder {
  id: string;
  deviceId: string;
  deviceName: string;
  title: string;
  description: string;
  priority: "low" | "medium" | "high" | "critical";
  status: "open" | "in_progress" | "done" | "cancelled";
  createdAt: number;
  assignedTo?: string;
  closedAt?: number;
}

const PRIORITY_CFG = {
  low:      { label: "Baixa",    color: "text-zinc-400 border-zinc-700 bg-zinc-800/50" },
  medium:   { label: "Média",    color: "text-sky-400 border-sky-700 bg-sky-900/30" },
  high:     { label: "Alta",     color: "text-amber-400 border-amber-700 bg-amber-900/30" },
  critical: { label: "Crítica",  color: "text-red-400 border-red-700 bg-red-900/30" },
};
const STATUS_CFG = {
  open:        { label: "Aberta",        icon: AlertCircle,    color: "text-amber-400" },
  in_progress: { label: "Em Andamento",  icon: Wrench,          color: "text-sky-400" },
  done:        { label: "Concluída",     icon: CheckCircle2,    color: "text-emerald-400" },
  cancelled:   { label: "Cancelada",     icon: Clock,           color: "text-zinc-600" },
};

function NewOrderDialog({ onAdd }: { onAdd: (o: WorkOrder) => void }) {
  const { devices } = useFactory();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ deviceId: "", title: "", description: "", priority: "medium" as WorkOrder["priority"] });

  const submit = () => {
    if (!form.deviceId || !form.title) { toast.error("Preencha máquina e título"); return; }
    const device = devices.find(d => d.id === form.deviceId)!;
    onAdd({
      id: crypto.randomUUID(),
      deviceId: form.deviceId,
      deviceName: device.name,
      title: form.title,
      description: form.description,
      priority: form.priority,
      status: "open",
      createdAt: Date.now(),
      assignedTo: user?.email ?? "Não atribuído",
    });
    setForm({ deviceId: "", title: "", description: "", priority: "medium" });
    setOpen(false);
    toast.success("Ordem de serviço criada!");
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="gap-2 bg-cyan-500 hover:bg-cyan-600 text-black font-black uppercase tracking-wide text-xs">
          <Plus className="h-4 w-4" /> Nova OS
        </Button>
      </DialogTrigger>
      <DialogContent className="bg-zinc-950 border-white/10">
        <DialogHeader>
          <DialogTitle className="text-white font-black">Nova Ordem de Serviço</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 mt-2">
          <div>
            <Label className="text-[10px] uppercase text-zinc-500">Máquina</Label>
            <Select value={form.deviceId} onValueChange={v => setForm(f => ({ ...f, deviceId: v }))}>
              <SelectTrigger className="bg-black/50 border-white/10 mt-1"><SelectValue placeholder="Selecione..." /></SelectTrigger>
              <SelectContent>{devices.map(d => <SelectItem key={d.id} value={d.id}>{d.id} – {d.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-[10px] uppercase text-zinc-500">Título</Label>
            <Input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} className="bg-black/50 border-white/10 mt-1" placeholder="Ex: Substituir correia" />
          </div>
          <div>
            <Label className="text-[10px] uppercase text-zinc-500">Descrição</Label>
            <Textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} className="bg-black/50 border-white/10 mt-1" rows={3} placeholder="Descreva o problema..." />
          </div>
          <div>
            <Label className="text-[10px] uppercase text-zinc-500">Prioridade</Label>
            <Select value={form.priority} onValueChange={v => setForm(f => ({ ...f, priority: v as WorkOrder["priority"] }))}>
              <SelectTrigger className="bg-black/50 border-white/10 mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(PRIORITY_CFG).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Button onClick={submit} className="w-full bg-cyan-500 hover:bg-cyan-600 text-black font-black">Criar Ordem</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function WorkOrders() {
  const [orders, setOrders] = useState<WorkOrder[]>([]);
  const [filter, setFilter] = useState<"all" | WorkOrder["status"]>("all");

  const visible = useMemo(() => filter === "all" ? orders : orders.filter(o => o.status === filter), [orders, filter]);

  const update = (id: string, status: WorkOrder["status"]) => {
    setOrders(prev => prev.map(o => o.id === id ? { ...o, status, ...(status === "done" ? { closedAt: Date.now() } : {}) } : o));
    toast(`OS atualizada: ${STATUS_CFG[status].label}`);
  };

  return (
    <div className="min-h-screen bg-background">
      <MainHeader />
      <main className="container mx-auto px-4 py-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-black text-white flex items-center gap-3">
              <ClipboardList className="h-6 w-6 text-cyan-400" /> Ordens de Serviço
            </h1>
            <p className="text-xs text-zinc-500 font-mono mt-1">{orders.filter(o => o.status === "open").length} abertas · {orders.filter(o => o.status === "in_progress").length} em andamento</p>
          </div>
          <NewOrderDialog onAdd={o => setOrders(p => [o, ...p])} />
        </div>

        {/* Filters */}
        <div className="flex gap-2 flex-wrap">
          {(["all", "open", "in_progress", "done", "cancelled"] as const).map(s => (
            <Button key={s} variant={filter === s ? "default" : "outline"} size="sm"
              className={`text-[10px] uppercase font-black ${filter === s ? "bg-cyan-500 text-black" : "border-white/10 text-zinc-400"}`}
              onClick={() => setFilter(s)}>
              {s === "all" ? "Todas" : STATUS_CFG[s].label}
            </Button>
          ))}
        </div>

        {visible.length === 0 && (
          <div className="text-center py-20 text-zinc-600">
            <ClipboardList className="h-12 w-12 mx-auto mb-3 opacity-30" />
            <p className="text-sm font-mono">Nenhuma ordem de serviço encontrada</p>
          </div>
        )}

        <div className="space-y-3">
          {visible.map(o => {
            const P = PRIORITY_CFG[o.priority];
            const S = STATUS_CFG[o.status];
            const SIcon = S.icon;
            return (
              <Card key={o.id} className="glass-cyber border-white/10">
                <CardContent className="p-4">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <span className="text-[10px] font-black font-mono text-zinc-500">{o.deviceId}</span>
                        <Badge className={`text-[9px] font-black border px-2 py-0 ${P.color}`}>{P.label}</Badge>
                        <span className={`flex items-center gap-1 text-[10px] font-mono ${S.color}`}>
                          <SIcon className="h-3 w-3" />{S.label}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-white/90 truncate">{o.title}</p>
                      <p className="text-xs text-zinc-500 truncate">{o.deviceName} · {o.description}</p>
                      <p className="text-[10px] font-mono text-zinc-600 mt-1 flex items-center gap-1">
                        <User className="h-3 w-3" />{o.assignedTo} · {new Date(o.createdAt).toLocaleString("pt-BR")}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      {o.status === "open" && <Button size="sm" className="text-[10px] bg-sky-600 hover:bg-sky-700 font-black" onClick={() => update(o.id, "in_progress")}>Iniciar</Button>}
                      {o.status === "in_progress" && <Button size="sm" className="text-[10px] bg-emerald-600 hover:bg-emerald-700 font-black" onClick={() => update(o.id, "done")}>Concluir</Button>}
                      {(o.status === "open" || o.status === "in_progress") && (
                        <Button size="sm" variant="outline" className="text-[10px] border-red-500/30 text-red-400 font-black" onClick={() => update(o.id, "cancelled")}>Cancelar</Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </main>
    </div>
  );
}
