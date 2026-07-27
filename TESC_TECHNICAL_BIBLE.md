# TESC — Bíblia Técnica do Projeto
> *Sistema de Controle e Supervisão de Fábrica de Pão Industrial*
> **Última atualização:** Junho 2026 | **Versão:** 1.0
> **Repositório:** https://github.com/ElCHOCOLOCO/remix-this-love

---

## Índice
1. [O que é o TESC](#1-o-que-é-o-tesc)
2. [Arquitetura Geral](#2-arquitetura-geral)
3. [Mapa de Hardware](#3-mapa-de-hardware)
4. [Protocolo de Comunicação RS485](#4-protocolo-de-comunicação-rs485)
5. [O Bridge (bridge.mjs)](#5-o-bridge-bridgemjs)
6. [A Aplicação Web (Frontend)](#6-a-aplicação-web-frontend)
7. [ARD_05 — Empacotadora](#7-ard_05-empacotadora)
8. [Como Iniciar o Sistema](#8-como-iniciar-o-sistema)
9. [Guia para Adicionar uma Nova Máquina](#9-guia-para-adicionar-uma-nova-máquina)
10. [Problemas Conhecidos e Soluções](#10-problemas-conhecidos-e-soluções)
11. [Convenções e Regras do Projeto](#11-convenções-e-regras-do-projeto)

---

## 1. O que é o TESC

**TESC** é um sistema SCADA (Supervisory Control and Data Acquisition) desenvolvido para monitorar e controlar uma fábrica de pão industrial. A fábrica possui **18 máquinas** organizadas em 6 seções de produção. O sistema permite:

- Monitoramento em tempo real de sensores (temperatura, distância, peso, etc.)
- Controle de atuadores (motores, relés, servos, solenoides)
- Gestão de alarmes e relatórios de status
- Teste de hardware individual de cada máquina
- Visualização de gêmeo digital (Digital Twin) do chão de fábrica

**Status atual:** A arquitetura está 100% definida e funcional. Apenas a **Máquina M-15 (Empacotadora)** está com hardware físico conectado e testado. As demais 17 máquinas operam em modo simulação (mock).

---

## 2. Arquitetura Geral

```
NAVEGADOR (React :5173)
    |  WebSocket ws://localhost:8765
    v
bridge.mjs (Node.js)
    |  USB Serial COM5 @ 115200 baud
    v
ESP32 Master (Gateway WiFi/RS485)
    |  RS485 Bus @ 9600 baud
    +-----> ARD_05 (COM4) — Empacotadora M-15  [FÍSICO]
    +-----> ARD_0x (futuro)                    [FUTURO]
```

### Fluxo Frontend → Hardware
1. UI chama `arduinoService.send({ type: "CMD", cmd: "RELAY_ON", target: "ARD_05" })`
2. `arduino.ts` serializa como JSON e envia pelo WebSocket ao bridge
3. `bridge.mjs` escreve na serial USB (COM5)
4. ESP32 roteia pelo RS485 ao Arduino de destino
5. Arduino executa e responde pelo RS485
6. ESP32 retransmite pela serial USB
7. `bridge.mjs` faz broadcast pelo WebSocket
8. `arduino.ts` distribui para os handlers React

---

## 3. Mapa de Hardware

### Portas COM (PC)
| Porta | Dispositivo | Baud Rate | Função |
|-------|------------|-----------|--------|
| COM4 | Arduino Uno (ARD_05) | 115200 USB / 9600 RS485 | Empacotadora M-15 |
| COM5 | ESP32 Master | 115200 | Gateway — porta que o bridge.mjs abre |

> ATENÇÃO: Se as portas mudarem após reconexão USB, editar SERIAL_PORT no bridge.mjs

### Máquinas (18 no total)
| ID | Nome | Seção | Arduino | Status |
|----|------|-------|---------|--------|
| M-01 | Dispenser | Preparo | — | Simulado |
| M-02 | Batedeira | Preparo | — | Simulado |
| M-03 | Esteira 1 | Fermentação | — | Simulado |
| M-04 | Câmara de Fermentação | Fermentação | — | Simulado |
| M-05 | Esteira 2 | Formação | — | Simulado |
| M-06 | Prensa | Formação | — | Simulado |
| M-07 | Laminador | Formação | — | Simulado |
| M-08 | Esteira 3 | Corte e Modelagem | — | Simulado |
| M-09 | Cortador | Corte e Modelagem | — | Simulado |
| M-10 | Modelador | Corte e Modelagem | — | Simulado |
| M-11 | Cortador 2 | Corte e Modelagem | — | Simulado |
| M-12 | Forno (removido) | Cocção | — | Removido |
| M-13 | Esteira 4 (removida) | Cocção | — | Removido |
| M-14 | Seladora | Embalagem | — | Simulado |
| **M-15** | **Empacotadora** | Embalagem | **ARD_05 (COM4)** | **FISICO** |
| M-16 | — | — | — | Simulado |
| M-17 | — | — | — | Simulado |
| M-18 | — | — | — | Simulado |

### Pinagem do ARD_05 (Empacotadora / M-15)
| Pino | Nome | Função |
|------|------|--------|
| D2 | RE_DE_PIN | Direção MAX485 (LOW=Receber, HIGH=Transmitir) |
| D3 | DI_PIN TX | Saída de dados para MAX485 |
| D4 | RO_PIN RX | Entrada de dados do MAX485 |
| D5 | TRIG_PIN | Gatilho HC-SR04 |
| D6 | ECHO_PIN | Eco HC-SR04 (INPUT_PULLUP — evita leituras fantasmas) |
| D7 | SW_REV_PIN | Switch 1 — Anti-Horário latch (INPUT_PULLUP) |
| D8 | SW_STOP_PIN | Switch 2 — Para motor (INPUT_PULLUP) |
| D9 | IN1 DRV8833 | Motor canal A fio 1 |
| D10 | IN2 DRV8833 | Motor canal A fio 2 |
| D11 | IN3 DRV8833 | Motor canal B fio 1 |
| D12 | IN4 DRV8833 | Motor canal B fio 2 |
| D13 | RELAY_PIN | Relé 10A active-LOW (LOW=Energizado). ATENÇÃO: é o pino do LED_BUILTIN |

---

## 4. Protocolo de Comunicação RS485

### Comandos (Frontend → Arduino)
Strings de texto simples terminadas em \n. Formato: `COMANDO [ENDERECO]\n`

Exemplos:
- `PING 5\n` — PONG apenas do Arduino 5
- `STATUS 5\n` — Status completo do Arduino 5
- `RELAY_ON 5\n` — Liga relé do Arduino 5

### Tabela de Comandos — ARD_05
| Comando | Descrição | Resposta |
|---------|-----------|----------|
| PING | Testa comunicação | {"type":"pong","device":"ARD-5","addr":5} |
| STATUS | Estado completo | JSON com dist_cm, motor, relay, sw_rev, etc. |
| POLL_ON | Ativa telemetria por 10 segundos | STATUS a cada 300ms por 10s |
| DIST | Leitura pontual do sensor | JSON com distance_cm |
| RELAY_ON | Liga relé em modo manual | {"cmd":"RELAY_ON","status":"OK"} |
| RELAY_OFF | Desliga relé em modo manual | {"cmd":"RELAY_OFF","status":"OK"} |
| RELAY_AUTO | Volta relé ao modo automático | {"cmd":"RELAY_AUTO","status":"OK"} |
| RUN | Motor Horário (modo manual) | {"cmd":"RUN","status":"OK"} |
| RUN_CCW | Motor Anti-Horário (modo manual) | {"cmd":"RUN_CCW","status":"OK"} |
| STOP | Para motor + relé + volta modo auto | {"cmd":"STOP","status":"OK"} |
| SENSOR_ON | Ativa sensor HC-SR04 | {"cmd":"SENSOR_ON","status":"OK"} |
| SENSOR_OFF | Desativa sensor (dist=999) | {"cmd":"SENSOR_OFF","status":"OK"} |
| SW1_ON | Simula Switch 1 via app | OK |
| SW1_OFF | Libera simulação Switch 1 | OK |
| SW2_ON | Simula Switch 2 via app (para motor) | OK |
| SW2_OFF | Libera simulação Switch 2 | OK |
| TEST_ALL | Sequência de teste completa | JSON detalhado com resultado de cada subsistema |
| BLINK | Pisca LED (desabilitado — D13 em uso) | OK sem ação física |

### Formato da Resposta STATUS
```json
{
  "type": "report",
  "device": "ARD-5",
  "cmd": "STATUS",
  "status": "OK",
  "data": {
    "dist_cm": 45,
    "sensor_ativo": 1,
    "motor": "PARADO",
    "relay": "OFF",
    "relay_mode": "auto",
    "sw_rev": 1,
    "sw_stop": 1,
    "btn_rev_ativo": 0,
    "btn_stop_ativo": 0
  }
}
```

### Lógica Autônoma (sem comandos do App)
1. Sensor → Relé (modo auto): dist >= 30 = Relé ON / dist < 30 = Relé OFF
2. Sensor → Motor (modo auto): objeto <= 30cm por 3 leituras = motorHorario()
3. Switch 1 (D7) — Latch Reverso: ao pressionar, motor vai Anti-Horário e PERMANECE até SW2 ou STOP
4. Switch 2 (D13) — STOP emergência: prioridade máxima, para tudo imediatamente
5. Filtro EMA no sensor: rejeita leituras que diferem mais de 15cm da última suavizada

### Valores de Estado
| Campo | Normal | Erro/Inativo |
|-------|--------|-------------|
| dist_cm | 0-100 cm | 999 (sem eco ou sensor off) |
| motor | "HORARIO", "ANTI-HORARIO" | "PARADO" |
| relay | "ON" | "OFF" |
| relay_mode | "auto" | "manual" |
| sw_rev | 1 (solto, pull-up) | 0 (pressionado) |
| sw_stop | 1 (solto, pull-up) | 0 (pressionado) |
| btn_rev_ativo | 0 | 1 (switch ou app) |
| btn_stop_ativo | 0 | 1 (switch ou app) |

---

## 5. O Bridge (bridge.mjs)

**Arquivo:** bridge.mjs (raiz do projeto)
**Executar:** `node bridge.mjs`

Servidor Node.js que faz ponte entre WebSocket (browser) e serial USB (ESP32).

### Configuração
```javascript
const SERIAL_PORT = process.env.SERIAL_PORT || "COM5";
const BAUD_RATE   = parseInt(process.env.BAUD_RATE  || "115200");
const WS_PORT     = parseInt(process.env.WS_PORT    || "8765");
```

Para mudar porta: `SERIAL_PORT=COM3 node bridge.mjs`

### Comportamento
- Abre serial em COM5 @ 115200 baud
- Serve WebSocket em ws://localhost:8765
- WebSocket → Serial: repassa texto direto sem modificação
- Serial → WebSocket: broadcast JSON para todos os clientes
- Reconexão automática se porta serial fechar (retry a cada 3s)
- Emite {"type":"bridge_status","serial":"open"/"closed"} ao mudar estado

### Diagnóstico se não conectar
1. ESP32 conectado no USB?
2. Porta COM correta? (Gerenciador de Dispositivos Windows)
3. Outro programa com a porta aberta? (Fechar Arduino IDE Serial Monitor)

---

## 6. A Aplicação Web (Frontend)

**Tecnologia:** React 18 + TypeScript + Vite + TailwindCSS + ShadCN UI
**Executar:** `npm run dev` → http://localhost:5173

### Estrutura de Pastas
```
src/
├── pages/
│   ├── HardwareTest.tsx    ← PRINCIPAL: controle físico por Arduino
│   ├── Index.tsx           ← Dashboard geral
│   ├── Control.tsx         ← Controle de atuadores
│   ├── DigitalTwin.tsx     ← Mapa 2D do chão de fábrica
│   ├── Sensors.tsx         ← Monitoramento de sensores
│   ├── Producao.tsx        ← Métricas e OEE
│   └── Recipes.tsx         ← Gestão de receitas
├── services/
│   └── arduino.ts          ← SERVIÇO CENTRAL (WebSocket + Serial + Mock)
├── data/
│   ├── devices.ts          ← Definição das 18 máquinas
│   └── controllers.ts      ← Mapa de controladores físicos por máquina
├── store/
│   ├── factoryStore.tsx    ← Estado global (Zustand)
│   └── AuthContext.tsx     ← Autenticação
└── components/
    ├── layout/MainHeader.tsx
    └── schematic/PinEditor.tsx  ← Editor visual de esquemas de pinos
```

### arduinoService — 3 modos de transporte
- **mock** (padrão): Simula dados. Nenhum hardware necessário.
- **websocket**: Conectado ao bridge.mjs. Dados reais.
- **serial**: Web Serial API (Chrome). Raramente usado.

```typescript
// Conectar ao bridge
await arduinoService.connectWS("BRIDGE", "ws://localhost:8765");

// Enviar comando
await arduinoService.send({ type: "CMD", cmd: "RELAY_ON", target: "ARD_05" });

// Ouvir respostas
const unsub = arduinoService.onMessage((msg) => {
  if (msg.device === "ARD-5") { /* tratar */ }
});
return unsub; // SEMPRE chamar no cleanup do useEffect!
```

### Normalização automática de IDs
- ARD-5  → ARD_05
- ARD-1  → ARD_01
(feita pelo arduino.ts transparentemente)

### HardwareTest.tsx — Painéis por Máquina
- Renderiza um card por controlador (Arduino)
- Painel do ARD_05 = componente EmpacotadoraPanel (dentro de HardwareTest.tsx)
- Controladores definidos em `src/data/controllers.ts`

---

## 7. ARD_05 — Empacotadora

**Firmware:** hardware/ARD_05/ARD_05.ino
**Máquina:** M-15 (Empacotadora)
**Board:** Arduino Uno (atmega328p)
**Porta:** COM4
**Memória:** ~81% RAM dinâmica (386 bytes livres — CUIDADO ao adicionar variáveis)

### Dependências Arduino
- SoftwareSerial.h (inclusa no IDE)
- NewPing.h (instalar: Library Manager → "NewPing" by Tim Eckel)

### Upload do Firmware
```bash
arduino-cli compile --fqbn arduino:avr:uno hardware/ARD_05/ARD_05.ino
arduino-cli upload -p COM4 --fqbn arduino:avr:uno hardware/ARD_05/ARD_05.ino
```

### Máquina de Estados do Motor (prioridade decrescente)
1. SW_STOP ou appSw2 → Para TUDO (limpeza completa)
2. latchReverso=true → Motor Anti-Horário permanente até SW_STOP
3. SW_REV pressionado → seta latchReverso=true
4. motorManual=true → obedece último cmd do App
5. Modo Auto → sensor controla (<=30cm=ON, >30cm=OFF)

### Telemetria
- Arduino NÃO envia dados contínuos (evita saturar RS485)
- Enviar POLL_ON → STATUS a cada 300ms por 10 segundos
- Para monitoramento contínuo: reenviar POLL_ON a cada ~9s

---

## 8. Como Iniciar o Sistema

### Pré-requisitos
- Node.js >= 18
- Arduino CLI
- Library NewPing instalada no Arduino IDE
- Google Chrome

### Sequência de Inicialização
```
Terminal 1:  node bridge.mjs
             Aguardar: "[SERIAL] OK: COM5 @ 115200"

Terminal 2:  npm run dev
             Aguardar: "VITE ready → http://localhost:5173"

Navegador:   http://localhost:5173
             → Hardware Test
             → Clicar "Conectar WS" no card do Arduino
```

Script alternativo: INICIAR_SERVIDOR_BLINDADO.bat (raiz do projeto)

---

## 9. Guia para Adicionar uma Nova Máquina

### Passo 1 — Definir protocolo ANTES do código
No topo do .ino, documente:
- Nome e ID da máquina (ex: Seladora M-14)
- Arduino ID e endereço RS485 (ex: ARD_06, addr=6, COM6)
- Mapa de pinos completo
- Lista de comandos que aceita
- Formato exato das respostas JSON

### Passo 2 — Criar firmware a partir do template ARD_05
```bash
cp hardware/ARD_05/ARD_05.ino hardware/ARD_06/ARD_06.ino
# Editar:
#   #define MY_ADDRESS 5  →  #define MY_ADDRESS 6
#   Ajustar pinos
#   Implementar os comandos específicos da máquina
#   Manter sendOK() e o loop RS485 sem alteração
```

### Passo 3 — Adicionar em src/data/controllers.ts
```typescript
{
  id: "ARD_06",
  label: "ARD-6",
  machineId: "M-14",
  machineName: "Seladora",
  wsUrl: "ws://localhost:8765",
  color: "#f59e0b",
}
```

### Passo 4 — Criar painel em HardwareTest.tsx
Criar componente SeladoraPanel seguindo padrão do EmpacotadoraPanel:
- Props: { deviceId, arduinoService, addLog }
- Usar onMessage para escutar respostas
- Usar arduinoService.send({ type:"CMD", cmd:"...", target:deviceId })

### Passo 5 — Upload e teste
```bash
arduino-cli compile --fqbn arduino:avr:uno hardware/ARD_06/ARD_06.ino
arduino-cli upload -p COM6 --fqbn arduino:avr:uno hardware/ARD_06/ARD_06.ino
```

---

## 10. Problemas Conhecidos e Soluções

### Tela do app fica preta / erro de JS
Causa: Syntax error no HardwareTest.tsx (divs/JSX desbalanceados)
Solução: `npx tsc --noEmit` — aponta a linha exata do erro

### Bridge conecta mas Arduino não responde
Causa 1: Fiação RS485 incorreta
- Verificar A→A, B→B, GND→GND entre ESP32 e Arduino
- RE/DE deve estar em LOW antes de tentar receber

Causa 2: Baud rate incompatível
- ESP32 ↔ PC: 115200 baud
- RS485 Bus: 9600 baud (SoftwareSerial)

### Sensor HC-SR04 com leituras fantasmas quando desconectado
Causa: Pino ECHO flutuante capta ruído eletromagnético dos motores
Solução aplicada: pinMode(ECHO_PIN, INPUT_PULLUP) — amarra em HIGH quando desconectado

### Motor não responde a RUN_CCW / Switch não mantém Anti-Horário
Causa: Switch 1 usa lógica latch
- Ao pressionar: latchReverso=true, motor vai Anti-Horário e PERMANECE
- Motor só para quando SW2 pressionado ou App envia STOP

### git push falha com 401 Unauthorized
Causa: Personal Access Token do GitHub expirou
Solução:
1. Gerar novo token em: github.com → Settings → Developer Settings → PAT
2. `git remote set-url origin https://SEU_TOKEN@github.com/ElCHOCOLOCO/remix-this-love.git`

### index.lock impede git add/commit
Causa: Processo git anterior travou sem finalizar
Solução:
```powershell
rm .git\index.lock
git add .
git commit -m "mensagem"
```

### Arduino com 81% de RAM — Risco de Instabilidade
Regras para não exceder:
- Usar F() em todo Serial.print() e RS485.print() (strings vão para Flash, não RAM)
- Usar char[] com tamanho fixo. Nunca usar String da stdlib
- Não criar arrays grandes em funções chamadas frequentemente

---

## 11. Convenções e Regras do Projeto

### Nomenclatura
| Entidade | Formato | Exemplo |
|----------|---------|---------|
| ID Máquina (App) | M-NN | M-15 |
| ID Sensor | MNN-Sx | M15-S1 |
| ID Atuador | MNN-Ax | M15-A1 |
| ID Arduino (firmware) | ARD_NN | ARD_05 |
| ID Arduino (UI) | ARD-N | ARD-5 |
| Endereço RS485 | inteiro | 5 |

### Regra de Ouro do RS485
- Barramento é half-duplex: um fala, todos ouvem
- RE/DE = HIGH APENAS durante transmissão, LOW imediatamente após
- Firmware usa RS485.flush() + delay(2) antes de baixar RE/DE
- ESP32 deve aguardar resposta antes de enviar próximo comando

### Regra dos Comandos
- Todo comando: { type: "CMD", cmd: "NOME", target: "ARD_05" }
- O arduino.ts normaliza automaticamente
- Nunca enviar strings cruas fora do arduinoService.send()

### Regra da Telemetria
- Não usar setInterval no frontend para pedir dados
- Usar POLL_ON e deixar o Arduino fazer push por 10s
- Isso evita colisões no barramento RS485

---

## Contato e Histórico

- Projeto iniciado: Maio/Junho 2026
- Desenvolvedor: ElCHOCOLOCO (lucashorndasilva@gmail.com)
- Repositório: https://github.com/ElCHOCOLOCO/remix-this-love
- Agente IA: Antigravity (Google DeepMind)

*Atualizar este documento sempre que uma nova máquina for integrada ao sistema físico.*
