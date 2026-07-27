// DiagESP - Código mínimo para testar a transmissão do ESP32 para o Arduino

#define RE_DE_PIN 4
#define RS485_RX 16
#define RS485_TX 17

HardwareSerial RS485(2);

void setup() {
  Serial.begin(115200);
  
  pinMode(RE_DE_PIN, OUTPUT);
  digitalWrite(RE_DE_PIN, LOW); // Começa ouvindo
  
  RS485.begin(9600, SERIAL_8N1, RS485_RX, RS485_TX);
  
  Serial.println("=== TESTE DE CONEXÃO RS-485 (ESP MASTER) ===");
  Serial.println("Vou mandar um PING a cada 2 segundos.");
}

void loop() {
  Serial.println("Enviando PING...");
  
  // Muda para modo Transmissão
  digitalWrite(RE_DE_PIN, HIGH);
  RS485.println("PING");
  RS485.flush();
  delay(2);
  
  // Volta para modo Recepção
  digitalWrite(RE_DE_PIN, LOW);
  
  // Espera por resposta (PONG) do Arduino
  unsigned long t = millis();
  bool respondeu = false;
  String resposta = "";
  
  while (millis() - t < 500) {
    if (RS485.available()) {
      char c = RS485.read();
      if (c == '\n') {
        resposta.trim();
        if (resposta == "PONG") {
          respondeu = true;
          break;
        }
      } else {
        resposta += c;
      }
    }
  }
  
  if (respondeu) {
    Serial.println("✅ SUCESSO! O Arduino recebeu o PING e devolveu PONG!");
  } else {
    Serial.println("❌ FALHA! Nenhuma resposta do Arduino.");
    if (resposta.length() > 0) {
      Serial.println("Mas recebi algum lixo no cabo: " + resposta);
    }
  }
  
  delay(2000);
}
