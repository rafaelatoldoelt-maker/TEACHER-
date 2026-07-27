void setup() {
  Serial.begin(115200);
  
  pinMode(2, OUTPUT);
  pinMode(5, OUTPUT);
  pinMode(18, OUTPUT);
  pinMode(19, OUTPUT);

  Serial.println("\n\n[DIAG] ESP32 BOOT OK");
}

void loop() {
  // Teste em ALTA
  digitalWrite(2, HIGH);
  digitalWrite(5, HIGH);
  digitalWrite(18, HIGH);
  digitalWrite(19, HIGH);
  Serial.println("[DIAG] PINOS 2, 5, 18 e 19: HIGH (3.3V)");
  delay(1000);

  // Teste em BAIXA
  digitalWrite(2, LOW);
  digitalWrite(5, LOW);
  digitalWrite(18, LOW);
  digitalWrite(19, LOW);
  Serial.println("[DIAG] PINOS 2, 5, 18 e 19: LOW (0V)");
  delay(1000);
}
