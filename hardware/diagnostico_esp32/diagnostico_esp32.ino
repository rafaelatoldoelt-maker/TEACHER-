#include <Arduino.h>

const int enablePins[] = {4, 5, 2, 12, 13, 14, 15, 18, 19, 21, 22};
const int numEnablePins = 11;

// Testando pinos invertidos no ESP32: RX = 17, TX = 16
#define RS485_RX 17
#define RS485_TX 16

HardwareSerial RS485(2);

void setup() {
  Serial.begin(115200);
  delay(1000);
  Serial.println("=== ESP32 TRANSMISSOR RS485 - PINOS INVERTIDOS (RX=17, TX=16) ===");
  
  RS485.begin(9600, SERIAL_8N1, RS485_RX, RS485_TX);
  
  // Configura todos os potenciais pinos RE/DE como OUTPUT
  for (int i = 0; i < numEnablePins; i++) {
    pinMode(enablePins[i], OUTPUT);
    digitalWrite(enablePins[i], LOW);
  }
}

void loop() {
  // Ativa todos os potenciais pinos de habilitação (HIGH)
  for (int i = 0; i < numEnablePins; i++) {
    digitalWrite(enablePins[i], HIGH);
  }
  delay(5); // Estabilização
  
  String msg = "PING 1\n";
  RS485.print(msg);
  RS485.flush();
  delay(10);
  
  // Desativa todos
  for (int i = 0; i < numEnablePins; i++) {
    digitalWrite(enablePins[i], LOW);
  }
  
  Serial.print("ESP32 enviou (via GPIO 16): ");
  Serial.print(msg);
  
  delay(500); // Envia a cada 500ms
}
