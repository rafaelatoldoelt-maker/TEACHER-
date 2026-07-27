// ESPWrite - Teste de oscilação do pino 2 (LED azul interno)
#include <Arduino.h>

#define TEST_PIN 2

void setup() {
  Serial.begin(115200);
  pinMode(TEST_PIN, OUTPUT);
  Serial.println("=== ESP32 TESTE DE OSCILACAO INICIADO (PINO 2) ===");
}

void loop() {
  digitalWrite(TEST_PIN, HIGH);
  Serial.println("ESP32: Enviando HIGH (Pino 2 - LED LIGADO)");
  delay(1000);
  
  digitalWrite(TEST_PIN, LOW);
  Serial.println("ESP32: Enviando LOW (Pino 2 - LED DESLIGADO)");
  delay(1000);
}
