#define TRIG_PIN 8
#define ECHO_PIN 9

void setup() {
  Serial.begin(115200);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  digitalWrite(TRIG_PIN, LOW);
  Serial.println("=== TESTE DIRETOR SENSOR HC-SR04 ===");
}

void loop() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);
  
  long duration = pulseIn(ECHO_PIN, HIGH, 30000);
  int distance = duration * 0.034 / 2;
  
  Serial.print("Duração: ");
  Serial.print(duration);
  Serial.print(" us | Distancia: ");
  Serial.print(distance);
  Serial.println(" cm");
  
  delay(200);
}
