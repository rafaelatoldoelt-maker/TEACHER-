// Teste Isolado do Motor DC com Driver DRV8833 - VERSÃO COM PARTIDA SUAVE (PWM)
//
// Alguns motores DC puxam muita corrente ao serem ligados subitamente em 100% (HIGH).
// Isso ativa a proteção de sobrecorrente do DRV8833, cortando a energia na mesma hora
// (o motor não gira ou dá apenas um "estalo").
// 
// Esta versão do código usa "Soft Start" (aceleração progressiva via PWM)
// para evitar desarmar a proteção de hardware do DRV8833.

#define IN1 9
#define IN2 10
#define IN3 11
#define IN4 12

void setup() {
  Serial.begin(115200);
  Serial.println("=== TESTE DRV8833 (PARTIDA SUAVE PWM) INICIADO ===");

  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT);
  pinMode(IN4, OUTPUT);

  digitalWrite(IN1, LOW);
  digitalWrite(IN2, LOW);
  digitalWrite(IN3, LOW);
  digitalWrite(IN4, LOW);
  
  delay(2000);
}

void loop() {
  Serial.println("Acelerando: SENTIDO HORÁRIO...");
  digitalWrite(IN2, LOW);
  digitalWrite(IN4, LOW);
  
  // Acelera de 0 a 255 gradativamente
  for (int pwm = 0; pwm <= 255; pwm += 5) {
    analogWrite(IN1, pwm);
    analogWrite(IN3, pwm);
    delay(20); // rampa de ~1 segundo
  }
  
  Serial.println("Velocidade máxima (Horário) por 4 segundos");
  delay(4000);

  Serial.println("Desacelerando...");
  for (int pwm = 255; pwm >= 0; pwm -= 5) {
    analogWrite(IN1, pwm);
    analogWrite(IN3, pwm);
    delay(20);
  }
  
  digitalWrite(IN1, LOW);
  digitalWrite(IN3, LOW);
  delay(1000); // Pausa

  Serial.println("Acelerando: SENTIDO ANTI-HORÁRIO...");
  digitalWrite(IN1, LOW);
  digitalWrite(IN3, LOW);
  
  // Acelera de 0 a 255 gradativamente no sentido inverso
  for (int pwm = 0; pwm <= 255; pwm += 5) {
    analogWrite(IN2, pwm);
    analogWrite(IN4, pwm);
    delay(20); // rampa de ~1 segundo
  }

  Serial.println("Velocidade máxima (Anti-Horário) por 4 segundos");
  delay(4000);

  Serial.println("Desacelerando...");
  for (int pwm = 255; pwm >= 0; pwm -= 5) {
    analogWrite(IN2, pwm);
    analogWrite(IN4, pwm);
    delay(20);
  }
  
  digitalWrite(IN2, LOW);
  digitalWrite(IN4, LOW);
  delay(1000); // Pausa
}
