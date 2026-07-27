#include <Arduino.h>
#include <WiFi.h>

#ifdef __cplusplus
extern "C" {
#endif
uint8_t temprature_sens_read();
#ifdef __cplusplus
}
#endif

#define STATUS_LED_PIN 2 // LED interno comum na maioria das placas ESP32 DevKit

void setup() {
  Serial.begin(115200);
  delay(1500);
  
  pinMode(STATUS_LED_PIN, OUTPUT);
  
  Serial.println("\n=======================================================");
  Serial.println("         DIAGNÓSTICO DE SAÚDE COMPLETO DO ESP32         ");
  Serial.println("=======================================================");
  
  // 1. Informações do Chip e CPU
  Serial.println("\n[1] ESPECIFICAÇÕES DO PROCESSADOR (CPU):");
  Serial.printf(" - Modelo do Chip: %s\n", ESP.getChipModel());
  Serial.printf(" - Revisão do Chip (Silicon): v%d\n", ESP.getChipRevision());
  Serial.printf(" - Cores do Processador: %d core(s)\n", ESP.getChipCores());
  Serial.printf(" - Frequência da CPU: %d MHz\n", ESP.getCpuFreqMHz());
  
  // 2. Saúde da Memória RAM e Flash
  Serial.println("\n[2] DIAGNÓSTICO DE MEMÓRIA:");
  Serial.printf(" - Memória Heap Total (RAM): %d bytes\n", ESP.getHeapSize());
  Serial.printf(" - Heap Livre Atual: %d bytes\n", ESP.getFreeHeap());
  Serial.printf(" - Heap Mínimo Livre Histórico: %d bytes\n", ESP.getMinFreeHeap());
  Serial.printf(" - Tamanho da Flash: %d bytes (%.2f MB)\n", ESP.getFlashChipSize(), (float)ESP.getFlashChipSize() / (1024.0 * 1024.0));
  Serial.printf(" - Velocidade da Flash: %d MHz\n", ESP.getFlashChipSpeed() / 1000000);
  
  // 3. Sensores e Medições Internas
  Serial.println("\n[3] SENSORES INTERNOS DO CHIP:");
  // Tenta ler a temperatura interna do chip (em Fahrenheit/Celsius)
  // Nota: Nem todas as revisões de chip ESP32 possuem sensor de temperatura interna calibrado de fábrica
  uint8_t temp_raw = temprature_sens_read();
  float temp_c = (temp_raw - 32) / 1.8;
  if (temp_raw == 0 || temp_raw == 128) {
    Serial.println(" - Sensor de Temperatura Interna: Não suportado ou leitura inválida nesta revisão de chip.");
  } else {
    Serial.printf(" - Temperatura Interna do Silício: %.2f °C (Raw: %d)\n", temp_c, temp_raw);
  }
  
  // 4. Teste e Varredura de RF (Rádio WiFi)
  Serial.println("\n[4] DIAGNÓSTICO DO RÁDIO RF (WiFi):");
  Serial.println(" - Inicializando rádio WiFi...");
  WiFi.mode(WIFI_STA);
  WiFi.disconnect();
  delay(100);
  
  Serial.println(" - Iniciando varredura de redes WiFi locais...");
  int n = WiFi.scanNetworks();
  if (n == -1) {
    Serial.println(" -> FALHA CRÍTICA: Não foi possível inicializar a varredura (Possível falha física no chip RF).");
  } else if (n == 0) {
    Serial.println(" -> AVISO: Varredura concluída, mas nenhuma rede foi encontrada próxima.");
  } else {
    Serial.printf(" -> SUCESSO! Rádio RF OK. Encontrada(s) %d rede(s) WiFi próxima(s):\n", n);
    for (int i = 0; i < min(n, 5); ++i) { // Mostra no máximo as 5 primeiras
      Serial.printf("    [%d] SSID: %s (Sinal: %d dBm, Canal: %d)\n", i + 1, WiFi.SSID(i).c_str(), WiFi.RSSI(i), WiFi.channel(i));
    }
  }
  
  // 5. Teste Visual do LED Status
  Serial.println("\n[5] TESTE DO LED DA PLACA:");
  Serial.println(" - Iniciando piscadas de status no pino GPIO 2...");
  Serial.println("=======================================================");
  Serial.println("FIM DO DIAGNÓSTICO. O chip está em execução contínua.");
  Serial.println("=======================================================");
}

void loop() {
  // Pisca o LED indicando que o diagnóstico foi concluído e o chip está ativo e saudável
  digitalWrite(STATUS_LED_PIN, HIGH);
  delay(200);
  digitalWrite(STATUS_LED_PIN, LOW);
  delay(200);
}
