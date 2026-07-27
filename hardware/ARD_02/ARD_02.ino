// ARD_02 — Empacotadora | Endereço RS485: 5
// v7 — switches físicos D7/D13 + app SW1/SW2 plenamente funcionais
// ============================================================

#include <SoftwareSerial.h>
#include <NewPing.h>

// ─── Pinos ───────────────────────────────────────────────────
#define RO_PIN      4
#define DI_PIN      3
#define RE_DE_PIN   2
#define TRIG_PIN    5
#define ECHO_PIN    6
#define IN1         9
#define IN2         10
#define IN3         11
#define IN4         12
#define SW_REV_PIN  7   // Switch 1 físico: Motor Anti-horário / Inverte sentido
#define SW_STOP_PIN 8   // Switch 2 físico: Para TUDO (Mudado do 13 para o 8 devido ao LED interno no 13)
#define RELAY_PIN   13  // Relé movido para o pino 13
#define RELAY_ON    LOW
#define RELAY_OFF   HIGH

// ─── RS485 ───────────────────────────────────────────────────
#define MY_ADDRESS  2
#define BUF_SIZE    160

SoftwareSerial RS485(RO_PIN, DI_PIN);

// Estado do Debounce Não-Bloqueante
struct DebounceState {
  bool estadoAtual;
  bool ultimoEstado;
  unsigned long tempoUltimaMudanca;
};
static char rs485Buf[BUF_SIZE];
static uint8_t rs485Len = 0;
static char usbBuf[BUF_SIZE];
static uint8_t usbLen = 0;

// ─── Estado global ───────────────────────────────────────────
static bool relayManual  = false;
// Estado inicial dos switches (lido no setup para suportar NC e NA)
static int revDefaultState  = HIGH;
static int stopDefaultState = HIGH;
static bool releAtivo    = false;
static bool motorManual  = false;
static bool appSw1       = false;  // sw1 disparado pelo app
static bool appSw2       = false;  // sw2 disparado pelo app

// === VARIÁVEIS DO MODO PROGRAMA ===
static bool programModeAtivo = false;
static bool rotina10sRodando = false;
static unsigned long tempoInicioRele = 0;
// ==================================
static bool sensorAtivo  = true;
static int  distGlobal   = 999;
static char sentidoAtual[14] = "PARADO";

enum MotorState : uint8_t { M_IDLE, M_RUNNING, M_STOPPED };
static MotorState estadoMotor = M_IDLE;

// ─── Sensor ──────────────────────────────────────────────────
#define MAX_DISTANCE 100
NewPing sonar(TRIG_PIN, ECHO_PIN, MAX_DISTANCE);

int lerDistancia() {
  int cm = sonar.ping_cm();
  return (cm == 0 || cm > MAX_DISTANCE) ? 999 : cm;
}

// ─── Motor ───────────────────────────────────────────────────
void motorHorario() {
  // Desliga primeiro por segurança
  digitalWrite(IN2, LOW); digitalWrite(IN4, LOW);
  
  // Liga motor A primeiro
  digitalWrite(IN1, HIGH); 
  delay(40); // Aguarda a inércia inicial para diminuir o pico de corrente (Inrush)
  
  // Liga motor B depois
  digitalWrite(IN3, HIGH); 
  strcpy_P(sentidoAtual, PSTR("HORARIO"));
}

void motorAntiHorario() {
  // Desliga primeiro
  digitalWrite(IN1, LOW); digitalWrite(IN3, LOW);
  
  // Liga motor A reverso
  digitalWrite(IN2, HIGH); 
  delay(40); // Separa os picos de corrente
  
  // Liga motor B reverso
  digitalWrite(IN4, HIGH); 
  strcpy_P(sentidoAtual, PSTR("ANTI-HORARIO"));
}
void motorParar() {
  digitalWrite(IN1, LOW); digitalWrite(IN2, LOW);
  digitalWrite(IN3, LOW); digitalWrite(IN4, LOW);
  strcpy_P(sentidoAtual, PSTR("PARADO"));
}

// ─── Envio RS485 + USB ───────────────────────────────────────
static void _doSend(Print& p, const char* cmd, const char* extra) {
  p.print(F("{\"type\":\"report\",\"device\":\"ARD-2\",\"cmd\":\""));
  p.print(cmd);
  p.print(F("\",\"status\":\"OK\""));
  if (extra && extra[0]) { p.print(','); p.print(extra); }
  p.println('}');
}
void sendOK(const char* cmd, const char* extra) {
  delay(8); digitalWrite(RE_DE_PIN, HIGH); delay(1);
  _doSend(RS485, cmd, extra);
  RS485.flush(); delay(2); digitalWrite(RE_DE_PIN, LOW);
  _doSend(Serial, cmd, extra);
}
void sendRaw(const char* buf) {
  delay(8); digitalWrite(RE_DE_PIN, HIGH); delay(1);
  RS485.println(buf);
  RS485.flush(); delay(2); digitalWrite(RE_DE_PIN, LOW);
  Serial.println(buf);
}

// Telemetria USB removida para evitar flood no painel. O status agora é enviado pelo comando STATUS ou DIST.

// ─── Lógica de Switches físicos e app ───────────────────────

// Variáveis globais de Debounce

DebounceState dbSw1 = {false, false, 0};
DebounceState dbSw2 = {false, false, 0};

// Filtro digital não-bloqueante (avalia estabilidade por 20ms sem travar o loop)
bool lerPinoFiltroEmi(uint8_t pin, int estadoNormal, DebounceState& db) {
  bool leitura = (digitalRead(pin) != estadoNormal);
  
  if (leitura != db.ultimoEstado) {
    db.tempoUltimaMudanca = millis();
  }
  
  if ((millis() - db.tempoUltimaMudanca) > 20) {
    if (leitura != db.estadoAtual) {
      db.estadoAtual = leitura;
    }
  }
  
  db.ultimoEstado = leitura;
  return db.estadoAtual;
}

void atualizarSwitches() {
  bool sw1_fisico = lerPinoFiltroEmi(SW_REV_PIN, revDefaultState, dbSw1);
  bool sw2_fisico = lerPinoFiltroEmi(SW_STOP_PIN, stopDefaultState, dbSw2);

  // Memoriza o estado anterior para detectar a "borda" (momento que foi apertado)
  static bool last_sw1_fisico = false;
  static bool last_sw2_fisico = false;
  
  // Dispara apenas quando o switch muda de OFF para ON (físico)
  // Se as bordas baterem (ou se o app forçar), engatilha a lógica
  bool sw1_disparado = (sw1_fisico && !last_sw1_fisico) || appSw1;
  bool sw2_disparado = (sw2_fisico && !last_sw2_fisico) || appSw2;

  if (programModeAtivo) {
    // Se o programa geral estiver ativo, os switches agem como destravamento (SW1) e parada (SW2)
    if (sw2_disparado) {
      programModeAtivo = false;
      sensorAtivo = false;
      rotina10sRodando = false;
      motorParar();
      estadoMotor = M_STOPPED;
      digitalWrite(RELAY_PIN, RELAY_OFF);
      releAtivo = false;
      appSw2 = false;
    } else if (sw1_disparado) {
      programModeAtivo = false;
      sensorAtivo = false;
      rotina10sRodando = false; // Cancela timer do relé
      digitalWrite(RELAY_PIN, RELAY_OFF);
      releAtivo = false;
      if (estadoMotor != M_STOPPED) { motorParar(); delay(40); }
      motorAntiHorario();
      estadoMotor = M_RUNNING;
      appSw1 = false;
    }
  } else {
    // Modo Manual (Testes de Interface)
    if (sw2_disparado) {
      motorParar();
      digitalWrite(RELAY_PIN, RELAY_OFF);
      releAtivo = false;
      estadoMotor = M_STOPPED;
      motorManual = true;
      appSw2 = false;
    } 
    else if (sw1_disparado) {
      if (estadoMotor != M_STOPPED) { motorParar(); delay(40); }
      motorAntiHorario();
      estadoMotor = M_RUNNING;
      motorManual = true;
      appSw1 = false;
    }
  }

  last_sw1_fisico = sw1_fisico;
  last_sw2_fisico = sw2_fisico;
}

void atualizarSensor() {
  static unsigned long lastSensorRead = 0;
  // Rate limit: Lê o sensor a cada 250ms para evitar colisões no RS485 (SoftwareSerial)
  if (millis() - lastSensorRead > 250) { 
    lastSensorRead = millis();
    if (sensorAtivo) {
      distGlobal = lerDistancia();
    } else {
      distGlobal = 999;
    }
  }
}

  // Telemetria push removida: O RS485 é half-duplex e floodar o bus causa colisões de dados,
  // impedindo a placa mestre (ESP32) de enviar comandos como STOP e BLINK. 
  // A interface web deve fazer o polling (enviar cmd: DIST) no ritmo que achar melhor.

// ── Lógica automática da Rotina (O "Cérebro" do Empacotamento) ──
void atualizarProgramacao() {
  if (!programModeAtivo) return; 

  // Lógica de ativação pelo sensor (Se a máquina está ociosa e encontrou algo <= 30cm)
  if (!rotina10sRodando && estadoMotor == M_STOPPED && distGlobal > 0 && distGlobal <= 30) {
    rotina10sRodando = true;
    tempoInicioRele = millis();
    digitalWrite(RELAY_PIN, RELAY_ON);
    releAtivo = true;
    motorHorario();
    estadoMotor = M_RUNNING;
  }

  // Monitora o cronômetro da rotina ativa (Apenas para o Relé)
  if (rotina10sRodando) {
    if (millis() - tempoInicioRele >= 10000) { // Exatos 10 segundos
      rotina10sRodando = false;
      digitalWrite(RELAY_PIN, RELAY_OFF);
      releAtivo = false;
      // O motor continua girando, não dá stop!
    }
  }
}

// ─── Blinking de diagnóstico ─────────────────────────────────
void blinkRele() {
  for (uint8_t i = 0; i < 4; i++) {
    digitalWrite(RELAY_PIN, RELAY_ON);  delay(80);
    digitalWrite(RELAY_PIN, RELAY_OFF); delay(80);
  }
}

// ─── TEST_ALL ─────────────────────────────────────────────────
void rotinaTeste() {
  int dist = lerDistancia(); delay(100); dist = lerDistancia();
  digitalWrite(RELAY_PIN, RELAY_ON);  delay(100);
  bool rON  = (digitalRead(RELAY_PIN) == RELAY_ON);
  digitalWrite(RELAY_PIN, RELAY_OFF); delay(50);
  bool rOFF = (digitalRead(RELAY_PIN) == RELAY_OFF);
  motorHorario(); delay(300); motorParar(); delay(100);
  motorAntiHorario(); delay(300); motorParar();
  char buf[300];
  snprintf_P(buf, sizeof(buf),
    PSTR("{\"type\":\"report\",\"device\":\"ARD-2\",\"routine_id\":\"TEST_ALL\","
         "\"status\":\"OK\",\"data\":{\"dist_cm\":%d,\"relay_on\":%d,\"relay_off\":%d,"
         "\"sw_rev\":%d,\"sw_stop\":%d}}"),
    dist, (int)rON, (int)rOFF,
    digitalRead(SW_REV_PIN), digitalRead(SW_STOP_PIN));
  sendRaw(buf);
}

// ─── Processamento de comandos ────────────────────────────────
void processCommand(const char* rawMsg) {
  static char msg[BUF_SIZE];
  strncpy(msg, rawMsg, BUF_SIZE - 1); msg[BUF_SIZE - 1] = '\0';

  // Extrai endereço RS485 — se não for para mim, ignora
  char* sp = strchr(msg, ' ');
  if (sp) {
    int addr = atoi(sp + 1);
    *sp = '\0';
    if (addr != MY_ADDRESS) return;
  } else {
    // Comando inválido sem endereço de destino, ignora.
    return;
  }

  if      (!strncmp_P(msg, PSTR("SENSOR_OFF"), 10)) { sensorAtivo = false; distGlobal = 999; sendOK("SENSOR_OFF", "\"data\":{\"sensor_ativo\":0}"); }
  else if (!strncmp_P(msg, PSTR("SENSOR_ON"),   9)) { sensorAtivo = true;  sendOK("SENSOR_ON",  "\"data\":{\"sensor_ativo\":1}"); }
  else if (!strncmp_P(msg, PSTR("RELAY_AUTO"),  10)) { relayManual = false; sendOK("RELAY_AUTO", "\"data\":{\"mode\":\"auto\"}"); }
  else if (!strncmp_P(msg, PSTR("RELAY_OFF"),    9)) { relayManual = true; releAtivo = false; programModeAtivo = false; digitalWrite(RELAY_PIN, RELAY_OFF); sendOK("RELAY_OFF", "\"data\":{\"relay\":\"OFF\",\"mode\":\"manual\"}"); }
  else if (!strncmp_P(msg, PSTR("RELAY_ON"),     8)) { relayManual = true; releAtivo = true;  programModeAtivo = false; digitalWrite(RELAY_PIN, RELAY_ON);  sendOK("RELAY_ON",  "\"data\":{\"relay\":\"ON\",\"mode\":\"manual\"}"); }
  else if (!strncmp_P(msg, PSTR("TEST_ALL"),     8)) { programModeAtivo = false; rotinaTeste(); }
  else if (!strncmp_P(msg, PSTR("RUN_CCW"),      7)) {
    programModeAtivo = false;
    motorAntiHorario(); estadoMotor = M_RUNNING; motorManual = true;
    sendOK("RUN_CCW", "\"data\":{\"motor\":\"ANTI-HORARIO\"}");
  }
  else if (!strncmp_P(msg, PSTR("SW1_OFF"),      7)) {
    appSw1 = false;
    sendOK("SW1_OFF", "\"data\":{\"sw\":\"released\"}");
  }
  else if (!strncmp_P(msg, PSTR("SW2_OFF"),      7)) {
    appSw2 = false;
    sendOK("SW2_OFF", "\"data\":{\"sw\":\"released\"}");
  }
  else if (!strncmp_P(msg, PSTR("STATUS"),        6)) {
    char ex[140];
    snprintf_P(ex, sizeof(ex),
      PSTR("\"data\":{\"dist_cm\":%d,\"motor\":\"%s\",\"relay\":\"%s\",\"relay_mode\":\"%s\","
           "\"sw1_pin\":%d,\"sw2_pin\":%d,\"appSw1\":%d,\"appSw2\":%d,\"manual\":%d,\"program_mode\":%d}"),
      distGlobal, sentidoAtual,
      releAtivo ? "ON" : "OFF", relayManual ? "manual" : "auto",
      (digitalRead(SW_REV_PIN) != revDefaultState ? 1 : 0), (digitalRead(SW_STOP_PIN) != stopDefaultState ? 1 : 0),
      appSw1 ? 1 : 0, appSw2 ? 1 : 0, motorManual ? 1 : 0, programModeAtivo ? 1 : 0, sensorAtivo ? 1 : 0);
    sendOK("STATUS", ex);
  }
  else if (!strncmp_P(msg, PSTR("SW1_ON"),        6)) {
    // Switch 1 do app: simula aperto do switch (agora consumido em atualizarSwitches)
    appSw1 = true;
    sendOK("SW1_ON", "\"data\":{\"sw\":\"REV_TRIGGERED\"}");
  }
  else if (!strncmp_P(msg, PSTR("SW2_ON"),        6)) {
    // Switch 2 do app: simula aperto do switch (agora consumido em atualizarSwitches)
    appSw2 = true;
    sendOK("SW2_ON", "\"data\":{\"sw\":\"STOP_TRIGGERED\"}");
  }
  else if (!strncmp_P(msg, PSTR("BLINK"),         5)) { blinkRele(); sendOK("BLINK", "\"data\":{\"msg\":\"rele_4x\"}"); }
  else if (!strncmp_P(msg, PSTR("AUTO"),          4)) {
    motorManual = false; relayManual = false; appSw1 = false; appSw2 = false;
    sendOK("AUTO", "\"data\":{\"motor_mode\":\"auto\",\"relay_mode\":\"auto\"}");
  }
  else if (!strncmp_P(msg, PSTR("STOP"),          4)) {
    // Parada geral remota (cancela o programa e para a máquina)
    programModeAtivo = false;
    rotina10sRodando = false;
    sensorAtivo = false; // DESLIGA O SENSOR
    distGlobal = 999;
    motorParar();
    digitalWrite(RELAY_PIN, RELAY_OFF); 
    releAtivo = false;
    motorManual = true; 
    relayManual = true;
    estadoMotor = M_STOPPED;
    
    char ex[96]; snprintf_P(ex, sizeof(ex), PSTR("\"data\":{\"motor\":\"PARADO\",\"relay\":\"OFF\",\"dist_cm\":%d,\"program_mode\":0}"), distGlobal);
    sendOK("STOP", ex);
  }
  else if (!strncmp_P(msg, PSTR("PING"),         4)) {
    char buf[48]; snprintf_P(buf, sizeof(buf), PSTR("{\"type\":\"pong\",\"device\":\"ARD-2\",\"addr\":%d}"), MY_ADDRESS);
    sendRaw(buf);
    for (uint8_t i = 0; i < 4; i++) {
      digitalWrite(RELAY_PIN, RELAY_ON);  delay(80);
      digitalWrite(RELAY_PIN, RELAY_OFF); delay(80);
    }
  }
  else if (!strncmp_P(msg, PSTR("DIST"),         4)) {
    char ex[250]; snprintf_P(ex, sizeof(ex), 
      PSTR("\"data\":{\"distance_cm\":%d,\"relay\":\"%s\",\"relay_mode\":\"%s\",\"motor\":\"%s\","
           "\"sw1_pin\":%d,\"sw2_pin\":%d,\"appSw1\":%d,\"appSw2\":%d,\"manual\":%d,\"program_mode\":%d,\"sensor_ativo\":%d}"),
      distGlobal,
      releAtivo ? "ON" : "OFF", relayManual ? "manual" : "auto", sentidoAtual,
      (digitalRead(SW_REV_PIN) != revDefaultState ? 1 : 0), (digitalRead(SW_STOP_PIN) != stopDefaultState ? 1 : 0),
      appSw1 ? 1 : 0, appSw2 ? 1 : 0, motorManual ? 1 : 0, programModeAtivo ? 1 : 0, sensorAtivo ? 1 : 0);
    sendOK("DIST", ex);
  }
  else if (!strncmp_P(msg, PSTR("PROGRAM_START"),13)) {
    // Ativa o MODO PROGRAMA e deixa a máquina pronta (Sensor + Motores)
    programModeAtivo = true;
    rotina10sRodando = false; // Reset da máquina de estado
    sensorAtivo = true;       // LIGA O SENSOR quando roda o programa
    motorParar(); // Garante partida limpa
    estadoMotor = M_STOPPED;
    digitalWrite(RELAY_PIN, RELAY_OFF);
    releAtivo = false;
    
    sendOK("PROGRAM_START", "\"data\":{\"status\":\"program_mode_active\"}");
  }
  else if (!strncmp_P(msg, PSTR("RUN"),          3)) {
    // Comando MANUAL de Motor Horário (desativa o modo programa)
    programModeAtivo = false;
    motorHorario(); 
    estadoMotor = M_RUNNING; 
    motorManual = true;
    sendOK("RUN", "\"data\":{\"motor\":\"HORARIO\"}");
  }
  else {
    Serial.print(F("[ERR] Desconhecido: ")); Serial.println(msg);
    delay(8); digitalWrite(RE_DE_PIN, HIGH); delay(1);
    RS485.print(F("{\"type\":\"error\",\"device\":\"ARD-2\",\"cmd\":\"")); RS485.print(msg); RS485.println(F("\"}"));
    RS485.flush(); delay(2); digitalWrite(RE_DE_PIN, LOW);
  }
}

// ─── Setup ───────────────────────────────────────────────────
void setup() {
  Serial.begin(115200);
  RS485.begin(9600);

  pinMode(RE_DE_PIN, OUTPUT);    digitalWrite(RE_DE_PIN, LOW);
  pinMode(TRIG_PIN,  OUTPUT);    digitalWrite(TRIG_PIN,  LOW);
  pinMode(ECHO_PIN,  INPUT);
  pinMode(IN1, OUTPUT);          digitalWrite(IN1, LOW);
  pinMode(IN2, OUTPUT);          digitalWrite(IN2, LOW);
  pinMode(IN3, OUTPUT);          digitalWrite(IN3, LOW);
  pinMode(IN4, OUTPUT);          digitalWrite(IN4, LOW);
  pinMode(RELAY_PIN,   OUTPUT);  digitalWrite(RELAY_PIN, RELAY_OFF);
  // Switches: pull-up interno — LOW = pressionado
  pinMode(SW_REV_PIN,  INPUT_PULLUP);
  pinMode(SW_STOP_PIN, INPUT_PULLUP);
  delay(50); // Aguarda pull-ups estabilizarem
  revDefaultState  = digitalRead(SW_REV_PIN);
  stopDefaultState = digitalRead(SW_STOP_PIN);

  Serial.println(F("=== ARD_02 v7 | addr=2 | Empacotadora OK ==="));
  Serial.print(F("SW1(D7)="));  Serial.print(digitalRead(SW_REV_PIN));
  Serial.print(F(" SW2(D13)=")); Serial.println(digitalRead(SW_STOP_PIN));
}

// ─── Loop ────────────────────────────────────────────────────
void loop() {
  // 1. Switches físicos e app têm MÁXIMA prioridade
  atualizarSwitches();

  // 2. Sensor Autônomo (Lê a distância continuamente)
  atualizarSensor();

  // 4. Modo programa principal (Automação Industrial)
  atualizarProgramacao();

  // 5. Leitura RS485
  while (RS485.available()) {
    char c = (char)RS485.read();
    if (c == '\n' || c == '\r') {
      if (rs485Len > 0) { rs485Buf[rs485Len] = '\0'; processCommand(rs485Buf); rs485Len = 0; }
    } else if (c >= 32 && rs485Len < BUF_SIZE - 1) rs485Buf[rs485Len++] = c;
  }

  // 5. Leitura USB (Serial Monitor / bridge)
  while (Serial.available()) {
    char c = (char)Serial.read();
    if (c == '\n' || c == '\r') {
      if (usbLen > 0) { usbBuf[usbLen] = '\0'; processCommand(usbBuf); usbLen = 0; }
    } else if (c >= 32 && usbLen < BUF_SIZE - 1) usbBuf[usbLen++] = c;
  }
}
