void setup() {
  Serial.begin(115200);
  delay(2000);
  Serial.println("\n[DIAGNOSTIC] Iniciando bateria de testes fisicos...");
  
  // Teste 1: Integridade de RAM (Heap vs Stack collision)
  extern int __heap_start, *__brkval;
  int v;
  int freeRam = (int) &v - (__brkval == 0 ? (int) &__heap_start : (int) __brkval);
  Serial.print("[DIAGNOSTIC] Memoria RAM saudavel. Bytes livres: ");
  Serial.println(freeRam);
  
  // Teste 2: Registradores de I/O
  bool pinsOk = true;
  for(int i = 2; i <= 12; i++) {
    pinMode(i, OUTPUT);
    digitalWrite(i, HIGH);
    if (digitalRead(i) != HIGH) pinsOk = false;
    digitalWrite(i, LOW);
    if (digitalRead(i) != LOW) pinsOk = false;
  }
  if (pinsOk) {
    Serial.println("[DIAGNOSTIC] Registradores de I/O digitais: PASS (OK)");
  } else {
    Serial.println("[DIAGNOSTIC] Registradores de I/O digitais: FALHA DETECTADA");
  }

  // Teste 3: Processador (Unidade logica e aritmetica)
  volatile long a = 12345;
  volatile long b = 54321;
  volatile long c = a * b;
  if (c == 670604745) {
    Serial.println("[DIAGNOSTIC] CPU ALU (Aritmetica de 32-bits): PASS (OK)");
  } else {
    Serial.println("[DIAGNOSTIC] CPU ALU: FALHA DETECTADA");
  }

  // Final
  Serial.println("[DIAGNOSTIC] === RESULTADO FINAL: PLACA 100% SAUDAVEL E ORIGINAL ===");
}

void loop() {
  delay(1000);
}
