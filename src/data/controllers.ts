// ─── Controller Map ───────────────────────────────────────────────────────────
// Defines every physical controller in the factory network:
//   ESP1, ESP2 (ESP32-CAM)  →  cameras
//   Arduino 1-6 (Mega 2560) →  machines

export type ControllerType = "esp32cam" | "arduino";

export interface ControllerComponent {
  id: string;        // actuator or sensor id from the store
  name: string;
  kind: "actuator" | "sensor";
  type: string;      // motor, servo, relay, temperature, etc.
}

export interface ControllerMachine {
  id: string;        // device id e.g. "M-01"
  name: string;
  section: string;
}

export interface Controller {
  id: string;
  label: string;
  type: ControllerType;
  masteredBy?: string;   // "ESP1" or "ESP2" — which ESP is the RS485 master
  rs485Address?: number;
  ip?: string;
  machineIds: string[];
  pinNotes?: string;
}

export const CONTROLLERS: Controller[] = [
  // ─── ESPs (master bridges) ──────────────────────────────────────────────────
  {
    id: "ESP1",
    label: "SP Master 1",
    type: "esp32cam",
    ip: "192.168.2.104", // ESP32 Wi-Fi WebSocket na porta 81
    machineIds: [],
    pinNotes: "RS485 TX=GPIO18 RX=GPIO19 · CAM0 · GPIO2 status LED",
  },
  {
    id: "ESP2",
    label: "SP Master 2",
    type: "esp32cam",
    ip: "localhost", // Bridge local: bridge.mjs na porta 8765
    machineIds: [],
    pinNotes: "RS485 TX(DI)=GPIO18 RX(RO)=GPIO19 RTS=GPIO5 · GPIO2 status LED",
  },

  // ─── Arduinos (RS485 slaves — ESP1 masters ARD-1/2/3, ESP2 masters ARD-4/5/6)
  {
    id: "ARD-1", label: "Arduino 1", type: "arduino",
    masteredBy: "ESP1", rs485Address: 0x01,
    machineIds: ["M-01", "M-02"],
    pinNotes: "RS485 RX=D4 TX=D3 DE/RE=D2 · SSR=D5 · Solenoide 1=D6 · Solenoide 2=D7 · Tampa (Servo)=D8 · Sólidos=D9 · Óleo=D10",
  },
  {
    id: "ARD-2", label: "Arduino 2", type: "arduino",
    masteredBy: "ESP1", rs485Address: 0x02,
    machineIds: ["M-03", "M-04"],
    pinNotes: "Motor Esteira (PWM 3) · Relé Luzes (D4) · DS18B20 (D5)",
  },
  {
    id: "ARD-3", label: "Arduino 3", type: "arduino",
    masteredBy: "ESP1", rs485Address: 0x03,
    machineIds: ["M-05", "M-06", "M-07"],
    pinNotes: "Motor Esteira 2 (PWM 3) · Motor Prensa (PWM 5) · Motor Laminador (PWM 6)",
  },
  {
    id: "ARD-4", label: "Arduino 4", type: "arduino",
    masteredBy: "ESP2", rs485Address: 0x04,
    machineIds: ["M-08", "M-09", "M-10", "M-11"],
    pinNotes: "Motor Esteira+Recheador (PWM 3,5) · Dispensers 1-7 · Cortador 1,2 · Modelador",
  },
  {
    id: "ARD-5", label: "Arduino 5 — Empacotadora", type: "arduino",
    masteredBy: "ESP2", rs485Address: 0x05,
    machineIds: ["M-15"],
    pinNotes: "MAX485 RE/DE=D2 TX=D3 RX=D4 · HC-SR04 TRIG=D5 ECHO=D6 · Switch_1(Reverter)=D7 Switch_2(Parar)=D8 · Ponte H DRV8833 IN1=D9 IN2=D10 IN3=D11 IN4=D12 · Módulo Relé=D13",
  },
  {
    id: "ARD-6", label: "Arduino 6", type: "arduino",
    masteredBy: "ESP2", rs485Address: 0x06,
    machineIds: ["M-14", "M-15"],
    pinNotes: "Motor Seladora (PWM 3) · TC Seladora (D4) · Motor Empacotadora (PWM 5) · Relé (D6) · HC-SR04 (D7,D8)",
  },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────
/** Get the controller responsible for a given machine id */
export function controllerForMachine(machineId: string): Controller | undefined {
  return CONTROLLERS.find(c => c.machineIds.includes(machineId));
}

/** Short badge label, e.g. "ARD-1" or "ESP1" */
export function controllerBadge(machineId: string): string {
  return controllerForMachine(machineId)?.id ?? "?";
}
