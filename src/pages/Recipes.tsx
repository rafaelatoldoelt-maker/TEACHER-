import { useState, useMemo } from "react";
import { MainHeader } from "@/components/layout/MainHeader";
import { useFactory } from "@/store/factoryStore";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/sonner";
import { BookOpen, Plus, Trash2, GripVertical, ChevronDown, ChevronUp, FlaskConical, Beef } from "lucide-react";
import { products } from "@/data/products";

// ─── Types ───────────────────────────────────────────────────────────────────
export interface RecipeStep {
  id: string;
  order: number;
  label: string;
  machineId: string;       // which machine runs this step
  actuatorId?: string;     // optional specific actuator
  dispenserSlot?: string;  // recheador: which slot opens
  motorTimeMs?: number;    // tempo de giro do motor (ms)
  injectionTimeMs?: number;// tempo de injeção/acionamento (ms)
  delayMs?: number;        // tempo de espera/delay antes do próximo step (ms)
  notes?: string;
  salgadoOnly?: boolean;   // extra step only for salgado products
}

export interface Recipe {
  id: string;
  name: string;
  productCode: string;
  isSalgado: boolean;
  steps: RecipeStep[];
  createdAt: number;
}

const MACHINES_WITH_DISPENSER = ["M-06", "M-07"]; // recheador/laminador
const DISPENSER_SLOTS = ["Slot A", "Slot B", "Slot C", "Slot D", "Slot E", "Slot F"];

// ─── Step Builder ─────────────────────────────────────────────────────────────
function StepRow({ step, devices, onUpdate, onDelete, onMove, isFirst, isLast }: {
  step: RecipeStep;
  devices: { id: string; name: string; actuators: { id: string; name: string }[] }[];
  onUpdate: (s: RecipeStep) => void;
  onDelete: () => void;
  onMove: (dir: "up" | "down") => void;
  isFirst: boolean; isLast: boolean;
}) {
  const device = devices.find(d => d.id === step.machineId);
  const hasDispenser = MACHINES_WITH_DISPENSER.includes(step.machineId);

  return (
    <div className={`flex gap-2 p-3 rounded-xl border ${step.salgadoOnly ? "border-amber-500/30 bg-amber-500/5" : "border-white/5 bg-white/[0.02]"} items-start`}>
      {/* Order */}
      <div className="flex flex-col items-center gap-1 pt-1">
        <span className="text-[10px] font-black font-mono text-zinc-600 w-5 text-center">{step.order}</span>
        <button disabled={isFirst} onClick={() => onMove("up")} className="text-zinc-600 hover:text-zinc-300 disabled:opacity-20"><ChevronUp className="h-3.5 w-3.5" /></button>
        <button disabled={isLast} onClick={() => onMove("down")} className="text-zinc-600 hover:text-zinc-300 disabled:opacity-20"><ChevronDown className="h-3.5 w-3.5" /></button>
        <GripVertical className="h-3.5 w-3.5 text-zinc-700" />
      </div>

      {/* Fields */}
      <div className="flex-1 grid grid-cols-2 sm:grid-cols-3 gap-2">
        <div className="col-span-2 sm:col-span-1">
          <Label className="text-[9px] uppercase text-zinc-600">Nome do Step</Label>
          <Input value={step.label} onChange={e => onUpdate({ ...step, label: e.target.value })}
            className="bg-black/40 border-white/10 mt-1 h-8 text-xs" placeholder="Ex: Abrir válvula..." />
        </div>
        <div>
          <Label className="text-[9px] uppercase text-zinc-600">Máquina</Label>
          <Select value={step.machineId} onValueChange={v => onUpdate({ ...step, machineId: v, dispenserSlot: undefined, actuatorId: undefined })}>
            <SelectTrigger className="bg-black/40 border-white/10 mt-1 h-8 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              {devices.map(d => <SelectItem key={d.id} value={d.id}>{d.id} – {d.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {hasDispenser && (
          <div>
            <Label className="text-[9px] uppercase text-zinc-600 flex items-center gap-1">
              <FlaskConical className="h-2.5 w-2.5 text-amber-400" /> Slot Dispenser
            </Label>
            <Select value={step.dispenserSlot ?? ""} onValueChange={v => onUpdate({ ...step, dispenserSlot: v })}>
              <SelectTrigger className="bg-black/40 border-amber-500/20 mt-1 h-8 text-xs text-amber-400"><SelectValue placeholder="Selecione slot..." /></SelectTrigger>
              <SelectContent>
                {DISPENSER_SLOTS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        )}
        {device && device.actuators.length > 0 && (
          <div>
            <Label className="text-[9px] uppercase text-zinc-600">Atuador</Label>
            <Select value={step.actuatorId ?? "_none"} onValueChange={v => onUpdate({ ...step, actuatorId: v === "_none" ? undefined : v })}>
              <SelectTrigger className="bg-black/40 border-white/10 mt-1 h-8 text-xs"><SelectValue placeholder="Qualquer" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="_none">— Qualquer —</SelectItem>
                {device.actuators.map(a => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        )}
        <div>
          <Label className="text-[9px] uppercase text-zinc-600">Tempo Motor (ms)</Label>
          <Input type="number" min={0} value={step.motorTimeMs ?? ""} onChange={e => onUpdate({ ...step, motorTimeMs: Number(e.target.value) || undefined })}
            className="bg-black/40 border-white/10 mt-1 h-8 text-xs" placeholder="Ex: 1000" />
        </div>
        <div>
          <Label className="text-[9px] uppercase text-zinc-600">Tempo Injeção (ms)</Label>
          <Input type="number" min={0} value={step.injectionTimeMs ?? ""} onChange={e => onUpdate({ ...step, injectionTimeMs: Number(e.target.value) || undefined })}
            className="bg-black/40 border-white/10 mt-1 h-8 text-xs" placeholder="Ex: 500" />
        </div>
        <div>
          <Label className="text-[9px] uppercase text-zinc-600">Espera / Delay (ms)</Label>
          <Input type="number" min={0} value={step.delayMs ?? ""} onChange={e => onUpdate({ ...step, delayMs: Number(e.target.value) || undefined })}
            className="bg-black/40 border-white/10 mt-1 h-8 text-xs" placeholder="Ex: 200" />
        </div>
        <div className="flex items-center gap-2 mt-4">
          <Switch checked={!!step.salgadoOnly} onCheckedChange={v => onUpdate({ ...step, salgadoOnly: v })}
            className="data-[state=checked]:bg-amber-500 scale-75" />
          <Label className="text-[9px] uppercase text-zinc-500 flex items-center gap-1">
            <Beef className="h-2.5 w-2.5" />Só Salgado
          </Label>
        </div>
      </div>

      <button onClick={onDelete} className="text-zinc-700 hover:text-red-400 mt-1 transition-colors">
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  );
}

// ─── New Recipe Dialog ────────────────────────────────────────────────────────
function NewRecipeDialog({ onAdd }: { onAdd: (r: Recipe) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [productCode, setProductCode] = useState("");

  const submit = () => {
    if (!name || !productCode) { toast.error("Preencha nome e produto"); return; }
    const product = products.find(p => p.code === productCode)!;
    onAdd({
      id: crypto.randomUUID(),
      name,
      productCode,
      isSalgado: product.category === "salgados",
      steps: [],
      createdAt: Date.now(),
    });
    setName(""); setProductCode("");
    setOpen(false);
    toast.success("Receita criada!");
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="gap-2 bg-cyan-500 hover:bg-cyan-600 text-black font-black uppercase tracking-wide text-xs">
          <Plus className="h-4 w-4" /> Nova Receita
        </Button>
      </DialogTrigger>
      <DialogContent className="bg-zinc-950 border-white/10">
        <DialogHeader><DialogTitle className="text-white font-black">Nova Receita de Produção</DialogTitle></DialogHeader>
        <div className="space-y-4 mt-2">
          <div>
            <Label className="text-[10px] uppercase text-zinc-500">Nome da Receita</Label>
            <Input value={name} onChange={e => setName(e.target.value)} className="bg-black/50 border-white/10 mt-1" placeholder="Ex: Pão de Queijo Premium" />
          </div>
          <div>
            <Label className="text-[10px] uppercase text-zinc-500">Produto Base</Label>
            <Select value={productCode} onValueChange={setProductCode}>
              <SelectTrigger className="bg-black/50 border-white/10 mt-1"><SelectValue placeholder="Selecione produto..." /></SelectTrigger>
              <SelectContent>
                <SelectItem value="_h1" disabled className="text-zinc-600 text-[10px]">── Pães ──</SelectItem>
                {products.filter(p => p.category === "paes").map(p => <SelectItem key={p.code} value={p.code}>{p.name}</SelectItem>)}
                <SelectItem value="_h2" disabled className="text-zinc-600 text-[10px]">── Salgados ──</SelectItem>
                {products.filter(p => p.category === "salgados").map(p => <SelectItem key={p.code} value={p.code}>{p.name} 🥩</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Button onClick={submit} className="w-full bg-cyan-500 hover:bg-cyan-600 text-black font-black">Criar Receita</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function RecipesPage() {
  const { devices } = useFactory();
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [selected, setSelected] = useState<string | null>(null);

  const recipe = useMemo(() => recipes.find(r => r.id === selected) ?? null, [recipes, selected]);

  const addRecipe = (r: Recipe) => { setRecipes(p => [r, ...p]); setSelected(r.id); };

  const addStep = () => {
    if (!recipe) return;
    const newStep: RecipeStep = {
      id: crypto.randomUUID(),
      order: recipe.steps.length + 1,
      label: `Step ${recipe.steps.length + 1}`,
      machineId: devices[0]?.id ?? "",
    };
    setRecipes(prev => prev.map(r => r.id === recipe.id ? { ...r, steps: [...r.steps, newStep] } : r));
  };

  const updateStep = (step: RecipeStep) => {
    setRecipes(prev => prev.map(r => r.id === recipe!.id
      ? { ...r, steps: r.steps.map(s => s.id === step.id ? step : s) }
      : r
    ));
  };

  const deleteStep = (stepId: string) => {
    setRecipes(prev => prev.map(r => r.id === recipe!.id
      ? { ...r, steps: r.steps.filter(s => s.id !== stepId).map((s, i) => ({ ...s, order: i + 1 })) }
      : r
    ));
  };

  const moveStep = (stepId: string, dir: "up" | "down") => {
    if (!recipe) return;
    const idx = recipe.steps.findIndex(s => s.id === stepId);
    if ((dir === "up" && idx === 0) || (dir === "down" && idx === recipe.steps.length - 1)) return;
    const newSteps = [...recipe.steps];
    const swap = dir === "up" ? idx - 1 : idx + 1;
    [newSteps[idx], newSteps[swap]] = [newSteps[swap], newSteps[idx]];
    const reordered = newSteps.map((s, i) => ({ ...s, order: i + 1 }));
    setRecipes(prev => prev.map(r => r.id === recipe.id ? { ...r, steps: reordered } : r));
  };

  const deleteRecipe = (id: string) => {
    setRecipes(prev => prev.filter(r => r.id !== id));
    if (selected === id) setSelected(null);
    toast("Receita removida");
  };

  return (
    <div className="min-h-screen bg-background">
      <MainHeader />
      <main className="container mx-auto px-4 py-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-black text-white flex items-center gap-3">
              <BookOpen className="h-6 w-6 text-violet-400" /> Receitas de Produção
            </h1>
            <p className="text-xs text-zinc-500 font-mono mt-1">
              Programe steps por produto — defina dispensers, atuadores e etapas específicas para salgados
            </p>
          </div>
          <NewRecipeDialog onAdd={addRecipe} />
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-[280px_1fr] gap-6">
          {/* Recipe List */}
          <div className="space-y-2">
            <p className="text-[10px] uppercase font-mono text-zinc-600 mb-3">Receitas Salvas</p>
            {recipes.length === 0 && (
              <div className="text-center py-10 text-zinc-700 border border-white/5 rounded-xl">
                <BookOpen className="h-8 w-8 mx-auto mb-2 opacity-30" />
                <p className="text-xs font-mono">Nenhuma receita ainda</p>
              </div>
            )}
            {recipes.map(r => (
              <div key={r.id}
                onClick={() => setSelected(r.id)}
                className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${selected === r.id ? "border-violet-500/40 bg-violet-500/10" : "border-white/5 hover:border-white/10 bg-white/[0.02]"}`}
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-white/90 truncate">{r.name}</p>
                  <p className="text-[10px] font-mono text-zinc-500">{r.steps.length} steps · {products.find(p => p.code === r.productCode)?.name}</p>
                </div>
                <div className="flex items-center gap-2">
                  {r.isSalgado && <Badge className="text-[9px] border-amber-500/30 text-amber-400 bg-transparent font-black px-1.5">SALG</Badge>}
                  <button onClick={e => { e.stopPropagation(); deleteRecipe(r.id); }} className="text-zinc-700 hover:text-red-400">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Step Editor */}
          <div>
            {!recipe ? (
              <div className="text-center py-20 text-zinc-700 border border-white/5 rounded-xl">
                <BookOpen className="h-12 w-12 mx-auto mb-3 opacity-20" />
                <p className="text-sm font-mono">Selecione ou crie uma receita para editar seus steps</p>
              </div>
            ) : (
              <Card className="glass-cyber border-white/10">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="text-white font-black flex items-center gap-2">
                        {recipe.name}
                        {recipe.isSalgado && <Badge className="text-[9px] border-amber-500/30 text-amber-400 bg-transparent font-black">SALGADO</Badge>}
                      </CardTitle>
                      <p className="text-[10px] font-mono text-zinc-500 mt-1">
                        {recipe.steps.length} steps · {recipe.steps.filter(s => s.salgadoOnly).length} steps específicos de salgado
                      </p>
                    </div>
                    <Button size="sm" onClick={addStep} className="bg-violet-500 hover:bg-violet-600 text-white font-black text-xs gap-1">
                      <Plus className="h-3.5 w-3.5" /> Adicionar Step
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2">
                  {recipe.steps.length === 0 && (
                    <div className="text-center py-10 text-zinc-700">
                      <p className="text-xs font-mono">Clique em "Adicionar Step" para começar</p>
                    </div>
                  )}
                  {recipe.steps.map((step, i) => (
                    <StepRow
                      key={step.id}
                      step={step}
                      devices={devices.map(d => ({ id: d.id, name: d.name, actuators: d.actuators }))}
                      onUpdate={updateStep}
                      onDelete={() => deleteStep(step.id)}
                      onMove={dir => moveStep(step.id, dir)}
                      isFirst={i === 0}
                      isLast={i === recipe.steps.length - 1}
                    />
                  ))}

                  {/* Salgado Extra Step Legend */}
                  {recipe.isSalgado && recipe.steps.some(s => s.salgadoOnly) && (
                    <div className="mt-4 p-3 rounded-xl border border-amber-500/20 bg-amber-500/5">
                      <p className="text-[10px] font-mono text-amber-400 flex items-center gap-2">
                        <Beef className="h-3 w-3" />
                        Steps marcados como "Só Salgado" são etapas extras exclusivas para este produto (ex: recheio, selagem especial).
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
