/*
 * ============================================================
 *  ESP_Junior_RS485.ino (Co-Master / Master Junior)
 * ============================================================
 *  Código ENXUTO:
 *  - Sem WiFi WebSockets (economia gigantesca de Flash e RAM)
 *  - Sem ArduinoJson
 *  - Usa apenas ESP-NOW para receber do ESP32-1 (Master)
 *  - Controla diretamente Arduinos 4, 5 e 6 via RS485
 * ============================================================
 */

#include <Arduino.h>
#include <WiFi.h>
#include <esp_now.h>

// Pinos e Configurações
#define ARDUINO_BAUD     9600
#define ARDUINO_RX_PIN   16      // RO do MAX485
#define ARDUINO_TX_PIN   17      // DI do MAX485
#define RE_DE_PIN        25      // Controle de Direção do RS485
#define STATUS_LED_PIN   2       // LED da placa
#define ARD_TIMEOUT_MS   3000    // Tempo máx de espera pela resposta do Arduino

// Endereço de Broadcast para enviar respostas a qualquer Master que solicitou
uint8_t masterMacAddr[] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};

volatile bool commandReceived = false;
char incomingCmd[128] = "";

// ── Callback quando recebe comando do Master ──
void onDataReceived(const esp_now_recv_info_t* recvInfo, const uint8_t* data, int len) {
  if (len < (int)sizeof(incomingCmd)) {
    memcpy(incomingCmd, data, len);
    incomingCmd[len] = '\0';
    commandReceived = true;
  }
}

// ── Rotina para Enviar no RS485 ──
void rs485Send(const char* msg) {
  digitalWrite(RE_DE_PIN, HIGH);   // Habilita Transmissão (TX)
  delayMicroseconds(500);          // Tempo para estabilizar
  Serial2.println(msg);
  Serial2.flush();                 // Aguarda fim do envio
  digitalWrite(RE_DE_PIN, LOW);    // Volta para Recepção (RX)
}

void setup() {
  Serial.begin(115200);
  Serial2.begin(ARDUINO_BAUD, SERIAL_8N1, ARDUINO_RX_PIN, ARDUINO_TX_PIN);

  pinMode(RE_DE_PIN, OUTPUT);
  digitalWrite(RE_DE_PIN, LOW);    // Inicia ouvindo o barramento

  pinMode(STATUS_LED_PIN, OUTPUT);
  digitalWrite(STATUS_LED_PIN, LOW);

  // Inicializa WiFi em modo Station para o ESP-NOW
  WiFi.mode(WIFI_STA);
  WiFi.disconnect();

  if (esp_now_init() != ESP_OK) {
    Serial.println("ERRO: Falha ao iniciar ESP-NOW");
    while(true) { delay(100); }
  }

  esp_now_register_recv_cb(onDataReceived);

  // Registra o peer de Broadcast
  esp_now_peer_info_t peerInfo = {};
  memcpy(peerInfo.peer_addr, masterMacAddr, 6);
  peerInfo.channel = 0;
  peerInfo.encrypt = false;
  esp_now_add_peer(&peerInfo);

  // Pisca 3 vezes para indicar pronto
  for(int i=0; i<3; i++) {
    digitalWrite(STATUS_LED_PIN, HIGH); delay(150);
    digitalWrite(STATUS_LED_PIN, LOW);  delay(150);
  }

  Serial.println("=== CO-MASTER / JUNIOR PRONTO (MODO ESP-NOW ENXUTO) ===");
}

void loop() {
  if (commandReceived) {
    commandReceived = false;
    bool isPingOrBlink = (strstr(incomingCmd, "PING") != NULL || strstr(incomingCmd, "BLINK") != NULL);
    if (isPingOrBlink) {
      digitalWrite(STATUS_LED_PIN, HIGH);
    }
    
    Serial.print("[JUNIOR] Comando recebido do Master: ");
    Serial.println(incomingCmd);

    // 1. Repassa o comando idêntico para a rede RS485
    rs485Send(incomingCmd);
    
    // 2. Aguarda resposta dos Arduinos 4, 5 ou 6
    char resp[128] = "";
    uint16_t idx = 0;
    uint32_t t = millis();
    bool gotResp = false;
    
    while(millis() - t < ARD_TIMEOUT_MS) {
      while(Serial2.available() && idx < sizeof(resp)-1) {
        char c = Serial2.read();
        if (c == '\n') {
          resp[idx] = '\0';
          if(idx > 1) { // Ignora linhas em branco
            gotResp = true;
            break;
          }
        } else if (c != '\r') {
          if ((unsigned char)c >= 32 && (unsigned char)c <= 126) {
            resp[idx++] = c;
          }
        }
      }
      if(gotResp) break;
    }
    
    // 3. Se não houver resposta, gera um timeout
    if(!gotResp) {
      strcpy(resp, "ERROR ARD_TIMEOUT via JUNIOR");
    }
    
    Serial.print("[JUNIOR] Devolvendo resposta ao Master: ");
    Serial.println(resp);

    // 4. Devolve a resposta ao ESP32-1 (Master)
    esp_now_send(masterMacAddr, (uint8_t*)resp, strlen(resp)+1);
    
    if (isPingOrBlink) {
      digitalWrite(STATUS_LED_PIN, LOW);
    }
  }
}
