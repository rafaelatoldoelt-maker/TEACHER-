import { useState } from "react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Edit2, Plus, Trash2 } from "lucide-react";
import { useFactory, type Device, type DeviceSensor, type DeviceActuator, type SensorType, type ActuatorType } from "@/store/factoryStore";
import { toast } from "@/components/ui/sonner";
import { v4 as uuid } from "uuid";

const SENSOR_TYPES: { value: SensorType; label: string }[] = [
  { value: "temperature", label: "Temperatura" },
  { value: "pressure", label: "Pressão" },
  { value: "proximity", label: "Proximidade" },
  { value: "speed", label: "Velocidade" },
  { value: "weight", label: "Peso" },
  { value: "current", label: "Corrente" },
  { value: "voltage", label: "Tensão" },
  { value: "flow", label: "Fluxo" },
  { value: "level", label: "Nível" },
  { value: "vibration", label: "Vibração" },
  { value: "count", label: "Contagem" },
];

const ACTUATOR_TYPES: { value: ActuatorType; label: string }[] = [
  { value: "motor", label: "Motor" },
  { value: "relay", label: "Relé" },
  { value: "servo", label: "Servo" },
  { value: "valve", label: "Válvula" },
  { value: "pump", label: "Bomba" },
  { value: "heater", label: "Aquecedor" },
  { value: "fan", label: "Ventilador" },
  { value: "solenoid", label: "Solenoide" },
];

export function DeviceEditor({ device }: { device: Device }) {
  const { dispatch } = useFactory();
  const [open, setOpen] = useState(false);

  // New Sensor State
  const [newSensorType, setNewSensorType] = useState<SensorType>("temperature");
  const [newSensorName, setNewSensorName] = useState("");
  const [newSensorUnit, setNewSensorUnit] = useState("°C");

  // New Actuator State
  const [newActType, setNewActType] = useState<ActuatorType>("motor");
  const [newActName, setNewActName] = useState("");

  const handleAddSensor = () => {
    if (!newSensorName) return toast.error("Nome do sensor é obrigatório");
    
    const sensor: DeviceSensor = {
      id: `${device.id}-S${device.sensors.length + 1}-${uuid().slice(0, 4)}`,
      deviceId: device.id,
      name: newSensorName,
      type: newSensorType,
      unit: newSensorUnit,
      value: 0,
      status: "ok",
      thresholds: { min: 0, max: 100 },
      history: []
    };

    dispatch({ type: "ADD_DEVICE_SENSOR", payload: { deviceId: device.id, sensor } });
    toast.success(`Sensor ${newSensorName} adicionado!`);
    setNewSensorName("");
  };

  const handleRemoveSensor = (sensorId: string) => {
    dispatch({ type: "REMOVE_DEVICE_SENSOR", payload: { deviceId: device.id, sensorId } });
    toast.info("Sensor removido");
  };

  const handleAddActuator = () => {
    if (!newActName) return toast.error("Nome do atuador é obrigatório");

    const actuator: DeviceActuator = {
      id: `${device.id}-A${device.actuators.length + 1}-${uuid().slice(0, 4)}`,
      deviceId: device.id,
      name: newActName,
      type: newActType,
      active: false,
      ...(newActType === "motor" || newActType === "fan" || newActType === "pump" ? { value: 0 } : {})
    };

    dispatch({ type: "ADD_DEVICE_ACTUATOR", payload: { deviceId: device.id, actuator } });
    toast.success(`Atuador ${newActName} adicionado!`);
    setNewActName("");
  };

  const handleRemoveActuator = (actuatorId: string) => {
    dispatch({ type: "REMOVE_DEVICE_ACTUATOR", payload: { deviceId: device.id, actuatorId } });
    toast.info("Atuador removido");
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm" className="text-[10px] font-black uppercase tracking-wider border-white/10 hover:bg-white/5">
          <Edit2 className="h-3.5 w-3.5 mr-2" />
          Editar Componentes
        </Button>
      </SheetTrigger>
      <SheetContent className="bg-zinc-950 border-white/10 w-full sm:max-w-md overflow-y-auto">
        <SheetHeader className="mb-6">
          <SheetTitle className="text-xl font-black text-white">Editar {device.name}</SheetTitle>
          <SheetDescription className="text-zinc-400">
            Adicione ou remova componentes desta máquina.
          </SheetDescription>
        </SheetHeader>

        {/* ── Add Sensor ─────────────────────────────────────────────────── */}
        <div className="space-y-4 mb-8">
          <h3 className="text-xs font-black uppercase tracking-widest text-emerald-400 border-b border-white/10 pb-2">Novo Sensor</h3>
          <div className="space-y-3">
            <div>
              <Label className="text-[10px] uppercase text-zinc-500">Nome</Label>
              <Input 
                value={newSensorName} 
                onChange={e => setNewSensorName(e.target.value)} 
                placeholder="Ex: Temp. Esteira" 
                className="bg-black/50 border-white/10 mt-1" 
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-[10px] uppercase text-zinc-500">Tipo</Label>
                <Select value={newSensorType} onValueChange={(v) => setNewSensorType(v as SensorType)}>
                  <SelectTrigger className="bg-black/50 border-white/10 mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SENSOR_TYPES.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-[10px] uppercase text-zinc-500">Unidade</Label>
                <Input 
                  value={newSensorUnit} 
                  onChange={e => setNewSensorUnit(e.target.value)} 
                  placeholder="Ex: °C, bar, %" 
                  className="bg-black/50 border-white/10 mt-1" 
                />
              </div>
            </div>
            <Button onClick={handleAddSensor} className="w-full bg-emerald-500 hover:bg-emerald-600 text-white font-bold">
              <Plus className="h-4 w-4 mr-2" /> Adicionar Sensor
            </Button>
          </div>
        </div>

        {/* ── Existing Sensors ────────────────────────────────────────────── */}
        <div className="space-y-2 mb-8">
          <h3 className="text-[10px] uppercase text-zinc-500 mb-3">Sensores Atuais</h3>
          {device.sensors.map(s => (
            <div key={s.id} className="flex items-center justify-between p-3 rounded-lg border border-white/5 bg-white/[0.02]">
              <div>
                <p className="text-sm font-bold text-white/90">{s.name}</p>
                <p className="text-[10px] text-zinc-500 font-mono">{s.id} · {s.type} ({s.unit})</p>
              </div>
              <Button variant="ghost" size="icon" className="h-8 w-8 text-red-400 hover:bg-red-500/10 hover:text-red-300" onClick={() => handleRemoveSensor(s.id)}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
          {device.sensors.length === 0 && <p className="text-xs text-zinc-600 italic">Nenhum sensor</p>}
        </div>

        {/* ── Add Actuator ───────────────────────────────────────────────── */}
        <div className="space-y-4 mb-8">
          <h3 className="text-xs font-black uppercase tracking-widest text-cyan-400 border-b border-white/10 pb-2">Novo Atuador</h3>
          <div className="space-y-3">
            <div>
              <Label className="text-[10px] uppercase text-zinc-500">Nome</Label>
              <Input 
                value={newActName} 
                onChange={e => setNewActName(e.target.value)} 
                placeholder="Ex: Motor Principal" 
                className="bg-black/50 border-white/10 mt-1" 
              />
            </div>
            <div>
              <Label className="text-[10px] uppercase text-zinc-500">Tipo</Label>
              <Select value={newActType} onValueChange={(v) => setNewActType(v as ActuatorType)}>
                <SelectTrigger className="bg-black/50 border-white/10 mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ACTUATOR_TYPES.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <Button onClick={handleAddActuator} className="w-full bg-cyan-500 hover:bg-cyan-600 text-white font-bold">
              <Plus className="h-4 w-4 mr-2" /> Adicionar Atuador
            </Button>
          </div>
        </div>

        {/* ── Existing Actuators ──────────────────────────────────────────── */}
        <div className="space-y-2 mb-8">
          <h3 className="text-[10px] uppercase text-zinc-500 mb-3">Atuadores Atuais</h3>
          {device.actuators.map(a => (
            <div key={a.id} className="flex items-center justify-between p-3 rounded-lg border border-white/5 bg-white/[0.02]">
              <div>
                <p className="text-sm font-bold text-white/90">{a.name}</p>
                <p className="text-[10px] text-zinc-500 font-mono">{a.id} · {a.type}</p>
              </div>
              <Button variant="ghost" size="icon" className="h-8 w-8 text-red-400 hover:bg-red-500/10 hover:text-red-300" onClick={() => handleRemoveActuator(a.id)}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
          {device.actuators.length === 0 && <p className="text-xs text-zinc-600 italic">Nenhum atuador</p>}
        </div>

      </SheetContent>
    </Sheet>
  );
}
