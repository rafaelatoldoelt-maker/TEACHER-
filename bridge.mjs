/**
 * bridge.mjs — WebSocket ↔ Serial RS-485 Bridge (ESM)
 *
 * Melhorias v2:
 *  - Lê configuração de bridge.config.json (sem precisar editar o código)
 *  - Fila de comandos com ACK: aguarda resposta ou timeout de 200ms antes de enviar o próximo
 *  - stdin fechado por padrão para evitar travamento por Credential Manager do Windows
 */

import { WebSocketServer } from "ws";
import { SerialPort } from "serialport";
import { ReadlineParser } from "@serialport/parser-readline";
import { readFileSync, existsSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));

// ─── Carrega config externa (bridge.config.json) com fallback para env/defaults ──
let bridgeConfig = {};
const configPath = join(__dirname, "bridge.config.json");
if (existsSync(configPath)) {
  try {
    bridgeConfig = JSON.parse(readFileSync(configPath, "utf-8"));
    console.log(`[CONFIG] bridge.config.json carregado: porta=${bridgeConfig.port || "não definida"}`);
  } catch (e) {
    console.warn("[CONFIG] Erro ao ler bridge.config.json, usando defaults:", e.message);
  }
}

let SERIAL_PORT = bridgeConfig.port  || process.env.SERIAL_PORT || "COM3";
const BAUD_RATE   = bridgeConfig.baud  || parseInt(process.env.BAUD_RATE  || "115200");
const WS_PORT     = bridgeConfig.ws_port || parseInt(process.env.WS_PORT    || "8765");

// ─── Configurações de Segurança ─────────────────────────────────────────────
const ALLOWED_ORIGINS = bridgeConfig.allowed_origins || [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "localhost",
  "127.0.0.1"
];
const MAX_PAYLOAD_BYTES = bridgeConfig.max_payload_bytes || 2048;
const MAX_MSGS_PER_SEC   = bridgeConfig.max_msgs_per_sec   || 20;

// ─── Validação de Origem (CSWSH Protection) ───────────────────────────────
function verifyClient(info, callback) {
  const origin = info.req.headers.origin;
  // Permitir clientes locais sem cabeçalho Origin (CLI/scripts locais)
  if (!origin) {
    callback(true);
    return;
  }
  
  const isAllowed = ALLOWED_ORIGINS.some((allowed) => {
    return origin === allowed || origin.includes(allowed);
  });

  if (isAllowed) {
    callback(true);
  } else {
    console.warn(`[SECURITY] Conexão bloqueada! Origem não autorizada: ${origin}`);
    callback(false, 403, "Forbidden: Unauthorized Origin");
  }
}

// ─── Estado ──────────────────────────────────────────────────────────────────
let port = null;
const clients = new Set();
const clientMsgCounter = new Map();

function broadcast(msg) {
  const payload = JSON.stringify(msg);
  clients.forEach((ws) => { if (ws.readyState === 1) ws.send(payload); });
}

// ─── Parser de mensagens vindas do Arduino ────────────────────────────────────
// Throttle de telemetria: descarta pacotes do ESP2 que chegam em burst (<250ms)
// Isso evita que o buffer serial sature e parta JSONs no meio.
const TELEMETRY_THROTTLE_MS = 250;
const lastTelemetryBroadcast = {};

function parseSerial(line) {
  console.log(`[SERIAL ←] ${line}`);
  
  // Ignora linhas de debug do ESP32 (começam com '[') — são logs internos, não dados
  // Sem este filtro, '[CMD] {"type":"CMD",...}' era re-encaminhado ao browser,
  // causando um loop infinito de RDIST.
  if (line.startsWith('[')) {
    return;
  }
  
  let msg;
  let cleanLine = line;
  if (line.includes("{")) {
    // Usa balanceamento de chaves para extrair o JSON correto,
    // evitando cortar mal quando o SoftwareSerial envia bytes extras após o JSON.
    const start = line.indexOf("{");
    let depth = 0;
    let end = -1;
    for (let i = start; i < line.length; i++) {
      if (line[i] === '{') depth++;
      else if (line[i] === '}') {
        depth--;
        if (depth === 0) { end = i; break; }
      }
    }
    cleanLine = end >= 0 ? line.substring(start, end + 1) : line.substring(start);
  }
  try {
    msg = JSON.parse(cleanLine);

  } catch (err) {
    // Fallback de Parsing para Serial Corrompido por Ruído de Motor (EMI)
    // Se o JSON quebrar devido a caracteres estranhos, tentamos extrair o estado via Regex
    const recoveredData = {};
    let isRecovered = false;

    // Detecta o dispositivo
    if (line.includes("ARD-5") || line.includes("ARD_05")) {
      recoveredData.device_id = "ARD_05";
      isRecovered = true;
    }

    // Detecta motor
    const motorMatch = line.match(/"motor"\s*:\s*"([^"]+)"/i) || line.match(/motor[":\s]+(PARADO|HORARIO|ANTI-HORARIO)/i);
    if (motorMatch) {
      recoveredData.motor = motorMatch[1].toUpperCase();
      isRecovered = true;
    }

    // Detecta relé
    const relayMatch = line.match(/"relay"\s*:\s*"([^"]+)"/i) || line.match(/relay[":\s]+(ON|OFF)/i);
    if (relayMatch) {
      recoveredData.relay = relayMatch[1].toUpperCase();
      isRecovered = true;
    }

    // Detecta distância
    const distMatch = line.match(/"d"\s*:\s*(\d+)/) || line.match(/"distance_cm"\s*:\s*(\d+)/) || line.match(/"dist_cm"\s*:\s*(\d+)/) || line.match(/dist_cm[":\s]+(\d+)/);
    if (distMatch) {
      recoveredData.dist_cm = parseInt(distMatch[1]);
      recoveredData.distance_cm = parseInt(distMatch[1]);
      isRecovered = true;
    }

    // Detecta sensor ativo
    const sMatch = line.match(/"s"\s*:\s*(\d+)/) || line.match(/"sensor_ativo"\s*:\s*(\d+)/);
    if (sMatch) {
      recoveredData.sensor_ativo = parseInt(sMatch[1]);
      isRecovered = true;
    }

    // Detecta cmd
    const cmdMatch = line.match(/"cmd"\s*:\s*"([^"]+)"/i);
    const cmdVal = cmdMatch ? cmdMatch[1] : (line.includes("STOP") ? "STOP" : line.includes("RUN") ? "RUN" : line.includes("RDIST") ? "RDIST" : "unknown");

    if (isRecovered) {
      msg = {
        type: "report",
        device_id: recoveredData.device_id || "ARD_05",
        cmd: cmdVal,
        status: "OK",
        data: recoveredData,
        raw: line,
        _recovered: true
      };
      console.log(`[EMI RECOVERY] Recuperado pacote corrompido: ${JSON.stringify(msg)}`);
    } else if (line.includes("PONG_ARD") || line.includes("pong")) {
      const m = line.match(/req_id[=:]([^\s,}]+)/);
      msg = { type: "report", routine_id: "PING", device_id: "ARD_05", status: "OK", pong: true, req_id: m ? m[1] : `PING-auto-${Date.now()}`, raw: line };
    } else if (line.includes("ready") || line.includes("ACK")) {
      msg = { type: "ack", raw: line };
    } else {
      return; // Linha muito corrompida para recuperar, ignora silenciosamente
    }
  }

  // ─── Throttle de telemetria repetitiva (ESP2 envia a cada 3ms) ──────────
  if (msg.type === "telemetry") {
    const key = msg.device || "unknown";
    const now = Date.now();
    if (lastTelemetryBroadcast[key] && now - lastTelemetryBroadcast[key] < TELEMETRY_THROTTLE_MS) {
      // Ainda resolve ACK pendente mas não faz broadcast
      if (ackResolver) { const r = ackResolver; ackResolver = null; r(msg); }
      return;
    }
    lastTelemetryBroadcast[key] = now;
  }

  // ─── Desbloqueia a fila de comandos se havia um ACK pendente ─────────────
  if (ackResolver) {
    const resolve = ackResolver;
    ackResolver = null;
    resolve(msg);
  }

  broadcast(msg);
}

// ─── Fila de comandos com ACK ─────────────────────────────────────────────────
// Garante que o próximo comando só é enviado após receber resposta ou após timeout.
// Isso evita colisões no barramento RS485 half-duplex.
// Tempo de espera por ACK: cobre o ciclo completo de RS485
// ESP32 envia → Arduino processa (~5ms) → Arduino transmite JSON (~260ms a 9600 baud)
// → ESP32 recebe e reencaminha via Serial/WS → bridge recebe
// Total real: ~300ms. Com margem de segurança 2.5x: 800ms
const ACK_TIMEOUT_MS = 3500; // ms — cobre o timeout de 3s do RS485 + overhead
const cmdQueue = [];
let isProcessingQueue = false;
let ackResolver = null;

function enqueueCommand(cmdLine) {
  const isPoll = cmdLine.includes('"RDIST"') || cmdLine.includes('"DIST"') || cmdLine.startsWith("RDIST") || cmdLine.startsWith("DIST");
  if (isPoll) {
    // Se já houver qualquer coisa na fila, descarta o polling para não engargalar o barramento
    if (cmdQueue.length > 0 || isProcessingQueue) return;
    cmdQueue.push(cmdLine);
  } else {
    // Comandos interativos do usuário (clique em botões) têm prioridade absoluta no topo da fila
    cmdQueue.unshift(cmdLine);
  }
  drainQueue();
}

async function drainQueue() {
  if (isProcessingQueue || cmdQueue.length === 0) return;
  isProcessingQueue = true;

  while (cmdQueue.length > 0) {
    const cmdLine = cmdQueue.shift();
    serialSend(cmdLine);

    // Aguarda ACK ou timeout
    await new Promise((resolve) => {
      ackResolver = resolve;
      setTimeout(() => {
        if (ackResolver === resolve) {
          ackResolver = null;
          resolve(null); // timeout — avança sem ACK
        }
      }, ACK_TIMEOUT_MS);
    });
  }

  isProcessingQueue = false;
}

async function discoverESPPort() {
  try {
    const ports = await SerialPort.list();
    // Filtra para achar chips de ponte USB-serial Silicon Labs (ESP32 DevKit)
    const siliconLabsPorts = ports.filter(p => 
      (p.manufacturer && p.manufacturer.toLowerCase().includes("silicon labs")) ||
      (p.friendlyName && p.friendlyName.toLowerCase().includes("cp210"))
    );
    
    const candidates = siliconLabsPorts.length > 0 ? siliconLabsPorts : ports;
    
    for (const p of candidates) {
      if (p.friendlyName && (p.friendlyName.toLowerCase().includes("bluetooth") || p.friendlyName.toLowerCase().includes("standard serial"))) {
        continue;
      }
      
      console.log(`[DISCOVERY] Testando porta candidata: ${p.path} (${p.friendlyName || 'Sem nome'})`);
      const probe = new SerialPort({ path: p.path, baudRate: 115200, autoOpen: false });
      
      const success = await new Promise((resolve) => {
        let timer = null;
        let lineParser = null;
        
        probe.open((err) => {
          if (err) {
            resolve(false);
            return;
          }
          
          lineParser = probe.pipe(new ReadlineParser({ delimiter: "\n" }));
          lineParser.on("data", (data) => {
            const line = data.trim();
            console.log(`[DISCOVERY PROBE ${p.path}] RX: ${line}`);
            if (line.includes("ESP2 CORE MASTER") || line.includes('"device":"ESP2"') || (line.includes('"type":"PONG"') && !line.includes('"status":"ERROR"'))) {
              clearTimeout(timer);
              resolve(true);
            }
          });
          
          // Envia ping de probe
          probe.write('{"type":"CMD","cmd":"PING","target":"ESP2","req_id":"PROBE"}\n', () => {
            timer = setTimeout(() => {
              resolve(false);
            }, 2800); // 2.8s para dar tempo do ESP32 dar boot
          });
        });
      });
      
      try { await new Promise(r => probe.close(() => r())); } catch {}
      
      if (success) {
        console.log(`[DISCOVERY] ✓ ESP2 detectado na porta ${p.path}`);
        return p.path;
      }
    }
  } catch (err) {
    console.error("[DISCOVERY] Erro no escaneamento:", err.message);
  }
  return null;
}

// ─── Conexão Serial ───────────────────────────────────────────────────────────
async function openSerial() {
  // Se a porta configurada for "AUTO" ou se estivermos em loop de erro, podemos varrer
  if (bridgeConfig.port === "AUTO" || bridgeConfig.port === undefined || bridgeConfig.port === "COM5") {
    const found = await discoverESPPort();
    if (found) {
      SERIAL_PORT = found;
    } else {
      console.warn(`[SERIAL] ESP2 não respondendo em nenhuma porta. Usando padrão/último: ${SERIAL_PORT}`);
    }
  }

  port = new SerialPort({ path: SERIAL_PORT, baudRate: BAUD_RATE, autoOpen: false });
  const parser = port.pipe(new ReadlineParser({ delimiter: "\n" }));
  
  port.open((err) => {
    if (err) { 
      console.error(`[SERIAL] Erro ao abrir ${SERIAL_PORT}: ${err.message} — retry em 4s`); 
      setTimeout(openSerial, 4000); 
      return; 
    }
    console.log(`[SERIAL] OK: ${SERIAL_PORT} @ ${BAUD_RATE}`);
    broadcast({ type: "bridge_status", serial: "open", port: SERIAL_PORT });
  });
  
  parser.on("data", (line) => parseSerial(line.trim()));
  
  port.on("close", () => { 
    console.warn("[SERIAL] Fechada"); 
    broadcast({ type: "bridge_status", serial: "closed" }); 
    setTimeout(openSerial, 3000); 
  });
  
  port.on("error", (err) => console.error("[SERIAL] Erro:", err.message));
}

// ─── Tabela de roteamento RS485 ───────────────────────────────────────────────
// Mapeia device_id → endereço numérico do Arduino no barramento.
// Para adicionar um novo dispositivo: basta incluir uma linha aqui.
const DEVICE_ADDR = {
  "ARD_01": 1,
  "ARD_02": 2,
  "ARD_03": 3,
  "ARD_04": 4,
  "ARD_05": 5,
  "ARD_06": 6,
};

/**
 * Traduz mensagens JSON do frontend para o formato de texto simples
 * que o firmware Arduino espera: "CMD ADDR\n"
 * Ex: {"type":"CMD","cmd":"RUN","target":"ARD_05"} → "RUN 5\n"
 */
function translateAndSend(rawMsg) {
  let parsed = null;
  try { parsed = JSON.parse(rawMsg); } catch { /* não é JSON — envia direto */ }

  if (parsed && parsed.type === "CMD" && parsed.cmd) {
    console.log(`[CMD] ${rawMsg.substring(0, 80)}`);
    
    // Se a porta aberta for a COM4 (Arduino Uno direto via USB), traduz para texto plano
    if (SERIAL_PORT === "COM4") {
      const addr = DEVICE_ADDR[parsed.target] || 1;
      let argVal = "";
      if (parsed.value !== undefined) argVal = parsed.value;
      else if (parsed.angle !== undefined) argVal = parsed.angle;
      else if (parsed.time !== undefined) argVal = parsed.time;
      else if (parsed.duration !== undefined) argVal = parsed.duration;
      
      const textCmd = `${parsed.cmd} ${addr} ${argVal}`.trim();
      console.log(`[UNO DIRECT] Convertido JSON para texto plano: "${textCmd}"`);
      enqueueCommand(textCmd);
    } else {
      // Envia o JSON completo para o ESP32 Master ler
      enqueueCommand(rawMsg);
    }
  } else {
    // Mensagem não-CMD (ex: ping de heartbeat, raw): envia como está
    serialSend(rawMsg);
  }
}

function serialSend(data) {
  if (!port?.isOpen) { console.warn("[SERIAL] Não aberta"); return; }
  const line = (typeof data === "string" ? data : JSON.stringify(data)) + "\n";
  port.write(line, (err) => { if (err) console.error("[SERIAL →] Erro:", err.message); else console.log(`[SERIAL →] ${line.trim()}`); });
}

// ─── WebSocket server ─────────────────────────────────────────────────────────
const wss = new WebSocketServer({ port: WS_PORT, verifyClient });

wss.on("connection", (ws, req) => {
  clients.add(ws);
  clientMsgCounter.set(ws, { count: 0, resetTime: Date.now() });
  console.log(`[WS] +Cliente (${clients.size}) ${req.socket.remoteAddress} [Origin: ${req.headers.origin || "Local/Direct"}]`);
  ws.send(JSON.stringify({ type: "bridge_status", serial: port?.isOpen ? "open" : "closed", port: SERIAL_PORT }));

  ws.on("message", (raw) => {
    // 1. Limite de tamanho de Payload (Prevenção de RAM Overflow)
    if (Buffer.byteLength(raw) > MAX_PAYLOAD_BYTES) {
      console.warn(`[SECURITY] Pacote rejeitado: tamanho (${Buffer.byteLength(raw)} B) excede o limite (${MAX_PAYLOAD_BYTES} B)`);
      return;
    }

    // 2. Rate Limiting por Conexão
    const rateData = clientMsgCounter.get(ws) || { count: 0, resetTime: Date.now() };
    const now = Date.now();
    if (now - rateData.resetTime > 1000) {
      rateData.count = 0;
      rateData.resetTime = now;
    }
    rateData.count++;
    clientMsgCounter.set(ws, rateData);

    if (rateData.count > MAX_MSGS_PER_SEC) {
      console.warn(`[SECURITY] Rate limit excedido para cliente ${req.socket.remoteAddress} (${rateData.count} msgs/s)`);
      return;
    }

    const msg = raw.toString().trim();
    console.log(`[WS ←] ${msg}`);
    translateAndSend(msg);
  });

  ws.on("close", () => {
    clients.delete(ws);
    clientMsgCounter.delete(ws);
    console.log(`[WS] -Cliente (${clients.size})`);
  });

  ws.on("error", (e) => {
    clients.delete(ws);
    clientMsgCounter.delete(ws);
    console.error("[WS] Erro:", e.message);
  });
});

openSerial();

console.log(`\n=== Bridge RS-485 v2 ===`);
console.log(`  Serial : ${SERIAL_PORT} @ ${BAUD_RATE}`);
console.log(`  WS     : ws://localhost:${WS_PORT}`);
console.log(`  ACK    : ${ACK_TIMEOUT_MS}ms timeout por comando\n`);
