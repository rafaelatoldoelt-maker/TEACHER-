// ESPSend - Transmissor RS485 Puro
#include <Arduino.h>

#define RXD2      17
#define TXD2      22
#define RE_DE_PIN  4

void setup() {
  Serial.begin(115200);
  Serial2.begin(9600, SERIAL_8N1, RXD2, TXD2);
  
  pinMode(RE_DE_PIN, OUTPUT);
  digitalWrite(RE_DE_PIN, HIGH); // Mantém o MAX485 sempre em modo de Transmissão (TX)
  
  Serial.println("=== ESP32 TRANSMISSOR RS485 PURO INICIADO ===");
  Serial.println("Pinos: TX=22, RX=17, RE/DE=4 (HIGH)");
}

void loop() {
  Serial.println("ESP32 RS485: Enviando 'TEST-PING'...");
  Serial2.println("TEST-PING");
  delay(1000);
}
