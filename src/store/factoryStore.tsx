import { createContext, useContext, useEffect, useMemo, useReducer, useRef } from "react";
import { toast } from "@/components/ui/sonner";
import { arduinoService, RoutineReport } from "@/services/arduino";
import { INITIAL_DEVICES } from "@/data/devices";
import { v4 as uuid } from "uuid";
import { supabase } from "@/lib/supabase";


// ─── Sensor & Actuator Types ─────────────────────────────────────────────────
export type SensorStatus = "ok" | "warning" | "error";
export type SensorType = "temperature" | "pressure" | "proximity" | "speed" | "weight" | "current" | "voltage" | "flow" | "level" | "vibration" | "count";
export type ActuatorType = "motor" | "relay" | "servo" | "valve" | "pump" | "heater" | "fan" | "solenoid";
export type DeviceType = "dispenser" | "mixer" | "conveyor" | "fermentation" | "press" | "laminator" | "cutter" | "molder" | "oven" | "sealer" | "packer" | "labeler" | "sorter";
export type DeviceStatus = "running" | "idle" | "warning" | "fault" | "maintenance" | "offline";

export interface DeviceSensor {
  id: string;
  deviceId: string;
  name: string;
  type: SensorType;
  unit: string;
  value: number;
  status: SensorStatus;
  thresholds: { min: number; max: number };
  history: { time: string; value: number }[];
}

export interface DeviceActuator {
  id: string;
  deviceId: string;
  name: string;
  type: ActuatorType;
  active: boolean;
  value?: number; // 0-100 for speed-controlled
}

export interface Device {
  id: string;
  name: string;
  type: DeviceType;
  status: DeviceStatus;
  mode: "auto" | "manual";
  sectionId: string;
  description: string;
  position: { x: number; y: number };
  sensors: DeviceSensor[];
  actuators: DeviceActuator[];
  uptimeMs?: number;
  lastFaultMs?: number;
}

// ─── Legacy Sensor (kept for backward compat) ─────────────────────────────────
export type { SensorStatus as SensorStatusLegacy };
export interface Sensor {
  id: string; name: string; type: string; unit?: string; enabled: boolean;
  value?: number; status: SensorStatus; history?: { time: string; value: number }[];
  thresholds: { min: number; max: number };
}

// ─── Alarms ──────────────────────────────────────────────────────────────────
export type AlarmLevel = "info" | "warning" | "critical";
export interface Alarm {
  id: string;
  deviceId?: string;
  deviceName?: string;
  sensorId?: string;
  code?: string;
  message: string;
  level: AlarmLevel;
  timestamp: number;
  acknowledged?: boolean;
  value?: number;
  threshold?: number;
}

// ─── Digital Twin ─────────────────────────────────────────────────────────────
export interface TwinNode {
  id: string;
  type: "sensor" | "actuator" | "logic" | "camera";
  label: string;
  x: number;
  y: number;
  deviceId?: string;
  status?: string;
  pins?: { label: string; pin: string | number; type: string }[];
}

export interface TwinEdge {
  id: string;
  source: string;
  target: string;
}

// ─── Camera ──────────────────────────────────────────────────────────────────
export type CameraType = "hls" | "mjpeg" | "mp4";
export interface Camera {
  id: string; name: string; url: string; type: CameraType; enabled: boolean;
}

// ─── Connection ───────────────────────────────────────────────────────────────
export interface ConnectionState {
  status: "disconnected" | "connecting" | "connected";
  transport: "serial" | "mock" | "websocket";
  info?: string;
}

// ─── Production ──────────────────────────────────────────────────────────────
export interface QueueJob {
  id: string;
  code: string;
  name: string;
  qty: number;
  status: "queued" | "running" | "done";
  timestamp: number;
  isSalgado: boolean;
  recipeId?: string;
}

export interface ProductionState {
  partsProduced: number;
  partsRejected: number;
  shiftTarget: number;
  shiftStartMs: number;
  history: { time: string; count: number }[];
  downtimes: { timestamp: number; reason: string; durationMs: number }[];
  queue: QueueJob[];
  activeBatch: {
    jobId: string;
    startTime: number;
    currentStepIndex: number;
    stepStartTime: number;
  } | null;
}

// ─── KPIs ─────────────────────────────────────────────────────────────────────
export interface KPIState {
  oee: number;        // 0-100
  availability: number; // 0-100
  performance: number;  // 0-100
  quality: number;      // 0-100
  mtbf: number;         // mean time between failures (minutes)
  mttr: number;         // mean time to repair (minutes)
}

// ─── Control ─────────────────────────────────────────────────────────────────
export interface ControlState {
  running: boolean;
  mode: "auto" | "manual";
  speed: number;
  eStopActive: boolean;
  log: string[];
}

// ─── Root State ───────────────────────────────────────────────────────────────
export interface FactoryState {
  connection: ConnectionState;
  devices: Device[];
  alarms: { active: Alarm[]; history: Alarm[] };
  cameras: Camera[];
  pinMaps: Record<string, Record<string, string>>; // deviceId → { holeId: pinLabel }
  schematics: Record<string, { nodes: any[]; edges: any[] }>; // deviceId → schematic data
  production: ProductionState;
  kpis: KPIState;
  control: ControlState;
  twin: {
    nodes: TwinNode[];
    edges: TwinEdge[];
  };
  // Arduino Eye — routine execution reports
  routineReports: RoutineReport[];
}


// ─── Actions ──────────────────────────────────────────────────────────────────
type Action =
  | { type: "SET_CONNECTION"; payload: ConnectionState }
  | { type: "SET_CONTROL"; payload: Partial<ControlState> }
  | { type: "PUSH_LOG"; payload: string }
  | { type: "SET_DEVICE_STATUS"; payload: { id: string; status: DeviceStatus } }
  | { type: "SET_DEVICE_MODE"; payload: { id: string; mode: "auto" | "manual" } }
  | { type: "SET_SENSOR_VALUE"; payload: { sensorId: string; value: number } }
  | { type: "SET_ACTUATOR"; payload: { actuatorId: string; active: boolean; value?: number } }
  | { type: "ADD_ALARM"; payload: Alarm }
  | { type: "ACK_ALARM"; payload: string }
  | { type: "CLEAR_ALARM"; payload: string }
  | { type: "ADD_CAMERA"; payload: Camera }
  | { type: "UPDATE_CAMERA"; payload: Camera }
  | { type: "REMOVE_CAMERA"; payload: string }
  | { type: "INCREMENT_PRODUCTION"; payload: { count: number; rejected?: number } }
  | { type: "ADD_DOWNTIME"; payload: { reason: string; durationMs: number } }
  | { type: "UPDATE_KPI"; payload: Partial<KPIState> }
  | { type: "SET_KPIS"; payload: Partial<KPIState> }
  | { type: "SET_SECTION_STATUS"; payload: { sectionId: string; status: DeviceStatus } }
  | { type: "ADD_DEVICE"; payload: Device }
  | { type: "REMOVE_DEVICE"; payload: string }
  | { type: "UPDATE_DEVICE"; payload: { id: string; changes: Partial<Device> } }
  | { type: "ADD_DEVICE_SENSOR"; payload: { deviceId: string; sensor: DeviceSensor } }
  | { type: "REMOVE_DEVICE_SENSOR"; payload: { deviceId: string; sensorId: string } }
  | { type: "ADD_DEVICE_ACTUATOR"; payload: { deviceId: string; actuator: DeviceActuator } }
  | { type: "REMOVE_DEVICE_ACTUATOR"; payload: { deviceId: string; actuatorId: string } }
  | { type: "SAVE_PIN_MAP"; payload: { deviceId: string; map: Record<string, string>; nodes?: any[]; edges?: any[] } }
  | { type: "TWIN_ADD_NODE"; payload: TwinNode }
  | { type: "TWIN_REMOVE_NODE"; payload: string }
  | { type: "TWIN_UPDATE_NODE"; payload: Partial<TwinNode> & { id: string } }
  | { type: "TWIN_ADD_EDGE"; payload: TwinEdge }
  | { type: "TWIN_REMOVE_EDGE"; payload: string }
  | { type: "PRODUCTION_QUEUE_ADD"; payload: QueueJob }
  | { type: "PRODUCTION_QUEUE_UPDATE"; payload: { id: string; status: QueueJob["status"] } }
  | { type: "PRODUCTION_QUEUE_REMOVE"; payload: string }
  | { type: "PRODUCTION_SET_ACTIVE_BATCH"; payload: ProductionState["activeBatch"] }
  | { type: "REPORT_RECEIVED"; payload: RoutineReport }
  | { type: "RESET_SHIFT" };


// ─── Helper: compute sensor status ───────────────────────────────────────────
function computeSensorStatus(value: number, thresholds: { min: number; max: number }): SensorStatus {
  const { min, max } = thresholds;
  const range = max - min;
  const warnBand = range * 0.1;
  if (value < min || value > max) return "error";
  if (value < min + warnBand || value > max - warnBand) return "warning";
  return "ok";
}

// ─── Reducer ──────────────────────────────────────────────────────────────────
function reducer(state: FactoryState, action: Action): FactoryState {
  switch (action.type) {
    case "SET_CONNECTION":
      return { ...state, connection: action.payload };

    case "SET_CONTROL":
      return { ...state, control: { ...state.control, ...action.payload } };

    case "PUSH_LOG": {
      const next = [action.payload, ...state.control.log].slice(0, 200);
      return { ...state, control: { ...state.control, log: next } };
    }

    case "SET_DEVICE_STATUS":
      return {
        ...state,
        devices: state.devices.map(d =>
          d.id === action.payload.id ? { ...d, status: action.payload.status } : d
        ),
      };

    case "SET_DEVICE_MODE":
      return {
        ...state,
        devices: state.devices.map(d =>
          d.id === action.payload.id ? { ...d, mode: action.payload.mode } : d
        ),
      };

    case "SET_SENSOR_VALUE":
      return {
        ...state,
        devices: state.devices.map(d => ({
          ...d,
          sensors: d.sensors.map(s => {
            if (s.id !== action.payload.sensorId) return s;
            const value = action.payload.value;
            const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
            const history = [...(s.history || []), { time, value }].slice(-60);
            const status = computeSensorStatus(value, s.thresholds);
            return { ...s, value, history, status };
          }),
        })),
      };

    case "SET_ACTUATOR":
      return {
        ...state,
        devices: state.devices.map(d => ({
          ...d,
          actuators: d.actuators.map(a =>
            a.id === action.payload.actuatorId
              ? { ...a, active: action.payload.active, value: action.payload.value ?? a.value }
              : a
          ),
        })),
      };

    case "ADD_ALARM":
      return {
        ...state,
        alarms: { active: [action.payload, ...state.alarms.active].slice(0, 100), history: state.alarms.history },
      };

    case "ACK_ALARM":
      return {
        ...state,
        alarms: {
          active: state.alarms.active.map(a => a.id === action.payload ? { ...a, acknowledged: true } : a),
          history: state.alarms.history,
        },
      };

    case "CLEAR_ALARM": {
      const alarm = state.alarms.active.find(a => a.id === action.payload);
      return {
        ...state,
        alarms: {
          active: state.alarms.active.filter(a => a.id !== action.payload),
          history: alarm ? [alarm, ...state.alarms.history].slice(0, 1000) : state.alarms.history,
        },
      };
    }

    case "ADD_CAMERA":
      return { ...state, cameras: [...state.cameras, action.payload] };
    case "UPDATE_CAMERA":
      return { ...state, cameras: state.cameras.map(c => c.id === action.payload.id ? action.payload : c) };
    case "REMOVE_CAMERA":
      return { ...state, cameras: state.cameras.filter(c => c.id !== action.payload) };

    case "INCREMENT_PRODUCTION": {
      const { count, rejected = 0 } = action.payload;
      const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      const history = [...state.production.history, { time, count: state.production.partsProduced + count }].slice(-120);
      return {
        ...state,
        production: {
          ...state.production,
          partsProduced: state.production.partsProduced + count,
          partsRejected: state.production.partsRejected + rejected,
          history,
        },
      };
    }

    case "ADD_DOWNTIME":
      return {
        ...state,
        production: {
          ...state.production,
          downtimes: [
            { timestamp: Date.now(), ...action.payload },
            ...state.production.downtimes,
          ].slice(0, 100),
        },
      };

    case "UPDATE_KPI":
    case "SET_KPIS":
      return { ...state, kpis: { ...state.kpis, ...action.payload } };

    case "SET_SECTION_STATUS":
      return {
        ...state,
        devices: state.devices.map(d =>
          d.sectionId === action.payload.sectionId ? { ...d, status: action.payload.status } : d
        ),
      };

    case "ADD_DEVICE":
      return { ...state, devices: [...state.devices, action.payload] };

    case "REMOVE_DEVICE":
      return { ...state, devices: state.devices.filter(d => d.id !== action.payload) };

    case "UPDATE_DEVICE":
      return {
        ...state,
        devices: state.devices.map(d =>
          d.id === action.payload.id ? { ...d, ...action.payload.changes } : d
        ),
      };

    case "ADD_DEVICE_SENSOR":
      return {
        ...state,
        devices: state.devices.map(d =>
          d.id === action.payload.deviceId
            ? { ...d, sensors: [...d.sensors, action.payload.sensor] }
            : d
        ),
      };

    case "REMOVE_DEVICE_SENSOR":
      return {
        ...state,
        devices: state.devices.map(d =>
          d.id === action.payload.deviceId
            ? { ...d, sensors: d.sensors.filter(s => s.id !== action.payload.sensorId) }
            : d
        ),
      };

    case "ADD_DEVICE_ACTUATOR":
      return {
        ...state,
        devices: state.devices.map(d =>
          d.id === action.payload.deviceId
            ? { ...d, actuators: [...d.actuators, action.payload.actuator] }
            : d
        ),
      };

    case "REMOVE_DEVICE_ACTUATOR":
      return {
        ...state,
        devices: state.devices.map(d =>
          d.id === action.payload.deviceId
            ? { ...d, actuators: d.actuators.filter(a => a.id !== action.payload.actuatorId) }
            : d
        ),
      };

    case "TWIN_ADD_NODE":
      return { ...state, twin: { ...state.twin, nodes: [...state.twin.nodes, action.payload] } };

    case "SAVE_PIN_MAP":
      return { 
        ...state, 
        pinMaps: { ...state.pinMaps, [action.payload.deviceId]: action.payload.map },
        schematics: action.payload.nodes && action.payload.edges 
          ? { ...state.schematics, [action.payload.deviceId]: { nodes: action.payload.nodes, edges: action.payload.edges } }
          : state.schematics
      };

    case "TWIN_REMOVE_NODE":
      return { 
        ...state, 
        twin: { 
          ...state.twin, 
          nodes: state.twin.nodes.filter(n => n.id !== action.payload),
          edges: state.twin.edges.filter(e => e.source !== action.payload && e.target !== action.payload)
        } 
      };

    case "TWIN_UPDATE_NODE":
      return {
        ...state,
        twin: {
          ...state.twin,
          nodes: state.twin.nodes.map(n => n.id === action.payload.id ? { ...n, ...action.payload } : n)
        }
      };

    case "TWIN_ADD_EDGE":
      return { ...state, twin: { ...state.twin, edges: [...state.twin.edges, action.payload] } };

    case "TWIN_REMOVE_EDGE":
      return { ...state, twin: { ...state.twin, edges: state.twin.edges.filter(e => e.id !== action.payload) } };

    case "RESET_SHIFT":
      return {
        ...state,
        production: {
          ...state.production,
          partsProduced: 0,
          partsRejected: 0,
          history: [],
          shiftStartMs: Date.now(),
        },
      };

    case "PRODUCTION_QUEUE_ADD":
      return { ...state, production: { ...state.production, queue: [...state.production.queue, action.payload] } };

    case "PRODUCTION_QUEUE_UPDATE":
      return {
        ...state,
        production: {
          ...state.production,
          queue: state.production.queue.map(j => j.id === action.payload.id ? { ...j, status: action.payload.status } : j)
        }
      };

    case "PRODUCTION_QUEUE_REMOVE":
      return {
        ...state,
        production: {
          ...state.production,
          queue: state.production.queue.filter(j => j.id !== action.payload)
        }
      };

    case "PRODUCTION_SET_ACTIVE_BATCH":
      return { ...state, production: { ...state.production, activeBatch: action.payload } };

    case "REPORT_RECEIVED":
      return {
        ...state,
        routineReports: [action.payload, ...state.routineReports].slice(0, 50),
      };

    default:
      return state;
  }
}


// ─── Initial State ────────────────────────────────────────────────────────────
const initialState: FactoryState = {
  connection: { status: "disconnected", transport: "mock" },
  devices: INITIAL_DEVICES,
  alarms: { active: [], history: [] },
  cameras: [],
  pinMaps: {},
  schematics: {},
  production: {
    partsProduced: 0,
    partsRejected: 0,
    shiftTarget: 480,
    shiftStartMs: Date.now(),
    history: [],
    downtimes: [],
    queue: [],
    activeBatch: null,
  },
  kpis: { oee: 0, availability: 0, performance: 0, quality: 0, mtbf: 0, mttr: 0 },
  control: { running: false, mode: "auto", speed: 60, eStopActive: false, log: [] },
  twin: {
    nodes: [],
    edges: [],
  },
  routineReports: [],
};


const STORAGE_KEY = "factoryStore:v6";

// ─── Context ──────────────────────────────────────────────────────────────────
interface FactoryContextValue extends FactoryState {
  dispatch: React.Dispatch<Action>;
}

const FactoryContext = createContext<FactoryContextValue | null>(null);

export const FactoryProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const persisted = useMemo(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Partial<FactoryState>) : null;
    } catch { return null; }
  }, []);

  const hydrated: FactoryState = useMemo(() => {
    if (!persisted) return initialState;
    return {
      ...initialState,
      ...persisted,
      devices: initialState.devices, // always use fresh device definitions
      connection: { ...initialState.connection, status: "disconnected" },
      control: { ...initialState.control, ...(persisted.control ?? {}), running: false, eStopActive: false, log: [] },
      alarms: { active: persisted.alarms?.active ?? [], history: persisted.alarms?.history ?? [] },
      cameras: persisted.cameras ?? [],
      pinMaps: persisted.pinMaps ?? {},
      schematics: persisted.schematics ?? {},
      production: { ...initialState.production, ...(persisted.production ?? {}) },
      kpis: { ...initialState.kpis, ...(persisted.kpis ?? {}) },
      routineReports: [],
    };
  }, [persisted]);


  const [state, dispatch] = useReducer(reducer, hydrated);

  // Persist to localStorage
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  // Buffer for Supabase telemetry inserts
  const telemetryBuffer = useRef<{ device_id: string; sensor_id: string; value: number; status: string }[]>([]);
  const supabaseTableMissing = useRef(false); // flag para parar de tentar se a tabela não existir

  // Flush buffer to Supabase every 5 seconds
  useEffect(() => {
    const flushTelemetry = async () => {
      if (telemetryBuffer.current.length === 0) return;
      if (supabaseTableMissing.current) return; // tabela não existe, não tenta mais
      const payload = [...telemetryBuffer.current];
      telemetryBuffer.current = []; // clear buffer
      
      try {
        const { error } = await supabase.from('telemetry_log').insert(payload);
        if (error) {
          supabaseTableMissing.current = true;
        }
      } catch (e) {
        supabaseTableMissing.current = true;
      }
    };
    
    const iv = setInterval(flushTelemetry, 5000);
    return () => clearInterval(iv);
  }, []);

  // Listen to Arduino/ESP32 messages
  useEffect(() => {
    // ── Sync connection status into the store ──────────────────────────────
    // IMPORTANTE: Só atualiza o status GLOBAL quando o evento não tem um ID
    // específico de ESP. Eventos de ESP1/ESP2 individuais são tratados no EspCard.
    const offStatus = arduinoService.onStatus((status, info, id) => {
      // Se o evento tem um ID específico (ex: "ESP1", "ESP2"), ignorar aqui.
      // O EspCard de cada placa já cuida do seu próprio status.
      if (id && id !== "GLOBAL") return;

      dispatch({
        type: "SET_CONNECTION",
        payload: {
          status,
          transport: arduinoService.transport,
          info,
        },
      });
    });

    const off = arduinoService.onMessage(async (msg) => {
      if (msg.type === "telemetry" && msg.device) {
        // New protocol: { type: "telemetry", device: "D-03", sensors: { "D03-S1": 185.4 } }
        if (msg.sensors) {
          Object.entries(msg.sensors).forEach(([sensorId, value]) => {
            dispatch({ type: "SET_SENSOR_VALUE", payload: { sensorId, value: value as number } });
            
            // Queue for Supabase (we approximate status here, accurate status is in the store but this is fine for metrics)
            telemetryBuffer.current.push({
              device_id: msg.device as string,
              sensor_id: sensorId,
              value: value as number,
              status: "ok" // Simplified for telemetry buffer, real calc is complex here
            });
          });
        }
        if (msg.actuators) {
          Object.entries(msg.actuators).forEach(([actuatorId, active]) => {
            dispatch({ type: "SET_ACTUATOR", payload: { actuatorId, active: !!active } });
          });
        }
      } else if (msg.type === "alarm") {
        const id = crypto.randomUUID?.() ?? uuid();
        const alarmPayload = {
          id,
          deviceId: msg.device,
          deviceName: msg.deviceName,
          sensorId: msg.sensorId,
          code: msg.code,
          message: msg.message ?? "Alarme",
          level: msg.level ?? "warning",
          timestamp: Date.now(),
          value: msg.value,
          threshold: msg.threshold,
        };
        
        dispatch({ type: "ADD_ALARM", payload: alarmPayload });
        
        // Push alarm to Supabase immediately
        supabase.from('alarm_log').insert({
          id: alarmPayload.id,
          device_id: alarmPayload.deviceId,
          device_name: alarmPayload.deviceName,
          sensor_id: alarmPayload.sensorId,
          code: alarmPayload.code,
          message: alarmPayload.message,
          level: alarmPayload.level,
          value: alarmPayload.value,
          threshold: alarmPayload.threshold,
          acknowledged: false
        }).then(({ error }) => {
          if (error) console.error("Erro ao salvar alarme no Supabase:", error.message);
        });

        if (msg.level === "critical") toast.error(`🚨 ${msg.message ?? "Alarme crítico"}`);
        else toast.warning(`⚠️ ${msg.message ?? "Atenção"}`);
      } else if (msg.type === "production") {
        dispatch({ type: "INCREMENT_PRODUCTION", payload: { count: msg.count ?? 1, rejected: msg.rejected ?? 0 } });
      } else if (msg.type === "device_status") {
        dispatch({ type: "SET_DEVICE_STATUS", payload: { id: msg.device, status: msg.status } });
      } else if (msg.type === "report" || msg.type === "REPORT") {
        // Arduino Eye routine report
        dispatch({ type: "REPORT_RECEIVED", payload: msg as unknown as RoutineReport });
      }
    });
    return () => { off(); offStatus(); };
  }, []);


  // Compute KPIs periodically
  useEffect(() => {
    const compute = () => {
      const { production, devices } = state;
      const faultDevices = devices.filter(d => d.status === "fault" || d.status === "offline").length;
      const availability = devices.length > 0 ? ((devices.length - faultDevices) / devices.length) * 100 : 0;
      const totalParts = production.partsProduced + production.partsRejected;
      const quality = totalParts > 0 ? (production.partsProduced / totalParts) * 100 : 100;
      const shiftElapsedMin = (Date.now() - production.shiftStartMs) / 60000;
      const theoreticalMax = shiftElapsedMin * (production.shiftTarget / 480);
      const performance = theoreticalMax > 0 ? Math.min(100, (production.partsProduced / theoreticalMax) * 100) : 0;
      const oee = (availability / 100) * (performance / 100) * (quality / 100) * 100;
      dispatch({ type: "SET_KPIS", payload: { oee, availability, performance, quality } });
    };
    const iv = setInterval(compute, 5000);
    return () => clearInterval(iv);
  }, [state]);

  // Connection toast — apenas para serial e mock, não para WebSocket individual de ESP
  useEffect(() => {
    if (state.connection.status === "connected" && state.connection.transport === "mock") {
      toast("🟢 Simulador ativo");
    }
    if (state.connection.status === "connected" && state.connection.transport === "serial") {
      toast("✅ Conectado via USB Serial");
    }
  }, [state.connection.status, state.connection.transport]);

  return <FactoryContext.Provider value={{ ...state, dispatch }}>{children}</FactoryContext.Provider>;
};

export function useFactory() {
  const ctx = useContext(FactoryContext);
  if (!ctx) throw new Error("useFactory must be used within FactoryProvider");
  return ctx;
}
