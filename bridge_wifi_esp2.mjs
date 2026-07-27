/**
 * bridge_wifi_esp2.mjs
 * ─────────────────────────────────────────────────────────────────
 * Bridge Wi-Fi para o ESP2 (SP Master 2)
 *
 * Modo de operação:
 *   Navegador/App React (ws://localhost:8765)
 *        ↕  (este bridge)
 *   ESP32-2 Wi-Fi (ws://192.168.2.106:81)
 *        ↕  (RS-485 interno do ESP32)
 *   Arduino 4, 5, 6
 *
 * Use quando os ESPs estão no Wi-Fi e o cabo USB NÃO está conectado.
 * Inicie com: node bridge_wifi_esp2.mjs
 */

import { WebSocketServer, WebSocket } from "ws";

// ─── Configuração ───────────────────────────────────────────────
const LOCAL_WS_PORT = parseInt(process.env.WS_PORT || "8765");
const ESP2_WIFI_URL = process.env.ESP2_URL || "ws://192.168.2.106:81";
const RECONNECT_MS  = 2000; // Tempo entre tentativas de reconexão ao ESP32

// ─── Estado ──────────────────────────────────────────────────────
const clients = new Set();  // Clientes React conectados ao bridge
let espSocket = null;       // Socket para o ESP32-2
let espConnected = false;
let reconnecting = false;

// ─── Broadcast para todos os clientes React ──────────────────────
function broadcastToClients(data) {
  const payload = typeof data === "string" ? data : JSON.stringify(data);
  clients.forEach((ws) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(payload);
  });
}

// ─── Tradutores de Compatibilidade de ID ─────────────────────────
// O firmware do ESP2 possui um bug onde ele tenta converter targetStr para
// inteiro usando .toInt() diretamente se não houver um hifen '-'.
// Strings como "ARD_05" viram "0" e o comando falha.
// Traduzimos ARD_0X -> ARD-X no envio, e de volta para o React na resposta.

// Estado dos switches simulados do App (mantido na ponte para suprir limitação do firmware do Arduino)
let btn_rev_ativo = 0;
let btn_stop_ativo = 0;

function trackAppSwitches(msgStr) {
  try {
    const obj = JSON.parse(msgStr);
    const target = obj.target || obj.device || "";
    if (target === "ARD_05" || target === "ARD-5") {
      if (obj.cmd === "SW1_ON") {
        btn_rev_ativo = 1;
      } else if (obj.cmd === "SW1_OFF") {
        btn_rev_ativo = 0;
      } else if (obj.cmd === "SW2_ON") {
        btn_stop_ativo = 1;
        btn_rev_ativo = 0; // Parada limpa libera o reverso
      } else if (obj.cmd === "SW2_OFF") {
        btn_stop_ativo = 0;
      } else if (obj.cmd === "STOP") {
        btn_rev_ativo = 0;
        btn_stop_ativo = 0;
      }
    }
  } catch (e) {}
}

function translateOutgoing(data) {
  try {
    // Rastreia e atualiza o estado simulado das chaves
    trackAppSwitches(data);

    let obj = JSON.parse(data);
    if (obj.target && obj.target.startsWith("ARD_")) {
      const num = parseInt(obj.target.substring(4));
      if (!isNaN(num)) obj.target = `ARD-${num}`;
    }
    if (obj.device && obj.device.startsWith("ARD_")) {
      const num = parseInt(obj.device.substring(4));
      if (!isNaN(num)) obj.device = `ARD-${num}`;
    }
    return JSON.stringify(obj);
  } catch (e) {
    return data
      .replace(/"target"\s*:\s*"ARD_0?([1-9])"/g, '"target":"ARD-$1"')
      .replace(/"device"\s*:\s*"ARD_0?([1-9])"/g, '"device":"ARD-$1"');
  }
}

function translateIncoming(data) {
  try {
    let obj = JSON.parse(data);
    
    // Injeta _socketId para que o React saiba que veio do ESP2
    obj._socketId = "ESP2";

    if (obj.device_id && obj.device_id.startsWith("ARD-")) {
      const num = parseInt(obj.device_id.substring(4));
      if (!isNaN(num)) obj.device_id = `ARD_${String(num).padStart(2, '0')}`;
    }
    if (obj.device && obj.device.startsWith("ARD-")) {
      const num = parseInt(obj.device.substring(4));
      if (!isNaN(num)) obj.device = `ARD_${String(num).padStart(2, '0')}`;
    }

    // Injeta os estados simulados do App nos dados de telemetria do ARD_05
    if (obj.device_id === "ARD_05" || obj.device === "ARD_05" || obj.device_id === "ARD-5" || obj.device === "ARD-5") {
      if (obj.raw && obj.raw.data) {
        obj.raw.data.btn_rev_ativo = btn_rev_ativo;
        obj.raw.data.btn_stop_ativo = btn_stop_ativo;
      }
      if (obj.data) {
        obj.data.btn_rev_ativo = btn_rev_ativo;
        obj.data.btn_stop_ativo = btn_stop_ativo;
      }
    }
    
    // Também traduz dispositivos dentro de arrays de sub-relatórios
    if (Array.isArray(obj.devices)) {
      obj.devices = obj.devices.map(dev => {
        if (dev.device_id && dev.device_id.startsWith("ARD-")) {
          const num = parseInt(dev.device_id.substring(4));
          if (!isNaN(num)) dev.device_id = `ARD_${String(num).padStart(2, '0')}`;
        }
        if (dev.device_id === "ARD_05" && dev.data) {
          dev.data.btn_rev_ativo = btn_rev_ativo;
          dev.data.btn_stop_ativo = btn_stop_ativo;
        }
        return dev;
      });
    }

    return JSON.stringify(obj);
  } catch (e) {
    return data
      .replace(/"device_id"\s*:\s*"ARD-([1-9])"/g, '"device_id":"ARD_0$1"')
      .replace(/"device"\s*:\s*"ARD-([1-9])"/g, '"device":"ARD_0$1"');
  }
}

// ─── Conexão ao ESP32-2 via Wi-Fi ───────────────────────────────
function connectToEsp2() {
  if (reconnecting) return;
  reconnecting = true;

  console.log(`[ESP2-WiFi] Conectando em ${ESP2_WIFI_URL}...`);
  broadcastToClients({ type: "bridge_status", serial: "connecting", port: ESP2_WIFI_URL });

  espSocket = new WebSocket(ESP2_WIFI_URL, { skipUTF8Validation: true });

  espSocket.on("open", () => {
    espConnected = true;
    reconnecting = false;
    console.log(`[ESP2-WiFi] CONECTADO! ✓`);
    broadcastToClients({ type: "bridge_status", serial: "open", port: ESP2_WIFI_URL, mode: "wifi" });
  });

  // Relê mensagens do ESP32 e repassa ao React
  espSocket.on("message", (data) => {
    // Sanitiza a string removendo ruídos não-ASCII para proteger o WebSocket do navegador
    const raw = data.toString().replace(/[^\x20-\x7E\r\n\t]/g, "");
    console.log(`[ESP2 ←] ${raw.substring(0, 120)}`);

    let cleanRaw = raw;
    if (raw.includes("{")) {
      cleanRaw = raw.substring(raw.indexOf("{"), raw.lastIndexOf("}") + 1).trim();
    }

    // Traduz de volta de ARD-X para ARD_0X para o React
    const translated = translateIncoming(cleanRaw);
    broadcastToClients(translated);
  });

  espSocket.on("close", () => {
    espConnected = false;
    reconnecting = false;
    console.warn(`[ESP2-WiFi] Desconectado. Reconectando em ${RECONNECT_MS}ms...`);
    broadcastToClients({ type: "bridge_status", serial: "closed", port: ESP2_WIFI_URL });
    setTimeout(connectToEsp2, RECONNECT_MS);
  });

  espSocket.on("error", (err) => {
    espConnected = false;
    reconnecting = false;
    console.error(`[ESP2-WiFi] Erro: ${err.message}`);
    // close será chamado automaticamente pelo Node após o erro
  });
}

// ─── Envio de comando ao ESP32-2 ────────────────────────────────
function sendToEsp2(data) {
  if (!espSocket || espSocket.readyState !== WebSocket.OPEN) {
    console.warn("[ESP2-WiFi] Não conectado — descartando mensagem:", data.substring(0, 60));
    return;
  }
  // O ESP32-2 firmware aceita JSON diretamente — repassa como veio
  console.log(`[ESP2 →] ${data.substring(0, 120)}`);
  espSocket.send(data);
}

// ─── Servidor local WebSocket (app React conecta aqui) ──────────
const wss = new WebSocketServer({ port: LOCAL_WS_PORT, verifyClient: () => true });

wss.on("connection", (ws, req) => {
  clients.add(ws);
  console.log(`[WS-Local] +Cliente (${clients.size}) ${req.socket.remoteAddress}`);

  // Informa status atual ao cliente recém-conectado
  ws.send(JSON.stringify({
    type: "bridge_status",
    serial: espConnected ? "open" : "closed",
    port: ESP2_WIFI_URL,
    mode: "wifi"
  }));

  // Recebe comandos do React e repassa ao ESP32
  ws.on("message", (raw) => {
    const msg = raw.toString().trim();
    console.log(`[WS-Local ←] ${msg.substring(0, 120)}`);
    const translated = translateOutgoing(msg);
    sendToEsp2(translated);
  });

  ws.on("close",  () => { clients.delete(ws); console.log(`[WS-Local] -Cliente (${clients.size})`); });
  ws.on("error",  (e) => { clients.delete(ws); console.error("[WS-Local] Erro:", e.message); });
});

// ─── Boot ────────────────────────────────────────────────────────
connectToEsp2();

console.log(`
╔══════════════════════════════════════════════════════════╗
║         BRIDGE WI-FI ESP2 — Sem Fio (WiFi Mode)         ║
╠══════════════════════════════════════════════════════════╣
║  App React  →  ws://localhost:${LOCAL_WS_PORT}  (este bridge)     ║
║  ESP2 WiFi  →  ${ESP2_WIFI_URL}                     ║
║  Arduinos   →  ARD-4, ARD-5 (Empacotadora), ARD-6       ║
╚══════════════════════════════════════════════════════════╝
`);
