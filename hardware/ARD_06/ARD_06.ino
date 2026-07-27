// ARD_06 — Arduino Slave (Arduino 6 - Empacotadora)
// Toda string literal fica em PROGMEM via F() — economiza SRAM
// Sem objetos String em runtime — usa char[] fixos

#include <SoftwareSerial.h>
#include <Servo.h>

#define RO_PIN    5    // RX SoftwareSerial (RO do MAX485)
#define DI_PIN    3    // TX SoftwareSerial (DI do MAX485)
#define RE_DE_PIN 2    // Controle de direcao RS485 (HIGH=TX, LOW=RX)

#define SERVO_PIN 8    // Sinal do Servo Motor (alterado de 6 para 8)
#define TRIG_PIN  6    // Trig do HC-SR04
#define ECHO_PIN  7    // Echo do HC-SR04

#define BUF_SIZE  48   // Tamanho max de comando recebido
#define MY_ADDRESS 6   // Endereco deste slave na rede RS485 (Arduino 6)

SoftwareSerial RS485(RO_PIN, DI_PIN);
Servo meuServo;

// --- Estado da varredura ---
bool          programRunning = false;
unsigned long lastSweepTime  = 0;
unsigned long sweepStartTime = 0;
int8_t        servoDirecao   = 1;
int           servoAngulo    = 0;

static char rs485Buf[BUF_SIZE];
static uint8_t rs485Len = 0;

static char usbBuf[BUF_SIZE];
static uint8_t usbLen = 0;

// -------------------------------------------------------
// Envia resposta para o ESP32 via RS485
// -------------------------------------------------------
void sendResponseP(const __FlashStringHelper* msg) {
  Serial.println(msg);           // Responde pelo USB
  delay(5);                      // Aguarda o mestre liberar o barramento
  digitalWrite(RE_DE_PIN, HIGH); // Habilita TX
  RS485.println(msg);
  delay(2);                      // Aguarda o fim do stop bit
  digitalWrite(RE_DE_PIN, LOW);  // Volta para RX
}

void sendResponseC(const char* msg) {
  Serial.println(msg);           // Responde pelo USB
  delay(5);                      // Aguarda o mestre liberar o barramento
  digitalWrite(RE_DE_PIN, HIGH); // Habilita TX
  RS485.println(msg);
  delay(2);                      // Aguarda o fim do stop bit
  digitalWrite(RE_DE_PIN, LOW);  // Volta para RX
}

// -------------------------------------------------------
// Processamento de comandos
// -------------------------------------------------------
void processCommand(const char* rawMsg) {
  static char msg[BUF_SIZE];
  strncpy(msg, rawMsg, BUF_SIZE - 1);
  msg[BUF_SIZE - 1] = '\0';
  
  // Extrai a string do comando e o endereco
  char* space = strchr(msg, ' ');
  int targetAddress = -1;
  if (space != nullptr) {
    *space = '\0'; // Separa comando de endereco
    char* addrStr = space + 1;
    // Verifica se o argumento é de fato um número (endereço)
    bool isNumeric = true;
    for (int i = 0; addrStr[i] != '\0'; i++) {
      if (!isdigit(addrStr[i])) {
        isNumeric = false;
        break;
      }
    }
    if (isNumeric && strlen(addrStr) > 0) {
      targetAddress = atoi(addrStr);
    }
  }
  
  // Ignora se o endereco fornecido for numerico e for diferente do meu
  if (targetAddress != -1 && targetAddress != MY_ADDRESS) {
    return;
  }

  if (strncmp(msg, "POS:", 4) == 0) {
    int angulo = atoi(msg + 4);
    if (angulo >= 0 && angulo <= 180) {
      Serial.print(F("[POS] ")); Serial.println(angulo);
      meuServo.write(angulo);
      char resp[28];
      snprintf(resp, sizeof(resp), "SUCCESS POS angle=%d", angulo);
      sendResponseC(resp);
    }

  } else if (strncmp(msg, "PING", 4) == 0) {
    // BRINCADEIRA DO LED: Pisca o LED interno do Arduino 3 vezes ao receber o PING
    Serial.println(F("[PING] Recebido! Piscando LED..."));
    for (uint8_t i = 0; i < 3; i++) {
      digitalWrite(LED_BUILTIN, HIGH); delay(100);
      digitalWrite(LED_BUILTIN, LOW);  delay(100);
    }
    
    char resp[16];
    snprintf(resp, sizeof(resp), "PONG %d", MY_ADDRESS);
    sendResponseC(resp);

  } else if (strncmp(msg, "PONG", 4) == 0) {
    Serial.println(F("[DIAGNOSTIC] PONG recebido!"));
    for (uint8_t i = 0; i < 5; i++) {
      digitalWrite(LED_BUILTIN, HIGH); delay(50);
      digitalWrite(LED_BUILTIN, LOW);  delay(50);
    }

  } else if (strncmp(msg, "BLINK", 5) == 0) {
    Serial.println(F("[BLINK]"));
    sendResponseP(F("SUCCESS BLINK status=OK"));
    for (uint8_t i = 0; i < 3; i++) {
      digitalWrite(LED_BUILTIN, HIGH); delay(200);
      digitalWrite(LED_BUILTIN, LOW);  delay(200);
    }

  } else if (strncmp(msg, "SWEEP", 5) == 0 || strncmp(msg, "RUN", 3) == 0) {
    bool isSweep = (strncmp(msg, "SWEEP", 5) == 0);
    Serial.println(F("[SWEEP] Iniciando varredura 180+180"));
    programRunning  = true;
    servoAngulo     = 0;
    servoDirecao    = 1;
    sweepStartTime  = millis();
    lastSweepTime   = millis();
    sendResponseP(isSweep ? F("REPORT SWEEP OK status=running")
                           : F("REPORT RUN OK status=running"));

  } else if (strncmp(msg, "STOP", 4) == 0) {
    Serial.println(F("[STOP]"));
    programRunning = false;
    meuServo.write(0);
    sendResponseP(F("REPORT STOP OK status=stopped"));

  } else if (strncmp(msg, "ROT_01", 6) == 0) {
    sendResponseP(F("REPORT ROT_01 OK temp=24.5 voltage=4.95"));

  } else if (strncmp(msg, "ROT_02", 6) == 0) {
    sendResponseP(F("REPORT ROT_02 OK calibrated=1"));

  } else if (strncmp(msg, "ROT_03", 6) == 0) {
    sendResponseP(F("REPORT ROT_03 OK alert_count=0"));

  } else if (strncmp(msg, "ROT_04", 6) == 0) {
    sendResponseP(F("REPORT ROT_04 OK idle=1"));

  } else if (strncmp(msg, "ROT_05", 6) == 0) {
    char resp[40];
    snprintf(resp, sizeof(resp), "REPORT ROT_05 OK servo_pos=%d", meuServo.read());
    sendResponseC(resp);

  } else if (strncmp(msg, "ROT_06", 6) == 0) {
    char resp[44];
    snprintf(resp, sizeof(resp), "REPORT ROT_06 OK uptime=%lu", millis() / 1000UL);
    sendResponseC(resp);

  } else if (strncmp(msg, "DIST", 4) == 0) {
    digitalWrite(TRIG_PIN, LOW);
    delayMicroseconds(2);
    digitalWrite(TRIG_PIN, HIGH);
    delayMicroseconds(10);
    digitalWrite(TRIG_PIN, LOW);
    long duration = pulseIn(ECHO_PIN, HIGH, 30000); // Timeout de 30ms (~5 metros)
    int distance = duration * 0.034 / 2;
    char resp[50];
    snprintf(resp, sizeof(resp), "REPORT DIST OK distance_cm=%d raw=%ld", distance, duration);
    sendResponseC(resp);

  } else {
    sendResponseP(F("ERROR UNKNOWN"));
  }
}

// -------------------------------------------------------
void setup() {
  Serial.begin(115200);
  RS485.begin(9600);

  pinMode(RE_DE_PIN, OUTPUT);
  digitalWrite(RE_DE_PIN, LOW); // Modo RX por padrao

  meuServo.attach(SERVO_PIN);
  meuServo.write(0);

  pinMode(LED_BUILTIN, OUTPUT);
  digitalWrite(LED_BUILTIN, LOW);

  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  digitalWrite(TRIG_PIN, LOW);

  Serial.println(F("=== ARD_06 (Arduino 6 - Empacotadora) PRONTO ==="));
}

// -------------------------------------------------------
void loop() {
  // Leitura do RS485
  while (RS485.available()) {
    char c = (char)RS485.read();
    if (c == '\n' || c == '\r') {
      if (rs485Len > 0) {
        rs485Buf[rs485Len] = '\0';
        processCommand(rs485Buf);
        rs485Len = 0;
      }
    } else if (rs485Len < BUF_SIZE - 1) {
      rs485Buf[rs485Len++] = c;
    }
  }

  // Leitura do USB
  while (Serial.available()) {
    char c = (char)Serial.read();
    if (c == '\n' || c == '\r') {
      if (usbLen > 0) {
        usbBuf[usbLen] = '\0';
        Serial.print(F("[CMD USB] ")); Serial.println(usbBuf);
        processCommand(usbBuf);
        usbLen = 0;
      }
    } else if (usbLen < BUF_SIZE - 1) {
      usbBuf[usbLen++] = c;
    }
  }

  // Varredura do servo
  if (programRunning) {
    unsigned long now = millis();
    if (now - lastSweepTime >= 15) {
      lastSweepTime = now;
      servoAngulo  += servoDirecao;

      if (servoAngulo >= 180) {
        servoAngulo  = 180;
        servoDirecao = -1;
        Serial.println(F("[SWEEP] 180 atingido -> retornando para 0"));
      } else if (servoAngulo <= 0 && servoDirecao == -1) {
        servoAngulo    = 0;
        programRunning = false;
        char resp[48];
        snprintf(resp, sizeof(resp),
                 "REPORT SWEEP SUCCESS status=finished pos=0 duration_ms=%lu",
                 millis() - sweepStartTime);
        sendResponseC(resp);
        Serial.println(F("[SWEEP] Concluido e parado em 0"));
      }
      meuServo.write(servoAngulo);
    }
  }
}
