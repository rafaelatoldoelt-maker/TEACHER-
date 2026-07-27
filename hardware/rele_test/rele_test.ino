// Teste de rele - Detector de Reset / Brown-out
void setup() {
  Serial.begin(115200);
  
  pinMode(2, OUTPUT);
  pinMode(7, OUTPUT);
  pinMode(13, OUTPUT);

  // Mantem tudo desligado ao iniciar
  digitalWrite(2, LOW);
  digitalWrite(7, LOW);
  digitalWrite(13, LOW);

  // Mensagem inicial e pisca o LED L 3 vezes rapido
  Serial.println("=== BOOTING ARDUINO ===");
  for (int i = 0; i < 3; i++) {
    digitalWrite(13, HIGH);
    delay(100);
    digitalWrite(13, LOW);
    delay(100);
  }

  // Aguarda 3 segundos antes de acionar o rele
  delay(3000);
  Serial.println("=== INICIANDO ACIONAMENTO DO RELE ===");
}

void loop() {
  // Liga o rele (Pino 2 e 7) por 2 segundos
  Serial.println("Rele LIGADO...");
  digitalWrite(2, HIGH);
  digitalWrite(7, HIGH);
  digitalWrite(13, HIGH);
  delay(2000);

  // Desliga o rele por 3 segundos
  Serial.println("Rele DESLIGADO...");
  digitalWrite(2, LOW);
  digitalWrite(7, LOW);
  digitalWrite(13, LOW);
  delay(3000);
}
