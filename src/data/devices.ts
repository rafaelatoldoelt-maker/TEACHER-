import type { Device } from "@/store/factoryStore";

// ─── Section definitions ─────────────────────────────────────────────────────
export interface Section {
  id: string;
  name: string;
  order: number;
  deviceIds: string[];
}

export const SECTIONS: Section[] = [
  { id: "SEC-1", name: "Preparo", order: 1, deviceIds: ["M-01", "M-02"] },
  { id: "SEC-2", name: "Fermentação", order: 2, deviceIds: ["M-03", "M-04"] },
  { id: "SEC-3", name: "Formação", order: 3, deviceIds: ["M-05", "M-06", "M-07"] },
  { id: "SEC-4", name: "Corte & Modelagem", order: 4, deviceIds: ["M-08", "M-09", "M-10", "M-11"] },
  { id: "SEC-5", name: "Cocção", order: 5, deviceIds: [] },
  { id: "SEC-6", name: "Embalagem", order: 6, deviceIds: ["M-14", "M-15"] },
];

// ─── Helper to build sensor/actuator quickly ──────────────────────────────────
const S = (id: string, deviceId: string, name: string, type: string, unit: string, value: number, min: number, max: number) =>
  ({ id, deviceId, name, type, unit, value, status: "ok" as const, thresholds: { min, max }, history: [] });

const A = (id: string, deviceId: string, name: string, type: string, active = false, value?: number) =>
  ({ id, deviceId, name, type, active, ...(value !== undefined ? { value } : {}) });

// ─── All Machines (Arduino Eye Config) ───────────────────────────────────────
export const INITIAL_DEVICES: Device[] = [
  // ═══ SEÇÃO 1: PREPARO ═══
  {
    id: "M-01", name: "Dispenser", type: "dispenser", status: "offline", mode: "auto",
    sectionId: "SEC-1",
    description: "Dispenser inicial de ingredientes.",
    position: { x: 60, y: 150 },
    sensors: [
      S("M01-S1", "M-01", "Balança", "weight", "g", 0, 0, 5000),
    ],
    actuators: [
      A("M01-A1", "M-01", "Servo 1 (Óleo)", "servo", false, 0),
      A("M01-A2", "M-01", "Servo 2 (Sólidos)", "servo", false, 0),
      A("M01-A3", "M-01", "Servo 3 (Balança)", "servo", false, 0),
      A("M01-A4", "M-01", "Solenoide (Água)", "solenoid"),
    ],
  },
  {
    id: "M-02", name: "Batedeira", type: "mixer", status: "offline", mode: "auto",
    sectionId: "SEC-1",
    description: "Batedeira industrial.",
    position: { x: 200, y: 150 },
    sensors: [],
    actuators: [
      A("M02-A1", "M-02", "Motor da Batedeira", "motor", false, 0),
      A("M02-A2", "M-02", "Motor de Inclinação", "motor"),
    ],
  },

  // ═══ SEÇÃO 2: FERMENTAÇÃO ═══
  {
    id: "M-03", name: "Esteira 1", type: "conveyor", status: "offline", mode: "auto",
    sectionId: "SEC-2",
    description: "Transporte para fermentação.",
    position: { x: 340, y: 150 },
    sensors: [],
    actuators: [
      A("M03-A1", "M-03", "Motor Esteira 1", "motor", false, 0),
    ],
  },
  {
    id: "M-04", name: "Câmara de Fermentação", type: "fermentation", status: "offline", mode: "auto",
    sectionId: "SEC-2",
    description: "Câmara de fermentação.",
    position: { x: 480, y: 150 },
    sensors: [
      S("M04-S1", "M-04", "Temperatura", "temperature", "°C", 28, 20, 45),
    ],
    actuators: [
      A("M04-A1", "M-04", "Luzes", "relay"),
    ],
  },

  // ═══ SEÇÃO 3: FORMAÇÃO ═══
  {
    id: "M-05", name: "Esteira 2", type: "conveyor", status: "offline", mode: "auto",
    sectionId: "SEC-3",
    description: "Transporte para prensa.",
    position: { x: 620, y: 100 },
    sensors: [],
    actuators: [
      A("M05-A1", "M-05", "Motor Esteira 2", "motor", false, 0),
    ],
  },
  {
    id: "M-06", name: "Prensa", type: "press", status: "offline", mode: "auto",
    sectionId: "SEC-3",
    description: "Prensa conformadora.",
    position: { x: 760, y: 100 },
    sensors: [],
    actuators: [
      A("M06-A1", "M-06", "Motor da Prensa", "motor", false, 0),
    ],
  },
  {
    id: "M-07", name: "Laminador", type: "laminator", status: "offline", mode: "auto",
    sectionId: "SEC-3",
    description: "Laminador de massa.",
    position: { x: 900, y: 100 },
    sensors: [],
    actuators: [
      A("M07-A1", "M-07", "Motor do Laminador", "motor", false, 0),
    ],
  },

  // ═══ SEÇÃO 4: CORTE & MODELAGEM ═══
  {
    id: "M-08", name: "Esteira 3", type: "conveyor", status: "offline", mode: "auto",
    sectionId: "SEC-4",
    description: "Esteira de múltiplos dispensers.",
    position: { x: 60, y: 300 },
    sensors: [],
    actuators: [
      A("M08-A1", "M-08", "Motor da Esteira", "motor", false, 0),
      A("M08-A2", "M-08", "Recheador", "motor"),
      A("M08-A3", "M-08", "Dispenser 1", "servo"),
      A("M08-A4", "M-08", "Dispenser 2", "servo"),
      A("M08-A5", "M-08", "Dispenser 3", "servo"),
      A("M08-A6", "M-08", "Dispenser 4 (Salgado)", "servo"),
      A("M08-A7", "M-08", "Dispenser 5 (Salgado)", "servo"),
      A("M08-A8", "M-08", "Dispenser Queijo", "servo"),
      A("M08-A9", "M-08", "Dispenser P&Q", "servo"),
      A("M08-A10", "M-08", "Dispenser Hamburguer", "servo"),
    ],
  },
  {
    id: "M-09", name: "Cortador", type: "cutter", status: "offline", mode: "auto",
    sectionId: "SEC-4",
    description: "Cortador primário.",
    position: { x: 200, y: 300 },
    sensors: [],
    actuators: [
      A("M09-A1", "M-09", "Motor do Cortador", "motor", false, 0),
    ],
  },
  {
    id: "M-10", name: "Modelador", type: "molder", status: "offline", mode: "auto",
    sectionId: "SEC-4",
    description: "Modelador de massa.",
    position: { x: 340, y: 300 },
    sensors: [],
    actuators: [
      A("M10-A1", "M-10", "Motor da Esteira", "motor", false, 0),
    ],
  },
  {
    id: "M-11", name: "Cortador 2", type: "cutter", status: "offline", mode: "auto",
    sectionId: "SEC-4",
    description: "Cortador secundário.",
    position: { x: 480, y: 300 },
    sensors: [],
    actuators: [
      A("M11-A1", "M-11", "Motor do Cortador 2", "motor", false, 0),
    ],
  },

  // ═══ SEÇÃO 5: COCÇÃO — Removida (ARD-5 foi reatribuído para Empacotadora) ═══
  // M-12 (Forno) e M-13 (Esteira 4) foram removidos do sistema por enquanto.

  // ═══ SEÇÃO 6: EMBALAGEM ═══
  {
    id: "M-14", name: "Seladora", type: "sealer", status: "offline", mode: "auto",
    sectionId: "SEC-6",
    description: "Seladora térmica.",
    position: { x: 900, y: 300 },
    sensors: [
      S("M14-S1", "M-14", "Termopar", "temperature", "°C", 0, 100, 250),
    ],
    actuators: [
      A("M14-A1", "M-14", "Motor Seladora", "motor", false, 0),
    ],
  },
  {
    id: "M-15", name: "Empacotadora", type: "packer", status: "offline", mode: "auto",
    sectionId: "SEC-6",
    description: "Empacotadora final — ARD-5 (MAX485 + HC-SR04 + Relé + DRV8833).",
    position: { x: 60, y: 450 },
    sensors: [
      S("M15-S1", "M-15", "HC-SR04 (Distância)", "proximity", "cm", 999, 0, 200),
    ],
    actuators: [
      A("M15-A1", "M-15", "Motor Principal (DRV8833)", "motor", false, 0),
      A("M15-A2", "M-15", "Relé 10s (Active-Low)", "relay"),
    ],
  },
];

