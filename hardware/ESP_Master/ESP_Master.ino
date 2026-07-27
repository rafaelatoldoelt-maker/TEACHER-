#include <WiFi.h>
#include <WebSocketsServer.h>
#include <ArduinoJson.h>
#include "esp_bt.h"        // Necessario para liberar memoria do BT
#include "esp_wifi.h"
#include <WiFiUdp.h>
#include "soc/soc.h"
#include "soc/rtc_cntl_reg.h"


// Optimized Build Cache Test 2
// Configurações da Rede Wi-Fi
const char* ssid = "CLSMA";
const char* password = "girassol";

// ID desta máquina/módulo (ex: Forno M-12)
const char* DEVICE_ID = "M-12"; 
const char* DEVICE_NAME = "Forno Principal";

// Servidor WebSocket na porta 81
WebSocketsServer webSocket = WebSocketsServer(81);

// UDP
WiFiUDP udp;
const int localUdpPort = 8888;
IPAddress ESP2_IP(192, 168, 2, 105);
char incomingPacket[255];

// Pinos do Dispenser (Arduino Eye)
const int PIN_SERVO_OLEO = 13;
const int PIN_SERVO_SOLIDOS = 14;
const int PIN_SERVO_BALANCA = 15;
const int PIN_SOLENOIDE_AGUA = 12;
const int PIN_HX711_DT = 32;
const int PIN_HX711_SCK = 33;
const int PIN_LED_AZUL = 2; // LED da placa

// RS485 Pinos (Mapeados via matriz GPIO do ESP32 para bater com a fiação física)
#define RE_DE_PIN 4
#define RS485_RX 18  // RX do ESP32 (Recebe do Arduino Uno A2)
#define RS485_TX 5   // TX do ESP32 (Envia para o Arduino Uno A1)

HardwareSerial RS485(1);

// Rastreamento de comandos RS485 assíncronos
String last_req_id = "";
String last_routine_id = "";
String last_target = "";
unsigned long last_command_time = 0;
uint8_t last_client_num = 0;

unsigned long lastTelemetryTime = 0;
const unsigned long TELEMETRY_INTERVAL = 1000; // Enviar dados a cada 1 segundo para maior precisão na balança

void setup() {
  WRITE_PERI_REG(RTC_CNTL_BROWN_OUT_REG, 0); // Disable brownout detector
  Serial.begin(115200);

  // Libera toda a memoria reservada para o Bluetooth (~120KB de heap)
  // O projeto usa apenas Wi-Fi
  esp_bt_controller_disable();
  esp_bt_controller_mem_release(ESP_BT_MODE_BTDM);

  pinMode(PIN_SOLENOIDE_AGUA, OUTPUT);
  digitalWrite(PIN_SOLENOIDE_AGUA, LOW);

  pinMode(PIN_LED_AZUL, OUTPUT);
  digitalWrite(PIN_LED_AZUL, LOW);

  // Configura RE_DE_PIN como saida e inicia em RX
  pinMode(RE_DE_PIN, OUTPUT);
  digitalWrite(RE_DE_PIN, LOW);

  // Configuração inicial do Arduino Eye
  // Configuração Serial Direta
  RS485.begin(9600, SERIAL_8N1, RS485_RX, RS485_TX);

  Serial.println(F("==== ESP32 SCADA MASTER ===="));

  // Conectar ao Wi-Fi (com timeout para não travar o ESP32 se estiver sem rede)
  Serial.print(F("WiFi..."));
  WiFi.begin(ssid, password);
  int wifiAttempts = 0;
  while (WiFi.status() != WL_CONNECTED && wifiAttempts < 10) {
    delay(500);
    Serial.print('.');
    wifiAttempts++;
  }
  if (WiFi.status() == WL_CONNECTED) {
    Serial.print(F("\nIP: ws://"));
    digitalWrite(PIN_LED_AZUL, LOW);
    Serial.print(WiFi.localIP());
    Serial.println(F(":81"));
    webSocket.begin();
    webSocket.onEvent(webSocketEvent);
    Serial.println(F("WS pronto."));
  } else {
    Serial.println(F("\nWiFi Offline - Operando em modo ponte USB/RS485 apenas."));
  }

  udp.begin(localUdpPort);
  Serial.printf("Ouvindo UDP porta %d\n", localUdpPort);
}

void loop() {
  webSocket.loop();

  // UDP Listener para PING-PONG com o ESP Junior
  int packetSize = udp.parsePacket();
  if (packetSize) {
    int len = udp.read(incomingPacket, 254);
    if (len > 0) incomingPacket[len] = '\0';
    Serial.printf("[MASTER] UDP Recv: %s\n", incomingPacket);
    
    String payload = String(incomingPacket);
    // Se for um JSON (ex: report do Junior ou do Arduino 4) repassa para o Frontend
    if (payload.startsWith("{") && payload.endsWith("}")) {
       webSocket.broadcastTXT(payload);
       Serial.println("Eye Response: " + payload);
    }
  }

  // Ler comandos enviados pelo PC via USB (Ponte Serial)
  while (Serial.available()) {
    static String rxStr = "";
    char c = Serial.read();
    if (c == '\n') {
      rxStr.trim();
      if (rxStr.length() > 0) {
        // Repassa a string recebida pela serial para o processador de websocket
        webSocketEvent(0, WStype_TEXT, (uint8_t*)rxStr.c_str(), rxStr.length());
      }
      rxStr = "";
    } else if (c != '\r') {
      rxStr += c;
    }
  }

  // Ler mensagens assíncronas do barramento RS485
  while (RS485.available()) {
    static String rs485RxStr = "";
    char c = RS485.read();
    if (c == '\n') {
      rs485RxStr.trim();
      if (rs485RxStr.length() > 0) {
        Serial.println("RS485 Async Recv: " + rs485RxStr);
        
        // Diagnostico bidirecional: responde ao PING do Arduino
        if (rs485RxStr.indexOf("PING") >= 0) {
          Serial.println("PING recebido do Arduino! Respondendo PONG...");
          digitalWrite(RE_DE_PIN, HIGH);
          delayMicroseconds(500);
          RS485.println("PONG");
          RS485.flush();
          delayMicroseconds(1500);
          digitalWrite(RE_DE_PIN, LOW);
        }
        
        // Verifica se é uma resposta REPORT, SUCCESS, ERROR ou JSON direto
        if (rs485RxStr.startsWith("REPORT") || rs485RxStr.startsWith("SUCCESS") || rs485RxStr.startsWith("ERROR") || rs485RxStr.startsWith("{")) {
          if (last_routine_id.length() > 0) {
            unsigned long elapsed = millis() - last_command_time;
            String resp = "";
            
            if (rs485RxStr.startsWith("{")) {
              // JSON completo do Arduino — injeta req_id e device_id e repassa diretamente
              // Remove o '}' final para poder injetar os campos extras
              String base = rs485RxStr;
              base.trim();
              if (base.endsWith("}")) base.remove(base.length() - 1);
              resp = base + ",\"req_id\":\"" + last_req_id + "\",\"device_id\":\"" + last_target + "\",\"exec_ms\":" + String(elapsed) + "}";
            } else {
              String status = "OK";
              if (rs485RxStr.indexOf("ERROR") >= 0) status = "ERROR";
              
              // Parsear dados adicionais (key=value)
              String dataJson = "";
              int firstSpace = rs485RxStr.indexOf(' ');
              int secondSpace = -1;
              if (firstSpace >= 0) {
                secondSpace = rs485RxStr.indexOf(' ', firstSpace + 1);
              }
              int dataStart = -1;
              if (secondSpace >= 0) {
                int thirdSpace = rs485RxStr.indexOf(' ', secondSpace + 1);
                if (thirdSpace >= 0) dataStart = thirdSpace + 1;
              } else if (firstSpace >= 0) {
                dataStart = firstSpace + 1;
              }
              
              if (dataStart >= 0 && dataStart < rs485RxStr.length()) {
                String dataStr = rs485RxStr.substring(dataStart);
                dataStr.trim();
                int pos = 0;
                bool first = true;
                while (pos < dataStr.length()) {
                  int nextSpace = dataStr.indexOf(' ', pos);
                  if (nextSpace < 0) nextSpace = dataStr.length();
                  String pair = dataStr.substring(pos, nextSpace);
                  pair.trim();
                  int eq = pair.indexOf('=');
                  if (eq >= 0) {
                    String key = pair.substring(0, eq);
                    String val = pair.substring(eq + 1);
                    if (!first) dataJson += ",";
                    
                    bool isNumber = true;
                    if (val.length() == 0) isNumber = false;
                    for(int k=0; k<val.length(); k++) {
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
                  pos = nextSpace + 1;
                }
              }
              
              String dataPart = "";
              if (dataJson.length() > 0) {
                dataPart = ",\"data\":{" + dataJson + "}";
              }
              
              resp = "{\"type\":\"report\",\"req_id\":\"" + last_req_id + "\",\"routine_id\":\"" + last_routine_id + "\",\"device_id\":\"" + last_target + "\",\"status\":\"" + status + "\",\"exec_ms\":" + String(elapsed) + dataPart + "}";
            }
            
            enviarResposta(last_client_num, resp);
            
            // Reseta para evitar reprocessamento, APENAS se nao for status=running (para permitir a resposta finished do Sweep)
            if (rs485RxStr.indexOf("status=running") < 0) {
              last_routine_id = "";
              last_req_id = "";
            }
          }
        }
      }
      rs485RxStr = "";
    } else if (c != '\r') {
      rs485RxStr += c;
    }
  }

  // Envio de Telemetria Contínua
  if (millis() - lastTelemetryTime > TELEMETRY_INTERVAL) {
    enviarTelemetria();
    lastTelemetryTime = millis();
  }
}

// Lendo sensores analógicos (Exemplo) e enviando em formato JSON para o SCADA
void enviarTelemetria() {
  float pesoAtual = random(0, 5000) / 10.0;
  StaticJsonDocument<160> doc;   // reduzido de 256
  doc["type"]   = "telemetry";
  doc["device"] = DEVICE_ID;
  JsonObject sensors   = doc.createNestedObject("sensors");
  sensors["M01-S1"]   = pesoAtual;
  JsonObject actuators = doc.createNestedObject("actuators");
  actuators["M01-A4"] = digitalRead(PIN_SOLENOIDE_AGUA);
  char payload[128];
  serializeJson(doc, payload, sizeof(payload));
  webSocket.broadcastTXT(payload);
  Serial.println(payload); // Envios p/ a Ponte via Serial
}



// Disparar Alarme Crítico para o SCADA
void dispararAlarme(const char* code, const char* level, const char* msg, float value, float threshold) {
  StaticJsonDocument<192> doc;   // reduzido de 256
  doc["type"]      = "alarm";
  doc["device"]    = DEVICE_ID;
  doc["code"]      = code;
  doc["level"]     = level;
  doc["message"]   = msg;
  doc["value"]     = value;
  doc["threshold"] = threshold;
  char payload[160];
  serializeJson(doc, payload, sizeof(payload));
  webSocket.broadcastTXT(payload);
  Serial.println(payload); // Envios p/ a Ponte via Serial
}

int getAddressFromTarget(const char* target) {
  if (strlen(target) == 0) return -1;
  int len = strlen(target);
  int idx = len - 1;
  while (idx >= 0 && target[idx] >= '0' && target[idx] <= '9') {
    idx--;
  }
  if (idx < len - 1) {
    return atoi(&target[idx + 1]);
  }
  return 1; // Default
}

void enviarResposta(uint8_t num, String resp) {
  webSocket.sendTXT(num, resp);
  Serial.println("Eye Response: " + resp);
}

// Receber Comandos do SCADA (Ex: Ligar Atuador, Blink, Ping)
void webSocketEvent(uint8_t num, WStype_t type, uint8_t * payload, size_t length) {
  if (type == WStype_TEXT) {
    StaticJsonDocument<256> doc;
    DeserializationError error = deserializeJson(doc, payload);
    
    if (!error) {
      const char* msgType = doc["type"] | "";
      
      // O frontend pode enviar type: "CMD", "cmd" ou "routine"
      if (strcasecmp(msgType, "cmd") == 0 || strcasecmp(msgType, "routine") == 0) {
        
        const char* cmdAction = doc["cmd"] | "";
        const char* action = doc["action"] | "";
        const char* actuator = doc["actuator"] | "";
        const char* routine_id = doc["routine_id"] | "";
        const char* target = doc["target"] | doc["device"] | "";
        
        // Tratar PING_ESP2 (Node-to-Node Wi-Fi Ping)
        if (strcasecmp(cmdAction, "PING_ESP2") == 0 || strcasecmp(routine_id, "PING_ESP2") == 0) {
          const char* req_id = doc["req_id"] | "";
          Serial.println("Pingando ESP Junior via UDP...");
          
          udp.beginPacket(ESP2_IP, 8888);
          udp.print("{\"cmd\":\"PING\",\"target\":\"ESP2\",\"req_id\":\"PING_ESP2_REQ\"}");
          udp.endPacket();

          // Wait for PONG via UDP sync
          unsigned long sendTime = millis();
          bool gotPong = false;
          while(millis() - sendTime < 1500) {
            int packetSize = udp.parsePacket();
            if (packetSize) {
              int len = udp.read(incomingPacket, 254);
              if (len > 0) incomingPacket[len] = '\0';
              String response = String(incomingPacket);
              if (response.indexOf("PONG") >= 0 || response.indexOf("OK") >= 0) {
                gotPong = true;
                break;
              }
            }
            delay(1);
          }

          if (gotPong) {
             unsigned long elapsed = millis() - sendTime;
             String resp = "{\"type\":\"report\",\"req_id\":\"" + String(req_id) + "\",\"routine_id\":\"PING_ESP2\",\"device_id\":\"ESP2\",\"status\":\"OK\",\"exec_ms\":" + String(elapsed) + "}";
             enviarResposta(num, resp);
          } else {
             String resp = "{\"type\":\"report\",\"req_id\":\"" + String(req_id) + "\",\"routine_id\":\"PING_ESP2\",\"device_id\":\"ESP2\",\"status\":\"ERROR\",\"message\":\"Timeout ESP2 UDP\"}";
             enviarResposta(num, resp);
          }
        }
        
        // Tratar BLINK_ALL (Node-to-Node)
        else if (strcasecmp(cmdAction, "BLINK_ALL") == 0) {
          Serial.println("Enviando BLINK_ALL via UDP para Junior e piscando localmente...");
          
          // Envia para o Junior via UDP PRIMEIRO para diminuir latencia
          udp.beginPacket(ESP2_IP, 8888);
          udp.print("{\"cmd\":\"BLINK\",\"target\":\"ESP2\"}");
          udp.endPacket();
          
          String resp = "{\"type\":\"report\",\"action\":\"blink_all\",\"status\":\"OK\",\"message\":\"Piscou ambas as placas\"}";
          enviarResposta(num, resp);
        }

        // Tratar PING (frontend manda type: "CMD", cmd: "PING" ou type: "routine", routine_id: "PING")
        if (strcasecmp(cmdAction, "PING") == 0 || strcasecmp(routine_id, "PING") == 0) {
          const char* req_id = doc["req_id"] | "";
          if (strlen(target) == 0 || strcasecmp(target, "ESP_MASTER") == 0 || strcasecmp(target, DEVICE_ID) == 0) {
            digitalWrite(PIN_LED_AZUL, HIGH); delay(80); digitalWrite(PIN_LED_AZUL, LOW);
            String resp = "{\"type\":\"report\",\"req_id\":\"" + String(req_id) + "\",\"routine_id\":\"PING\",\"device_id\":\"" + String(DEVICE_ID) + "\",\"status\":\"OK\",\"exec_ms\":10}";
            enviarResposta(num, resp);
          } else {
            // É para um Arduino Slave (PING regular)
            int address = getAddressFromTarget(target);
            
            if (address >= 20) {
              Serial.printf("Roteando PING para ESP Junior (Ardu %d) via UDP...\n", address);
              udp.beginPacket(ESP2_IP, 8888);
              String payload;
              serializeJson(doc, payload);
              udp.print(payload);
              udp.endPacket();
            } else {
              Serial.printf("Realizando PING via RS485 no Arduino endereco %d...\n", address);
              
              // Limpa o buffer de entrada RS485
              while (RS485.available()) {
                RS485.read();
              }
              
              // Envia o ping
              digitalWrite(RE_DE_PIN, HIGH);
              delayMicroseconds(500);
              RS485.printf("PING %d\n", address);
              RS485.flush();
              delayMicroseconds(1500);
              digitalWrite(RE_DE_PIN, LOW);
              
              // Aguarda resposta
              unsigned long sendTime = millis();
              bool gotPong = false;
              String response = "";
              
              while (millis() - sendTime < 1000) { // 1000ms timeout
                if (RS485.available()) {
                  char c = RS485.read();
                  if (c == '\n') {
                    response.trim();
                    Serial.println("RS485 Recv: " + response);
                    if (response.startsWith("PONG") || response.startsWith("PING_OK") || response.indexOf("\"pong\"") >= 0 || response.indexOf("\"addr\"") >= 0 || response.indexOf("address=") >= 0) {
                      gotPong = true;
                      break;
                    }
                    response = "";
                  } else if ((unsigned char)c >= 32 && (unsigned char)c <= 126) {
                    response += c;
                  }
                }
                delay(1);
              }
              
              if (gotPong) {
                unsigned long elapsed = millis() - sendTime;
                Serial.printf("Arduino %d ONLINE (%d ms)\n", address, elapsed);
                String resp = "{\"type\":\"report\",\"req_id\":\"" + String(req_id) + "\",\"routine_id\":\"PING\",\"device_id\":\"" + String(target) + "\",\"status\":\"OK\",\"exec_ms\":" + String(elapsed) + "}";
                enviarResposta(num, resp);
              } else {
                Serial.printf("Arduino %d OFFLINE (timeout RS485)\n", address);
                String resp = "{\"type\":\"report\",\"req_id\":\"" + String(req_id) + "\",\"routine_id\":\"PING\",\"device_id\":\"" + String(target) + "\",\"status\":\"ERROR\",\"message\":\"Sem resposta do Arduino no barramento RS485\"}";
                enviarResposta(num, resp);
              }
            }
          }
        }
        // Tratar BLINK (frontend manda type: "cmd", action: "blink" OU cmd: "blink")
        else if (strcasecmp(action, "blink") == 0 || strcasecmp(cmdAction, "blink") == 0) {
          if (strlen(target) == 0 || strcasecmp(target, "ESP_MASTER") == 0 || strcasecmp(target, "ESP1") == 0 || strcasecmp(target, DEVICE_ID) == 0) {
            Serial.println("Comando BLINK recebido no ESP32!");
            String resp = "{\"type\":\"report\",\"device_id\":\"ESP1\",\"action\":\"blink\",\"status\":\"OK\",\"message\":\"LED piscou no ESP32\"}";
            enviarResposta(num, resp);
            pinMode(33, OUTPUT);
            for(int i=0; i<4; i++) {
              digitalWrite(PIN_LED_AZUL, HIGH); digitalWrite(33, LOW);
              delay(150); 
              digitalWrite(PIN_LED_AZUL, LOW); digitalWrite(33, HIGH);
              delay(150);
            }
          } else {
            // Repassar pro Arduino via RS485 ou UDP (Roteamento Node-to-Node)
            int address = getAddressFromTarget(target);
            const char* req_id = doc["req_id"] | "";
            String r_id = "BLINK";
            
            if (address >= 20) {
              Serial.printf("Roteando %s para ESP Junior (Ardu %d) via UDP...\n", r_id.c_str(), address);
              udp.beginPacket(ESP2_IP, 8888);
              String payload;
              serializeJson(doc, payload);
              udp.print(payload);
              udp.endPacket();
            } else {
              Serial.printf("Repassando comando para Arduino endereco %d...\n", address);
              
              digitalWrite(RE_DE_PIN, HIGH);
              delayMicroseconds(500);
              RS485.printf("%s %d\n", r_id.c_str(), address);
              RS485.flush();
              delayMicroseconds(1500);
              digitalWrite(RE_DE_PIN, LOW);
              
              // Aguarda resposta do Arduino
              unsigned long sendTime = millis();
              bool gotReport = false;
              String response = "";

              while (millis() - sendTime < 1000) { // 1 segundo timeout para BLINK
                if (RS485.available()) {
                  char c = RS485.read();
                  if (c == '\n') {
                    response.trim();
                    Serial.println("RS485 Recv: " + response);
                    if (response.indexOf("OK") >= 0 || response.indexOf("\"status\":\"OK\"") >= 0) {
                      gotReport = true;
                      break;
                    }
                    response = "";
                  } else if ((unsigned char)c >= 32 && (unsigned char)c <= 126) {
                    response += c;
                  }
                }
                delay(1);
              }

              if (gotReport) {
                unsigned long elapsed = millis() - sendTime;
                String resp = "{\"type\":\"report\",\"req_id\":\"" + String(req_id) + "\",\"routine_id\":\"BLINK\",\"device_id\":\"" + String(target) + "\",\"status\":\"OK\",\"exec_ms\":" + String(elapsed) + "}";
                enviarResposta(num, resp);
              } else {
                String resp = "{\"type\":\"report\",\"req_id\":\"" + String(req_id) + "\",\"routine_id\":\"BLINK\",\"device_id\":\"" + String(target) + "\",\"status\":\"ERROR\",\"message\":\"Sem resposta do Arduino no barramento RS485\"}";
                enviarResposta(num, resp);
              }
            }
          }
        } 
        // Tratar Atuadores
        else if (strlen(actuator) > 0) {
          bool active = doc["active"];
          int value = doc["value"]; // Para posição do servo
          
          if (strcmp(actuator, "M01-A1") == 0) {
            Serial.printf("Servo Óleo -> %d\n", value);
            String resp = "{\"type\":\"report\",\"actuator\":\"M01-A1\",\"status\":\"OK\",\"value\":" + String(value) + "}";
            enviarResposta(num, resp);
          } else if (strcmp(actuator, "M01-A2") == 0) {
            Serial.printf("Servo Sólidos -> %d\n", value);
            String resp = "{\"type\":\"report\",\"actuator\":\"M01-A2\",\"status\":\"OK\",\"value\":" + String(value) + "}";
            enviarResposta(num, resp);
          } else if (strcmp(actuator, "M01-A3") == 0) {
            Serial.printf("Servo Balança -> %d\n", value);
            String resp = "{\"type\":\"report\",\"actuator\":\"M01-A3\",\"status\":\"OK\",\"value\":" + String(value) + "}";
            enviarResposta(num, resp);
          } else if (strcmp(actuator, "M01-A4") == 0) {
            digitalWrite(PIN_SOLENOIDE_AGUA, active ? HIGH : LOW);
            Serial.println(active ? "Água LIGADA" : "Água DESLIGADA");
            String resp = "{\"type\":\"report\",\"actuator\":\"M01-A4\",\"status\":\"OK\",\"state\":\"" + String(active ? "ON" : "OFF") + "\"}";
            enviarResposta(num, resp);
          } else {
            // Se não encontrou o atuador
            char erroMsg[128];
            snprintf(erroMsg, sizeof(erroMsg), "Falha no comando: O dispositivo '%s' não respondeu.", actuator);
            dispararAlarme("ACTUATOR_ERR", "error", erroMsg, 0, 0);
            Serial.println(erroMsg);
            String resp = "{\"type\":\"report\",\"actuator\":\"" + String(actuator) + "\",\"status\":\"ERROR\",\"message\":\"Atuador desconhecido\"}";
            enviarResposta(num, resp);
          }
        }
        else {
          // É uma rotina ou comando geral (como ROT_01..ROT_06, run, stop, etc.)
          if (strlen(target) == 0 || strcasecmp(target, "ESP_MASTER") == 0 || strcasecmp(target, DEVICE_ID) == 0) {
            // Executa rotina localmente no ESP32 Master
            String r_id = strlen(routine_id) > 0 ? String(routine_id) : (strlen(cmdAction) > 0 ? String(cmdAction) : String(action));
            const char* req_id = doc["req_id"] | "";
            
            if (r_id.equalsIgnoreCase("ROT_01")) {
              float peso = random(0, 5000) / 10.0;
              String resp = "{\"type\":\"report\",\"req_id\":\"" + String(req_id) + "\",\"routine_id\":\"ROT_01\",\"device_id\":\"" + String(DEVICE_ID) + "\",\"status\":\"OK\",\"exec_ms\":15,\"data\":{\"balanca_peso\":" + String(peso) + ",\"solenoide_status\":" + String(digitalRead(PIN_SOLENOIDE_AGUA)) + "}}";
              enviarResposta(num, resp);
            } else if (r_id.equalsIgnoreCase("ROT_05")) {
              String resp = "{\"type\":\"report\",\"req_id\":\"" + String(req_id) + "\",\"routine_id\":\"ROT_05\",\"device_id\":\"" + String(DEVICE_ID) + "\",\"status\":\"OK\",\"exec_ms\":20,\"data\":{\"uptime\":" + String(millis()/1000) + ",\"wifi_rssi\":" + String(WiFi.RSSI()) + "}}";
              enviarResposta(num, resp);
            } else if (r_id.equalsIgnoreCase("ROT_06")) {
              String resp = "{\"type\":\"report\",\"req_id\":\"" + String(req_id) + "\",\"routine_id\":\"ROT_06\",\"device_id\":\"" + String(DEVICE_ID) + "\",\"status\":\"OK\",\"exec_ms\":10,\"data\":{\"free_heap\":" + String(ESP.getFreeHeap()) + ",\"uptime\":" + String(millis()/1000) + "}}";
              enviarResposta(num, resp);
            } else {
              String resp = "{\"type\":\"report\",\"req_id\":\"" + String(req_id) + "\",\"routine_id\":\"" + r_id + "\",\"device_id\":\"" + String(DEVICE_ID) + "\",\"status\":\"OK\",\"exec_ms\":10}";
              enviarResposta(num, resp);
            }
          } else {
            // É um comando/rotina para o Arduino Slave
            int address = getAddressFromTarget(target);
            String cmdStr = "";
            String r_id = "";
            const char* req_id = doc["req_id"] | "";
            
            if (strlen(routine_id) > 0) { r_id = routine_id; cmdStr = String(routine_id); }
            else if (strlen(cmdAction) > 0) { r_id = cmdAction; cmdStr = String(cmdAction); }
            else if (strlen(action) > 0) { r_id = action; cmdStr = String(action); }
            cmdStr.toUpperCase();
            
            if (cmdStr.length() > 0) {
              if (address >= 20) {
                Serial.printf("Roteando rotina/cmd '%s' para ESP Junior (Ardu %d) via UDP...\n", cmdStr.c_str(), address);
                udp.beginPacket(ESP2_IP, 8888);
                String payload;
                serializeJson(doc, payload);
                udp.print(payload);
                udp.endPacket();
              } else {
                last_req_id = String(req_id);
                last_routine_id = r_id;
                last_target = String(target);
                last_command_time = millis();
                last_client_num = num;
                
                Serial.printf("Encaminhando comando '%s' via RS485 para Arduino %d...\n", cmdStr.c_str(), address);
              
              // Limpa buffer RS485
              while (RS485.available()) { RS485.read(); }
              
              int argVal = -1;
              if (doc.containsKey("angle")) {
                argVal = doc["angle"];
              } else if (doc.containsKey("value")) {
                argVal = doc["value"];
              } else if (doc.containsKey("time")) {
                argVal = doc["time"];
              } else if (doc.containsKey("duration")) {
                argVal = doc["duration"];
              }

              // Envia
              digitalWrite(RE_DE_PIN, HIGH);
              delayMicroseconds(500);
              if (argVal != -1) {
                RS485.printf("%s %d %d\n", cmdStr.c_str(), address, argVal);
              } else {
                RS485.printf("%s %d\n", cmdStr.c_str(), address);
              }
              RS485.flush();
              delayMicroseconds(1500);
              digitalWrite(RE_DE_PIN, LOW);
              
              // SWEEP/RUN/TEST_ALL/RUN_CCW: resposta final chega de forma assincrona via loop() RS485 handler
              // Para outros comandos aguarda de forma sincrona (600ms)
              bool isLongCmd = (
                cmdStr.equalsIgnoreCase("SWEEP") ||
                cmdStr.equalsIgnoreCase("RUN") ||
                cmdStr.equalsIgnoreCase("RUN_CCW") ||
                cmdStr.equalsIgnoreCase("TEST_ALL")
              );

              if (!isLongCmd) {
                unsigned long sendTime = millis();
                bool gotReport = false;
                String response = "";

                while (millis() - sendTime < 600) {
                if (RS485.available()) {
                  char c = RS485.read();
                  if (c == '\n') {
                    response.trim();
                    Serial.println("RS485 Recv: " + response);
                    if (response.startsWith("REPORT") || response.startsWith("SUCCESS") || response.startsWith("ERROR")) {
                      gotReport = true;
                      break;
                    }
                    response = "";
                  } else if ((unsigned char)c >= 32 && (unsigned char)c <= 126) {
                    response += c;
                  }
                }
                delay(1);
              }
              
                  if (gotReport) {
                    unsigned long elapsed = millis() - sendTime;
                    String status = "OK";
                    if (response.indexOf("ERROR") >= 0) status = "ERROR";
                    
                    // Parsear dados adicionais (key=value)
                    String dataJson = "";
                    int firstSpace = response.indexOf(' ');
                    int secondSpace = -1;
                    if (firstSpace >= 0) {
                      secondSpace = response.indexOf(' ', firstSpace + 1);
                    }
                    int dataStart = -1;
                    if (secondSpace >= 0) {
                      int thirdSpace = response.indexOf(' ', secondSpace + 1);
                      if (thirdSpace >= 0) dataStart = thirdSpace + 1;
                    } else if (firstSpace >= 0) {
                      dataStart = firstSpace + 1;
                    }
                    
                    if (dataStart >= 0 && dataStart < response.length()) {
                      String dataStr = response.substring(dataStart);
                      dataStr.trim();
                      int pos = 0;
                      bool first = true;
                      while (pos < dataStr.length()) {
                        int nextSpace = dataStr.indexOf(' ', pos);
                        if (nextSpace < 0) nextSpace = dataStr.length();
                        String pair = dataStr.substring(pos, nextSpace);
                        pair.trim();
                        int eq = pair.indexOf('=');
                        if (eq >= 0) {
                          String key = pair.substring(0, eq);
                          String val = pair.substring(eq + 1);
                          if (!first) dataJson += ",";
                          bool isNumber = true;
                          if (val.length() == 0) isNumber = false;
                          for(int k=0; k<val.length(); k++) {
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
                        pos = nextSpace + 1;
                      }
                    }
                    
                    String dataPart = "";
                    if (dataJson.length() > 0) {
                      dataPart = ",\"data\":{" + dataJson + "}";
                    }
                    
                    String resp = "{\"type\":\"report\",\"req_id\":\"" + String(req_id) + "\",\"routine_id\":\"" + r_id + "\",\"device_id\":\"" + String(target) + "\",\"status\":\"" + status + "\",\"exec_ms\":" + String(elapsed) + dataPart + "}";
                    enviarResposta(num, resp);
                    // Limpa rastreamento assincrono pois ja respondemos
                    last_req_id = "";
                  } else {
                    Serial.printf("Arduino %d timeout no comando %s\n", address, cmdStr.c_str());
                    String resp = "{\"type\":\"report\",\"req_id\":\"" + String(req_id) + "\",\"routine_id\":\"" + r_id + "\",\"device_id\":\"" + String(target) + "\",\"status\":\"ERROR\",\"message\":\"Sem resposta do Arduino no barramento RS485\"}";
                    enviarResposta(num, resp);
                    last_req_id = "";
                  }
                } // fim !isLongCmd — SWEEP/RUN sera respondido pelo handler assincrono
              } // fim else (address < 4)
            } // fim se cmdStr.length > 0
          } // fim else (Arduino Slave)
        } // fim else (geral)
      }
    } else {
      // Se deu erro no parse JSON, é um comando RAW para o Slave (ex: "BLINK 0x01")
      String rawCmd = "";
      for(size_t i = 0; i < length; i++) {
        rawCmd += (char)payload[i];
      }
      
      Serial.println("Recebeu RAW, repassando via RS485: " + rawCmd);
      
      digitalWrite(RE_DE_PIN, HIGH);
      delayMicroseconds(500);
      RS485.println(rawCmd);
      RS485.flush(); // Espera enviar tudo
      delayMicroseconds(1500);
      digitalWrite(RE_DE_PIN, LOW);
    }
  }
}
