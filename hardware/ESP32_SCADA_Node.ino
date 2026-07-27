// ESP32_Master — Gateway RS485 ↔ WebSocket
// Recebe JSON do browser, encaminha para o Arduino correto via RS485
// Versão: 2.0 (refatorado — sem código de máquina, sem concatenação de String)
// ============================================================

#include <WiFi.h>
#include <WebSocketsServer.h>
#include <ArduinoJson.h>
#include "soc/soc.h"
#include "soc/rtc_cntl_reg.h"

// ─── Configurações ────────────────────────────────────────────
const char* SSID     = "CLSMA";
const char* PASSWORD = "girassol";
const char* DEVICE_ID   = "ESP_MASTER";

// ─── Hardware ─────────────────────────────────────────────────
#define PIN_LED    2 // LED onboard
#define ESP_CAM_RED 33 // LED vermelho onboard (ESP32-CAM)
#define ESP_CAM_FLASH 4 // Flash LED (ESP32-CAM)

// Variáveis para non-blocking Blink
int localBlinkCount = 0;
unsigned long localBlinkTimer = 0;

// Se for ESP2 (IP 192.168.2.101), use os pinos conforme a fiação física atual:
// RE_DE=5, DI(TX)=18, RO(RX)=19
#if defined(IS_ESP2) || 1 // Mude para 0 se for gravar o ESP1
  #define RE_DE_PIN 5
  #define RS485_RX  19
  #define RS485_TX  18
#else
  #define RE_DE_PIN 4
  #define RS485_RX  16
  #define RS485_TX  17
#endif

HardwareSerial RS485(2);
WebSocketsServer ws(81);

// ─── RS485 helpers ────────────────────────────────────────────
void rs485Send(const char* msg) {
  digitalWrite(RE_DE_PIN, HIGH); delayMicroseconds(500);
  RS485.print(msg); RS485.print('\n'); RS485.flush();
  delayMicroseconds(500); digitalWrite(RE_DE_PIN, LOW);
}

// Aguarda uma linha do RS485 dentro de timeoutMs.
// Retorna true e preenche buf se chegou, false se timeout.
bool rs485Wait(char* buf, size_t bufLen, unsigned long timeoutMs) {
  size_t idx = 0;
  unsigned long t0 = millis();
  while (millis() - t0 < timeoutMs) {
    while (RS485.available()) {
      char c = RS485.read();
      if (c == '\n') {
        if (idx > 0) { buf[idx] = '\0'; return true; }
      } else if (c != '\r' && idx < bufLen - 1) {
        buf[idx++] = c;
      }
    }
    delay(1);
  }
  return false;
}

// ─── Extrai número do final de uma string (ex: "ARD_05" → 5) ─
int addrFromTarget(const char* target) {
  int len = strlen(target);
  if (len == 0) return -1;
  int i = len - 1;
  while (i >= 0 && isdigit(target[i])) i--;
  return (i < len - 1) ? atoi(&target[i + 1]) : -1;
}

// ─── Resposta JSON helper ──────────────────────────────────────
// Monta e envia um report JSON via WebSocket para o cliente `num`
void sendReport(uint8_t num, const char* req_id, const char* routine_id,
                const char* device_id, const char* status,
                unsigned long exec_ms, const char* dataJson = nullptr) {
  StaticJsonDocument<384> doc;
  doc["type"]       = "report";
  doc["req_id"]     = req_id;
  doc["routine_id"] = routine_id;
  doc["device_id"]  = device_id;
  doc["status"]     = status;
  doc["exec_ms"]    = exec_ms;
  if (dataJson && dataJson[0]) {
    // Injeta o dataJson como campo raw (já vem pronto do Arduino)
    doc["_raw_data"] = dataJson;
  }
  char out[384];
  serializeJson(doc, out, sizeof(out));
  ws.sendTXT(num, out);
}

// ─── Handlers de comando ──────────────────────────────────────
void handleLocalPing(uint8_t num, const char* req_id) {
  StaticJsonDocument<128> doc;
  doc["type"]       = "report";
  doc["req_id"]     = req_id;
  doc["routine_id"] = "PING";
  doc["device_id"]  = DEVICE_ID;
  doc["status"]     = "OK";
  doc["exec_ms"]    = 5;
  char out[128]; serializeJson(doc, out, sizeof(out));
  ws.sendTXT(num, out);
}

void handleLocalInfo(uint8_t num, const char* req_id, const char* routine_id) {
  StaticJsonDocument<192> doc;
  doc["type"]       = "report";
  doc["req_id"]     = req_id;
  doc["routine_id"] = routine_id;
  doc["device_id"]  = DEVICE_ID;
  doc["status"]     = "OK";
  doc["exec_ms"]    = 10;
  JsonObject data   = doc.createNestedObject("data");
  data["uptime_s"]  = millis() / 1000;
  data["free_heap"] = ESP.getFreeHeap();
  data["wifi_rssi"] = WiFi.RSSI();
  char out[192]; serializeJson(doc, out, sizeof(out));
  ws.sendTXT(num, out);
}

// Encaminha qualquer comando textual para o Arduino via RS485 e devolve resposta
void forwardToRS485(uint8_t num, const char* req_id, const char* cmd,
                    const char* target, int addr, unsigned long timeoutMs) {
  // Flush de segurança antes de enviar
  while (RS485.available()) RS485.read();

  char cmdLine[64];
  snprintf(cmdLine, sizeof(cmdLine), "%s %d", cmd, addr);
  rs485Send(cmdLine);

  char buf[256]; bool got = rs485Wait(buf, sizeof(buf), timeoutMs);
  unsigned long elapsed = timeoutMs; // aproximação conservadora

  if (!got) {
    StaticJsonDocument<160> err;
    err["type"]       = "report";
    err["req_id"]     = req_id;
    err["routine_id"] = cmd;
    err["device_id"]  = target;
    err["status"]     = "ERROR";
    err["message"]    = "Sem resposta RS485";
    char out[160]; serializeJson(err, out, sizeof(out)); ws.sendTXT(num, out);
    return;
  }

  // Se a resposta já veio como JSON válido, encaminha diretamente
  if (buf[0] == '{') {
    // Injeta req_id se não estiver presente, para o frontend correlacionar
    StaticJsonDocument<320> resp;
    if (deserializeJson(resp, buf) == DeserializationError::Ok) {
      if (!resp.containsKey("req_id")) resp["req_id"] = req_id;
      char out[320]; serializeJson(resp, out, sizeof(out)); ws.sendTXT(num, out);
    } else {
      ws.sendTXT(num, buf); // Encaminha cru se não conseguir parsear
    }
  } else {
    // Resposta legado tipo "PONG 5" ou "SUCCESS key=val"
    const char* status = (strstr(buf, "ERROR") ? "ERROR" : "OK");
    sendReport(num, req_id, cmd, target, status, elapsed);
  }
}

// ─── WebSocket Event ──────────────────────────────────────────
void onWsEvent(uint8_t num, WStype_t type, uint8_t* payload, size_t length) {
  if (type != WStype_TEXT) return;

  StaticJsonDocument<256> doc;
  if (deserializeJson(doc, payload) != DeserializationError::Ok) {
    // Não é JSON: pode ser um comando raw — encaminha diretamente ao RS485
    char raw[128]; size_t l = min(length, (size_t)127);
    memcpy(raw, payload, l); raw[l] = '\0';
    rs485Send(raw);
    return;
  }

  const char* msgType    = doc["type"]       | "";
  const char* cmd        = doc["cmd"]        | doc["routine_id"] | doc["action"] | "";
  const char* target     = doc["target"]     | doc["device"] | "";
  const char* req_id     = doc["req_id"]     | "";

  bool isCmd = (strcasecmp(msgType, "cmd") == 0 || strcasecmp(msgType, "routine") == 0);
  if (!isCmd) return;

  // Destino é o próprio ESP32?
  bool isLocal = (strlen(target) == 0
               || strcasecmp(target, "ESP_MASTER") == 0
               || strcasecmp(target, "ESP1") == 0
               || strcasecmp(target, "ESP2") == 0
               || strcasecmp(target, DEVICE_ID) == 0);

  if (isLocal) {
    if      (strcasecmp(cmd, "PING")   == 0) { handleLocalPing(num, req_id); }
    else if (strcasecmp(cmd, "BLINK")  == 0) {
      // Inicia o blink via state machine no loop() em vez de bloquear
      localBlinkCount = 6; // 3 piscadas completas (on/off)
      localBlinkTimer = millis();
      handleLocalPing(num, req_id); // Responde na hora para não dar timeout
    }
    else { handleLocalInfo(num, req_id, cmd[0] ? cmd : "INFO"); }
    return;
  }

  // Destino é um Arduino Slave
  int addr = addrFromTarget(target);
  if (addr < 0) {
    ws.sendTXT(num, "{\"type\":\"error\",\"message\":\"Target invalido\"}");
    return;
  }

  // Tempo de espera: comandos longos como SWEEP ou TEST_ALL levam mais tempo
  bool isLong = (strcasecmp(cmd, "SWEEP") == 0 || strcasecmp(cmd, "TEST_ALL") == 0
              || strcasecmp(cmd, "RUN") == 0);
  unsigned long timeout = isLong ? 8000 : 600;

  char cmdUpper[32];
  strncpy(cmdUpper, cmd, sizeof(cmdUpper) - 1); cmdUpper[sizeof(cmdUpper)-1] = '\0';
  for (char* p = cmdUpper; *p; p++) *p = toupper(*p);

  forwardToRS485(num, req_id, cmdUpper, target, addr, timeout);
}

// ─── Telemetria periódica (mantida por compatibilidade) ───────
unsigned long lastTelemetry = 0;

void enviarTelemetria() {
  StaticJsonDocument<128> doc;
  doc["type"]   = "telemetry";
  doc["device"] = DEVICE_ID;
  JsonObject s  = doc.createNestedObject("sensors");
  s["uptime_s"] = millis() / 1000;
  s["rssi"]     = WiFi.RSSI();
  char out[128]; serializeJson(doc, out, sizeof(out));
  ws.broadcastTXT(out);
}

// ─── Setup ───────────────────────────────────────────────────
void setup() {
  WRITE_PERI_REG(RTC_CNTL_BROWN_OUT_REG, 0); // disable brownout detector
  Serial.begin(115200);
  pinMode(RE_DE_PIN, OUTPUT); digitalWrite(RE_DE_PIN, LOW);
  
  // Inicializa LEDs
  pinMode(PIN_LED, OUTPUT);
  digitalWrite(PIN_LED, LOW); // G2 (Azul no genérico, active high ou low dependendo da placa)
  
  pinMode(ESP_CAM_RED, OUTPUT);
  digitalWrite(ESP_CAM_RED, HIGH); // G33 (Vermelho no ESP32-CAM, active low)
  
  pinMode(ESP_CAM_FLASH, OUTPUT);
  digitalWrite(ESP_CAM_FLASH, LOW); // G4 (Flash branco no ESP-CAM, active high)

  RS485.begin(9600, SERIAL_8N1, RS485_RX, RS485_TX);

  Serial.println(F("=== ESP32 MASTER v2 — Gateway RS485/WS ==="));
  Serial.println(F("Conectando WiFi..."));

  WiFi.begin(SSID, PASSWORD);
  while (WiFi.status() != WL_CONNECTED) { delay(500); Serial.print('.'); }

  Serial.println();
  Serial.print(F("IP: ")); Serial.print(WiFi.localIP());
  Serial.println(F(" | WS porta 81"));

  ws.begin();
  ws.onEvent(onWsEvent);
  Serial.println(F("WebSocket pronto."));
}

// ─── Loop ────────────────────────────────────────────────────
void loop() {
  ws.loop();

  // Non-blocking local blink (pisca TODOS os LEDs possíveis do ESP32 para garantir visibilidade)
  if (localBlinkCount > 0) {
    if (millis() - localBlinkTimer > 150) {
      localBlinkTimer = millis();
      bool state = (localBlinkCount % 2 == 0); // state toggle
      
      // G2: Azul genérico (toggle active-high / active-low dependendo da board)
      digitalWrite(PIN_LED, state ? HIGH : LOW);
      // G33: Vermelho ESP32-CAM (active-low)
      digitalWrite(ESP_CAM_RED, state ? LOW : HIGH);
      // G4: Flash ESP32-CAM (active-high) - CUIDADO: brilha muito! Usamos PWM de brilho baixo ou apenas um pico
      // Como o usuário só tem o pino 2 plugado (provavelmente um LED externo genérico ou onboard), os 3 pinos farão o trabalho para qualquer que seja a versão da placa.
      digitalWrite(ESP_CAM_FLASH, state ? HIGH : LOW);
      
      localBlinkCount--;
      
      // Ao terminar, garante que todos ficam apagados
      if (localBlinkCount == 0) {
        digitalWrite(PIN_LED, LOW);
        digitalWrite(ESP_CAM_RED, HIGH);
        digitalWrite(ESP_CAM_FLASH, LOW);
      }
    }
  }
  if (millis() - lastTelemetry > 5000) {
    lastTelemetry = millis();
    enviarTelemetria();
  }
}
