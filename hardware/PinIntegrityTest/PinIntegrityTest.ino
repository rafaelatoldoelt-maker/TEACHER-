// Teste de Integridade de Pinos do Arduino (Digital, Analógico e Energia)
// IMPORTANTE: Desconecte todos os fios e sensores do Arduino antes de rodar este teste!
// Deixe apenas o cabo USB ligado no notebook.

long readVcc() {
  #if defined(__AVR_ATmega328P__) || defined(__AVR_ATmega168__)
    ADMUX = _BV(REFS0) | _BV(MUX3) | _BV(MUX2) | _BV(MUX1);
  #elif defined(__AVR_ATmega32U4__) || defined(__AVR_ATmega32U4) || defined(__AVR_AT90USB1286__)
    ADMUX = _BV(REFS0) | _BV(MUX4) | _BV(MUX3) | _BV(MUX2) | _BV(MUX1);
    ADCSRB = 0;
  #elif defined(__AVR_ATmega1280__) || defined(__AVR_ATmega2560__)
    ADMUX = _BV(REFS0) | _BV(MUX4) | _BV(MUX3) | _BV(MUX2) | _BV(MUX1);
  #endif
  delay(2);
  ADCSRA |= _BV(ADSC);
  while (bit_is_set(ADCSRA,ADSC));
  uint8_t low  = ADCL;
  uint8_t high = ADCH;
  long result = (high<<8) | low;
  result = 1125300L / result; // Vcc em mV (1.1 * 1023 * 1000)
  return result;
}

const int pinsToTest[] = {2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, A0, A1, A2, A3, A4, A5};
const int numPins = sizeof(pinsToTest) / sizeof(pinsToTest[0]);
bool isStuckGnd[numPins];

void setup() {
  Serial.begin(115200);
  while (!Serial);
  delay(1000);
  
  Serial.println("\n==============================================");
  Serial.println("   RELATORIO DE INTEGRIDADE DO ARDUINO        ");
  Serial.println("==============================================");
  
  // 1. Teste de Energia (VCC)
  float vcc = readVcc() / 1000.0;
  Serial.print("1. Tensao VCC Interna: ");
  Serial.print(vcc);
  Serial.println(" V");
  if (vcc > 4.75 && vcc < 5.25) {
    Serial.println("   [STATUS VCC]: OK (Estavel em ~5V)");
  } else if (vcc < 4.0) {
    Serial.println("   [STATUS VCC]: FALHA CRITICA (Regulador danificado ou USB sobrecarregada!)");
  } else {
    Serial.println("   [STATUS VCC]: ALERTA (Tensao fora da faixa ideal)");
  }
  
  Serial.println("----------------------------------------------");
  Serial.println("2. Analise de Pinos Individuais (Desconectados)");
  Serial.println("   Procurando pinos queimados, travados em GND ou em curto.");
  
  // Configura todos como INPUT_PULLUP
  for (int i = 0; i < numPins; i++) {
    pinMode(pinsToTest[i], INPUT_PULLUP);
    isStuckGnd[i] = false;
  }
  delay(100);
  
  // Teste 2a: Stuck-at-GND
  Serial.println("\n[ETAPA A] Verificando pinos presos em GND (Stuck-at-GND)...");
  bool stuckGndFound = false;
  for (int i = 0; i < numPins; i++) {
    int p = pinsToTest[i];
    if (digitalRead(p) == LOW) {
      Serial.print("   [FALHA]: Pino ");
      printPinName(p);
      Serial.println(" esta travado em LOW (curto com GND ou pino queimado).");
      isStuckGnd[i] = true;
      stuckGndFound = true;
    }
  }
  if (!stuckGndFound) {
    Serial.println("   -> Sucesso: Nenhum pino travado em GND.");
  }
  
  // Teste 2b: Teste de Curto entre pinos
  Serial.println("\n[ETAPA B] Verificando curto-circuito entre pinos...");
  bool shortFound = false;
  for (int i = 0; i < numPins; i++) {
    int p = pinsToTest[i];
    
    // Ignora se o próprio pino já está quebrado em GND
    if (isStuckGnd[i]) continue;
    
    // Configura p como OUTPUT LOW
    pinMode(p, OUTPUT);
    digitalWrite(p, LOW);
    delay(5);
    
    // Le todos os outros pinos (que estao como INPUT_PULLUP)
    for (int j = 0; j < numPins; j++) {
      int other = pinsToTest[j];
      if (other == p) continue;
      if (isStuckGnd[j]) continue; // ignora quem já está em curto com GND
      
      if (digitalRead(other) == LOW) {
        Serial.print("   [FALHA]: Curto detectado entre o pino ");
        printPinName(p);
        Serial.print(" e o pino ");
        printPinName(other);
        Serial.println("!");
        shortFound = true;
      }
    }
    
    // Restaura p para INPUT_PULLUP
    pinMode(p, INPUT_PULLUP);
    delay(5);
  }
  if (!shortFound) {
    Serial.println("   -> Sucesso: Nenhum curto-circuito entre pinos detectado.");
  }

  // Teste 3: Analise dos Pinos Analogicos
  Serial.println("----------------------------------------------");
  Serial.println("3. Teste dos Conversores Analogicos (Leitura Flutuante)");
  Serial.println("   (Nota: Com pinos desconectados, os valores devem flutuar aleatoriamente)");
  for (int i = A0; i <= A5; i++) {
    pinMode(i, INPUT); // Entrada pura
    delay(5);
    int val = analogRead(i);
    Serial.print("   Canal ");
    printPinName(i);
    Serial.print(": Valor = ");
    Serial.print(val);
    if (val == 0 || val == 1023) {
      Serial.println(" [ALERTA: Travado nas extremidades]");
    } else {
      Serial.println(" [OK: Flutuando]");
    }
  }
  
  Serial.println("\n==============================================");
  Serial.println("   FIM DO TESTE DE INTEGRIDADE                ");
  Serial.println("==============================================");
}

void printPinName(int pin) {
  if (pin >= A0) {
    Serial.print("A");
    Serial.print(pin - A0);
  } else {
    Serial.print("D");
    Serial.print(pin);
  }
}

void loop() {
  // Mantém piscando o LED builtin para mostrar que a placa está viva
  digitalWrite(LED_BUILTIN, HIGH);
  delay(200);
  digitalWrite(LED_BUILTIN, LOW);
  delay(200);
}
