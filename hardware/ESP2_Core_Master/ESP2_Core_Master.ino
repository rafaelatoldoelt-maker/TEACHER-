/*
 * ============================================================
 *  ESP2_Core_Master.ino — Gateway TTL Serial ↔ WebSocket
 * ============================================================
 *  Conexão DIRETA com Arduino (sem MAX485):
 *    G18 (TX2) → Arduino A1 (RX)
 *    G19 (RX2) ← Arduino A2 (TX)
 *    GND       ↔ GND
 *
 *  Sem pino RE/DE. Full-duplex. Simples e confiável.
 * ============================================================
 */

#include <Arduino.h>
#include <WiFi.h>
#include <WiFiUdp.h>
#include <WebSocketsServer.h>
#include "soc/soc.h"
#include "soc/rtc_cntl_reg.h"

// ─── Pinagem ──────────────────────────────────────────────────
#define ARDUINO_RX_PIN  19    // ESP32 RX ← Arduino A2
#define ARDUINO_TX_PIN  18    // ESP32 TX → Arduino A1
#define ARDUINO_BAUD    9600
#define STATUS_LED_PIN  2
#define ARD_TIMEOUT_MS  3000

// ─── WiFi ─────────────────────────────────────────────────────
const char* SSID     = "Julimara";
const char* PASSWORD = "julimara13";

WiFiUDP udp;
const unsigned int localUdpPort = 8888;
char incomingPacket[255];

WebSocketsServer webSocket = WebSocketsServer(81);

// ─── Envia comando ao Arduino e aguarda resposta ───────────────
void tratarComando(const char* cmd, bool viaUDP = false, IPAddress remoteIP = INADDR_NONE, uint16_t remotePort = 0, bool viaWS = false, uint8_t wsNum = 0, String reqId = "", String routineId = "", String deviceId = "") {
  // Limpa buffer de entrada para não ler lixo
  while (Serial2.available()) Serial2.read();
  
  // Debug output
  Serial.print("[ESP2] Enviando para Serial2: '");
  Serial.print(cmd);
  Serial.println("'");
  
  // Envia comando para Arduino via Serial2 (TTL)
  Serial2.println(cmd);

  char resp[512] = "";
  uint16_t idx = 0;
  uint32_t t = millis();
  bool gotResp = false;
  bool started = false;

  while (millis() - t < ARD_TIMEOUT_MS) {
    yield();
    while (Serial2.available() && idx < sizeof(resp) - 1) {
      char c = Serial2.read();

      if (!started) {
        if (c == '{') started = true;
        else continue;
      }

      if (c == '\n') {
        resp[idx] = '\0';
        if (idx > 1) { gotResp = true; break; }
      } else if (c != '\r') {
        if ((unsigned char)c >= 32 && (unsigned char)c <= 126) {
          resp[idx++] = c;
        }
      }
    }
    if (gotResp) break;
  }

  if (!gotResp) {
    snprintf(resp, sizeof(resp), "Sem resposta do Arduino (Timeout)");
  }

  String status = (!gotResp || strstr(resp, "ERROR") != NULL) ? "ERROR" : "OK";

  // Constrói resposta JSON
  String jsonResp;
  if (reqId.length() > 0) {
    jsonResp  = "{\"type\":\"report\"";
    jsonResp += ",\"routine_id\":\"" + routineId + "\"";
    jsonResp += ",\"req_id\":\""     + reqId     + "\"";
    jsonResp += ",\"device_id\":\""  + deviceId  + "\"";
    jsonResp += ",\"status\":\""     + status    + "\"";
    jsonResp += ",\"exec_ms\":"      + String(millis() - t);

    String respStr = String(resp);
    respStr.trim();

    // Se o Arduino já enviou o objeto "data":{...} em formato JSON
    int dataIdx = respStr.indexOf("\"data\":{");
    if (dataIdx >= 0) {
      // Balanceamento de chaves para encontrar o fim correto do objeto "data"
      int braceStart = respStr.indexOf('{', dataIdx + 7); // posição do '{' do data
      int depth = 0;
      int endIdx = -1;
      for (int i = braceStart; i < (int)respStr.length(); i++) {
        if (respStr[i] == '{') depth++;
        else if (respStr[i] == '}') {
          depth--;
          if (depth == 0) { endIdx = i; break; }
        }
      }
      if (endIdx > braceStart) {
        String dataContent = respStr.substring(braceStart, endIdx + 1);
        jsonResp += ",\"data\":" + dataContent;
      }
    } else {

      // Fallback: extrai pares chave=valor caso o Arduino envie texto bruto
      String dataJson = "";
      int pos = 0;
      bool first = true;
      while (pos < (int)respStr.length()) {
        int eqIdx = respStr.indexOf('=', pos);
        if (eqIdx < 0) break;
        int keyStart = respStr.lastIndexOf(' ', eqIdx);
        if (keyStart < 0) keyStart = 0; else keyStart++;
        int valEnd = respStr.indexOf(' ', eqIdx);
        if (valEnd < 0) valEnd = respStr.length();
        String key = respStr.substring(keyStart, eqIdx); key.trim();
        String val = respStr.substring(eqIdx + 1, valEnd); val.trim();
        if (key.length() > 0 && val.length() > 0) {
          if (!first) dataJson += ",";
          bool isNum = true;
          for (int k = 0; k < (int)val.length(); k++) {
            if (!isDigit(val[k]) && val[k] != '.' && val[k] != '-') { isNum = false; break; }
          }
          dataJson += "\"" + key + "\":" + (isNum ? val : "\"" + val + "\"");
          first = false;
        }
        pos = valEnd + 1;
      }
      if (dataJson.length() > 0) jsonResp += ",\"data\":{" + dataJson + "}";
    }

    if (status == "ERROR" && !gotResp) {
      jsonResp += ",\"message\":\"" + String(resp) + "\"";
    }
    jsonResp += "}";
  } else {
    // Sem req_id — formato simples de erro
    if (status == "ERROR") {
      jsonResp = "{\"type\":\"report\",\"device_id\":\"ESP2\",\"status\":\"ERROR\",\"message\":\"" + String(resp) + "\"}";
    } else {
      jsonResp = String(resp);
    }
  }

  // Envia a resposta para o canal correto
  if (viaWS)       webSocket.sendTXT(wsNum, jsonResp);
  else if (viaUDP) { udp.beginPacket(remoteIP, remotePort); udp.print(jsonResp); udp.endPacket(); }
  else             { Serial.println(jsonResp); }
}

// ─── Processa string recebida (JSON ou texto simples) ──────────
void processarString(String buf, bool viaWS = false, uint8_t wsNum = 0, bool viaUDP = false, IPAddress remoteIP = IPAddress(), uint16_t remotePort = 0) {
  buf.trim();
  if (buf.length() == 0) return;

  if (buf.startsWith("{")) {
    String cmdStr = "", targetStr = "", reqIdStr = "";

    // Extrai "target" ou "device"
    int idxTarget = buf.indexOf("\"target\":\"");
    if (idxTarget < 0) idxTarget = buf.indexOf("\"device\":\"");
    if (idxTarget >= 0) {
      int qStart = buf.indexOf('"', idxTarget + 9);
      if (qStart >= 0) { int qEnd = buf.indexOf('"', qStart + 1); if (qEnd >= 0) targetStr = buf.substring(qStart + 1, qEnd); }
    }

    // Extrai "cmd" ou "action"
    int idxCmd = buf.indexOf("\"cmd\":\"");
    int cmdOff = 6;
    if (idxCmd < 0) { idxCmd = buf.indexOf("\"action\":\""); cmdOff = 9; }
    if (idxCmd >= 0) {
      int qStart = buf.indexOf('"', idxCmd + cmdOff);
      if (qStart >= 0) { int qEnd = buf.indexOf('"', qStart + 1); if (qEnd >= 0) cmdStr = buf.substring(qStart + 1, qEnd); }
    }

    // Extrai "req_id"
    int idxReq = buf.indexOf("\"req_id\":\"");
    if (idxReq >= 0) {
      int qStart = buf.indexOf('"', idxReq + 9);
      if (qStart >= 0) { int qEnd = buf.indexOf('"', qStart + 1); if (qEnd >= 0) reqIdStr = buf.substring(qStart + 1, qEnd); }
    }

    if (cmdStr.length() > 0 && targetStr.length() > 0) {
      cmdStr.toUpperCase();

      // Comandos direcionados ao próprio ESP2
      if (targetStr.equalsIgnoreCase("ESP2") || targetStr.equalsIgnoreCase("ESP_MASTER")) {
        char jsonResp[200];
        if (cmdStr.equalsIgnoreCase("PING")) {
          snprintf(jsonResp, sizeof(jsonResp), "{\"type\":\"report\",\"req_id\":\"%s\",\"routine_id\":\"PING\",\"device_id\":\"ESP2\",\"status\":\"OK\",\"exec_ms\":5}", reqIdStr.c_str());
          digitalWrite(STATUS_LED_PIN, HIGH); delay(80); digitalWrite(STATUS_LED_PIN, LOW);
        } else if (cmdStr.equalsIgnoreCase("BLINK")) {
          snprintf(jsonResp, sizeof(jsonResp), "{\"type\":\"report\",\"req_id\":\"%s\",\"routine_id\":\"BLINK\",\"device_id\":\"ESP2\",\"status\":\"OK\",\"message\":\"LED piscou\"}", reqIdStr.c_str());
          for (int i = 0; i < 3; i++) { digitalWrite(STATUS_LED_PIN, HIGH); delay(150); digitalWrite(STATUS_LED_PIN, LOW); delay(150); }
        } else {
          snprintf(jsonResp, sizeof(jsonResp), "{\"type\":\"report\",\"req_id\":\"%s\",\"device_id\":\"ESP2\",\"status\":\"ERROR\",\"message\":\"Comando desconhecido\"}", reqIdStr.c_str());
        }
        if (viaWS)       webSocket.sendTXT(wsNum, jsonResp);
        else if (viaUDP) { udp.beginPacket(remoteIP, remotePort); udp.print(jsonResp); udp.endPacket(); }
        else             Serial.println(jsonResp);
        return;
      }

      // Extrai número do endereço do Arduino (suporta "ARD_03", "ARD-3", "ARD3", etc.)
      int address = 5;
      String numOnly = "";
      for (size_t i = 0; i < targetStr.length(); i++) {
        if (isDigit(targetStr[i])) numOnly += targetStr[i];
      }
      if (numOnly.length() > 0) address = numOnly.toInt();

      if (address == 3 || address == 4) {
        // Pinos definidos na documentação do usuário para Arduino 3 e 4
        const int ARD4_A1 = 23;
        const int ARD4_A2 = 22;
        const int ARD3_A1 = 12;
        const int ARD3_A2 = 14;
        const int ALT3_A1 = 26; // Backup G26
        const int ALT3_A2 = 27; // Backup G27
        
        // Garante que os pinos estão como OUTPUT
        pinMode(ARD4_A1, OUTPUT); pinMode(ARD4_A2, OUTPUT);
        pinMode(ARD3_A1, OUTPUT); pinMode(ARD3_A2, OUTPUT);
        pinMode(ALT3_A1, OUTPUT); pinMode(ALT3_A2, OUTPUT);

        // Dispara o pulso HIGH por 2 SEGUNDOS INTEIROS (2000ms)
        if (address == 3) {
          digitalWrite(ARD3_A1, HIGH); digitalWrite(ARD3_A2, HIGH);
          digitalWrite(ALT3_A1, HIGH); digitalWrite(ALT3_A2, HIGH);
        } else if (address == 4) {
          digitalWrite(ARD4_A1, HIGH); digitalWrite(ARD4_A2, HIGH);
        }
        
        delay(2000); // 2 Segundos de pulso ativo para piscar continuamente
        
        // Desliga o pulso LOW
        if (address == 3) {
          digitalWrite(ARD3_A1, LOW); digitalWrite(ARD3_A2, LOW);
          digitalWrite(ALT3_A1, LOW); digitalWrite(ALT3_A2, LOW);
        } else if (address == 4) {
          digitalWrite(ARD4_A1, LOW); digitalWrite(ARD4_A2, LOW);
        }

        // Responde "OK" imediato para a interface UI
        char jsonResp[250];
        snprintf(jsonResp, sizeof(jsonResp), 
          "{\"type\":\"report\",\"req_id\":\"%s\",\"routine_id\":\"%s\",\"device_id\":\"%s\",\"status\":\"OK\",\"exec_ms\":2000}", 
          reqIdStr.c_str(), cmdStr.c_str(), targetStr.c_str());
          
        if (viaWS)       webSocket.sendTXT(wsNum, jsonResp);
        else if (viaUDP) { udp.beginPacket(remoteIP, remotePort); udp.print(jsonResp); udp.endPacket(); }
        else             Serial.println(jsonResp);
        
        return; // Retorna imediatamente, não tenta usar Serial2
      }

      String finalCmd = cmdStr + " " + String(address);
      tratarComando(finalCmd.c_str(), viaUDP, remoteIP, remotePort, viaWS, wsNum, reqIdStr, cmdStr, targetStr);

    } else {
      String err = "{\"type\":\"report\",\"status\":\"ERROR\",\"message\":\"JSON sem target/cmd\"}";
      if (viaWS) webSocket.sendTXT(wsNum, err);
      else if (viaUDP) { udp.beginPacket(remoteIP, remotePort); udp.print(err); udp.endPacket(); }
      else Serial.println(err);
    }
  } else {
    tratarComando(buf.c_str(), viaUDP, remoteIP, remotePort, viaWS, wsNum);
  }
}

// ─── WebSocket handler ────────────────────────────────────────
void webSocketEvent(uint8_t num, WStype_t type, uint8_t* payload, size_t length) {
  switch (type) {
    case WStype_DISCONNECTED:
      Serial.printf("[WS] Cliente #%u desconectado\n", num);
      break;
    case WStype_CONNECTED: {
      IPAddress ip = webSocket.remoteIP(num);
      Serial.printf("[WS] Cliente #%u conectado de %d.%d.%d.%d\n", num, ip[0], ip[1], ip[2], ip[3]);
      // Envia status inicial para o cliente
      char welcome[100];
      snprintf(welcome, sizeof(welcome), "{\"type\":\"bridge_status\",\"serial\":\"open\",\"port\":\"TTL_DIRECT\"}");
      webSocket.sendTXT(num, welcome);
      break;
    }
    case WStype_TEXT: {
      String text = String((char*)payload);
      Serial.printf("[WS] RECV #%u: %s\n", num, text.c_str());
      processarString(text, true, num);
      break;
    }
  }
}

// ─── Setup ────────────────────────────────────────────────────
void setup() {
  WRITE_PERI_REG(RTC_CNTL_BROWN_OUT_REG, 0); // Desabilita Brownout

  Serial.begin(115200);
  Serial2.begin(ARDUINO_BAUD, SERIAL_8N1, ARDUINO_RX_PIN, ARDUINO_TX_PIN);

  pinMode(STATUS_LED_PIN, OUTPUT);
  digitalWrite(STATUS_LED_PIN, LOW);

  Serial.println("\n=== ESP2 Core Master v3 — Conexao TTL Direta ===");
  Serial.printf("  Serial2: TX=G%d  RX=G%d  Baud=%d\n", ARDUINO_TX_PIN, ARDUINO_RX_PIN, ARDUINO_BAUD);
  Serial.println("  Sem MAX485. Full-duplex.");

  WiFi.mode(WIFI_STA);
  WiFi.begin(SSID, PASSWORD);
  WiFi.setTxPower(WIFI_POWER_8_5dBm);

  Serial.print("Conectando WiFi");
  while (WiFi.status() != WL_CONNECTED) { delay(500); Serial.print("."); }
  Serial.println("\nWiFi Conectado!");
  Serial.print("IP do ESP2: ");
  Serial.println(WiFi.localIP());

  udp.begin(localUdpPort);
  Serial.printf("Ouvindo UDP porta %d\n", localUdpPort);

  webSocket.begin();
  webSocket.onEvent(webSocketEvent);
  Serial.println("WebSocket na porta 81 iniciado.");

  // Sinaliza boot OK
  for (int i = 0; i < 3; i++) {
    digitalWrite(STATUS_LED_PIN, HIGH); delay(150);
    digitalWrite(STATUS_LED_PIN, LOW);  delay(150);
  }
  Serial.println("=== PRONTO ===");
}

// ─── Loop ─────────────────────────────────────────────────────
void loop() {
  webSocket.loop();

  // UDP
  int packetSize = udp.parsePacket();
  if (packetSize) {
    int len = udp.read(incomingPacket, 254);
    if (len > 0) incomingPacket[len] = '\0';
    Serial.printf("[UDP] %s\n", incomingPacket);
    processarString(String(incomingPacket), false, 0, true, udp.remoteIP(), udp.remotePort());
  }

  // Serial USB (bridge.mjs)
  while (Serial.available()) {
    static String serialBuf = "";
    char c = Serial.read();
    if (c == '\n') {
      if (!serialBuf.startsWith("[")) { // Ignora logs internos
        processarString(serialBuf, false, 0);
      }
      serialBuf = "";
    } else if (c != '\r') {
      serialBuf += c;
    }
  }
}
