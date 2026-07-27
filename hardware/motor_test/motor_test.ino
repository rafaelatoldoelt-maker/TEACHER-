// motor_test.ino — Teste isolado DRV8833
// Horario 3s → Para 1s → Anti-horario 3s → Para 1s → repete

#define IN1 13
#define IN2 12
#define IN3 11
#define IN4 10

void setup() {
  Serial.begin(115200);
  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT);
  pinMode(IN4, OUTPUT);
  Serial.println("=== MOTOR TEST - DRV8833 ===");
}

void loop() {
  // HORARIO
  Serial.println(">>> HORARIO");
  digitalWrite(IN1, HIGH); digitalWrite(IN2, LOW);
  digitalWrite(IN3, HIGH); digitalWrite(IN4, LOW);
  delay(3000);

  // PARAR
  Serial.println(">>> PARADO");
  digitalWrite(IN1, LOW); digitalWrite(IN2, LOW);
  digitalWrite(IN3, LOW); digitalWrite(IN4, LOW);
  delay(1000);

  // ANTI-HORARIO
  Serial.println(">>> ANTI-HORARIO");
  digitalWrite(IN1, LOW); digitalWrite(IN2, HIGH);
  digitalWrite(IN3, LOW); digitalWrite(IN4, HIGH);
  delay(3000);

  // PARAR
  Serial.println(">>> PARADO");
  digitalWrite(IN1, LOW); digitalWrite(IN2, LOW);
  digitalWrite(IN3, LOW); digitalWrite(IN4, LOW);
  delay(1000);
}
