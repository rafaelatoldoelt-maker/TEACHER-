// ARD_03 — Escravo Arduino 3
// MANTÉM O LED 13 DESLIGADO POR PADRÃO.
// Pisca 2 segundos APENAS quando recebe um pulso HIGH real do ESP32 nos pinos A1 ou A2.

const int INPUT_A1 = A1;
const int INPUT_A2 = A2;

void setup() {
  Serial.begin(115200);
  
  // Configura pinos de entrada A1 e A2
  pinMode(INPUT_A1, INPUT);
  pinMode(INPUT_A2, INPUT);
  
  // Configura o LED 13 (LED_BUILTIN) e GARANTE QUE ELE COMEÇA DESLIGADO
  pinMode(LED_BUILTIN, OUTPUT);
  digitalWrite(LED_BUILTIN, LOW);
  
  Serial.println(F("=== ARD_03 PRONTO — LED 13 DESLIGADO (Esperando Sinal) ==="));
}

void piscar2Segundos() {
  Serial.println(F("[ARD_03] Pulso detectado! Piscando por 2 segundos..."));
  unsigned long inicio = millis();
  while (millis() - inicio < 2000) {
    digitalWrite(LED_BUILTIN, HIGH);
    delay(150);
    digitalWrite(LED_BUILTIN, LOW);
    delay(150);
  }
  // Garante que o LED 13 termina DESLIGADO
  digitalWrite(LED_BUILTIN, LOW);
}

void loop() {
  // Leitura digital estrita (evita ruídos analógicos estáticos)
  bool pinoA1 = (digitalRead(INPUT_A1) == HIGH);
  bool pinoA2 = (digitalRead(INPUT_A2) == HIGH);
  
  // Se receber comando USB ou sinal digital nos pinos A1/A2
  if (pinoA1 || pinoA2 || Serial.available()) {
    while (Serial.available()) Serial.read();
    piscar2Segundos();
    
    // Aguarda o sinal voltar a LOW para não repetir continuamente
    while (digitalRead(INPUT_A1) == HIGH || digitalRead(INPUT_A2) == HIGH) {
      digitalWrite(LED_BUILTIN, LOW);
      delay(50);
    }
  } else {
    // Garante que o LED 13 permanece 100% DESLIGADO
    digitalWrite(LED_BUILTIN, LOW);
  }
}
