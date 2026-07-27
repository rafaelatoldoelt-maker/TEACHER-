#include <SoftwareSerial.h>

#define RE_DE_PIN 2
#define RO_PIN 3      // RX
#define DI_PIN 4      // TX

SoftwareSerial rs485(RO_PIN, DI_PIN);

void setup() {
  Serial.begin(115200);
  delay(1000);
  Serial.println("=== TESTE RS485 ARDUINO - RESPONDEDOR ===");
  
  pinMode(RE_DE_PIN, OUTPUT);
  digitalWrite(RE_DE_PIN, LOW); // Modo Receptor por padrão
  
  pinMode(LED_BUILTIN, OUTPUT);
  digitalWrite(LED_BUILTIN, LOW);
  
  rs485.begin(9600);
  Serial.println("Aguardando PING a 9600 baud...");
}

void loop() {
  if (rs485.available()) {
    String msg = rs485.readStringUntil('\n');
    msg.trim();
    if (msg.length() > 0) {
      Serial.print("Recebido do ESP32: ");
      Serial.println(msg);
      
      // Pisca LED local indicando recepção
      digitalWrite(LED_BUILTIN, HIGH);
      delay(100);
      digitalWrite(LED_BUILTIN, LOW);
      
      if (msg.indexOf("PING") >= 0) {
        delay(50); // Aguarda o ESP32 entrar em modo de recepção
        
        // Envia resposta PONG_ARD
        digitalWrite(RE_DE_PIN, HIGH); // Ativa Transmissão
        delay(5);
        rs485.println("PONG_ARD");
        rs485.flush();
        delay(10);
        digitalWrite(RE_DE_PIN, LOW);  // Retorna para modo de recepção
        
        Serial.println("Resposta PONG_ARD enviada!");
      }
    }
  }
}
