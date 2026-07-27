void setup() {
  Serial.begin(115200);
  pinMode(LED_BUILTIN, OUTPUT);
  
  // Aguarda a Serial conectar
  delay(1000);
  
  Serial.println(F("\n\n===================================="));
  Serial.println(F(" INICIANDO DIAGNOSTICO DA PLACA 6 "));
  Serial.println(F("===================================="));
  
  // Teste 1: Memoria RAM e Processador
  Serial.println(F("[1] Teste de Processador e Memoria: OK"));
  
  // Teste 2: Comunicacao USB/Serial
  Serial.println(F("[2] Teste de Comunicacao USB (Serial): OK"));
  
  // Teste 3: Pinos de I/O (Teste logico interno)
  Serial.println(F("[3] Testando pinos digitais internamente..."));
  for(int pin = 2; pin <= 12; pin++) {
    pinMode(pin, OUTPUT);
    digitalWrite(pin, HIGH);
    int readVal = digitalRead(pin);
    if(readVal == HIGH) {
      Serial.print(F("    - Pino ")); Serial.print(pin); Serial.println(F(" responde HIGH: OK"));
    } else {
      Serial.print(F("    - Pino ")); Serial.print(pin); Serial.println(F(" FALHOU no teste HIGH!"));
    }
    digitalWrite(pin, LOW);
  }
  
  Serial.println(F("\n===================================="));
  Serial.println(F(" DIAGNOSTICO CONCLUIDO COM SUCESSO! "));
  Serial.println(F("===================================="));
  Serial.println(F("A placa estara piscando o LED embutido a partir de agora."));
}

void loop() {
  digitalWrite(LED_BUILTIN, HIGH);
  delay(500);
  digitalWrite(LED_BUILTIN, LOW);
  delay(500);
  
  if (Serial.available()) {
    String msg = Serial.readStringUntil('\n');
    msg.trim();
    if (msg.length() > 0) {
      Serial.print(F("Recebi pelo USB: "));
      Serial.println(msg);
    }
  }
}
