// DiagARD - Código mínimo para diagnosticar transições nos pinos 3 e 4 do Arduino (RX/TX do SoftwareSerial)
#define PIN_3 3
#define PIN_4 4

int count3 = 0;
int count4 = 0;

void setup() {
  Serial.begin(115200);
  pinMode(PIN_3, INPUT_PULLUP);
  pinMode(PIN_4, INPUT_PULLUP);
  
  // Define todos os outros pinos digitais do Arduino como OUTPUT e LOW.
  // Isso garante que o pino RE_DE do MAX485 (seja ele o 2, 5, 6, etc.) seja forçado a LOW,
  // ativando obrigatoriamente o modo de RECEPÇÃO no chip do Arduino.
  for (int pin = 2; pin <= 13; pin++) {
    if (pin != PIN_3 && pin != PIN_4) {
      pinMode(pin, OUTPUT);
      digitalWrite(pin, LOW);
    }
  }
  
  Serial.println("\n=== DIAGNOSTICO DE PINOS ARDUINO (RS485 RX) COM FORCE-RECEIVE ===");
  Serial.println("Todos os pinos de controle de direção (2 a 13) foram forçados a LOW (Recepção).");
  Serial.println("Monitorando transicoes para LOW nos pinos 3 e 4...");
}

void loop() {
  // Se o pino 3 detectar transição para LOW (sinal de dados)
  if (digitalRead(PIN_3) == LOW) {
    count3++;
    Serial.print("[SINAL PINO 3] Qtd: "); Serial.println(count3);
    delay(50); // Evita inundação do buffer serial
  }
  
  // Se o pino 4 detectar transição para LOW (caso os pinos estejam invertidos)
  if (digitalRead(PIN_4) == LOW) {
    count4++;
    Serial.print("[SINAL PINO 4] Qtd: "); Serial.println(count4);
    delay(50);
  }
}
