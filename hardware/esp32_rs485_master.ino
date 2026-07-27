// ESP32 RS485 MASTER - BLINK COM DELAY
#define RS485_CONTROL_PIN 4
#define LED_PIN 2
#define RXD2 16
#define TXD2 17

void setup() {
  Serial.begin(115200);
  Serial2.begin(9600, SERIAL_8N1, RXD2, TXD2);
  pinMode(RS485_CONTROL_PIN, OUTPUT);
  pinMode(LED_PIN, OUTPUT);
  digitalWrite(RS485_CONTROL_PIN, LOW); // Modo recepção
  Serial.println("ESP32 MASTER: Pronto.");
}

void loop() {
  // 1. Enviar ordem de blink
  digitalWrite(RS485_CONTROL_PIN, HIGH); // Fala
  delay(10);
  Serial2.print('B');
  Serial2.flush();
  digitalWrite(RS485_CONTROL_PIN, LOW); // Escuta
  Serial.println("Ordem 'B' enviada ao Arduino...");

  // 2. Aguardar o feedback 'K'
  unsigned long startWait = millis();
  bool feedbackReceived = false;

  while (millis() - startWait < 5000) { // Espera até 5 segundos (pro Arduino dar os 2s dele)
    if (Serial2.available()) {
      char res = Serial2.read();
      if (res == 'K') {
        Serial.println("Feedback 'K' recebido! Minha vez de piscar.");
        digitalWrite(LED_PIN, HIGH);
        delay(500);
        digitalWrite(LED_PIN, LOW);
        feedbackReceived = true;
        break;
      }
    }
  }

  if (!feedbackReceived) {
    Serial.println("Tempo esgotado: Sem resposta do Arduino.");
  }

  delay(3000); // Pausa antes de reiniciar o ciclo
}
