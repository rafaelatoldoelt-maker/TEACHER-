// ARDUINO RS485 SLAVE - BLINK COM 2S DELAY
#include <SoftwareSerial.h>

#define RS485_CONTROL_PIN 10
#define LED_PIN 13 
#define RX_PIN 7
#define TX_PIN 8

SoftwareSerial RS485Serial(RX_PIN, TX_PIN);

void setup() {
  Serial.begin(9600);
  RS485Serial.begin(9600);
  pinMode(RS485_CONTROL_PIN, OUTPUT);
  pinMode(LED_PIN, OUTPUT);
  digitalWrite(RS485_CONTROL_PIN, LOW); // Modo recepção
  Serial.println("ARDUINO SLAVE: Aguardando mestre...");
}

void loop() {
  if (RS485Serial.available()) {
    char cmd = RS485Serial.read();
    
    if (cmd == 'B') {
      Serial.println("Mestre mandou piscar!");
      digitalWrite(LED_PIN, HIGH);
      delay(500);
      digitalWrite(LED_PIN, LOW);
      
      // AGUARDA 2 SEGUNDOS ANTES DE RESPONDER
      Serial.println("Aguardando 2 segundos para responder...");
      delay(2000);
      
      // Envia o feedback 'K'
      digitalWrite(RS485_CONTROL_PIN, HIGH); // Modo fala
      delay(10);
      RS485Serial.print('K');
      RS485Serial.flush();
      digitalWrite(RS485_CONTROL_PIN, LOW); // Volta a escutar
      Serial.println("Feedback 'K' enviado.");
    }
  }
}
