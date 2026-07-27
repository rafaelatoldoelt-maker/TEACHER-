import { useState, useCallback, useEffect, useRef } from "react";
import ReactFlow, {
  Background, Controls, MiniMap, addEdge,
  useNodesState, useEdgesState, BackgroundVariant,
  type Connection, type Edge, type Node, MarkerType,
  type NodeChange, type EdgeChange, ReactFlowProvider, ConnectionMode,
} from "reactflow";
import "reactflow/dist/style.css";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Download, Trash2, Code2, Eye, Copy, Plus, Search, ChevronDown, ChevronRight, Info, Save, Check, X, Zap } from "lucide-react";
import SchematicNode from "./SchematicNode";
import { COMPONENT_LIBRARY, COMPONENT_CATEGORIES, generateNetlist, type SchematicComponent } from "@/store/pinEditorStore";
import { useFactory } from "@/store/factoryStore";
import Editor from "@monaco-editor/react";
import { v4 as uuid } from "uuid";

const nodeTypes = { schematic: SchematicNode };

const WIRE_COLOR: Record<string, string> = {
  power: "#ef4444", gnd: "#374151", default: "#06b6d4", pwm: "#8b5cf6", analog: "#f59e0b",
};

const SKETCH_DEFAULT = `// Arduino Eye — Sketch gerado pelo Editor de Pinagem
#include <Servo.h>
#include <HX711.h>

#define SERVO_1   13
#define SERVO_2   14
#define SERVO_3   15
#define SOLENOID  12
#define HX_DOUT   32
#define HX_SCK    33

Servo s1, s2, s3;
HX711 scale;

void setup() {
  Serial.begin(115200);
  s1.attach(SERVO_1);
  s2.attach(SERVO_2);
  s3.attach(SERVO_3);
  pinMode(SOLENOID, OUTPUT);
  scale.begin(HX_DOUT, HX_SCK);
  scale.tare();
  Serial.println("[Arduino Eye] OK");
}

void loop() {
  if (scale.is_ready()) {
    float w = scale.get_units(5);
    Serial.printf(
      "{\\"type\\":\\"telemetry\\",\\"device\\":\\"M-01\\",\\"sensors\\":{\\"M01-S1\\":%.1f}}\\n", w
    );
  }
  delay(500);
}
`;

const SKETCH_ARD05_EMPACOTADORA = `// ARD-05 Empacotadora — Sketch gerado pelo Editor de Pinagem
// Gerado automaticamente — nao edite manualmente

#include <SoftwareSerial.h>

// ─── RS485 / MAX485 ─────────────────────────────────────────────
#define RO_PIN    4   // Receive Out  → D4
#define DI_PIN    3   // Driver In    → D3
#define RE_DE_PIN 2   // RE + DE tied → D2

// ─── HC-SR04 (Ultrassonico) ─────────────────────────────────────
#define TRIG_PIN  8   // Trigger → D8
#define ECHO_PIN  9   // Echo    → D9

// ─── Rele Active-Low ────────────────────────────────────────────
#define RELAY_PIN   7
#define RELAY_ON    LOW
#define RELAY_OFF   HIGH

// ─── DRV8833 (Driver de Motor) ───────────────────────────────────
#define MOTOR_IN1  10  // Motor A — IN1 → D10
#define MOTOR_IN2  11  // Motor A — IN2 → D11
#define MOTOR_IN3  12  // Motor B — IN3 → D12
#define MOTOR_IN4  13  // Motor B — IN4 → D13

// ─── Switches fisicos ───────────────────────────────────────────
#define SW_REV_PIN  5  // Switch Reverso  → D5
#define SW_STOP_PIN 6  // Switch Parada   → D6

SoftwareSerial RS485Serial(RO_PIN, DI_PIN);

void setup() {
  Serial.begin(115200);
  RS485Serial.begin(9600);
  pinMode(RE_DE_PIN, OUTPUT);
  digitalWrite(RE_DE_PIN, LOW); // Modo recepcao

  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);

  pinMode(RELAY_PIN, OUTPUT);
  digitalWrite(RELAY_PIN, RELAY_OFF);

  pinMode(MOTOR_IN1, OUTPUT); pinMode(MOTOR_IN2, OUTPUT);
  pinMode(MOTOR_IN3, OUTPUT); pinMode(MOTOR_IN4, OUTPUT);
  // Motor parado
  digitalWrite(MOTOR_IN1, LOW); digitalWrite(MOTOR_IN2, LOW);
  digitalWrite(MOTOR_IN3, LOW); digitalWrite(MOTOR_IN4, LOW);

  pinMode(SW_REV_PIN, INPUT_PULLUP);
  pinMode(SW_STOP_PIN, INPUT_PULLUP);

  Serial.println("[ARD-05] Empacotadora OK");
}

float lerDistancia() {
  digitalWrite(TRIG_PIN, LOW); delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH); delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);
  long dur = pulseIn(ECHO_PIN, HIGH, 30000);
  return (dur == 0) ? 999.0 : dur * 0.017;
}

void loop() {
  float dist = lerDistancia();
  // Envia telemetria JSON
  Serial.printf(
    "{\\"type\\":\\"telemetry\\",\\"device\\":\\"M-15\\","
    "\\"sensors\\":{\\"M15-S1\\":%.1f}}\\n", dist
  );
  delay(200);
}
`;


interface PinEditorProps {
  initialDeviceFilter?: string;
  height?: string;
}

export default function PinEditor({ initialDeviceFilter, height = "600px" }: PinEditorProps) {
  const { devices, schematics, dispatch } = useFactory();
  const [nodes, setNodes, onNodesChange] = useNodesState<SchematicComponent>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [netlist, setNetlist] = useState<ReturnType<typeof generateNetlist> | null>(null);
  // Determine sketch based on device context
  const defaultSketch = initialDeviceFilter === "M-15" ? SKETCH_ARD05_EMPACOTADORA : SKETCH_DEFAULT;
  const [sketch, setSketch] = useState(defaultSketch);
  const [selectedNode, setSelectedNode] = useState<Node<SchematicComponent> | null>(null);
  const [showNetlist, setShowNetlist] = useState(false);
  const [search, setSearch] = useState("");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [saveFlash, setSaveFlash] = useState(false);

  // Categorize library
  const byCategory = Object.entries(COMPONENT_LIBRARY).reduce<Record<string, string[]>>((acc, [key, val]) => {
    const cat = val.category ?? "passive";
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(key);
    return acc;
  }, {});

  const filteredByCategory = Object.entries(byCategory).reduce<Record<string, string[]>>((acc, [cat, keys]) => {
    const filtered = search ? keys.filter(k => k.toLowerCase().includes(search.toLowerCase()) || COMPONENT_LIBRARY[k]?.description?.toLowerCase().includes(search.toLowerCase())) : keys;
    if (filtered.length) acc[cat] = filtered;
    return acc;
  }, {});

  // Wire color keyed to source pin type
  const getWireColor = useCallback((sourceHandle: string | null, sourceId: string) => {
    const node = nodes.find(n => n.id === sourceId);
    const pin = (node?.data as SchematicComponent)?.pins?.find(p => p.id === sourceHandle);
    const map: Record<string,string> = {
      power:"#ef4444", gnd:"#111827", digital:"#22d3ee", analog:"#fbbf24",
      pwm:"#a78bfa", uart:"#f472b6", i2c_sda:"#34d399", i2c_scl:"#34d399",
      spi:"#fb923c", nc:"#6b7280",
    };
    return map[pin?.type ?? "nc"] ?? "#22c55e";
  }, [nodes]);

  /** Inject a pin label into a protoboard hole whenever a wire is drawn */
  const injectHoleLabel = useCallback((
    nodeId: string, holeId: string, label: string
  ) => {
    setNodes(ns => ns.map(n => {
      if (n.id !== nodeId || (n.data as SchematicComponent).type !== "PROTOBOARD") return n;
      const prev = (n.data as any).holeAssignments ?? {};
      return { ...n, data: { ...n.data, holeAssignments: { ...prev, [holeId]: label } } };
    }));
  }, [setNodes]);

  /** Remove a protoboard hole label when its wire is deleted */
  const removeHoleLabel = useCallback((edge: Edge) => {
    const clearHole = (nodeId: string, holeId: string) => {
      setNodes(ns => ns.map(n => {
        if (n.id !== nodeId || (n.data as SchematicComponent).type !== "PROTOBOARD") return n;
        const prev: Record<string,string> = (n.data as any).holeAssignments ?? {};
        const next = Object.fromEntries(Object.entries(prev).filter(([k]) => k !== holeId));
        return { ...n, data: { ...n.data, holeAssignments: next } };
      }));
    };
    if (edge.source && edge.sourceHandle) clearHole(edge.source, edge.sourceHandle);
    if (edge.target && edge.targetHandle) clearHole(edge.target, edge.targetHandle);
  }, [setNodes]);

  const onConnect = useCallback((params: Connection) => {
    const col = getWireColor(params.sourceHandle ?? null, params.source ?? "");

    // Resolve readable pin labels for both endpoints
    const srcNode = nodes.find(n => n.id === params.source);
    const tgtNode = nodes.find(n => n.id === params.target);
    const srcPin  = (srcNode?.data as SchematicComponent)?.pins?.find(p => p.id === params.sourceHandle);
    const tgtPin  = (tgtNode?.data as SchematicComponent)?.pins?.find(p => p.id === params.targetHandle);

    const srcLabel = srcPin?.label ?? params.sourceHandle ?? "";
    const tgtLabel = tgtPin?.label ?? params.targetHandle ?? "";

    // Auto-label protoboard holes
    if (params.target && params.targetHandle)
      injectHoleLabel(params.target, params.targetHandle, srcLabel);
    if (params.source && params.sourceHandle)
      injectHoleLabel(params.source, params.sourceHandle, tgtLabel);

    setEdges(eds => addEdge({
      ...params, id: `e-${uuid().slice(0,8)}`, type: "smoothstep",
      style: { stroke: col, strokeWidth: 3, filter: `drop-shadow(0 0 3px ${col}66)` },
      markerEnd: { type: MarkerType.ArrowClosed, color: col, width: 12, height: 12 },
    } as Edge, eds));
  }, [setEdges, getWireColor, nodes, injectHoleLabel]);

  // Click a wire → select it (show info panel). Don't delete automatically.
  const [selectedEdge, setSelectedEdge] = useState<Edge | null>(null);

  const onEdgeClick = useCallback((_: React.MouseEvent, edge: Edge) => {
    setSelectedEdge(prev => prev?.id === edge.id ? null : edge);
    // Highlight selected edge
    setEdges(eds => eds.map(e => ({
      ...e,
      style: {
        ...e.style,
        strokeWidth: e.id === edge.id ? 4 : 2.5,
        filter: e.id === edge.id
          ? `drop-shadow(0 0 6px ${(e.style?.stroke as string) ?? "#06b6d4"})`
          : `drop-shadow(0 0 2px ${(e.style?.stroke as string) ?? "#06b6d4"}44)`,
      },
      animated: e.id === edge.id,
    })));
  }, [setEdges]);

  const deleteSelectedEdge = useCallback(() => {
    if (!selectedEdge) return;
    removeHoleLabel(selectedEdge);
    setEdges(eds => eds.map(e => ({
      ...e,
      style: { ...e.style, strokeWidth: 2.5 },
      animated: false,
    })).filter(e => e.id !== selectedEdge.id));
    setSelectedEdge(null);
  }, [selectedEdge, setEdges, removeHoleLabel]);

  // Resolve readable labels for the selected edge
  const edgeSrcLabel = (() => {
    if (!selectedEdge) return "";
    const n = nodes.find(nd => nd.id === selectedEdge.source);
    const pin = (n?.data as SchematicComponent)?.pins?.find(p => p.id === selectedEdge.sourceHandle);
    return pin?.label ?? selectedEdge.sourceHandle ?? selectedEdge.source ?? "";
  })();
  const edgeTgtLabel = (() => {
    if (!selectedEdge) return "";
    const n = nodes.find(nd => nd.id === selectedEdge.target);
    const pin = (n?.data as SchematicComponent)?.pins?.find(p => p.id === selectedEdge.targetHandle);
    return pin?.label ?? selectedEdge.targetHandle ?? selectedEdge.target ?? "";
  })();
  const edgeSrcNodeLabel = nodes.find(n => n.id === selectedEdge?.source)?.data?.label ?? selectedEdge?.source ?? "";
  const edgeTgtNodeLabel = nodes.find(n => n.id === selectedEdge?.target)?.data?.label ?? selectedEdge?.target ?? "";


  // Delete/Backspace removes selected nodes & edges
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key !== "Delete" && e.key !== "Backspace") return;
      const t = e.target as HTMLElement;
      if (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable) return;
      setNodes(ns => ns.filter(n => !n.selected));
      setEdges(eds => eds.filter(e => !(e as any).selected));
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [setNodes, setEdges]);

  // Custom event: delete button inside node dispatches this
  useEffect(() => {
    const h = (e: Event) => {
      const id = (e as CustomEvent).detail as string;
      setNodes(ns => ns.filter(n => n.id !== id));
      setEdges(eds => eds.filter(e => e.source !== id && e.target !== id));
    };
    window.addEventListener("schematic:delete-node", h);
    return () => window.removeEventListener("schematic:delete-node", h);
  }, [setNodes, setEdges]);

  useEffect(() => {
    if (!nodes.length) { setNetlist(null); return; }
    setNetlist(generateNetlist(
      nodes.map(n => ({ id: n.id, data: n.data })),
      edges.map(e => ({ id: e.id, source: e.source, sourceHandle: e.sourceHandle ?? null, target: e.target, targetHandle: e.targetHandle ?? null }))
    ));
  }, [nodes, edges]);

  const addComponent = useCallback((type: string, deviceRef?: string, customLabel?: string) => {
    const tpl = COMPONENT_LIBRARY[type];
    if (!tpl) return;
    const id = `${type.toLowerCase()}_${uuid().slice(0,6)}`;
    setNodes(ns => [...ns, {
      id, type: "schematic",
      position: { x: 80 + Math.random() * 400, y: 60 + Math.random() * 300 },
      data: { ...tpl, id, label: customLabel ?? `${type} #${ns.length + 1}`, deviceRef },
    } as Node<SchematicComponent>]);
  }, [setNodes]);

  const autoPopulate = useCallback(() => {
    const dev = devices.find(d => d.id === initialDeviceFilter);
    if (!dev) return;

    // ══════════════════════════════════════════════════════════════════════════
    // M-15 Empacotadora — Digital Twin EXATO do ARD-5
    // Pin handle IDs verificados contra COMPONENT_LIBRARY em pinEditorStore.ts
    // ══════════════════════════════════════════════════════════════════════════
    if (initialDeviceFilter === "M-15") {
      const IDS = {
        ard:    "m15-arduino",
        max:    "m15-max485",
        hc:     "m15-hcsr04",
        rly:    "m15-relay",
        drv:    "m15-drv8833",
        motA:   "m15-motor-a",
        motB:   "m15-motor-b",
        swRev:  "m15-sw-rev",
        swStop: "m15-sw-stop",
      };

      const layout: { id: string; type: string; label: string; x: number; y: number }[] = [
        { id: IDS.ard,    type: "ARDUINO_UNO", label: "Arduino UNO [ARD-5]",        x: 40,  y: 60   },
        { id: IDS.max,    type: "MAX485",      label: "MAX485 (RS-485 Bus)",        x: 440, y: 20   },
        { id: IDS.hc,     type: "HC_SR04",     label: "HC-SR04 (Sensor Distância)", x: 440, y: 260  },
        { id: IDS.rly,    type: "RELAY",       label: "Relé Active-Low (D7)",       x: 440, y: 430  },
        { id: IDS.drv,    type: "DRV8833",     label: "DRV8833 (Motor Driver)",     x: 720, y: 20   },
        { id: IDS.motA,   type: "DC_MOTOR",    label: "Motor DC A (Horário)",       x: 960, y: 40   },
        { id: IDS.motB,   type: "DC_MOTOR",    label: "Motor DC B (Anti-Hor.)",     x: 960, y: 220  },
        { id: IDS.swRev,  type: "PUSH_BUTTON", label: "SW Reverso (D5)",            x: 40,  y: 500  },
        { id: IDS.swStop, type: "PUSH_BUTTON", label: "SW Parada (D6)",             x: 260, y: 500  },
      ];

      const newNodes: Node<SchematicComponent>[] = layout
        .map(({ id, type, label, x, y }) => {
          const tpl = COMPONENT_LIBRARY[type];
          if (!tpl) return null;
          return {
            id, type: "schematic",
            position: { x, y },
            data: { ...tpl, id, label, deviceRef: dev.id },
          } as Node<SchematicComponent>;
        })
        .filter(Boolean) as Node<SchematicComponent>[];

      // ── Fiação EXATA — handle IDs = pin.id reais da COMPONENT_LIBRARY ────────
      const wiring: [string, string, string, string, string][] = [
        // RS-485 / MAX485
        [IDS.ard, "D2",    IDS.max, "RE",   "#22d3ee"],
        [IDS.ard, "D2",    IDS.max, "DE",   "#22d3ee"],
        [IDS.ard, "D3",    IDS.max, "DI",   "#f472b6"],
        [IDS.max, "RO",    IDS.ard, "D4",   "#f472b6"],
        // HC-SR04
        [IDS.ard, "D8",    IDS.hc,  "TRIG", "#22d3ee"],
        [IDS.hc,  "ECHO",  IDS.ard, "D9",   "#22d3ee"],
        // Relé
        [IDS.ard, "D7",    IDS.rly, "IN",   "#64748b"],
        // DRV8833 control
        [IDS.ard, "D10",   IDS.drv, "IN1",  "#a78bfa"],
        [IDS.ard, "D11",   IDS.drv, "IN2",  "#a78bfa"],
        [IDS.ard, "D12",   IDS.drv, "IN3",  "#a78bfa"],
        [IDS.ard, "D13",   IDS.drv, "IN4",  "#a78bfa"],
        // DRV8833 → Motors
        [IDS.drv, "OUT1",  IDS.motA, "A",   "#dc2626"],
        [IDS.drv, "OUT2",  IDS.motA, "B",   "#dc2626"],
        [IDS.drv, "OUT3",  IDS.motB, "A",   "#dc2626"],
        [IDS.drv, "OUT4",  IDS.motB, "B",   "#dc2626"],
        // Switches (INPUT_PULLUP)
        [IDS.ard, "D5",    IDS.swRev,  "P1","#94a3b8"],
        [IDS.ard, "D6",    IDS.swStop, "P1","#94a3b8"],
        // 5V rail
        [IDS.ard, "5V",    IDS.max, "VCC",  "#ef4444"],
        [IDS.ard, "5V",    IDS.hc,  "VCC",  "#ef4444"],
        [IDS.ard, "5V",    IDS.rly, "VCC",  "#ef4444"],
        [IDS.ard, "5V",    IDS.drv, "VCC",  "#ef4444"],
        // GND rail
        [IDS.ard, "GND_L", IDS.max, "GND",  "#374151"],
        [IDS.ard, "GND_L", IDS.hc,  "GND",  "#374151"],
        [IDS.ard, "GND_L", IDS.rly, "GND",  "#374151"],
        [IDS.ard, "GND_L", IDS.drv, "GND",  "#374151"],
      ];

      const newEdges: Edge[] = wiring.map(([src, srcH, tgt, tgtH, col], i) => ({
        id: `e-m15-${i}`,
        source: src, sourceHandle: srcH,
        target: tgt, targetHandle: tgtH,
        type: "smoothstep",
        style: { stroke: col, strokeWidth: 2.5, filter: `drop-shadow(0 0 3px ${col}66)` },
        markerEnd: { type: MarkerType.ArrowClosed, color: col, width: 12, height: 12 },
      }));

      setNodes(newNodes);
      setEdges(newEdges);
      setTimeout(() => {
        dispatch({ type: "SAVE_PIN_MAP", payload: { deviceId: "M-15", map: {}, nodes: newNodes, edges: newEdges } });
      }, 300);
      return;
    }

    // ── Default auto-populate (outros dispositivos) ───────────────────────────────────────
    addComponent("ESP32", initialDeviceFilter, `ESP32 [${dev.id}]`);
    dev.actuators.forEach((a, i) => {
      const t = a.type === "servo" ? "SERVO" : a.type === "solenoid" ? "SOLENOID" : a.type === "relay" ? "RELAY" : "DC_MOTOR";
      setTimeout(() => addComponent(t, `${dev.id}-A${i+1}`, a.name), i * 60);
    });
    dev.sensors.forEach((s, i) => {
      const t = s.type === "weight" ? "HX711" : s.type === "temperature" ? "DS18B20" : s.type === "proximity" ? "HC_SR04" : "DHT22";
      setTimeout(() => addComponent(t, `${dev.id}-S${i+1}`, s.name), (dev.actuators.length + i) * 60);
    });
  }, [devices, initialDeviceFilter, addComponent, setNodes, setEdges, dispatch]);

  const exportNetlist = () => {
    if (!netlist) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(netlist, null, 2)], { type: "application/json" }));
    a.download = `netlist_${Date.now()}.json`;
    a.click();
  };

  const savePinMap = useCallback(() => {
    const deviceId = initialDeviceFilter;
    if (!deviceId) return;
    const combined: Record<string, string> = {};
    nodes.forEach(n => {
      const d = n.data as SchematicComponent;
      if (d.type === "PROTOBOARD") {
        const ha = (d as any).holeAssignments ?? {};
        Object.assign(combined, ha);
      }
    });
    edges.forEach(e => {
      const srcNode = nodes.find(n => n.id === e.source);
      const tgtNode = nodes.find(n => n.id === e.target);
      const srcPin = (srcNode?.data as SchematicComponent)?.pins?.find(p => p.id === e.sourceHandle);
      const tgtPin = (tgtNode?.data as SchematicComponent)?.pins?.find(p => p.id === e.targetHandle);
      if (srcPin && tgtPin) combined[srcPin.label] = tgtPin.label;
    });
    dispatch({ type: "SAVE_PIN_MAP", payload: { deviceId, map: combined, nodes, edges } });
    setSaveFlash(true);
    setTimeout(() => setSaveFlash(false), 2000);
  }, [nodes, edges, initialDeviceFilter, dispatch]);

  // Hydrate schematic when a device is selected
  useEffect(() => {
    if (initialDeviceFilter) {
      const saved = schematics?.[initialDeviceFilter];
      if (saved) {
        setNodes(saved.nodes || []);
        setEdges(saved.edges || []);
      } else {
        setNodes([]);
        setEdges([]);
      }
    } else {
      setNodes([]);
      setEdges([]);
    }
  }, [initialDeviceFilter, schematics, setNodes, setEdges]);

  // Auto-populate M-15 com fiação completa no primeiro carregamento
  const didAutoPopulateRef = useRef(false);
  useEffect(() => {
    if (initialDeviceFilter === "M-15" && nodes.length === 0 && !didAutoPopulateRef.current && !schematics?.["M-15"]) {
      didAutoPopulateRef.current = true;
      setTimeout(() => autoPopulate(), 300);
    }
  }, [initialDeviceFilter, nodes.length, schematics, autoPopulate]);

  return (
    <ReactFlowProvider>
    <div className="flex flex-col rounded-xl overflow-hidden border border-white/5" style={{ height }}>
      {/* Toolbar */}
      <div className="flex items-center gap-2 px-3 py-1.5 bg-black/60 border-b border-white/5 flex-none">
        <span className="text-[9px] font-black uppercase tracking-widest text-cyan-400">⚡ Editor de Pinagem</span>
        <div className="flex-1"/>
        {initialDeviceFilter && (
          <Button size="sm" className="h-6 px-2 text-[8px] bg-cyan-500/20 border border-cyan-500/30 text-cyan-400 hover:bg-cyan-500/30" onClick={autoPopulate}>
            Auto-popular {initialDeviceFilter}
          </Button>
        )}
        {initialDeviceFilter && (
          <Button size="sm" className={`h-6 px-2 text-[8px] border transition-all ${saveFlash ? "bg-green-500/30 border-green-400/50 text-green-300" : "bg-violet-500/20 border-violet-500/30 text-violet-300 hover:bg-violet-500/30"}`} onClick={savePinMap}>
            {saveFlash ? <><Check className="h-3 w-3 mr-1"/>Salvo!</> : <><Save className="h-3 w-3 mr-1"/>Salvar Mapa</>}
          </Button>
        )}
        <Button size="sm" variant="outline" className="h-6 px-2 text-[8px] border-white/10" onClick={exportNetlist} disabled={!netlist}>
          <Download className="h-3 w-3 mr-1"/> Netlist
        </Button>
        <Button size="sm" variant="outline" className="h-6 px-2 text-[8px] border-red-500/20 text-red-400 hover:bg-red-500/10" onClick={() => { setNodes([]); setEdges([]); }}>
          <Trash2 className="h-3 w-3"/>
        </Button>
      </div>

      <div className="flex flex-1 min-h-0">
        {/* LEFT: Component Library Sidebar */}
        <div className="w-52 border-r border-white/5 bg-black/50 flex flex-col flex-none overflow-hidden">
          <div className="p-2 border-b border-white/5">
            <div className="relative">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3 w-3 text-zinc-500"/>
              <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="buscar..." className="h-6 pl-6 bg-black/40 border-white/10 text-[10px]"/>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto scrollbar-thin">
            {Object.entries(filteredByCategory).map(([cat, keys]) => {
              const catDef = COMPONENT_CATEGORIES[cat as keyof typeof COMPONENT_CATEGORIES];
              const isOpen = !collapsed[cat];
              return (
                <div key={cat}>
                  <button
                    onClick={() => setCollapsed(c => ({ ...c, [cat]: !c[cat] }))}
                    className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-white/5 transition-colors"
                    style={{ borderLeft: `2px solid ${catDef?.color ?? "#64748b"}` }}
                  >
                    {isOpen ? <ChevronDown className="h-2.5 w-2.5 text-zinc-500"/> : <ChevronRight className="h-2.5 w-2.5 text-zinc-500"/>}
                    <span className="text-[8px] font-black uppercase tracking-widest flex-1 text-left" style={{ color: catDef?.color ?? "#64748b" }}>
                      {catDef?.label ?? cat}
                    </span>
                    <Badge className="text-[7px] px-1 py-0 bg-transparent border-white/10 text-zinc-500">{keys.length}</Badge>
                  </button>
                  {isOpen && keys.map(key => {
                    const def = COMPONENT_LIBRARY[key];
                    return (
                      <button
                        key={key}
                        onClick={() => addComponent(key)}
                        className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-white/5 transition-colors border-b border-white/[0.03] group"
                      >
                        <div className="h-4 w-4 rounded flex-shrink-0 flex items-center justify-center" style={{ background: (def?.color ?? "#64748b") + "22", border: `1px solid ${def?.color ?? "#64748b"}44` }}>
                          <div className="h-1.5 w-1.5 rounded-full" style={{ background: def?.color ?? "#64748b" }}/>
                        </div>
                        <div className="flex-1 text-left min-w-0">
                          <p className="text-[9px] font-bold text-white/80 truncate group-hover:text-white">{key}</p>
                          <p className="text-[7px] text-zinc-600 truncate">{def?.description}</p>
                        </div>
                        <Plus className="h-2.5 w-2.5 text-zinc-600 group-hover:text-cyan-400 flex-shrink-0"/>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
          {/* Pin legend */}
          <div className="p-2 border-t border-white/5 space-y-1">
            <p className="text-[7px] font-black uppercase tracking-widest text-zinc-600 mb-1">Legenda de pinos</p>
            {[["power","#ef4444","Alimentação"],["gnd","#374151","GND"],["digital","#06b6d4","Digital"],["analog","#f59e0b","Analógico"],["pwm","#8b5cf6","PWM"],["i2c_sda","#10b981","I²C"]].map(([t,c,l])=>(
              <div key={t} className="flex items-center gap-1.5">
                <div className="h-2 w-2 rounded-sm flex-shrink-0" style={{ background: c }}/>
                <span className="text-[7px] font-mono text-zinc-500">{l}</span>
              </div>
            ))}
          </div>
        </div>

        {/* CENTER: Canvas */}
        <div className="flex-1 relative">
          <ReactFlow
            nodes={nodes} edges={edges}
            onNodesChange={onNodesChange} onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onEdgeClick={onEdgeClick}
            onNodeClick={(_, n) => setSelectedNode(prev => prev?.id === n.id ? null : n as Node<SchematicComponent>)}
            nodeTypes={nodeTypes} fitView snapToGrid snapGrid={[13, 13]}
            deleteKeyCode={null}
            defaultEdgeOptions={{ type: "smoothstep", style: { stroke: "#22c55e", strokeWidth: 2.5 } }}
            connectionLineStyle={{ stroke: "#06b6d4", strokeWidth: 2.5, strokeDasharray: "6 3" }}
            connectionMode={ConnectionMode.Loose}
            isValidConnection={() => true}
            onPaneClick={() => {
              setSelectedEdge(null);
              setEdges(eds => eds.map(e => ({ ...e, animated: false, style: { ...e.style, strokeWidth: 2.5 } })));
            }}
            proOptions={{ hideAttribution: true }}
            style={{ background: "#f5f5f0" }}
          >
            <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#ddd"/>
            <Controls className="!bg-white/90 !border-gray-200 !rounded-xl !shadow-md [&>button]:!bg-transparent [&>button]:!border-gray-200 [&>button]:!text-gray-500"/>
            <MiniMap nodeColor={(n: Node<SchematicComponent>) => (n.data as SchematicComponent).color ?? "#06b6d4"} className="!bg-white !border-gray-200 !rounded-xl !shadow" maskColor="rgba(245,245,240,0.8)"/>
            {/* Connection hint */}
            <div className="absolute top-2 right-2 z-10">
              <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/90 border border-gray-200 shadow text-[8px] font-mono text-gray-400">
                <Info className="h-2.5 w-2.5"/> Arraste pino → pino para conectar · Clique no fio para ver info
              </div>
            </div>
            {!nodes.length && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="text-center space-y-1">
                  <p className="text-gray-400 text-xs font-mono">← Clique em um componente para adicionar</p>
                  {initialDeviceFilter && <p className="text-blue-400 text-[10px] font-mono">ou use "Auto-popular" para carregar {initialDeviceFilter}</p>}
                </div>
              </div>
            )}
          </ReactFlow>

          {/* ── Edge Info Panel ─────────────────────────────────── */}
          {selectedEdge && (
            <div className="absolute top-2 left-2 z-20 min-w-52 rounded-xl border border-white/20 bg-black/90 backdrop-blur shadow-2xl overflow-hidden">
              <div className="flex items-center justify-between px-3 py-2 border-b border-white/10">
                <div className="flex items-center gap-1.5">
                  <div className="h-2.5 w-2.5 rounded-full" style={{ background: selectedEdge.style?.stroke as string ?? "#06b6d4" }}/>
                  <span className="text-[9px] font-black uppercase tracking-widest text-white">Ligação</span>
                </div>
                <button onClick={() => { setSelectedEdge(null); setEdges(eds => eds.map(e => ({...e, animated:false, style:{...e.style,strokeWidth:2.5}}))); }} className="text-zinc-600 hover:text-white transition-colors">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="px-3 py-2 space-y-2">
                <div className="flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-[7px] font-mono text-zinc-600 uppercase">De</p>
                    <p className="text-[9px] font-black text-white truncate">{edgeSrcNodeLabel}</p>
                    <p className="text-[8px] font-mono" style={{ color: selectedEdge.style?.stroke as string ?? "#06b6d4" }}>{edgeSrcLabel}</p>
                  </div>
                  <Zap className="h-3 w-3 text-zinc-600 flex-shrink-0" />
                  <div className="flex-1 min-w-0 text-right">
                    <p className="text-[7px] font-mono text-zinc-600 uppercase">Para</p>
                    <p className="text-[9px] font-black text-white truncate">{edgeTgtNodeLabel}</p>
                    <p className="text-[8px] font-mono" style={{ color: selectedEdge.style?.stroke as string ?? "#06b6d4" }}>{edgeTgtLabel}</p>
                  </div>
                </div>
                <Button
                  size="sm" variant="destructive"
                  className="w-full h-6 text-[8px] font-black uppercase tracking-wider gap-1"
                  onClick={deleteSelectedEdge}
                >
                  <Trash2 className="h-3 w-3" /> Excluir Ligação
                </Button>
              </div>
            </div>
          )}

          {netlist && (
            <div className="absolute bottom-12 left-3 z-10 flex items-center gap-2">
              <div className="flex items-center gap-3 px-3 py-1 rounded-lg bg-black/80 border border-white/10 backdrop-blur">
                <span className="text-[8px] font-mono text-zinc-500">{netlist.metadata.totalComponents} comp · {netlist.metadata.totalConnections} fios</span>
                {netlist.metadata.unconnectedPins.length > 0 && <Badge className="text-[7px] bg-amber-500/20 text-amber-400 border-amber-500/30 px-1 py-0">{netlist.metadata.unconnectedPins.length} livres</Badge>}
                <button onClick={() => setShowNetlist(v => !v)} className="text-[8px] text-cyan-400 font-mono flex items-center gap-1">
                  <Eye className="h-2.5 w-2.5"/> JSON
                </button>
              </div>
            </div>
          )}
          {showNetlist && netlist && (
            <div className="absolute bottom-16 left-3 w-80 max-h-64 rounded-xl border border-white/10 bg-black/95 z-20 overflow-hidden">
              <div className="flex items-center justify-between px-3 py-1.5 border-b border-white/5">
                <span className="text-[8px] font-black uppercase text-cyan-400">Netlist JSON</span>
                <div className="flex gap-2">
                  <button onClick={exportNetlist} className="text-[7px] text-zinc-500 hover:text-white">⬇ Export</button>
                  <button onClick={() => setShowNetlist(false)} className="text-[7px] text-zinc-500 hover:text-white">✕</button>
                </div>
              </div>
              <pre className="p-3 text-[7px] font-mono text-zinc-400 overflow-auto max-h-52">{JSON.stringify(netlist, null, 2)}</pre>
            </div>
          )}
        </div>

        {/* RIGHT: Inspector + Code */}
        <div className="w-64 border-l border-white/5 bg-black/40 flex flex-col flex-none">
          <Tabs defaultValue="inspector" className="flex flex-col h-full">
            <TabsList className="h-7 bg-transparent border-b border-white/5 rounded-none justify-start px-2 gap-1">
              <TabsTrigger value="inspector" className="text-[8px] h-5 font-black uppercase data-[state=active]:text-cyan-400 data-[state=active]:bg-cyan-500/10 rounded px-2">Inspector</TabsTrigger>
              <TabsTrigger value="code" className="text-[8px] h-5 font-black uppercase data-[state=active]:text-violet-400 data-[state=active]:bg-violet-500/10 rounded px-2">
                <Code2 className="h-2 w-2 mr-1"/>Código
              </TabsTrigger>
            </TabsList>

            <TabsContent value="inspector" className="flex-1 overflow-y-auto p-2 space-y-3 m-0">
              {selectedNode ? (
                <>
                  <div className="rounded-lg border border-white/5 p-2 space-y-1" style={{ borderColor: selectedNode.data.color + "33" }}>
                    <p className="text-[10px] font-black text-white">{selectedNode.data.label}</p>
                    <p className="text-[8px] text-zinc-500">{selectedNode.data.description}</p>
                    {selectedNode.data.deviceRef && <Badge className="text-[7px] bg-cyan-500/10 text-cyan-400 border-cyan-500/20">→ {selectedNode.data.deviceRef}</Badge>}
                  </div>
                  <div>
                    <p className="text-[8px] font-black uppercase tracking-widest text-zinc-600 mb-1.5">Pinos ({selectedNode.data.pins.length})</p>
                    <div className="space-y-1">
                      {selectedNode.data.pins.map(pin => {
                        const connectedEdges = edges.filter(e =>
                          (e.source === selectedNode.id && e.sourceHandle === pin.id) ||
                          (e.target === selectedNode.id && e.targetHandle === pin.id)
                        );
                        const isConnected = connectedEdges.length > 0;
                        const col = { power: "#ef4444", gnd: "#374151", digital: "#06b6d4", analog: "#f59e0b", pwm: "#8b5cf6", i2c_sda: "#10b981", i2c_scl: "#34d399", spi: "#f97316", uart: "#e879f9", nc: "#475569" }[pin.type] ?? "#64748b";
                        
                        return (
                          <div key={pin.id} className="flex flex-col gap-1 p-1.5 rounded border transition-colors" style={{ borderColor: isConnected ? col + "44" : "#ffffff0a", background: isConnected ? col + "0a" : "transparent" }}>
                            <div className="flex items-center gap-1.5">
                              <div className="h-1.5 w-1.5 rounded-full flex-shrink-0" style={{ background: col }}/>
                              <span className="text-[9px] font-mono font-bold text-white flex-1 truncate">{pin.label}</span>
                              <span className="text-[7px] uppercase tracking-widest text-zinc-500">{pin.type}</span>
                            </div>
                            
                            {isConnected && (
                              <div className="mt-1 space-y-1 border-t border-white/10 pt-1.5">
                                {connectedEdges.map(e => {
                                  const isSource = e.source === selectedNode.id;
                                  const otherNodeId = isSource ? e.target : e.source;
                                  const otherHandleId = isSource ? e.targetHandle : e.sourceHandle;
                                  
                                  const otherNode = nodes.find(n => n.id === otherNodeId);
                                  const otherPin = (otherNode?.data as SchematicComponent)?.pins?.find(p => p.id === otherHandleId);
                                  
                                  // For protoboards, also check holeAssignments if it's a hole
                                  const ha = (otherNode?.data as any)?.holeAssignments?.[otherHandleId as string];
                                  
                                  const otherNodeLabel = otherNode?.data.label || otherNodeId;
                                  const otherPinLabel = ha || otherPin?.label || otherHandleId || "?";

                                  return (
                                    <div key={e.id} className="flex items-center gap-1.5 text-[8px] font-mono text-zinc-400 bg-black/40 px-1.5 py-1 rounded">
                                      <Zap className="h-2 w-2 flex-shrink-0" style={{ color: col }} />
                                      <div className="flex flex-col min-w-0">
                                        <span className="text-[7px] uppercase text-zinc-500 leading-none">Conectado a</span>
                                        <span className="truncate leading-tight mt-0.5">
                                          <strong className="text-white/90">{otherNodeLabel}</strong> <span className="text-zinc-600">→</span> <span style={{ color: col }} className="font-bold">{otherPinLabel}</span>
                                        </span>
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
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-center h-24 text-zinc-700">
                  <p className="text-[8px] font-mono text-center">Clique em um componente<br/>para inspecionar</p>
                </div>
              )}
            </TabsContent>

            <TabsContent value="code" className="flex-1 flex flex-col m-0 min-h-0">
              <div className="flex items-center justify-between px-2 py-1 border-b border-white/5">
                <span className="text-[7px] font-mono text-zinc-600">main.ino</span>
                <button onClick={() => navigator.clipboard.writeText(sketch)} className="text-[7px] text-zinc-500 hover:text-white flex items-center gap-0.5">
                  <Copy className="h-2 w-2"/> Copiar
                </button>
              </div>
              <div className="flex-1 min-h-0">
                <Editor height="100%" defaultLanguage="cpp" value={sketch} onChange={v => setSketch(v ?? "")} theme="vs-dark"
                  options={{ fontSize: 9, minimap: { enabled: false }, lineNumbers: "on", scrollBeyondLastLine: false, wordWrap: "on", padding: { top: 6 }, fontFamily: "monospace" }}
                />
              </div>
              <div className="px-2 py-1 border-t border-white/5">
                <p className="text-[7px] text-zinc-700">WASM hook: AVR8js / Wokwi Elements</p>
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
    </ReactFlowProvider>
  );
}
