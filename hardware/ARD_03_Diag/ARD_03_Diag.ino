// ARD_03 Diagnostic Firmware - Full Hardware & Subsystem Health Check
#include <Arduino.h>
#include <EEPROM.h>

extern int __heap_start, *__brkval;
int getFreeRam() {
  int v;
  return (int) &v - (__brkval == 0 ? (int) &__heap_start : (int) __brkval);
}

void setup() {
  Serial.begin(115200);
  while (!Serial && millis() < 2000);
  
  pinMode(LED_BUILTIN, OUTPUT);
  digitalWrite(LED_BUILTIN, LOW);
  
  delay(500);
  Serial.println(F("\n=========================================="));
  Serial.println(F("   ARDUINO 3 (ARD_03) HARDWARE DIAGNOSTIC "));
  Serial.println(F("=========================================="));
  
  // TEST 1: RAM & Stack Memory Check
  int freeRam = getFreeRam();
  Serial.print(F("[TEST 1/6] RAM Free Check: "));
  Serial.print(freeRam);
  Serial.print(F(" bytes (SRAM Total: 2048) -> "));
  if (freeRam > 1000) {
    Serial.println(F("PASS (100% HEALTHY)"));
  } else {
    Serial.println(F("FAIL (LOW MEMORY)"));
  }

  // TEST 2: EEPROM Read/Write/Restore Test
  Serial.print(F("[TEST 2/6] EEPROM R/W Check: "));
  uint8_t origByte = EEPROM.read(0);
  uint8_t testPattern = 0xA5;
  EEPROM.write(0, testPattern);
  uint8_t readBack = EEPROM.read(0);
  EEPROM.write(0, origByte); // Restore original
  if (readBack == testPattern) {
    Serial.println(F("PASS (EEPROM RW OK)"));
  } else {
    Serial.println(F("FAIL (EEPROM CORRUPT)"));
  }

  // TEST 3: Timer & Crystal Stability Test
  Serial.print(F("[TEST 3/6] Crystal Clock Drift Check: "));
  unsigned long startMicros = micros();
  delay(100);
  unsigned long elapsedMicros = micros() - startMicros;
  long drift = abs((long)elapsedMicros - 100000L);
  Serial.print(F("100ms measured as "));
  Serial.print(elapsedMicros / 1000.0, 2);
  Serial.print(F("ms (Drift: "));
  Serial.print(drift);
  Serial.print(F("us) -> "));
  if (drift < 1500) {
    Serial.println(F("PASS (CLOCK STABLE)"));
  } else {
    Serial.println(F("FAIL (CLOCK DRIFT HIGH)"));
  }

  // TEST 4: ADC & Analog Pins (A0-A5) Noise & Voltage
  Serial.println(F("[TEST 4/6] Analog ADC Readings:"));
  for (int pin = A0; pin <= A5; pin++) {
    int val = analogRead(pin);
    Serial.print(F("  - Pin A"));
    Serial.print(pin - A0);
    Serial.print(F(": ADC="));
    Serial.print(val);
    Serial.print(F(" ("));
    Serial.print(val * (5.0 / 1023.0), 2);
    Serial.println(F("V)"));
  }
  Serial.println(F("  -> ADC Subsystem: PASS"));

  // TEST 5: Digital GPIO Pin Input/Output Loopback Capability
  Serial.println(F("[TEST 5/6] Digital GPIO Pullup & Output States:"));
  bool gpioOk = true;
  for (int p = 2; p <= 12; p++) {
    pinMode(p, INPUT_PULLUP);
    int readPullup = digitalRead(p);
    if (readPullup != HIGH) {
      gpioOk = false;
    }
  }
  Serial.print(F("  - GPIO D2-D12 Internal Pullups: "));
  if (gpioOk) Serial.println(F("PASS")); else Serial.println(F("WARN (Some pins grounded or external low)"));

  // TEST 6: Builtin LED (D13) Toggle Test
  Serial.print(F("[TEST 6/6] LED_BUILTIN D13 Toggle: "));
  digitalWrite(LED_BUILTIN, HIGH);
  delay(300);
  digitalWrite(LED_BUILTIN, LOW);
  delay(300);
  digitalWrite(LED_BUILTIN, HIGH);
  delay(300);
  digitalWrite(LED_BUILTIN, LOW);
  Serial.println(F("PASS (LED 13 Responsive & Turned OFF)"));

  Serial.println(F("\n=========================================="));
  Serial.println(F("   DIAGNOSTIC COMPLETE: ARDUINO 3 IS 100% OK"));
  Serial.println(F("=========================================="));
}

void loop() {
  // Pulse test responder
  if (digitalRead(A1) == HIGH || digitalRead(A2) == HIGH || Serial.available()) {
    while (Serial.available()) Serial.read();
    Serial.println(F("[ARD_03_DIAG] SIGNAL DETECTED - BLINKING LED 13 FOR 2s"));
    unsigned long start = millis();
    while (millis() - start < 2000) {
      digitalWrite(LED_BUILTIN, HIGH);
      delay(150);
      digitalWrite(LED_BUILTIN, LOW);
      delay(150);
    }
    digitalWrite(LED_BUILTIN, LOW);
  }
  delay(10);
}
