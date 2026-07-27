# 🤖 TUTORIAL DEFINITIVO PARA O PRÓXIMO AGENTE: IMPLEMENTAÇÃO DO ESP1

Olá, Agente! Se você está lendo isso, sua missão é implementar a conexão e a telemetria do **ESP1** (e seus Arduinos escravos) no projeto `remix-this-love`. 
Nós passamos dias depurando a arquitetura RS485 no ESP2 e chegamos a um "Padrão Ouro" à prova de balas. **NÃO TENTE REINVENTAR A RODA.** Siga este tutorial estritamente.

## 📁 1. Onde estamos e o que copiar

O código "perfeito" que estabilizou o sistema está nestes dois caminhos:
*   **Mestre (ESP32):** `hardware/ESP_Junior_WiFi/ESP_Junior_WiFi.ino`
*   **Escravo (Arduino Uno):** `hardware/ARD_05/ARD_05.ino`

### Passo 1: Criar a pasta do ESP1
Crie a pasta `hardware/ESP1_Master/` e copie todo o conteúdo de `ESP_Junior_WiFi.ino` para `ESP1_Master.ino`.

### Passo 2: Criar a pasta do Arduino do ESP1
Crie a pasta `hardware/ARD_01/` (assumindo que seja o Arduino 1) e copie todo o conteúdo de `ARD_05.ino` para `ARD_01.ino`.

---

## 🛠️ 2. Código Mastigadinho: O que alterar no Firmware

### No `ESP1_Master.ino`
1.  **Pinagem Física (CRÍTICO):** Pergunte ao usuário em quais pinos físicos o RS485 está soldado no ESP1. O ESP2 usava `19, 18, 5`. Ajuste as definições:
    ```cpp
    #define ARDUINO_RX_PIN   19 // VERIFIQUE COM O USUÁRIO
    #define ARDUINO_TX_PIN   18 // VERIFIQUE COM O USUÁRIO
    #define RE_DE_PIN        5  // VERIFIQUE COM O USUÁRIO
    ```
2.  **Identificação da Placa:** Procure onde o JSON de erro/reporte é montado e altere a identificação de "ESP2" para "ESP1".
    ```cpp
    // Linha de erro de Timeout
    char err[128];
    snprintf(err, sizeof(err), "{\"type\":\"report\",\"device_id\":\"ESP1\",\"status\":\"ERROR\",\"message\":\"ERROR ARD_TIMEOUT via ESP1 target=%s\"}", cmd);
    ```

### No `ARD_01.ino` (Arduino)
1.  **Endereço na Rede RS485:** Altere o endereço para que o ESP1 saiba com quem está falando.
    ```cpp
    #define MY_ADDRESS 1  // Era 5 no ARD_05
    ```

*(Nota: Mantenha a lógica de PING e o cálculo de `delayMicroseconds` intactos. Eles foram cirurgicamente ajustados no ESP2).*

---

## 🌐 3. Código Mastigadinho: Roteamento no Node.js e React

Se o **ESP1** for conectado via cabo USB no computador do usuário, ele vai gerar uma nova porta COM (ex: `COM6`). O `bridge.mjs` atual está cravado na `COM5` (ESP2).

### Passo 1: Criar um Bridge para o ESP1
Faça uma cópia de `bridge.mjs` chamada `bridge_esp1.mjs`. Altere as seguintes linhas no novo arquivo:
```javascript
const SERIAL_PORT = 'COM6'; // PERGUNTE AO USUÁRIO A PORTA COM DO ESP1
const WS_PORT = 8766;       // Porta diferente para não dar conflito (ESP2 usa 8765)
```

### Passo 2: Atualizar o Frontend (React)
Abra `src/services/arduino.ts`. Atualmente ele se conecta apenas ao `localhost:8765`. 
Adicione o gerenciamento de múltiplas conexões:

```typescript
// Adicione a segunda conexão WebSocket no topo
let wsESP2: WebSocket | null = null; // Porta 8765
let wsESP1: WebSocket | null = null; // Porta 8766

// Modifique a lógica de _openSocket() para abrir as duas:
const _openSockets = () => {
  wsESP2 = new WebSocket('ws://localhost:8765/');
  wsESP2.onmessage = (event) => { /* lógica original */ };
  
  wsESP1 = new WebSocket('ws://localhost:8766/');
  wsESP1.onmessage = (event) => { /* mesma lógica original */ };
};

// Modifique o `processQueue()` para rotear a mensagem corretamente:
const processQueue = async () => {
    // ...
    const msg = queue[0];
    const targetESP = msg.target.startsWith('ARD_05') ? wsESP2 : wsESP1; // Regra de roteamento
    
    if (targetESP && targetESP.readyState === WebSocket.OPEN) {
        targetESP.send(JSON.stringify(msg));
        // ...
    }
};
```

---

## 🚀 4. Comandos de Terminal Prontos para o Agente

Quando for fazer o upload, use EXATAMENTE estes comandos no seu `run_command`. **Lembre-se: O Node.js trava as portas COM, então mate os processos `bridge` antes do upload!**

**Comando para flashear ESP1:**
```powershell
arduino-cli compile --fqbn esp32:esp32:esp32 "C:\Users\EL CHOCO LOCO\.gemini\antigravity\scratch\remix-this-love\hardware\ESP1_Master" ; if ($LASTEXITCODE -eq 0) { arduino-cli upload --fqbn esp32:esp32:esp32 --port COM6 "C:\Users\EL CHOCO LOCO\.gemini\antigravity\scratch\remix-this-love\hardware\ESP1_Master" }
```

**Comando para flashear ARD_01:**
```powershell
arduino-cli compile --fqbn arduino:avr:uno "C:\Users\EL CHOCO LOCO\.gemini\antigravity\scratch\remix-this-love\hardware\ARD_01" ; if ($LASTEXITCODE -eq 0) { arduino-cli upload --fqbn arduino:avr:uno --port COM7 "C:\Users\EL CHOCO LOCO\.gemini\antigravity\scratch\remix-this-love\hardware\ARD_01" }
```
*(Troque COM6 e COM7 pelas portas corretas).*

**Iniciando os dois bridges simultaneamente:**
```powershell
node bridge.mjs
node bridge_esp1.mjs
```

Siga essa cartilha e a integração do ESP1 estará funcionando perfeitamente em questão de minutos. Boa sorte, Agente!
