// =============================================================================
// ARD_01 — Fermentador TESC SCADA
// Pinos reais do usuário:
//   D2 = SSR (Rabo Quente)   D3 = Solenoide 1   D4 = Solenoide 2
//   D5 = Servo Tampa         D6 = Servo Alavanca
// Comunicação: SoftwareSerial A1(RX) / A0(TX) a 9600 baud
// =============================================================================
#include <SoftwareSerial.h>
#include <Servo.h>

// ── Pinos Comunicação ─────────────────────────────────────────────────────────
#define RX_PIN   A1   // RX do Uno  ← TX do ESP32 (GPIO 5)
#define TX_PIN   A0   // TX do Uno  → RX do ESP32 (GPIO 18)

// ── Pinos Atuadores ───────────────────────────────────────────────────────────
#define SSR_PIN     2    // D2 → Relé SSR (Rabo Quente)
#define WATER_PIN   3    // D3 → Solenoide de Água 1
#define WATER2_PIN  4    // D4 → Solenoide de Água 2
#define LED_PIN     13

#define MY_ADDR  1
#define BUF_SIZE 96

SoftwareSerial uart(RX_PIN, TX_PIN);
Servo tampaServo;
Servo alavancaServo;

// ── Buffer de recepção ────────────────────────────────────────────────────────
char buf[BUF_SIZE];
uint8_t bufLen = 0;

// ── Timers de atuadores ───────────────────────────────────────────────────────
unsigned long ssrEnd = 0, waterEnd = 0, water2End = 0;
bool ssrOn = false, waterOn = false, water2On = false;

// ── Posições dos servos ───────────────────────────────────────────────────────
int tampaCurrent   = 0;
int alavancaCurrent = 0;

// =============================================================================
// Helpers de comunicação
// =============================================================================
void sendReply(const char* cmd, const char* status) {
  // Envia resposta para o ESP32 via UART
  uart.print(F("{\"cmd\":\""));   uart.print(cmd);
  uart.print(F("\",\"addr\":"));  uart.print(MY_ADDR);
  uart.print(F(",\"status\":\"")); uart.print(status);
  uart.println(F("\"}"));
  uart.flush();

  // Eco na Serial USB (debug)
  Serial.print(F("REPLY cmd=")); Serial.print(cmd);
  Serial.print(F(" status=")); Serial.println(status);
}

// =============================================================================
// Movimento suave do servo usando Servo.h de forma dinâmica (attach/detach)
// Impede surtos de corrente no boot e clampa pinos de controle para evitar ruídos
// =============================================================================
void moveServo(Servo &servo, int pin, int &curr, int target) {
  target = constrain(target, 0, 180);
  if (curr == target) return;

  servo.attach(pin);
  delay(150); // Tempo necessário para estabilizar a controladora do servo

  while (curr != target) {
    curr += (curr < target) ? 1 : -1;
    servo.write(curr);
    delay(15); // Velocidade suave: 15ms por grau
  }
  
  delay(250); // Garante que terminou o movimento físico
  servo.detach(); // Desliga o sinal PWM
  
  // CLAMP: força o pino em nível lógico baixo para imunidade total a ruídos
  pinMode(pin, OUTPUT);
  digitalWrite(pin, LOW);
}

// =============================================================================
// Atuador digital com timer opcional
// =============================================================================
void setPin(int pin, bool on, unsigned long *endT, bool *state, unsigned long durMs) {
  digitalWrite(pin, on ? HIGH : LOW);
  *state = on;
  *endT  = (on && durMs > 0) ? millis() + durMs : 0;
}

// =============================================================================
// Extrair campo "cmd" de JSON ou Texto Puro
// =============================================================================
bool extractCmd(const char *line, char *out, int maxLen) {
  while (*line == ' ' || *line == '\t' || *line == '\r' || *line == '\n') line++;
  
  if (line[0] != '{') {
    int i = 0;
    while (line[i] && line[i] != ' ' && line[i] != '\t' && line[i] != '\r' && line[i] != '\n' && i < maxLen - 1) {
      out[i] = line[i]; i++;
    }
    out[i] = '\0';
    return i > 0;
  }
  const char *p = strstr(line, "\"cmd\"");
  if (!p) return false;
  p = strchr(p, ':');
  if (!p) return false;
  p++;
  while (*p == ' ' || *p == '"') p++;
  int i = 0;
  while (*p && *p != '"' && *p != ',' && *p != '}' && i < maxLen - 1) {
    out[i++] = *p++;
  }
  out[i] = '\0';
  return i > 0;
}

// =============================================================================
// Processador de comandos
// =============================================================================
void processLine(const char *line) {
  Serial.print(F("RX: ")); Serial.println(line);

  // Ignora mensagens para outros dispositivos
  if (strstr(line, "ARD_02") || strstr(line, "ARD_03") ||
      strstr(line, "ARD_04") || strstr(line, "ARD_05")) return;

  char cmd[24] = "";
  int addr = -1;
  int argVal = -1; // -1 significa "não fornecido"

  if (line[0] == '{') {
    // ── PARSER JSON (Do WebSocket direto se houver) ─────────────────────────
    if (!extractCmd(line, cmd, sizeof(cmd))) return;
    
    // Extrai argVal (pode ser "angle", "value", "time" ou "duration")
    const char *ap = strstr(line, "\"angle\"");
    if (!ap) ap = strstr(line, "\"value\"");
    if (!ap) ap = strstr(line, "\"time\"");
    if (!ap) ap = strstr(line, "\"duration\"");
    if (ap) {
      ap = strchr(ap, ':');
      if (ap) argVal = atoi(ap + 1);
    }
  } else {
    // ── PARSER TEXTO PURO (Enviado pelo ESP32 via RS-485/Serial) ─────────────
    char tempCmd[24] = "";
    int parsed = sscanf(line, "%23s %d %d", tempCmd, &addr, &argVal);
    if (parsed < 2) return;
    if (addr != MY_ADDR) return; // Não é para mim
    
    strncpy(cmd, tempCmd, sizeof(cmd) - 1);
    cmd[sizeof(cmd) - 1] = '\0';
    if (parsed < 3) {
      argVal = -1; // Sem argumento extra
    }
  }

  Serial.print(F("Parsed cmd=")); Serial.print(cmd);
  Serial.print(F(" arg=")); Serial.println(argVal);

  // ── PING ──────────────────────────────────────────────────────────────────
  if (!strcmp(cmd, "PING")) {
    sendReply("PING", "OK");

  // ── BLINK (LED) ───────────────────────────────────────────────────────────
  } else if (!strcmp(cmd, "BLINK")) {
    sendReply("BLINK", "OK");
    for (int i = 0; i < 3; i++) {
      digitalWrite(LED_PIN, HIGH); delay(100);
      digitalWrite(LED_PIN, LOW);  delay(100);
    }

  // ── SSR — Rabo Quente (D2) ────────────────────────────────────────────────
  } else if (!strcmp(cmd, "SSR_ON")) {
    sendReply("SSR_ON", "OK");
    unsigned long durMs = (argVal > 0) ? (unsigned long)argVal * 1000UL : 0;
    setPin(SSR_PIN, true, &ssrEnd, &ssrOn, durMs);

  } else if (!strcmp(cmd, "SSR_OFF")) {
    sendReply("SSR_OFF", "OK");
    setPin(SSR_PIN, false, &ssrEnd, &ssrOn, 0);

  // ── WATER 1 — Solenoide (D3) ──────────────────────────────────────────────
  } else if (!strcmp(cmd, "WATER_ON")) {
    sendReply("WATER_ON", "OK");
    unsigned long durMs = (argVal > 0) ? (unsigned long)argVal * 1000UL : 0;
    setPin(WATER_PIN, true, &waterEnd, &waterOn, durMs);

  } else if (!strcmp(cmd, "WATER_OFF")) {
    sendReply("WATER_OFF", "OK");
    setPin(WATER_PIN, false, &waterEnd, &waterOn, 0);

  // ── WATER 2 — Solenoide 2 (D4) ────────────────────────────────────────────
  } else if (!strcmp(cmd, "WATER2_ON")) {
    sendReply("WATER2_ON", "OK");
    unsigned long durMs = (argVal > 0) ? (unsigned long)argVal * 1000UL : 0;
    setPin(WATER2_PIN, true, &water2End, &water2On, durMs);

  } else if (!strcmp(cmd, "WATER2_OFF")) {
    sendReply("WATER2_OFF", "OK");
    setPin(WATER2_PIN, false, &water2End, &water2On, 0);

  // ── TAMPA — Servo (D5) ────────────────────────────────────────────────────
  } else if (!strcmp(cmd, "LID_ON") || !strcmp(cmd, "SOLIDS_ON")) {
    sendReply("LID_ON", "OK");
    moveServo(tampaServo, 5, tampaCurrent, 90);

  } else if (!strcmp(cmd, "LID_OFF") || !strcmp(cmd, "SOLIDS_OFF")) {
    sendReply("LID_OFF", "OK");
    moveServo(tampaServo, 5, tampaCurrent, 0);

  } else if (!strcmp(cmd, "LID_ANGLE")) {
    int angle = (argVal >= 0) ? argVal : 90;
    sendReply("LID_ANGLE", "OK");
    moveServo(tampaServo, 5, tampaCurrent, angle);

  // ── ALAVANCA — Servo (D6) ─────────────────────────────────────────────────
  } else if (!strcmp(cmd, "ALAVANCA_ON")) {
    sendReply("ALAVANCA_ON", "OK");
    moveServo(alavancaServo, 6, alavancaCurrent, 180);

  } else if (!strcmp(cmd, "ALAVANCA_OFF")) {
    sendReply("ALAVANCA_OFF", "OK");
    moveServo(alavancaServo, 6, alavancaCurrent, 0);

  } else if (!strcmp(cmd, "ALAVANCA_ANGLE")) {
    int angle = (argVal >= 0) ? argVal : 90;
    sendReply("ALAVANCA_ANGLE", "OK");
    moveServo(alavancaServo, 6, alavancaCurrent, angle);

  } else if (!strcmp(cmd, "ALAVANCA_TEST")) {
    sendReply("ALAVANCA_TEST", "OK");
    moveServo(alavancaServo, 6, alavancaCurrent, 0);   delay(500);
    moveServo(alavancaServo, 6, alavancaCurrent, 180);  delay(500);
    moveServo(alavancaServo, 6, alavancaCurrent, 90);

  } else {
    sendReply(cmd, "UNKNOWN");
  }
}

// =============================================================================
void setup() {
  Serial.begin(115200);
  Serial.println(F("ARD_01 boot..."));

  // Pinos digitais simples
  pinMode(LED_PIN,    OUTPUT); digitalWrite(LED_PIN,    LOW);
  pinMode(SSR_PIN,    OUTPUT); digitalWrite(SSR_PIN,    LOW);
  pinMode(WATER_PIN,  OUTPUT); digitalWrite(WATER_PIN,  LOW);
  pinMode(WATER2_PIN, OUTPUT); digitalWrite(WATER2_PIN, LOW);

  // Clampa pinos lógicos dos servos em LOW e OUTPUT para evitar ruídos e oscilações
  tampaCurrent = 0;
  alavancaCurrent = 0;
  pinMode(5, OUTPUT); digitalWrite(5, LOW);
  pinMode(6, OUTPUT); digitalWrite(6, LOW);

  // Comunicação UART com ESP32
  uart.begin(9600);
  pinMode(RX_PIN, INPUT_PULLUP); // Garante pull-up ativo APÓS o begin da biblioteca
  uart.listen();

  // 3 piscadas = pronto
  for (int i = 0; i < 3; i++) {
    digitalWrite(LED_PIN, HIGH); delay(150);
    digitalWrite(LED_PIN, LOW);  delay(150);
  }
  Serial.println(F("ARD_01 PRONTO addr=1"));
}

// =============================================================================
void loop() {
  unsigned long now = millis();

  // Leitura UART não-bloqueante
  while (uart.available()) {
    char c = uart.read();
    if (c == '\n' || c == '\r') {
      if (bufLen > 0) {
        buf[bufLen] = '\0';
        processLine(buf);
        bufLen = 0;
      }
    } else if (bufLen < BUF_SIZE - 1) {
      buf[bufLen++] = c;
    }
  }

  // Timeouts automáticos de atuadores
  if (ssrOn   && ssrEnd   && now >= ssrEnd)   { setPin(SSR_PIN,    false, &ssrEnd,   &ssrOn,   0); }
  if (waterOn && waterEnd && now >= waterEnd)  { setPin(WATER_PIN,  false, &waterEnd, &waterOn, 0); }
  if (water2On && water2End && now >= water2End) { setPin(WATER2_PIN, false, &water2End, &water2On, 0); }
}
