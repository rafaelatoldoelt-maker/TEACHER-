// ArduinoRead - Teste de leitura do pino 4
#define READ_PIN 4

void setup() {
  Serial.begin(115200);
  pinMode(READ_PIN, INPUT_PULLUP); // Usa pullup para manter HIGH caso desconectado
  Serial.println("=== ARDUINO TESTE DE LEITURA INICIADO (PINO 4) ===");
}

void loop() {
  int val = digitalRead(READ_PIN);
  Serial.print("Arduino Pino 4 le: ");
  Serial.println(val == HIGH ? "HIGH (5V/Pullup)" : "LOW (GND)");
  delay(200);
}
