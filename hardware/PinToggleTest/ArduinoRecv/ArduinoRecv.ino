// ArduinoRecv - Receptor RS485 Puro
#include <SoftwareSerial.h>

#define RO_PIN     5   // RX
#define DI_PIN     3   // TX
#define RE_DE_PIN  2   // Direção

SoftwareSerial RS485(RO_PIN, DI_PIN);

void setup() {
  Serial.begin(115200);
  RS485.begin(9600);
  
  pinMode(RE_DE_PIN, OUTPUT);
  digitalWrite(RE_DE_PIN, LOW); // Mantém o MAX485 sempre em modo de Recepção (RX)
  
  Serial.println("=== ARDUINO RECEPTOR RS485 PURO INICIADO ===");
  Serial.println("Pinos: RO=5 (RX), DI=3, RE/DE=2 (LOW)");
}

void loop() {
  while (RS485.available()) {
    char c = (char)RS485.read();
    Serial.print("[RS485 RX] ");
    Serial.print((int)c);
    Serial.print(" ('");
    if (c >= 32 && c <= 126) {
      Serial.print(c);
    } else {
      Serial.print(".");
    }
    Serial.println("')");
  }
}
