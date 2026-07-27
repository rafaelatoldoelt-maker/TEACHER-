// ARD_05 — Empacotadora | Endereço: 5
// v9 — Conexão DIRETA TTL com ESP32 (sem MAX485)
//   A1 (pino 15) = RX ← ESP32 G18
//   A2 (pino 16) = TX → ESP32 G19
//   GND ↔ GND
// ============================================================

#include <SoftwareSerial.h>
#include <NewPing.h>

// ─── Pinos ───────────────────────────────────────────────────
// Conexão TTL direta (sem RS485)
#define RX_PIN      2     // Pino 2 do Arduino — recebe do ESP32 G18
#define TX_PIN      3     // Pino 3 do Arduino — transmite para ESP32 G19

// Outros pinos
#define TRIG_PIN    6
#define ECHO_PIN    5
#define IN1         9
#define IN2         10
#define IN3         11
#define IN4         12
#define SW_REV_PIN  7   // Switch 1 físico: Motor Anti-horário
#define SW_STOP_PIN 8   // Switch 2 físico: Para TUDO
#define RELAY_PIN   13  // Relé

#define RELAY_ON    HIGH
#define RELAY_OFF   LOW

// ─── Serial TTL ───────────────────────────────────────────────
#define MY_ADDRESS  5
#define BUF_SIZE    160
#define COMM_BAUD   9600

SoftwareSerial ESP32(RX_PIN, TX_PIN);

// ─── Estado do Debounce Não-Bloqueante ───────────────────────
struct DebounceState {
  bool estadoAtual;
  bool ultimoEstado;
  unsigned long tempoUltimaMudanca;
};

static char espBuf[BUF_SIZE];
static uint8_t espLen = 0;
static char usbBuf[BUF_SIZE];
static uint8_t usbLen = 0;

// ─── Estado global ───────────────────────────────────────────
static bool relayManual  = false;
static int  revDefaultState  = HIGH;
static int  stopDefaultState = HIGH;
static bool releAtivo    = false;
static bool motorManual  = false;
static bool appSw1       = false;
static bool appSw2       = false;

static bool programModeAtivo = false;
static bool rotina10sRodando = false;
static unsigned long tempoInicioRele = 0;

static bool sensorAtivo  = true;
static int  distGlobal   = 999;
static char sentidoAtual[14] = "PARADO";

#define APP_SW_WATCHDOG_MS 30000UL
static unsigned long lastCmdTime = 0;

enum MotorState : uint8_t { M_IDLE, M_RUNNING, M_STOPPED };
static MotorState estadoMotor = M_IDLE;

#define MAX_DISTANCE 200

int lerDistancia() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);
  
  // Timeout de 15000 us = ~250cm
  unsigned long duration = pulseIn(ECHO_PIN, HIGH, 15000);
  
  if (duration == 0) return 999;
  
  int cm = duration / 58;
  if (cm <= 0 || cm > MAX_DISTANCE) return 999;
  
  // Filtro de mediana simples de 3 amostras
  static int amostras[3] = {999, 999, 999};
  static int idx = 0;
  amostras[idx] = cm;
  idx = (idx + 1) % 3;
  
  int a = amostras[0], b = amostras[1], c = amostras[2];
  if ((a <= b && b <= c) || (c <= b && b <= a)) return b;
  if ((b <= a && a <= c) || (c <= a && a <= b)) return a;
  return c;
}

// ─── Motor ───────────────────────────────────────────────────
void motorHorario() {
  digitalWrite(IN2, LOW); digitalWrite(IN4, LOW);
  digitalWrite(IN1, HIGH); digitalWrite(IN3, HIGH);
  strcpy_P(sentidoAtual, PSTR("HORARIO"));
}
void motorAntiHorario() {
  digitalWrite(IN1, LOW); digitalWrite(IN3, LOW);
  digitalWrite(IN2, HIGH); digitalWrite(IN4, HIGH);
  strcpy_P(sentidoAtual, PSTR("ANTI-HORARIO"));
}
void motorParar() {
  digitalWrite(IN1, LOW); digitalWrite(IN2, LOW);
  digitalWrite(IN3, LOW); digitalWrite(IN4, LOW);
  strcpy_P(sentidoAtual, PSTR("PARADO"));
}

// ─── Envio — Full-duplex, sem RE/DE ──────────────────────────
static void _doSend(Print& p, const char* cmd, const char* extra) {
  p.print(F("{\"type\":\"report\",\"device\":\"ARD-5\",\"cmd\":\""));
  p.print(cmd);
  p.print(F("\",\"status\":\"OK\""));
  if (extra && extra[0]) { p.print(','); p.print(extra); }
  p.println('}');
}

void sendOK(const char* cmd, const char* extra) {
  _doSend(ESP32, cmd, extra);   // Envia para o ESP32
  _doSend(Serial, cmd, extra);  // Espelha no USB Serial
}

void sendRaw(const char* buf) {
  ESP32.println(buf);
  Serial.println(buf);
}

// ─── Debounce ────────────────────────────────────────────────
DebounceState dbSw1 = {false, false, 0};
DebounceState dbSw2 = {false, false, 0};

bool lerPinoFiltroEmi(uint8_t pin, int estadoNormal, DebounceState& db) {
  bool leitura = (digitalRead(pin) != estadoNormal);
  if (leitura != db.ultimoEstado) db.tempoUltimaMudanca = millis();
  if ((millis() - db.tempoUltimaMudanca) > 20) {
    if (leitura != db.estadoAtual) db.estadoAtual = leitura;
  }
  db.ultimoEstado = leitura;
  return db.estadoAtual;
}

void atualizarSwitches() {
  bool sw1_fisico = lerPinoFiltroEmi(SW_REV_PIN,  revDefaultState,  dbSw1);
  bool sw2_fisico = lerPinoFiltroEmi(SW_STOP_PIN, stopDefaultState, dbSw2);
  bool sw1_ativo  = sw1_fisico || appSw1;
  bool sw2_ativo  = sw2_fisico || appSw2;

  if (sw2_ativo) {
    programModeAtivo = false; rotina10sRodando = false; sensorAtivo = false;
    digitalWrite(RELAY_PIN, RELAY_OFF); releAtivo = false; motorManual = true;
    if (estadoMotor != M_STOPPED) { motorParar(); estadoMotor = M_STOPPED; }
  } else if (sw1_ativo) {
    programModeAtivo = false; rotina10sRodando = false; sensorAtivo = false;
    digitalWrite(RELAY_PIN, RELAY_OFF); releAtivo = false; motorManual = true;
    if (strcmp_P(sentidoAtual, PSTR("ANTI-HORARIO")) != 0) {
      motorAntiHorario(); estadoMotor = M_RUNNING;
    }
  }
}

void atualizarSensor() {
  static unsigned long lastSensorRead = 0;
  if (millis() - lastSensorRead > 500) {
    lastSensorRead = millis();
    if (sensorAtivo) distGlobal = lerDistancia();
    else distGlobal = 999;
  }
}

void atualizarProgramacao() {
  if (!programModeAtivo) return;
  if (!rotina10sRodando && estadoMotor == M_STOPPED && distGlobal > 0 && distGlobal <= 30) {
    rotina10sRodando = true;
    tempoInicioRele = millis();
    digitalWrite(RELAY_PIN, RELAY_ON); releAtivo = true;
    motorHorario(); estadoMotor = M_RUNNING;
  }
  if (rotina10sRodando && millis() - tempoInicioRele >= 10000) {
    rotina10sRodando = false;
    digitalWrite(RELAY_PIN, RELAY_OFF); releAtivo = false;
  }
}

void blinkRele() {
  for (uint8_t i = 0; i < 4; i++) {
    digitalWrite(RELAY_PIN, RELAY_ON);  delay(80);
    digitalWrite(RELAY_PIN, RELAY_OFF); delay(80);
  }
}

void rotinaTeste() {
  int dist = lerDistancia(); delay(100); dist = lerDistancia();
  digitalWrite(RELAY_PIN, RELAY_ON); delay(100);
  bool rON  = (digitalRead(RELAY_PIN) == RELAY_ON);
  digitalWrite(RELAY_PIN, RELAY_OFF); delay(50);
  bool rOFF = (digitalRead(RELAY_PIN) == RELAY_OFF);
  motorHorario(); delay(300); motorParar(); delay(100);
  motorAntiHorario(); delay(300); motorParar();
  char buf[300];
  snprintf_P(buf, sizeof(buf),
    PSTR("{\"type\":\"report\",\"device\":\"ARD-5\",\"routine_id\":\"TEST_ALL\","
         "\"status\":\"OK\",\"data\":{\"dist_cm\":%d,\"relay_on\":%d,\"relay_off\":%d,"
         "\"sw_rev\":%d,\"sw_stop\":%d}}"),
    dist, (int)rON, (int)rOFF,
    digitalRead(SW_REV_PIN), digitalRead(SW_STOP_PIN));
  sendRaw(buf);
}

void atualizarWatchdog() {
  if ((appSw1 || appSw2) && (millis() - lastCmdTime >= APP_SW_WATCHDOG_MS)) {
    Serial.println(F("[WDG] Watchdog: sem cmd por 30s. Resetando appSw."));
    appSw1 = false; appSw2 = false;
  }
}

// ─── Processamento de comandos ────────────────────────────────
void processCommand(const char* rawMsg) {
  static char msg[BUF_SIZE];
  strncpy(msg, rawMsg, BUF_SIZE - 1); msg[BUF_SIZE - 1] = '\0';

  // Extrai endereço (ex: "PING 5" → addr=5)
  // MODIFICADO: Ignoramos o check de endereço para que este Arduino (via TTL direto)
  // responda a todos os comandos do frontend, agindo como um "mock universal" físico.
  char* sp = strchr(msg, ' ');
  if (sp) {
    *sp = '\0';
  }

  lastCmdTime = millis();

  if      (!strncmp_P(msg, PSTR("SENSOR_OFF"),  10)) { sensorAtivo = false; distGlobal = 999; sendOK("SENSOR_OFF", "\"data\":{\"sensor_ativo\":0}"); }
  else if (!strncmp_P(msg, PSTR("SENSOR_ON"),    9)) { sensorAtivo = true;  sendOK("SENSOR_ON",  "\"data\":{\"sensor_ativo\":1}"); }
  else if (!strncmp_P(msg, PSTR("RELAY_AUTO"),  10)) { relayManual = false; sendOK("RELAY_AUTO", "\"data\":{\"mode\":\"auto\"}"); }
  else if (!strncmp_P(msg, PSTR("RELAY_OFF"),    9)) { relayManual = true; releAtivo = false; programModeAtivo = false; rotina10sRodando = false; digitalWrite(RELAY_PIN, RELAY_OFF); sendOK("RELAY_OFF", "\"data\":{\"relay\":\"OFF\",\"mode\":\"manual\"}"); }
  else if (!strncmp_P(msg, PSTR("RELAY_ON"),     8)) { relayManual = true; releAtivo = true;  programModeAtivo = false; rotina10sRodando = false; digitalWrite(RELAY_PIN, RELAY_ON);  sendOK("RELAY_ON",  "\"data\":{\"relay\":\"ON\",\"mode\":\"manual\"}"); }
  else if (!strncmp_P(msg, PSTR("TEST_ALL"),     8)) { programModeAtivo = false; rotinaTeste(); }
  else if (!strncmp_P(msg, PSTR("RUN_CCW"),      7)) { programModeAtivo = false; motorAntiHorario(); estadoMotor = M_RUNNING; motorManual = true; sendOK("RUN_CCW", "\"data\":{\"motor\":\"ANTI-HORARIO\"}"); }
  else if (!strncmp_P(msg, PSTR("SW1_OFF"),      7)) { appSw1 = false; sendOK("SW1_OFF", "\"data\":{\"sw\":\"released\"}"); }
  else if (!strncmp_P(msg, PSTR("SW2_OFF"),      7)) { appSw2 = false; sendOK("SW2_OFF", "\"data\":{\"sw\":\"released\"}"); }
  else if (!strncmp_P(msg, PSTR("PROGRAM_START"),13)) {
    programModeAtivo = true; rotina10sRodando = false; sensorAtivo = true;
    motorParar(); estadoMotor = M_STOPPED;
    digitalWrite(RELAY_PIN, RELAY_OFF); releAtivo = false;
    sendOK("PROGRAM_START", "\"data\":{\"status\":\"program_mode_active\"}");
  }
  else if (!strncmp_P(msg, PSTR("SW1_ON"),        6)) { appSw1 = true;  sendOK("SW1_ON", "\"data\":{\"sw\":\"REV_TRIGGERED\"}"); }
  else if (!strncmp_P(msg, PSTR("SW2_ON"),        6)) { appSw2 = true;  sendOK("SW2_ON", "\"data\":{\"sw\":\"STOP_TRIGGERED\"}"); }
  else if (!strncmp_P(msg, PSTR("STATUS"),         6)) {
    char ex[220];
    snprintf_P(ex, sizeof(ex),
      PSTR("\"data\":{\"dist_cm\":%d,\"motor\":\"%s\",\"relay\":\"%s\",\"relay_mode\":\"%s\","
           "\"sw1_pin\":%d,\"sw2_pin\":%d,\"appSw1\":%d,\"appSw2\":%d,\"manual\":%d,\"program_mode\":%d}"),
      distGlobal, sentidoAtual,
      releAtivo ? "ON" : "OFF", relayManual ? "manual" : "auto",
      (digitalRead(SW_REV_PIN) != revDefaultState ? 1 : 0),
      (digitalRead(SW_STOP_PIN) != stopDefaultState ? 1 : 0),
      appSw1 ? 1 : 0, appSw2 ? 1 : 0, motorManual ? 1 : 0, programModeAtivo ? 1 : 0);
    sendOK("STATUS", ex);
  }
  else if (!strncmp_P(msg, PSTR("BLINK"),          5)) { blinkRele(); sendOK("BLINK", "\"data\":{\"msg\":\"rele_4x\"}"); }
  else if (!strncmp_P(msg, PSTR("RDIST"),           5)) {
    char ex[250];
    snprintf_P(ex, sizeof(ex),
      PSTR("\"data\":{\"distance_cm\":%d,\"relay\":\"%s\",\"relay_mode\":\"%s\",\"motor\":\"%s\","
           "\"sw1_pin\":%d,\"sw2_pin\":%d,\"appSw1\":%d,\"appSw2\":%d,\"manual\":%d,\"program_mode\":%d,\"sensor_ativo\":%d}"),
      distGlobal,
      releAtivo ? "ON" : "OFF", relayManual ? "manual" : "auto", sentidoAtual,
      (digitalRead(SW_REV_PIN) != revDefaultState ? 1 : 0),
      (digitalRead(SW_STOP_PIN) != stopDefaultState ? 1 : 0),
      appSw1 ? 1 : 0, appSw2 ? 1 : 0, motorManual ? 1 : 0, programModeAtivo ? 1 : 0, sensorAtivo ? 1 : 0);
    sendOK("RDIST", ex);
  }
  else if (!strncmp_P(msg, PSTR("DIST"),            4)) {
    char ex[250];
    snprintf_P(ex, sizeof(ex),
      PSTR("\"data\":{\"distance_cm\":%d,\"relay\":\"%s\",\"relay_mode\":\"%s\",\"motor\":\"%s\","
           "\"sw1_pin\":%d,\"sw2_pin\":%d,\"appSw1\":%d,\"appSw2\":%d,\"manual\":%d,\"program_mode\":%d,\"sensor_ativo\":%d}"),
      distGlobal,
      releAtivo ? "ON" : "OFF", relayManual ? "manual" : "auto", sentidoAtual,
      (digitalRead(SW_REV_PIN) != revDefaultState ? 1 : 0),
      (digitalRead(SW_STOP_PIN) != stopDefaultState ? 1 : 0),
      appSw1 ? 1 : 0, appSw2 ? 1 : 0, motorManual ? 1 : 0, programModeAtivo ? 1 : 0, sensorAtivo ? 1 : 0);
    sendOK("DIST", ex);
  }
  else if (!strncmp_P(msg, PSTR("PING"),            4)) {
    char buf[60];
    snprintf_P(buf, sizeof(buf), PSTR("{\"type\":\"pong\",\"device\":\"ARD-5\",\"addr\":%d}"), MY_ADDRESS);
    sendRaw(buf);
    blinkRele();
  }
  else if (!strncmp_P(msg, PSTR("STOP"),             4)) {
    programModeAtivo = false; rotina10sRodando = false; sensorAtivo = false; distGlobal = 999;
    motorParar(); digitalWrite(RELAY_PIN, RELAY_OFF); releAtivo = false;
    motorManual = true; relayManual = true; estadoMotor = M_STOPPED;
    char ex[80]; snprintf_P(ex, sizeof(ex), PSTR("\"data\":{\"motor\":\"PARADO\",\"relay\":\"OFF\",\"program_mode\":0}"));
    sendOK("STOP", ex);
  }
  else if (!strncmp_P(msg, PSTR("AUTO"),             4)) {
    motorManual = false; relayManual = false; appSw1 = false; appSw2 = false;
    sendOK("AUTO", "\"data\":{\"motor_mode\":\"auto\",\"relay_mode\":\"auto\"}");
  }
  else if (!strncmp_P(msg, PSTR("RUN"),              3)) {
    // Para evitar EMI ou brown-out corrompendo a resposta TTL,
    // enviamos o ACK ANTES de ligar o motor!
    sendOK("RUN", "\"data\":{\"motor\":\"HORARIO\"}");
    
    // Aguarda o ESP32 receber a resposta
    delay(50);
    
    programModeAtivo = false; motorHorario(); estadoMotor = M_RUNNING; motorManual = true;
  }
  else {
    Serial.print(F("[ERR] Desconhecido: ")); Serial.println(msg);
    char errBuf[80];
    snprintf_P(errBuf, sizeof(errBuf), PSTR("{\"type\":\"error\",\"device\":\"ARD-5\",\"cmd\":\"%s\"}"), msg);
    sendRaw(errBuf);
  }
}

// ─── Setup ───────────────────────────────────────────────────
void setup() {
  Serial.begin(115200);
  ESP32.begin(COMM_BAUD);

  pinMode(TRIG_PIN,  OUTPUT);    digitalWrite(TRIG_PIN,  LOW);
  pinMode(ECHO_PIN,  INPUT);
  pinMode(IN1, OUTPUT);          digitalWrite(IN1, LOW);
  pinMode(IN2, OUTPUT);          digitalWrite(IN2, LOW);
  pinMode(IN3, OUTPUT);          digitalWrite(IN3, LOW);
  pinMode(IN4, OUTPUT);          digitalWrite(IN4, LOW);
  pinMode(RELAY_PIN,   OUTPUT);  digitalWrite(RELAY_PIN, RELAY_OFF);
  pinMode(SW_REV_PIN,  INPUT_PULLUP);
  pinMode(SW_STOP_PIN, INPUT_PULLUP);
  delay(100);
  revDefaultState  = digitalRead(SW_REV_PIN);
  stopDefaultState = digitalRead(SW_STOP_PIN);

  sensorAtivo = true; relayManual = false; motorManual = false;
  programModeAtivo = false; releAtivo = false;
  appSw1 = false; appSw2 = false;

  Serial.println(F("=== ARD_05 v9 | addr=5 | TTL Direto (sem MAX485) ==="));
  Serial.print(F("RX=A1(15) TX=A2(16) Baud="));
  Serial.println(COMM_BAUD);
  Serial.println(F("Estado: sensor=ON relay=auto motor=auto"));
}

// ─── Loop ────────────────────────────────────────────────────
void loop() {
  atualizarSwitches();
  atualizarSensor();
  atualizarWatchdog();
  atualizarProgramacao();

  // Leitura do ESP32 via TTL
  while (ESP32.available()) {
    char c = (char)ESP32.read();
    
    // DEBUG ECHO
    Serial.print("[RX] ");
    Serial.print((int)c);
    Serial.print(" ('");
    Serial.print(c);
    Serial.println("')");

    if (c == '\n' || c == '\r') {
      if (espLen > 0) {
        espBuf[espLen] = '\0';
        Serial.print(F("[ESP] ")); Serial.println(espBuf);
        processCommand(espBuf);
        espLen = 0;
      }
    } else if (c >= 32 && espLen < BUF_SIZE - 1) {
      espBuf[espLen++] = c;
    }
  }

  // Leitura do USB Serial (monitor / debug)
  while (Serial.available()) {
    char c = (char)Serial.read();
    if (c == '\n' || c == '\r') {
      if (usbLen > 0) {
        usbBuf[usbLen] = '\0';
        processCommand(usbBuf);
        usbLen = 0;
      }
    } else if (c >= 32 && usbLen < BUF_SIZE - 1) {
      usbBuf[usbLen++] = c;
    }
  }
}
