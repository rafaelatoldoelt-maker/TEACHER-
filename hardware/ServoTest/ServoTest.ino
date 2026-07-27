#include <Servo.h>

Servo meuServo;
int pos = 0;

void setup() {
  Serial.begin(115200);
  Serial.println("=== TESTE DIRETO DE SERVO NO PINO 5 ===");
  Serial.println("Se o motor não girar, é problema no cabo ou fonte de energia!");
  
  // O pino que definimos no ARD_01 foi o 5
  meuServo.attach(5);
  
  // Vai pra posição 0 inicial
  meuServo.write(0);
  delay(1000);
}

void loop() {
  Serial.println("Indo de 0 a 180...");
  for (pos = 0; pos <= 180; pos += 1) { 
    meuServo.write(pos);
    delay(15);
  }
  
  delay(1000);
  
  Serial.println("Voltando de 180 a 0...");
  for (pos = 180; pos >= 0; pos -= 1) {
    meuServo.write(pos);
    delay(15);
  }
  
  delay(1000);
}
