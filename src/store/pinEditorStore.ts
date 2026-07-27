export type PinDirection = "input" | "output" | "bidirectional" | "power" | "gnd";
export type PinType = "digital" | "analog" | "pwm" | "i2c_sda" | "i2c_scl" | "spi" | "uart" | "power" | "gnd" | "nc";

export interface ComponentPin {
  id: string; label: string; type: PinType; direction: PinDirection;
  position: "left" | "right" | "top" | "bottom";
}

export interface SchematicComponent {
  id: string; type: string; label: string; deviceRef?: string;
  pins: ComponentPin[]; color: string; svgKey: string;
  category: "mcu" | "power" | "motor" | "sensor" | "passive" | "connector" | "comm";
  description: string;
}

export interface NetlistConnection {
  id: string; sourceComponentId: string; sourcePinId: string;
  targetComponentId: string; targetPinId: string; netName?: string;
}

export interface Netlist {
  version: "1.0"; generatedAt: string;
  components: { id: string; type: string; label: string; deviceRef?: string; pins: ComponentPin[] }[];
  connections: NetlistConnection[];
  metadata: { totalComponents: number; totalConnections: number; unconnectedPins: string[] };
}

const p = (id: string, label: string, type: PinType, direction: PinDirection, position: "left"|"right"|"top"|"bottom"): ComponentPin =>
  ({ id, label, type, direction, position });

export const COMPONENT_LIBRARY: Record<string, Omit<SchematicComponent, "id"|"label"|"deviceRef">> = {

  // ── MCU ───────────────────────────────────────────────────────────────────
  ESP32: {
    type: "ESP32", color: "#0ea5e9", svgKey: "esp32", category: "mcu",
    description: "ESP32 30-pin DevKit",
    pins: [
      p("3V3","3.3V","power","power","left"), p("GND_L","GND","gnd","gnd","left"),
      p("D4","D4","digital","bidirectional","left"), p("D5","D5","digital","bidirectional","left"),
      p("D12","D12","digital","bidirectional","left"), p("D13","D13","digital","bidirectional","left"),
      p("D14","D14","digital","bidirectional","left"), p("D15","D15","digital","bidirectional","left"),
      p("D18","D18 (SCK)","spi","bidirectional","left"), p("D19","D19 (MISO)","spi","bidirectional","left"),
      p("5V","5V (VIN)","power","power","right"), p("GND_R","GND","gnd","gnd","right"),
      p("D32","D32/ADC","analog","input","right"), p("D33","D33/ADC","analog","input","right"),
      p("D34","D34/ADC","analog","input","right"), p("D35","D35/ADC","analog","input","right"),
      p("D21","D21 (SDA)","i2c_sda","bidirectional","right"), p("D22","D22 (SCL)","i2c_scl","bidirectional","right"),
      p("TX0","TX0","uart","output","right"), p("RX0","RX0","uart","input","right"),
      p("EN","EN","digital","input","top"),
    ],
  },
  ARDUINO_UNO: {
    type: "ARDUINO_UNO", color: "#0069a6", svgKey: "arduino", category: "mcu",
    description: "Arduino Uno R3 (ATmega328P)",
    pins: [
      p("5V","5V","power","power","left"), p("GND_L","GND","gnd","gnd","left"),
      p("D2","D2","digital","bidirectional","left"), p("D3","D3 (PWM)","pwm","bidirectional","left"),
      p("D4","D4","digital","bidirectional","left"), p("D5","D5 (PWM)","pwm","bidirectional","left"),
      p("D6","D6 (PWM)","pwm","bidirectional","left"), p("D7","D7","digital","bidirectional","left"),
      p("D8","D8","digital","bidirectional","right"), p("D9","D9 (PWM)","pwm","bidirectional","right"),
      p("D10","D10 (SS)","spi","bidirectional","right"), p("D11","D11 (MOSI)","spi","bidirectional","right"),
      p("D12","D12 (MISO)","spi","bidirectional","right"), p("D13","D13 (SCK)","spi","bidirectional","right"),
      p("A0","A0","analog","input","right"), p("A1","A1","analog","input","right"),
      p("A2","A2","analog","input","right"), p("A3","A3","analog","input","right"),
      p("SDA","A4 (SDA)","i2c_sda","bidirectional","right"), p("SCL","A5 (SCL)","i2c_scl","bidirectional","right"),
      p("VIN","VIN (7-12V)","power","power","top"), p("GND_T","GND","gnd","gnd","top"), p("RST","RESET","digital","input","top"),
    ],
  },

  // ── MOTORES ───────────────────────────────────────────────────────────────
  SERVO: {
    type: "SERVO", color: "#f59e0b", svgKey: "servo", category: "motor",
    description: "Servo Motor (SG90/MG996R)",
    pins: [
      p("VCC","VCC (5V)","power","power","left"), p("GND","GND","gnd","gnd","left"),
      p("SIG","SIG (PWM)","pwm","input","right"),
    ],
  },
  DC_MOTOR: {
    type: "DC_MOTOR", color: "#dc2626", svgKey: "dcmotor", category: "motor",
    description: "Motor DC genérico",
    pins: [
      p("A","Terminal A","digital","bidirectional","left"),
      p("B","Terminal B","digital","bidirectional","right"),
    ],
  },
  STEPPER_28BYJ: {
    type: "STEPPER_28BYJ", color: "#c084fc", svgKey: "stepper", category: "motor",
    description: "Stepper 28BYJ-48 (unipolar)",
    pins: [
      p("VCC","VCC (5V)","power","power","left"), p("GND","GND","gnd","gnd","left"),
      p("IN1","IN1","digital","input","right"), p("IN2","IN2","digital","input","right"),
      p("IN3","IN3","digital","input","right"), p("IN4","IN4","digital","input","right"),
    ],
  },
  STEPPER_NEMA17: {
    type: "STEPPER_NEMA17", color: "#9f1239", svgKey: "nema17", category: "motor",
    description: "Stepper NEMA17 bipolar",
    pins: [
      p("A1","A+","digital","bidirectional","left"), p("A2","A-","digital","bidirectional","left"),
      p("B1","B+","digital","bidirectional","right"), p("B2","B-","digital","bidirectional","right"),
    ],
  },
  L298N: {
    type: "L298N", color: "#ef4444", svgKey: "l298n", category: "motor",
    description: "Driver L298N (ponte H dupla)",
    pins: [
      p("IN1","IN1","digital","input","left"), p("IN2","IN2","digital","input","left"),
      p("IN3","IN3","digital","input","left"), p("IN4","IN4","digital","input","left"),
      p("ENA","ENA (PWM)","pwm","input","left"), p("ENB","ENB (PWM)","pwm","input","left"),
      p("VCC","VCC (lógica 5V)","power","power","right"), p("VS","VS (motor 6-35V)","power","power","right"),
      p("GND","GND","gnd","gnd","right"),
      p("OUT1","OUT1 → Motor A","digital","output","top"), p("OUT2","OUT2 → Motor A","digital","output","top"),
      p("OUT3","OUT3 → Motor B","digital","output","bottom"), p("OUT4","OUT4 → Motor B","digital","output","bottom"),
    ],
  },
  A4988: {
    type: "A4988", color: "#7c3aed", svgKey: "a4988", category: "motor",
    description: "Driver A4988 (stepper NEMA)",
    pins: [
      p("STEP","STEP","digital","input","left"), p("DIR","DIR","digital","input","left"),
      p("MS1","MS1","digital","input","left"), p("MS2","MS2","digital","input","left"), p("MS3","MS3","digital","input","left"),
      p("RESET","RESET","digital","input","left"), p("SLEEP","SLEEP","digital","input","left"),
      p("VDD","VDD (3-5V)","power","power","right"), p("GND_L","GND","gnd","gnd","right"),
      p("VMOT","VMOT (8-35V)","power","power","right"), p("GND_R","GND","gnd","gnd","right"),
      p("1A","1A","digital","output","top"), p("1B","1B","digital","output","top"),
      p("2A","2A","digital","output","bottom"), p("2B","2B","digital","output","bottom"),
    ],
  },
  DRV8833: {
    type: "DRV8833", color: "#f97316", svgKey: "l298n", category: "motor",
    description: "Driver DRV8833 (ponte H dupla, 2x DC)",
    pins: [
      p("IN1","IN1 (Motor A)","digital","input","left"),
      p("IN2","IN2 (Motor A)","digital","input","left"),
      p("IN3","IN3 (Motor B)","digital","input","left"),
      p("IN4","IN4 (Motor B)","digital","input","left"),
      p("VCC","VCC (lógica 5V)","power","power","right"),
      p("VM","VM (motor 2.7-10.8V)","power","power","right"),
      p("GND","GND","gnd","gnd","right"),
      p("OUT1","OUT1 → Motor A+","digital","output","top"),
      p("OUT2","OUT2 → Motor A-","digital","output","top"),
      p("OUT3","OUT3 → Motor B+","digital","output","bottom"),
      p("OUT4","OUT4 → Motor B-","digital","output","bottom"),
      p("SLEEP","SLEEP (ativo-alto)","digital","input","right"),
      p("FAULT","FAULT (ativo-baixo)","digital","output","right"),
    ],
  },
  SOLENOID: {
    type: "SOLENOID", color: "#8b5cf6", svgKey: "solenoid", category: "motor",
    description: "Válvula solenoide",
    pins: [
      p("VCC","VCC (12V)","power","power","left"), p("GND","GND","gnd","gnd","left"),
      p("CTL","CTL (via relay)","digital","input","right"),
    ],
  },
  BRUSHLESS: {
    type: "BRUSHLESS", color: "#0891b2", svgKey: "bldc", category: "motor",
    description: "Motor BLDC + ESC",
    pins: [
      p("SIGNAL","PWM Signal","pwm","input","left"), p("VCC","VCC (5V BEC)","power","power","left"),
      p("GND","GND","gnd","gnd","left"),
      p("U","Fase U","digital","bidirectional","right"), p("V","Fase V","digital","bidirectional","right"), p("W","Fase W","digital","bidirectional","right"),
    ],
  },

  // ── SENSORES ─────────────────────────────────────────────────────────────
  HX711: {
    type: "HX711", color: "#10b981", svgKey: "hx711", category: "sensor",
    description: "Amplif. célula de carga 24-bit",
    pins: [
      p("VCC","VCC (5V)","power","power","left"), p("GND","GND","gnd","gnd","left"),
      p("DT","DOUT","digital","output","right"), p("SCK","SCK","digital","input","right"),
      p("E_P","E+","analog","output","top"), p("E_N","E-","analog","output","top"),
      p("A_P","A+","analog","input","bottom"), p("A_N","A-","analog","input","bottom"),
    ],
  },
  DHT22: {
    type: "DHT22", color: "#06b6d4", svgKey: "dht22", category: "sensor",
    description: "Temp + Umidade DHT22",
    pins: [
      p("VCC","VCC (3-5V)","power","power","left"), p("GND","GND","gnd","gnd","left"),
      p("DATA","DATA","digital","output","right"),
    ],
  },
  DS18B20: {
    type: "DS18B20", color: "#f97316", svgKey: "ds18b20", category: "sensor",
    description: "Temperatura 1-Wire DS18B20",
    pins: [
      p("VCC","VCC (3.3V)","power","power","left"), p("GND","GND","gnd","gnd","left"),
      p("DQ","DATA (1-Wire)","digital","output","right"),
    ],
  },
  HC_SR04: {
    type: "HC_SR04", color: "#0ea5e9", svgKey: "hcsr04", category: "sensor",
    description: "Ultrassônico HC-SR04",
    pins: [
      p("VCC","VCC (5V)","power","power","left"), p("GND","GND","gnd","gnd","left"),
      p("TRIG","TRIG","digital","input","right"), p("ECHO","ECHO","digital","output","right"),
    ],
  },
  PIR: {
    type: "PIR", color: "#84cc16", svgKey: "pir", category: "sensor",
    description: "Sensor de movimento PIR",
    pins: [
      p("VCC","VCC (5V)","power","power","left"), p("GND","GND","gnd","gnd","left"),
      p("OUT","OUT","digital","output","right"),
    ],
  },
  MQ_GAS: {
    type: "MQ_GAS", color: "#fbbf24", svgKey: "mqgas", category: "sensor",
    description: "Sensor de gás MQ-2/5/7/135",
    pins: [
      p("VCC","VCC (5V)","power","power","left"), p("GND","GND","gnd","gnd","left"),
      p("AOUT","A0 (analógico)","analog","output","right"), p("DOUT","D0 (digital)","digital","output","right"),
    ],
  },
  ENCODER: {
    type: "ENCODER", color: "#a78bfa", svgKey: "encoder", category: "sensor",
    description: "Encoder incremental rotativo",
    pins: [
      p("VCC","VCC","power","power","left"), p("GND","GND","gnd","gnd","left"),
      p("A","CH A","digital","output","right"), p("B","CH B","digital","output","right"),
      p("Z","Index Z","digital","output","right"),
    ],
  },
  MPU6050: {
    type: "MPU6050", color: "#e879f9", svgKey: "mpu6050", category: "sensor",
    description: "IMU 6-eixos (giroscópio+acelerôm.)",
    pins: [
      p("VCC","VCC (3.3V)","power","power","left"), p("GND","GND","gnd","gnd","left"),
      p("SDA","SDA","i2c_sda","bidirectional","right"), p("SCL","SCL","i2c_scl","bidirectional","right"),
      p("INT","INT","digital","output","right"), p("AD0","AD0","digital","input","right"),
    ],
  },
  IR_SENSOR: {
    type: "IR_SENSOR", color: "#f472b6", svgKey: "irsensor", category: "sensor",
    description: "Sensor IR reflexivo (TCRT5000)",
    pins: [
      p("VCC","VCC (5V)","power","power","left"), p("GND","GND","gnd","gnd","left"),
      p("AOUT","A0","analog","output","right"), p("DOUT","D0","digital","output","right"),
    ],
  },

  // ── PASSIVOS / DISCRETOS ──────────────────────────────────────────────────
  RELAY: {
    type: "RELAY", color: "#64748b", svgKey: "relay", category: "passive",
    description: "Módulo relé 5V",
    pins: [
      p("VCC","VCC","power","power","left"), p("GND","GND","gnd","gnd","left"), p("IN","IN","digital","input","left"),
      p("COM","COM","digital","bidirectional","right"), p("NO","NO","digital","output","right"), p("NC","NC","digital","output","right"),
    ],
  },
  RESISTOR: {
    type: "RESISTOR", color: "#92400e", svgKey: "resistor", category: "passive",
    description: "Resistor",
    pins: [p("A","Pino 1","analog","bidirectional","left"), p("B","Pino 2","analog","bidirectional","right")],
  },
  PUSH_BUTTON: {
    type: "PUSH_BUTTON", color: "#94a3b8", svgKey: "button", category: "passive",
    description: "Botão push-button (NA - normalmente aberto)",
    pins: [
      p("P1","Pino 1","digital","bidirectional","left"),
      p("P2","Pino 2","digital","bidirectional","right"),
    ],
  },
  LED: {
    type: "LED", color: "#fde047", svgKey: "led", category: "passive",
    description: "LED indicador",
    pins: [p("A","Anodo (+)","digital","input","left"), p("K","Catodo (-)","gnd","gnd","right")],
  },
  CAPACITOR: {
    type: "CAPACITOR", color: "#6b7280", svgKey: "capacitor", category: "passive",
    description: "Capacitor eletrolítico",
    pins: [p("POS","+ (positivo)","power","power","top"), p("NEG","- (negativo)","gnd","gnd","bottom")],
  },
  POTENTIOMETER: {
    type: "POTENTIOMETER", color: "#b45309", svgKey: "pot", category: "passive",
    description: "Potenciômetro linear/rotativo",
    pins: [
      p("VCC","VCC","power","power","left"), p("GND","GND","gnd","gnd","left"),
      p("WIPER","Wiper (sinal)","analog","output","right"),
    ],
  },

  // ── CONECTORES ────────────────────────────────────────────────────────────
  PROTOBOARD: {
    type: "PROTOBOARD", color: "#4ade80", svgKey: "protoboard", category: "connector",
    description: "Protoboard 830 pontos",
    pins: [
      p("VCC_T","VCC (trilha +)","power","power","top"), p("GND_T","GND (trilha -)","gnd","gnd","top"),
      p("VCC_B","VCC (trilha +)","power","power","bottom"), p("GND_B","GND (trilha -)","gnd","gnd","bottom"),
      p("A1","A1","nc","bidirectional","left"), p("A2","A2","nc","bidirectional","left"),
      p("A3","A3","nc","bidirectional","left"), p("A4","A4","nc","bidirectional","left"),
      p("B1","B1","nc","bidirectional","right"), p("B2","B2","nc","bidirectional","right"),
      p("B3","B3","nc","bidirectional","right"), p("B4","B4","nc","bidirectional","right"),
    ],
  },
  JUMPER_MM: {
    type: "JUMPER_MM", color: "#34d399", svgKey: "jumper", category: "connector",
    description: "Jumper Macho-Macho",
    pins: [p("P1","Pino 1","nc","bidirectional","left"), p("P2","Pino 2","nc","bidirectional","right")],
  },
  JUMPER_MF: {
    type: "JUMPER_MF", color: "#fb923c", svgKey: "jumper", category: "connector",
    description: "Jumper Macho-Fêmea",
    pins: [p("P1","Macho","nc","bidirectional","left"), p("P2","Fêmea","nc","bidirectional","right")],
  },
  JUMPER_FF: {
    type: "JUMPER_FF", color: "#f472b6", svgKey: "jumper", category: "connector",
    description: "Jumper Fêmea-Fêmea",
    pins: [p("P1","Fêmea 1","nc","bidirectional","left"), p("P2","Fêmea 2","nc","bidirectional","right")],
  },
  HEADER_2x3: {
    type: "HEADER_2x3", color: "#94a3b8", svgKey: "header", category: "connector",
    description: "Conector header 2x3",
    pins: [
      p("P1","1","nc","bidirectional","left"), p("P3","3","nc","bidirectional","left"), p("P5","5","nc","bidirectional","left"),
      p("P2","2","nc","bidirectional","right"), p("P4","4","nc","bidirectional","right"), p("P6","6","nc","bidirectional","right"),
    ],
  },
  POWER_RAIL: {
    type: "POWER_RAIL", color: "#dc2626", svgKey: "powersupply", category: "power",
    description: "Fonte / Barramento de energia",
    pins: [
      p("5V","5V","power","power","right"), p("3V3","3.3V","power","power","right"),
      p("12V","12V","power","power","right"), p("GND","GND","gnd","gnd","right"),
    ],
  },

  // ── COMUNICAÇÃO ───────────────────────────────────────────────────────────
  MAX485: {    type: "MAX485", color: "#0891b2", svgKey: "max485", category: "comm",
    description: "Transceiver RS-485 MAX485",
    pins: [
      p("VCC","VCC (5V)","power","power","left"), p("GND","GND","gnd","gnd","left"),
      p("RO","RO (Rx Out)","uart","output","left"), p("RE","RE (Rx Enable)","digital","input","left"),
      p("DE","DE (Tx Enable)","digital","input","right"), p("DI","DI (Tx In)","uart","input","right"),
      p("A","A (+)","digital","bidirectional","top"), p("B","B (-)","digital","bidirectional","top"),
    ],
  },
  HC05: {
    type: "HC05", color: "#2563eb", svgKey: "bluetooth", category: "comm",
    description: "Bluetooth HC-05/HC-06",
    pins: [
      p("VCC","VCC (3.3-5V)","power","power","left"), p("GND","GND","gnd","gnd","left"),
      p("TX","TX","uart","output","right"), p("RX","RX","uart","input","right"),
      p("STATE","STATE","digital","output","right"), p("EN","EN/KEY","digital","input","right"),
    ],
  },
};



export const COMPONENT_CATEGORIES = {
  mcu:       { label: "Microcontroladores", color: "#0ea5e9" },
  motor:     { label: "Motores & Atuadores", color: "#ef4444" },
  sensor:    { label: "Sensores", color: "#10b981" },
  passive:   { label: "Passivos & Discretos", color: "#f59e0b" },
  connector: { label: "Conectores & Jumpers", color: "#34d399" },
  power:     { label: "Alimentação", color: "#dc2626" },
  comm:      { label: "Comunicação", color: "#2563eb" },
} as const;

export function generateNetlist(
  nodes: { id: string; data: SchematicComponent }[],
  edges: { id: string; source: string; sourceHandle: string | null; target: string; targetHandle: string | null }[]
): Netlist {
  const connections: NetlistConnection[] = edges.map(e => ({
    id: e.id, sourceComponentId: e.source, sourcePinId: e.sourceHandle ?? "",
    targetComponentId: e.target, targetPinId: e.targetHandle ?? "",
  }));
  const connectedKeys = new Set(connections.flatMap(c => [
    `${c.sourceComponentId}::${c.sourcePinId}`, `${c.targetComponentId}::${c.targetPinId}`,
  ]));
  const unconnectedPins: string[] = [];
  nodes.forEach(n => (n.data.pins ?? []).forEach(pin => {
    if (!connectedKeys.has(`${n.id}::${pin.id}`)) unconnectedPins.push(`${n.data.label}/${pin.label}`);
  }));
  return {
    version: "1.0", generatedAt: new Date().toISOString(),
    components: nodes.map(n => ({ id: n.id, type: n.data.type, label: n.data.label, deviceRef: n.data.deviceRef, pins: n.data.pins })),
    connections,
    metadata: { totalComponents: nodes.length, totalConnections: connections.length, unconnectedPins },
  };
}
