// Teste Isolado do Sensor HC-SR04
// Este código testa APENAS o sensor, sem RS485, sem motor, sem relé.
// Abre o Monitor Serial em 115200 baud para ver as leituras.
//
// Pinagem: TRIG=5, ECHO=6

#define TRIG_PIN 5
#define ECHO_PIN 6

void setup() {
  Serial.begin(115200);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  
  digitalWrite(TRIG_PIN, LOW);
  delay(500);
  
  Serial.println("=== TESTE ISOLADO HC-SR04 ===");
  Serial.println("TRIG=5, ECHO=6");
  Serial.println("Leituras a cada 200ms:");
  Serial.println("----------------------------");
}

void loop() {
  // Disparo do pulso
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);
  
  // Leitura do eco (timeout 30ms = ~5 metros max)
  unsigned long duration = pulseIn(ECHO_PIN, HIGH, 30000);
  
  if (duration == 0) {
    Serial.println("SEM ECO (timeout) - Verifique fiacao!");
  } else {
    float distCm = duration * 0.034 / 2.0;
    Serial.print("Duracao: ");
    Serial.print(duration);
    Serial.print(" us  |  Distancia: ");
    Serial.print(distCm, 1);
    Serial.println(" cm");
  }
  
  delay(200);
}
