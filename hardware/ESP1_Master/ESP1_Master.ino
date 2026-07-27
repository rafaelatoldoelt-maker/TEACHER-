/*
 * ============================================================
 *  ESP_Junior_WiFi.ino (Co-Master / Master Junior)
 * ============================================================
 *  Código ENXUTO para uso via rede Wi-Fi e Serial Bridge.
 *  - Suporta comandos via WiFi UDP (porta 8888)
 *  - Suporta conexões WebSocket diretas (porta 81)
 *  - Suporta comandos via Serial USB (Ponte com aplicativo)
 *  - Controla diretamente Arduinos 4, 5 e 6 via RS485
 * ============================================================
 */

#include <Arduino.h>
#include <WiFi.h>
#include <WiFiUdp.h>
#include <ESPmDNS.h>
#include <WebSocketsServer.h>
#include "driver/uart.h" // Driver nativo do ESP32 para RS485

#define ARDUINO_BAUD     9600 // Sincronizado em 9600 baud com o ARD_01
#define ARDUINO_RX_PIN   18   // RX do ESP32 conectado no TX do Uno (A0)
#define ARDUINO_TX_PIN   5    // TX do ESP32 conectado no RX do Uno (A1)
#define RE_DE_PIN        4    // Pino RE/DE
#define STATUS_LED_PIN   2
#define ARD_TIMEOUT_MS   3000

const char* SSID     = "CLSMA";
const char* PASSWORD = "girassol";

WiFiUDP udp;
const unsigned int localUdpPort = 8888;
char incomingPacket[255]; 

WebSocketsServer webSocket = WebSocketsServer(81);

void rs485Send(const char* msg) {
  // Com o modo RS485 por hardware ativado, o silício do ESP32 controla
  // o pino RE_DE_PIN sozinho! Não precisamos de digitalWrite manuais.
  Serial2.println(msg);
}

void tratarComando(const char* cmd, bool viaUDP, IPAddress remoteIP, uint16_t remotePort, bool viaWS = false, uint8_t wsNum = 0, String reqId = "", String routineId = "", String deviceId = "") {
  // Limpa o buffer de entrada serial para ignorar dados antigos/lixo/pings antigos
  while(Serial2.available()) {
    Serial2.read();
  }
  
  while(Serial2.available()) Serial2.read();
  rs485Send(cmd);
  Serial2.flush();
  
  char resp[512] = "";
  uint16_t idx = 0;
  uint32_t t = millis();
  bool gotResp = false;
  bool started = false;
  
  // Aumentado para 1000ms para permitir o recebimento de payloads demorados (como PING e TEST_ALL)
  while(millis() - t < 1000) {
    yield(); // Alimenta o watchdog e a pilha WiFi
    while(Serial2.available() && idx < sizeof(resp)-1) {
      char c = Serial2.read();
      
      if (!started) {
        if (c == '{') started = true;
        else continue;
      }

      if (c == '\n') {
        resp[idx] = '\0';
        if(idx > 1) { gotResp = true; break; }
      } else if (c != '\r') {
        // Ignora bytes não-ASCII/lixo para evitar erro 1006 (Invalid UTF-8) no navegador
        if ((unsigned char)c >= 32 && (unsigned char)c <= 126) {
          resp[idx++] = c;
        }
      }
    }
    if(gotResp) break;
  }
  
  if(!gotResp) {
    snprintf(resp, sizeof(resp), "ERROR ARD_TIMEOUT via JUNIOR target=%s", cmd);
  }
  
  String status = "OK";
  if (!gotResp || strstr(resp, "ERROR") != NULL) {
    status = "ERROR";
  }
  
  if (reqId.length() > 0) {
    // Formata como JSON estruturado para compatibilidade com o SCADA/bridge.js
    String jsonResp = "{\"type\":\"report\",\"req_id\":\"" + reqId + "\",\"routine_id\":\"" + routineId + "\",\"device_id\":\"" + deviceId + "\",\"status\":\"" + status + "\",\"exec_ms\":" + String(millis() - t);
    
    // Extrai pares key=value da resposta do Arduino
    String dataJson = "";
    String respStr = String(resp);
    respStr.trim();
    int pos = 0;
    bool first = true;
    while (pos < respStr.length()) {
      int eqIdx = respStr.indexOf('=', pos);
      if (eqIdx < 0) break;
      
      int keyStart = respStr.lastIndexOf(' ', eqIdx);
      if (keyStart < 0) keyStart = 0;
      else keyStart += 1;
      
      int valEnd = respStr.indexOf(' ', eqIdx);
      if (valEnd < 0) valEnd = respStr.length();
      
      String key = respStr.substring(keyStart, eqIdx);
      String val = respStr.substring(eqIdx + 1, valEnd);
      key.trim();
      val.trim();
      
      if (key.length() > 0 && val.length() > 0) {
        if (!first) dataJson += ",";
        bool isNumber = true;
        for (int k = 0; k < val.length(); k++) {
          if (!isDigit(val[k]) && val[k] != '.' && val[k] != '-') {
            isNumber = false;
            break;
          }
        }
        if (isNumber) {
          dataJson += "\"" + key + "\":" + val;
        } else {
          dataJson += "\"" + key + "\":\"" + val + "\"";
        }
        first = false;
      }
      pos = valEnd + 1;
    }
    
    if (dataJson.length() > 0) {
      jsonResp += ",\"data\":{" + dataJson + "}";
    }
    jsonResp += "}";
    
    if (viaUDP) {
      udp.beginPacket(remoteIP, remotePort);
      udp.print(jsonResp);
      udp.endPacket();
    } else if (viaWS) {
      webSocket.sendTXT(wsNum, jsonResp);
    } else {
      Serial.println(jsonResp);
    }
  } else {
    // Modo legível/compatibilidade sem req_id
    if (viaUDP) {
      udp.beginPacket(remoteIP, remotePort);
      udp.print(resp);
      udp.endPacket();
    } else if (viaWS) {
      if (status == "ERROR") {
        char jsonError[300];
        snprintf(jsonError, sizeof(jsonError), "{\"type\":\"report\",\"device_id\":\"ESP1\",\"status\":\"ERROR\",\"message\":\"%s\"}", resp);
        webSocket.sendTXT(wsNum, jsonError);
      } else {
        webSocket.sendTXT(wsNum, resp);
      }
    } else {
      if (status == "ERROR") {
        Serial.printf("{\"type\":\"report\",\"device_id\":\"ESP1\",\"status\":\"ERROR\",\"message\":\"%s\"}\n", resp);
      } else {
        Serial.println(resp);
      }
    }
  }
}

void processarString(String buf, bool viaWS = false, uint8_t wsNum = 0, bool viaUDP = false, IPAddress remoteIP = IPAddress(), uint16_t remotePort = 0) {
  buf.trim();
  if (buf.length() == 0) return;
  
  // Removida piscada genérica de comunicação
  // digitalWrite(STATUS_LED_PIN, HIGH);
  
  if (buf.startsWith("{")) {
    String cmdStr = "", targetStr = "", reqIdStr = "";
    
    int idxTarget = buf.indexOf("\"target\":\"");
    if (idxTarget < 0) idxTarget = buf.indexOf("\"device\":\"");
    if (idxTarget >= 0) {
      int qStart = buf.indexOf('\"', idxTarget + 9);
      if (qStart >= 0) {
        int qEnd = buf.indexOf('\"', qStart + 1);
        if (qEnd >= 0) targetStr = buf.substring(qStart + 1, qEnd);
      }
    }
    
    int idxCmd = buf.indexOf("\"cmd\":\"");
    int cmdOffset = 6;
    if (idxCmd < 0) {
      idxCmd = buf.indexOf("\"action\":\"");
      cmdOffset = 9;
    }
    if (idxCmd >= 0) {
      int qStart = buf.indexOf('\"', idxCmd + cmdOffset);
      if (qStart >= 0) {
        int qEnd = buf.indexOf('\"', qStart + 1);
        if (qEnd >= 0) cmdStr = buf.substring(qStart + 1, qEnd);
      }
    }
    
    int idxReq = buf.indexOf("\"req_id\":\"");
    if (idxReq >= 0) {
      int qStart = buf.indexOf('\"', idxReq + 9);
      if (qStart >= 0) {
        int qEnd = buf.indexOf('\"', qStart + 1);
        if (qEnd >= 0) reqIdStr = buf.substring(qStart + 1, qEnd);
      }
    }
    
    if (cmdStr.length() > 0 && targetStr.length() > 0) {
      cmdStr.toUpperCase();
      if (targetStr.equalsIgnoreCase("ESP1") || targetStr.equalsIgnoreCase("ESP_MASTER")) {
        char jsonResp[200];
        bool doBlink = false;
        if (cmdStr.equalsIgnoreCase("PING")) {
          snprintf(jsonResp, sizeof(jsonResp), "{\"type\":\"report\",\"req_id\":\"%s\",\"routine_id\":\"PING\",\"device_id\":\"ESP1\",\"status\":\"OK\",\"exec_ms\":5}", reqIdStr.c_str());
          digitalWrite(STATUS_LED_PIN, HIGH); delay(80); digitalWrite(STATUS_LED_PIN, LOW);
        } else if (cmdStr.equalsIgnoreCase("BLINK")) {
          snprintf(jsonResp, sizeof(jsonResp), "{\"type\":\"report\",\"req_id\":\"%s\",\"routine_id\":\"BLINK\",\"device_id\":\"ESP1\",\"status\":\"OK\",\"message\":\"LED piscou\"}", reqIdStr.c_str());
          doBlink = true;
        } else {
          snprintf(jsonResp, sizeof(jsonResp), "{\"type\":\"report\",\"req_id\":\"%s\",\"device_id\":\"ESP1\",\"status\":\"ERROR\",\"message\":\"Comando desconhecido\"}", reqIdStr.c_str());
        }
        
        if (viaWS) webSocket.sendTXT(wsNum, jsonResp);
        else if (viaUDP) {
          udp.beginPacket(remoteIP, remotePort);
          udp.print(jsonResp);
          udp.endPacket();
        }
        else { Serial.print(jsonResp); Serial.println(); }
        
        if (doBlink) {
          for(int i=0; i<3; i++) { digitalWrite(STATUS_LED_PIN, HIGH); delay(150); digitalWrite(STATUS_LED_PIN, LOW); delay(150); }
        }
      } else {
        int address = 4;
        int dashIdx = targetStr.indexOf('-');
        if (dashIdx < 0) dashIdx = targetStr.indexOf('_'); // Suporte para ARD_05
        
        if (dashIdx >= 0) address = targetStr.substring(dashIdx + 1).toInt();
        else address = targetStr.toInt();
        
        int argVal = -1;
        int idxAngle = buf.indexOf("\"angle\":");
        if (idxAngle < 0) idxAngle = buf.indexOf("\"value\":");
        if (idxAngle < 0) idxAngle = buf.indexOf("\"time\":");
        if (idxAngle < 0) idxAngle = buf.indexOf("\"duration\":");
        
        if (idxAngle >= 0) {
          int colonIdx = buf.indexOf(':', idxAngle);
          if (colonIdx >= 0) {
            int endIdx = buf.indexOf(',', colonIdx);
            if (endIdx < 0) endIdx = buf.indexOf('}', colonIdx);
            if (endIdx >= 0) {
              argVal = buf.substring(colonIdx + 1, endIdx).toInt();
            }
          }
        }
        
        String finalCmd = cmdStr + " " + String(address);
        if (argVal != -1) {
          finalCmd += " " + String(argVal);
        }
        // PING-PONG visual: ESP32 pisca ao ENVIAR o PING (representa "→ Ping")
        if (cmdStr.equalsIgnoreCase("PING")) {
          digitalWrite(STATUS_LED_PIN, HIGH); delay(80); digitalWrite(STATUS_LED_PIN, LOW);
        }
        tratarComando(finalCmd.c_str(), viaUDP, remoteIP, remotePort, viaWS, wsNum, reqIdStr, cmdStr, targetStr);
      }
    } else {
      String err = "{\"type\":\"report\",\"status\":\"ERROR\",\"message\":\"JSON sem target/cmd\"}";
      if (viaWS) webSocket.sendTXT(wsNum, err);
      else if (viaUDP) {
        udp.beginPacket(remoteIP, remotePort);
        udp.print(err);
        udp.endPacket();
      }
      else Serial.println(err);
    }
  } else {
    tratarComando(buf.c_str(), viaUDP, remoteIP, remotePort, viaWS, wsNum);
  }
}

void webSocketEvent(uint8_t num, WStype_t type, uint8_t * payload, size_t length) {
  switch (type) {
    case WStype_DISCONNECTED:
      Serial.printf("[WS] Cliente #%u desconectado\n", num);
      break;
    case WStype_CONNECTED:
      {
        IPAddress ip = webSocket.remoteIP(num);
        Serial.printf("[WS] Cliente #%u conectado de %d.%d.%d.%d\n", num, ip[0], ip[1], ip[2], ip[3]);
      }
      break;
    case WStype_TEXT:
      {
        String text = String((char*)payload);
        Serial.printf("[WS] RECV #%u: %s\n", num, text.c_str());
        processarString(text, true, num);
      }
      break;
  }
}

#include "soc/soc.h"
#include "soc/rtc_cntl_reg.h"

void setup() {
  WRITE_PERI_REG(RTC_CNTL_BROWN_OUT_REG, 0); // Desabilita o Brownout Detector
  
  Serial.begin(115200);
  Serial2.begin(ARDUINO_BAUD, SERIAL_8N1, ARDUINO_RX_PIN, ARDUINO_TX_PIN);

  // Ligação direta ESP32 ↔ Uno (UART TTL direta):
  // Comentamos a ativação de HALF_DUPLEX para permitir comunicação direta sem chip MAX485
  // uart_set_pin(UART_NUM_2, ARDUINO_TX_PIN, ARDUINO_RX_PIN, RE_DE_PIN, UART_PIN_NO_CHANGE);
  // uart_set_mode(UART_NUM_2, UART_MODE_RS485_HALF_DUPLEX);

  pinMode(STATUS_LED_PIN, OUTPUT);
  digitalWrite(STATUS_LED_PIN, LOW);

  WiFi.mode(WIFI_STA);
  WiFi.begin(SSID, PASSWORD);
  WiFi.setTxPower(WIFI_POWER_8_5dBm); // Reduz a potência do WiFi para evitar pico de corrente
  
  Serial.print("Conectando WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\nWiFi Conectado!");
  Serial.print("IP do JUNIOR: ");
  Serial.println(WiFi.localIP());

  if (MDNS.begin("esp1")) {
    Serial.println("mDNS responder started no endereço: esp1.local");
  }

  udp.begin(localUdpPort);
  Serial.printf("Ouvindo UDP porta %d\n", localUdpPort);

  webSocket.begin();
  webSocket.onEvent(webSocketEvent);
  Serial.println("Servidor WebSocket iniciado na porta 81.");

  for(int i=0; i<3; i++) {
    digitalWrite(STATUS_LED_PIN, HIGH); delay(150);
    digitalWrite(STATUS_LED_PIN, LOW);  delay(150);
  }

  Serial.println("=== CO-MASTER / JUNIOR PRONTO ===");
}

void loop() {
  webSocket.loop();

  int packetSize = udp.parsePacket();
  if (packetSize) {
    // digitalWrite(STATUS_LED_PIN, HIGH);
    int len = udp.read(incomingPacket, 254);
    if (len > 0) incomingPacket[len] = '\0';
    Serial.printf("[JUNIOR] UDP: %s\n", incomingPacket);
    processarString(String(incomingPacket), false, 0, true, udp.remoteIP(), udp.remotePort());
    // digitalWrite(STATUS_LED_PIN, LOW);
  }

  while (Serial.available()) {
    static String serialBuf = "";
    char c = Serial.read();
    if (c == '\n') {
      processarString(serialBuf, false, 0);
      serialBuf = "";
    } else if (c != '\r') {
      serialBuf += c;
    }
  }
}
