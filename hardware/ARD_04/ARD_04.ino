// ARD_04 — Arduino Slave (Arduino 4)
// Pisca o LED 13 continuamente por 2 SEGUNDOS INTEIROS (2000ms) ao receber sinal

const int INPUT_A1 = A1;
const int INPUT_A2 = A2;

void setup() {
  Serial.begin(115200);
  pinMode(INPUT_A1, INPUT);
  pinMode(INPUT_A2, INPUT);
  pinMode(LED_BUILTIN, OUTPUT);
  digitalWrite(LED_BUILTIN, LOW);
  Serial.println(F("=== ARD_04 PRONTO — Monitorando A1 e A2 ==="));
}

void piscar2Segundos() {
  Serial.println(F("[ARD_04] Sinal detectado! Piscando por 2 SEGUNDOS..."));
  unsigned long start = millis();
  while (millis() - start < 2000) {
    digitalWrite(LED_BUILTIN, HIGH);
    delay(150);
    digitalWrite(LED_BUILTIN, LOW);
    delay(150);
  }
}

void loop() {
  bool sigA1 = (digitalRead(INPUT_A1) == HIGH || analogRead(INPUT_A1) > 250);
  bool sigA2 = (digitalRead(INPUT_A2) == HIGH || analogRead(INPUT_A2) > 250);

  if (sigA1 || sigA2 || Serial.available()) {
    while (Serial.available()) Serial.read();
    piscar2Segundos();
    // Aguarda o sinal baixar antes de aceitar novo disparo
    delay(500);
  }
}
