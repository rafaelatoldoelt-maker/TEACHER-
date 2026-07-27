=== RELATÓRIO DO PROJETO ARDUINO EYE ===
Data: 14/06/2026

1. CAMINHO DO APLICATIVO (FRONTEND E PONTE)
---------------------------------------------------------
Pasta raiz: C:\Users\EL CHOCO LOCO\.gemini\antigravity\scratch\remix-this-love
Inicialização do Servidor React: npm run dev (Porta 5173)
Inicialização da Ponte USB/WebSocket: node bridge.mjs (Porta 8765)


2. ARQUIVOS E CÓDIGOS PRINCIPAIS
---------------------------------------------------------
- src/pages/HardwareTest.tsx
  A interface principal de diagnóstico da empacotadora. Controla os switches, motor, relé e o live-polling (telemetria do sensor). Foi aqui que a barra de distância dinâmica foi programada.

- src/services/arduino.ts
  Responsável por criar e manter a conexão WebSocket entre o React (no navegador/celular) e a ponte do servidor local.

- bridge.mjs
  O script que fica lendo e escrevendo dados na porta serial COM4. Ele recebe os comandos do React e envia para o Arduino via USB/RS485, e vice-versa.

- hardware/ARD_05/ARD_05.ino
  O firmware gravado no Arduino. Contém o "cérebro" das rotinas de empacotamento, relé de 10s e proteção half-duplex.


3. PROBLEMAS ENCONTRADOS E RESOLVIDOS
---------------------------------------------------------
A. "Tela Branca" ou "Travamento no Aplicativo":
Problema: Um erro de importação do ícone (ToggleLeft) e conflitos no modo "programMode" causaram falhas de sintaxe na página. O servidor (Vite) bloqueava toda a interface com uma tela de erro fixa, dando a impressão de um loop infinito.
Solução: O código foi corrigido e estabilizado diretamente via Python, garantindo o sumiço da tela de erro e devolução do controle ao usuário.

B. "SEND FALHOU — nenhum socket OPEN" / "Placas não conectam mais":
Problema: Ao reformular o layout, o endereço de conexão padrão foi alterado para tentar procurar um ESP32 em "ws://192.168.2.101:81". Como a ponte estava no "localhost:8765", a conexão falhava, e ao tentar usar o celular, "localhost" falhava novamente (pois o celular procurava o servidor dentro do próprio celular).
Solução: O código foi forçado a auto-conectar usando a variável "window.location.hostname". Isso garante que o celular encontre a ponte no PC local automaticamente e as placas fiquem "ONLINE".

C. Congelamento do Sensor (Barra de Distância não atualiza):
Problema: O Arduino ARD_05 foi reprogramado para não enviar dados livremente (evitando colisões no cabo RS485). Porém, ao ligar o "Rodar Programa", o aplicativo web parava de fazer as perguntas (cmd: DIST).
Solução: A lógica do Frontend foi ajustada. Sempre que o "programMode" estiver ativo, o aplicativo vai continuar enviando um ping a cada 500ms exigindo os dados atualizados para movimentar a barra visualmente sem congelar.

D. Erro Falso ("Falha ao iniciar / Timeout"):
Problema: O código usava uma função chamada "executeRoutine" que ficava esperando o Arduino devolver uma resposta idêntica ao código de envio. Como o Arduino não respondia nesse formato exato, dava timeout em 2,5 segundos.
Solução: O comando foi substituído para apenas enviar a ordem ("sendCmd") e aguardar a telemetria, sem travar o botão de ligar o programa.

=== FIM DO RELATÓRIO ===

# Manual Estratégico: Transição de ESP2 para ESP1 e Escalabilidade

Este documento foi gerado a pedido do usuário para instruir o PRÓXIMO AGENTE (ou a mim mesmo em sessões futuras) sobre como lidar com as próximas máquinas (ex: ESP1) de forma **rápida, eficiente e sem bloqueios**, baseado nos dias de depuração exaustiva que tivemos com o ESP2.

## 1. Por que o ESP2 demorou tanto? (Aprenda com nossos erros)

A implementação do ESP2 e do Arduino Escravo (ARD_05) demorou dias por causa de três "armadilhas" físicas e de hardware que não estavam claras no código:

1.  **Divergência de Pinagem Física vs Firmware:** O agente tentava debugar o tempo de resposta do RS485, quando na verdade o código `ESP_Junior_WiFi` estava configurado para os pinos `RX=17, TX=22, RE=2`, mas a placa física estava soldada em `RX=19, TX=18, RE=5` (Padrão Master). **LIÇÃO:** Para o ESP1, a *primeira coisa* que o agente deve fazer é perguntar ao usuário ou verificar fotos/esquemas para confirmar em quais pinos físicos o módulo RS485 está conectado no ESP32.
2.  **O Bug Crônico do `Serial2.flush()` do ESP32:** O ESP32 tem um defeito nativo no core do Arduino onde o `flush()` encerra a transmissão antes do último byte sair pelo pino físico TX. Se o pino `RE/DE` for desativado nesse momento, o Arduino escravo recebe a string cortada pela metade (ex: recebe `DIS` em vez de `DIST 5`). **LIÇÃO:** Nunca use `flush()`. Use o cálculo matemático exato de delay: `delayMicroseconds((1000000 / BAUD) * 12 * tamanho_da_string);` antes de baixar o pino `RE/DE`.
3.  **Colisão de Interrupts no Arduino Uno:** O Arduino usa `SoftwareSerial` para o RS485. Isso desliga as interrupções do chip. Se houver comandos `Serial.print()` de debug soltos pelo código, eles vão atrapalhar o "timing" de leitura do `SoftwareSerial`, engolindo bits da comunicação. **LIÇÃO:** Remova qualquer `Serial.print()` do código de produção do Arduino.

## 2. Padrão Ouro de Robustez Alcançado no ESP2 (Copie isso para o ESP1)

Quando for programar o **ESP1**, copie rigorosamente as seguintes arquiteturas que estabilizaram o ESP2:

*   **Filtro Anti-Ruído no ESP32 (Recebimento RS485):**
    O barramento RS485 gera lixo (ruído elétrico) no exato microssegundo em que o pino RE/DE alterna. O ESP32 *sempre* vai ler bytes lixo (como `W+:`) antes do JSON verdadeiro.
    *Obrigatório:* O laço `while(Serial2.available())` no ESP32 deve ter uma flag `bool started = false;` e ignorar **tudo** até ler o caractere `{`.
*   **Timeouts Estendidos:**
    Alguns comandos físicos demoram para processar (ex: o `PING` do Arduino pisca o relé por 640ms, o `TEST_ALL` testa motores por 550ms). O `while(millis() - t < TIMEOUT)` de espera do ESP32 deve ser de **1000ms**, nunca menos, para evitar falsos alarmes de `ARD_TIMEOUT`.
*   **Ordem de Resposta Rápida (Arduino):**
    No Arduino, sempre mande o `rs485Send("pong")` **antes** de executar comandos físicos bloqueantes (como `delay()` em LEDs ou motores). Isso liberta o ESP32 imediatamente para continuar suas tarefas.

## 3. Estratégia de Diferenciação Clara: ESP1 vs ESP2

Para não haver mistura de comandos, o código precisa separar claramente os mundos do ESP1 e ESP2.

*   **No Firmware (ESP32):**
    Cada ESP32 deve se identificar na rede. O JSON de resposta do ESP deve conter explicitamente seu ID. Ex:
    *   ESP2: `{"device_id":"ESP2", "message":"..."}`
    *   ESP1: `{"device_id":"ESP1", "message":"..."}`
*   **No Node.js Bridge (`bridge.mjs`):**
    Atualmente o bridge roda na COM5. Se o ESP1 for conectado fisicamente via USB ao mesmo PC, ele terá uma porta diferente (ex: COM6).
    Se o ESP1 for comunicar por **Wi-Fi** (WebSocket nativo no ESP32, sem cabo USB), a arquitetura do bridge.mjs deve aceitar múltiplas conexões de IP, roteando o comando pelo `target` do JSON.
    *Regra de Ouro do Bridge:* O Node.js trava portas COM. Se for usar `arduino-cli` para dar flash nas placas, o agente DEVE derrubar o Node.js (`kill`) primeiro.
*   **No Frontend (React - `arduino.ts`):**
    A camada de transporte deve rotear comandos baseados no alvo. Se o usuário aperta o botão no "Painel da Máquina 1", o pacote enviado via WebSocket deve ser estritamente `{"target":"ESP1_ARD_02"}`.

## 4. Roteiro Passo-a-Passo de Alta Eficiência para a Próxima Máquina (ESP1)

Agente, para implementar o ESP1 em **1 hora** em vez de vários dias, siga exatamente este roteiro:

1.  **Levantamento de Hardware:** Pergunte: *"Qual a porta COM do ESP1? Qual a porta COM do Arduino do ESP1? Quais os pinos RX/TX/RE físicos do módulo RS485 soldados no ESP1?"*
2.  **Clonagem do Firmware Mestre:** Copie o arquivo `ESP_Junior_WiFi.ino` (que blindamos) para uma nova pasta `ESP1_Master`. Troque apenas a constante de identificação interna para `"ESP1"`. Confirme as pinagens de RS485 fornecidas no passo 1.
3.  **Clonagem do Firmware Escravo:** Copie a pasta do `ARD_05` (blindada, sem prints de debug, com o `PING` corrigido) para os escravos do ESP1 (ex: `ARD_01`, `ARD_02`). Ajuste o `MY_ADDRESS` para o número correspondente.
4.  **Liberação de Porta e Flash:** Mate o `bridge.mjs`. Use o `arduino-cli` para subir os firmwares simultaneamente para o ESP1 e para seus Arduinos.
5.  **Roteamento no App:** No repositório React, vá em `src/services/arduino.ts` e certifique-se de que a fila (`queue`) de comandos encaminhe mensagens do tipo "ESP1" para o IP ou Porta COM correta correspondente ao ESP1.
6.  **Teste Ping-Pong:** Execute a aplicação e rode o comando `PING`. Se a bolinha ficar verde instantaneamente (sem erro de Timeout), a fundação está 100% pronta. Só então passe para o código de motores e sensores.

---
**Nota Final para o Agente:** A telemetria RS485 half-duplex é implacável com tempo. Confie na matemática de delays do `ESP_Junior_WiFi` e NUNCA presuma que a IDE do Arduino resolve `flush()` de forma mágica no ESP32. Siga este guia e o sucesso é garantido.
