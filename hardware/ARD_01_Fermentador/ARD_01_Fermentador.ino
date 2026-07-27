// ARD_01 - Fermentador | Endereço RS485: 1
// ============================================================
// Pinos:
// RS485: RO=4, DI=3, RE/DE=2
// Rabo Quente (SSR): D6
// Água (Mosfet/Solenoide): D7
// Tampa (Servo): D5

#include <SoftwareSerial.h>
#include <Servo.h>

#define RO_PIN      4
#define DI_PIN      3
#define RE_DE_PIN   2

#define SSR_PIN     6
#define WATER_PIN   7
#define SERVO_PIN   5
#define LED_PIN     13
#define WATER2_PIN  8
#define SOLIDS_PIN  9
#define OIL_PIN     10

#define MY_ADDRESS  1
#define BUF_SIZE    100

SoftwareSerial RS485(RO_PIN, DI_PIN);
Servo tampaServo;

static char rs485Buf[BUF_SIZE];
static uint8_t rs485Len = 0;

// Estado e Timers
bool ssrState = false;
bool waterState = false;
bool water2State = false;
bool solidsState = false;
bool oilState = false;
unsigned long ssrEndTime = 0;
unsigned long waterEndTime = 0;
unsigned long water2EndTime = 0;
unsigned long solidsEndTime = 0;
unsigned long oilEndTime = 0;
int currentAngle = 0;

void setup() {
  Serial.begin(115200);
  RS485.begin(9600);

  pinMode(RE_DE_PIN, OUTPUT);
  digitalWrite(RE_DE_PIN, LOW); // RX Mode

  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, LOW);

  pinMode(SSR_PIN, OUTPUT);
  digitalWrite(SSR_PIN, LOW);

  pinMode(WATER_PIN, OUTPUT);
  digitalWrite(WATER_PIN, LOW);

  pinMode(WATER2_PIN, OUTPUT);
  digitalWrite(WATER2_PIN, LOW);

  pinMode(SOLIDS_PIN, OUTPUT);
  digitalWrite(SOLIDS_PIN, LOW);

  pinMode(OIL_PIN, OUTPUT);
  digitalWrite(OIL_PIN, LOW);

  //tampaServo.attach(SERVO_PIN);
  //tampaServo.write(0); // Posição inicial (fechada)
  currentAngle = 0;

  Serial.println("ARD_01 Fermentador Iniciado.");
}

void rs485Send(const char* msg) {
  delay(20); // Dá tempo para o Master (ESP32) desligar o pino DE e entrar em modo de escuta
  digitalWrite(RE_DE_PIN, HIGH);
  delayMicroseconds(500);
  RS485.println(msg);
  RS485.flush();
  delay(15);
  digitalWrite(RE_DE_PIN, LOW);
}

void processCommand(const char* cmdLine) {
  // cmdLine: "CMD ADDR [ARG1]"
  char cmd[16] = "";
  int addr = -1;
  int arg1 = -1;

  int parsed = sscanf(cmdLine, "%15s %d %d", cmd, &addr, &arg1);

  if (addr != MY_ADDRESS) return; // Nao é pra mim

  char response[64];

  if (strcmp(cmd, "PING") == 0) {
    snprintf(response, sizeof(response), "PING_OK address=%d", MY_ADDRESS);
    Serial.print("Enviando Resposta: ");
    Serial.println(response);
    rs485Send(response);
  }
  else if (strcmp(cmd, "BLINK") == 0) {
    Serial.println("Executando BLINK...");
    for(int i = 0; i < 3; i++) {
      digitalWrite(LED_PIN, HIGH);
      delay(150);
      digitalWrite(LED_PIN, LOW);
      delay(150);
    }
    snprintf(response, sizeof(response), "status=OK message=Blink_executado");
    rs485Send(response);
  }
  else if (strcmp(cmd, "SSR_ON") == 0) {
    digitalWrite(SSR_PIN, HIGH);
    ssrState = true;
    if (parsed == 3 && arg1 > 0) {
      ssrEndTime = millis() + (arg1 * 1000UL); // arg1 is in seconds
      snprintf(response, sizeof(response), "SSR_ON time=%d address=%d", arg1, MY_ADDRESS);
    } else {
      ssrEndTime = 0; // Infinite
      snprintf(response, sizeof(response), "SSR_ON address=%d", MY_ADDRESS);
    }
    rs485Send(response);
  }
  else if (strcmp(cmd, "SSR_OFF") == 0) {
    digitalWrite(SSR_PIN, LOW);
    ssrState = false;
    ssrEndTime = 0;
    snprintf(response, sizeof(response), "SSR_OFF address=%d", MY_ADDRESS);
    rs485Send(response);
  }
  else if (strcmp(cmd, "WATER_ON") == 0) {
    digitalWrite(WATER_PIN, HIGH);
    waterState = true;
    if (parsed == 3 && arg1 > 0) {
      waterEndTime = millis() + (arg1 * 1000UL); // arg1 is in seconds
      snprintf(response, sizeof(response), "WATER_ON time=%d address=%d", arg1, MY_ADDRESS);
    } else {
      waterEndTime = 0; // Infinite
      snprintf(response, sizeof(response), "WATER_ON address=%d", MY_ADDRESS);
    }
    rs485Send(response);
  }
  else if (strcmp(cmd, "WATER_OFF") == 0) {
    digitalWrite(WATER_PIN, LOW);
    waterState = false;
    waterEndTime = 0;
    snprintf(response, sizeof(response), "WATER_OFF address=%d", MY_ADDRESS);
    rs485Send(response);
  }
  else if (strcmp(cmd, "LID_ANGLE") == 0) {
    if (parsed == 3) {
      currentAngle = constrain(arg1, 0, 180);
      tampaServo.write(currentAngle);
      snprintf(response, sizeof(response), "LID_OK angle=%d address=%d", currentAngle, MY_ADDRESS);
    } else {
      snprintf(response, sizeof(response), "ERROR_NO_ANGLE address=%d", MY_ADDRESS);
    }
    rs485Send(response);
  }
  else if (strcmp(cmd, "WATER2_ON") == 0) {
    digitalWrite(WATER2_PIN, HIGH);
    water2State = true;
    if (parsed == 3 && arg1 > 0) {
      water2EndTime = millis() + (arg1 * 1000UL);
      snprintf(response, sizeof(response), "WATER2_ON time=%d address=%d", arg1, MY_ADDRESS);
    } else {
      water2EndTime = 0;
      snprintf(response, sizeof(response), "WATER2_ON address=%d", MY_ADDRESS);
    }
    rs485Send(response);
  }
  else if (strcmp(cmd, "WATER2_OFF") == 0) {
    digitalWrite(WATER2_PIN, LOW);
    water2State = false;
    water2EndTime = 0;
    snprintf(response, sizeof(response), "WATER2_OFF address=%d", MY_ADDRESS);
    rs485Send(response);
  }
  else if (strcmp(cmd, "SOLIDS_ON") == 0) {
    digitalWrite(SOLIDS_PIN, HIGH);
    solidsState = true;
    if (parsed == 3 && arg1 > 0) {
      solidsEndTime = millis() + (arg1 * 1000UL);
      snprintf(response, sizeof(response), "SOLIDS_ON time=%d address=%d", arg1, MY_ADDRESS);
    } else {
      solidsEndTime = 0;
      snprintf(response, sizeof(response), "SOLIDS_ON address=%d", MY_ADDRESS);
    }
    rs485Send(response);
  }
  else if (strcmp(cmd, "SOLIDS_OFF") == 0) {
    digitalWrite(SOLIDS_PIN, LOW);
    solidsState = false;
    solidsEndTime = 0;
    snprintf(response, sizeof(response), "SOLIDS_OFF address=%d", MY_ADDRESS);
    rs485Send(response);
  }
  else if (strcmp(cmd, "OIL_ON") == 0) {
    digitalWrite(OIL_PIN, HIGH);
    oilState = true;
    if (parsed == 3 && arg1 > 0) {
      oilEndTime = millis() + (arg1 * 1000UL);
      snprintf(response, sizeof(response), "OIL_ON time=%d address=%d", arg1, MY_ADDRESS);
    } else {
      oilEndTime = 0;
      snprintf(response, sizeof(response), "OIL_ON address=%d", MY_ADDRESS);
    }
    rs485Send(response);
  }
  else if (strcmp(cmd, "OIL_OFF") == 0) {
    digitalWrite(OIL_PIN, LOW);
    oilState = false;
    oilEndTime = 0;
    snprintf(response, sizeof(response), "OIL_OFF address=%d", MY_ADDRESS);
    rs485Send(response);
  }
}

void loop() {
  // Leitura RS485
  while (RS485.available()) {
    char c = RS485.read();
    if (c == '\n') {
      rs485Buf[rs485Len] = '\0';
      if (rs485Len > 0 && rs485Buf[rs485Len - 1] == '\r') {
        rs485Buf[rs485Len - 1] = '\0';
      }
      Serial.print("Recebido via RS485: '");
      Serial.print(rs485Buf);
      Serial.println("'");
      processCommand(rs485Buf);
      rs485Len = 0;
    } else if (rs485Len < BUF_SIZE - 1) {
      rs485Buf[rs485Len++] = c;
    }
  }

  // Lógica de Timers (Desligamento automático)
  if (ssrState && ssrEndTime > 0 && millis() >= ssrEndTime) {
    digitalWrite(SSR_PIN, LOW);
    ssrState = false;
    ssrEndTime = 0;
    Serial.println("SSR_TIMEOUT: Desligando Rabo Quente");
  }

  if (waterState && waterEndTime > 0 && millis() >= waterEndTime) {
    digitalWrite(WATER_PIN, LOW);
    waterState = false;
    waterEndTime = 0;
    Serial.println("WATER_TIMEOUT: Desligando Agua");
  }

  if (water2State && water2EndTime > 0 && millis() >= water2EndTime) {
    digitalWrite(WATER2_PIN, LOW);
    water2State = false;
    water2EndTime = 0;
    Serial.println("WATER2_TIMEOUT: Desligando Solenoide 2");
  }

  if (solidsState && solidsEndTime > 0 && millis() >= solidsEndTime) {
    digitalWrite(SOLIDS_PIN, LOW);
    solidsState = false;
    solidsEndTime = 0;
    Serial.println("SOLIDS_TIMEOUT: Desligando Solidos");
  }

  if (oilState && oilEndTime > 0 && millis() >= oilEndTime) {
    digitalWrite(OIL_PIN, LOW);
    oilState = false;
    oilEndTime = 0;
    Serial.println("OIL_TIMEOUT: Desligando Oleo");
  }

}
