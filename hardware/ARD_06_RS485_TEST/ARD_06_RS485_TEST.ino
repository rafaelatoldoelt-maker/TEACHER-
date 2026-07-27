#include <SoftwareSerial.h>

#define RO_PIN    4
#define DI_PIN    3
#define RE_DE_PIN 2

SoftwareSerial RS485(RO_PIN, DI_PIN);

unsigned long lastTx = 0;

void setup() {
  Serial.begin(115200);
  RS485.begin(9600);
  
  pinMode(RE_DE_PIN, OUTPUT);
  digitalWrite(RE_DE_PIN, LOW); // RX Mode
  
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.println(F("=== ARD_06 TESTE MAX485 INICIADO ==="));
  Serial.println(F("Ouvindo a rede e enviando um PING a cada 2 segundos..."));
}

void loop() {
  // 1) OUVIR (RX Test): Imprime na porta USB (COM3) tudo o que ouvir do MAX485
  if (RS485.available()) {
    String msg = RS485.readStringUntil('\n');
    msg.trim();
    if (msg.length() > 0) {
      Serial.print(F("[OUVI NO RS485] "));
      Serial.println(msg);
      
      // Pisca LED indicando que recebeu algo
      digitalWrite(LED_BUILTIN, HIGH);
      delay(50);
      digitalWrite(LED_BUILTIN, LOW);
    }
  }
  
  // 2) FALAR (TX Test): Transmite uma mensagem pelo MAX485 a cada 2 segundos
  if (millis() - lastTx > 2000) {
    lastTx = millis();
    
    // Liga TX
    digitalWrite(RE_DE_PIN, HIGH);
    delay(2);
    
    RS485.println(F("Ola, aqui eh o Arduino 6 transmitindo!"));
    RS485.flush(); // Espera a transmissao acabar
    
    delay(2);
    // Desliga TX (Volta para RX)
    digitalWrite(RE_DE_PIN, LOW);
    
    Serial.println(F("[ENVIEI] Mensagem de teste transmitida para o MAX485!"));
    
    // Pisca LED indicando que enviou algo
    digitalWrite(LED_BUILTIN, HIGH);
    delay(50);
    digitalWrite(LED_BUILTIN, LOW);
  }
}
