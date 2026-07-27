/**
 * bridge.js — WebSocket ↔ Serial RS-485 Bridge
 * App → WS → bridge.js → COM5 (ESP32) → MAX485 → Arduino
 * Arduino → MAX485 → COM5 (ESP32) → bridge.js → WS → App
 *
 * Porta padrão WS: 8765
 * Porta Serial: COM5 @ 115200
 */

const { WebSocketServer } = require("ws");
const { SerialPort } = require("serialport");
const { ReadlineParser } = require("@serialport/parser-readline");

const SERIAL_PORT = process.env.SERIAL_PORT || "COM5";
const BAUD_RATE   = parseInt(process.env.BAUD_RATE  || "115200");
const WS_PORT     = parseInt(process.env.WS_PORT    || "8765");

// ── Serial ────────────────────────────────────────────────────────────────────
let port = null;
let parser = null;

function openSerial(onLine) {
  port = new SerialPort({ path: SERIAL_PORT, baudRate: BAUD_RATE, autoOpen: false });
  parser = port.pipe(new ReadlineParser({ delimiter: "\n" }));

  port.open((err) => {
    if (err) {
      console.error(`[SERIAL] Erro ao abrir ${SERIAL_PORT}:`, err.message);
      console.log("[SERIAL] Tentando novamente em 3s...");
      setTimeout(() => openSerial(onLine), 3000);
      return;
    }
    console.log(`[SERIAL] Conectado: ${SERIAL_PORT} @ ${BAUD_RATE}`);
  });

  parser.on("data", (line) => {
    const raw = line.trim();
    if (!raw) return;
    console.log(`[SERIAL ←] ${raw}`);
    onLine(raw);
  });

  port.on("error", (err) => {
    console.error("[SERIAL] Erro:", err.message);
  });

  port.on("close", () => {
    console.warn("[SERIAL] Porta fechada — reconectando em 3s...");
    setTimeout(() => openSerial(onLine), 3000);
  });
}

function serialSend(data) {
  if (!port || !port.isOpen) {
    console.warn("[SERIAL] Porta não aberta — descartando:", data);
    return;
  }
  const payload = typeof data === "string" ? data : JSON.stringify(data);
  port.write(payload + "\n", (err) => {
    if (err) console.error("[SERIAL →] Erro ao escrever:", err.message);
    else     console.log(`[SERIAL →] ${payload}`);
  });
}

// ── WebSocket Server ───────────────────────────────────────────────────────────
const wss = new WebSocketServer({ port: WS_PORT });
const clients = new Set();

console.log(`[WS] Servidor iniciado na porta ${WS_PORT}`);
console.log(`[WS] App deve conectar em ws://localhost:${WS_PORT}`);

wss.on("connection", (ws, req) => {
  clients.add(ws);
  console.log(`[WS] Cliente conectado (${clients.size} total) — ${req.socket.remoteAddress}`);

  // Notify client of serial status
  ws.send(JSON.stringify({ type: "bridge_status", serial: port?.isOpen ? "open" : "closed", port: SERIAL_PORT }));

  ws.on("message", (raw) => {
    const msg = raw.toString().trim();
    console.log(`[WS ←] ${msg}`);
    // Forward to serial
    serialSend(msg);
  });

  ws.on("close", () => {
    clients.delete(ws);
    console.log(`[WS] Cliente desconectado (${clients.size} restantes)`);
  });

  ws.on("error", (err) => {
    console.error("[WS] Erro no cliente:", err.message);
    clients.delete(ws);
  });
});

// ── Bridge: Serial → WebSocket broadcast ──────────────────────────────────────
openSerial((line) => {
  // Try to parse as JSON; if not, wrap it
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    // Parse common Arduino responses into structured messages
    if (line.includes("PONG_ARD")) {
      msg = { type: "report", routine_id: "PING", device_id: "ARD_01", status: "OK", pong: true, raw: line };
      // Add req_id if present in line
      const m = line.match(/req_id=([^\s]+)/);
      if (m) msg.req_id = m[1];
    } else if (line.includes("ROT_") || line.includes("REPORT")) {
      msg = { type: "report", raw: line };
    } else {
      msg = { type: "raw", data: line };
    }
  }

  const payload = JSON.stringify(msg);
  clients.forEach((ws) => {
    if (ws.readyState === 1 /* OPEN */) {
      ws.send(payload);
    }
  });
});

console.log(`\n=== Bridge RS-485 ativo ===`);
console.log(`  Serial : ${SERIAL_PORT} @ ${BAUD_RATE} baud`);
console.log(`  WS     : ws://localhost:${WS_PORT}`);
console.log(`  No app : conecte em ws://localhost:${WS_PORT}\n`);
