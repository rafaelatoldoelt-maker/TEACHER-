int lastStateD[14];
int lastStateA[6];

void setup() {
  Serial.begin(115200);
  
  // Configura todos os pinos como entrada com resistor pull-up ativado
  // Isso evita leituras "fantasmas" (flutuantes) e é seguro para a maioria dos sensores e relés.
  for (int i = 2; i <= 13; i++) {
    pinMode(i, INPUT_PULLUP);
    lastStateD[i] = digitalRead(i);
  }
  for (int i = A0; i <= A5; i++) {
    pinMode(i, INPUT_PULLUP);
    lastStateA[i - A0] = digitalRead(i);
  }
  
  Serial.println("\n=== MODO DIAGNOSTICO DA EMPACOTADORA INICIADO ===");
  Serial.println("-> Monitorando todos os pinos...");
  Serial.println("-> Mexa na maquina (aperte botoes, mova sensores, fim de curso) para ver os pinos reagindo aqui!");
  Serial.println("-> Para testar saidas (motores/reles), digite no monitor serial:");
  Serial.println("   ON <pino>   (ex: ON 5)");
  Serial.println("   OFF <pino>  (ex: OFF 5)");
  Serial.println("   PULSE <pino> (pulso rapido de meio segundo)");
  Serial.println("=================================================");
}

void loop() {
  // Verifica mudanças nos pinos digitais
  for (int i = 2; i <= 13; i++) {
    // Ignoramos os pinos 0 e 1 porque são do Serial (RX/TX do cabo USB)
    int state = digitalRead(i);
    if (state != lastStateD[i]) {
      delay(50); // debounce para botoes não "quicarem"
      state = digitalRead(i);
      if (state != lastStateD[i]) {
        Serial.print("[SENSOR DETECTADO] Pino Digital D");
        Serial.print(i);
        Serial.print(" mudou para: ");
        Serial.println(state == HIGH ? "HIGH (Aberto/Solto)" : "LOW (Fechado/Pressionado)");
        lastStateD[i] = state;
      }
    }
  }

  // Verifica mudanças nos pinos analógicos
  for (int i = A0; i <= A5; i++) {
    int state = digitalRead(i);
    if (state != lastStateA[i - A0]) {
      delay(50);
      state = digitalRead(i);
      if (state != lastStateA[i - A0]) {
        Serial.print("[SENSOR DETECTADO] Pino Analogico A");
        Serial.print(i - A0);
        Serial.print(" mudou para: ");
        Serial.println(state == HIGH ? "HIGH (Aberto/Solto)" : "LOW (Fechado/Pressionado)");
        lastStateA[i - A0] = state;
      }
    }
  }

  // Leitura de comandos via Monitor Serial para ativar saídas
  if (Serial.available()) {
    String cmd = Serial.readStringUntil('\n');
    cmd.trim();
    cmd.toUpperCase();
    
    if (cmd.startsWith("ON ")) {
      int pin = cmd.substring(3).toInt();
      pinMode(pin, OUTPUT);
      digitalWrite(pin, HIGH);
      Serial.print("[COMANDO] LIGANDO pino ");
      Serial.println(pin);
    } 
    else if (cmd.startsWith("OFF ")) {
      int pin = cmd.substring(4).toInt();
      pinMode(pin, OUTPUT);
      digitalWrite(pin, LOW);
      Serial.print("[COMANDO] DESLIGANDO pino ");
      Serial.println(pin);
      // Volta a ser input para manter a segurança do diagnóstico
      pinMode(pin, INPUT_PULLUP);
    }
    else if (cmd.startsWith("PULSE ")) {
      int pin = cmd.substring(6).toInt();
      pinMode(pin, OUTPUT);
      digitalWrite(pin, HIGH);
      Serial.print("[COMANDO] PULSO de 500ms no pino ");
      Serial.println(pin);
      delay(500);
      digitalWrite(pin, LOW);
      pinMode(pin, INPUT_PULLUP);
    }
  }
}
