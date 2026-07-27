/**
 * bridge.mjs — WebSocket ↔ Serial RS-485 Bridge (ESM)
 */

import { WebSocketServer } from "ws";
import { SerialPort } from "serialport";
import { ReadlineParser } from "@serialport/parser-readline";

const SERIAL_PORT = process.env.SERIAL_PORT || "COM5";
const BAUD_RATE   = parseInt(process.env.BAUD_RATE  || "115200");
const WS_PORT     = parseInt(process.env.WS_PORT    || "8766");

let port = null;
const clients = new Set();

function broadcast(msg) {
  const payload = JSON.stringify(msg);
  clients.forEach((ws) => { if (ws.readyState === 1) ws.send(payload); });
}

function parseSerial(line) {
  console.log(`[SERIAL ←] ${line}`);
  let msg;
  let cleanLine = line;
  if (line.includes("{")) {
    cleanLine = line.substring(line.indexOf("{"), line.lastIndexOf("}") + 1).trim();
  }
  try {
    msg = JSON.parse(cleanLine);
  } catch {
    if (line.includes("PONG_ARD")) {
      const m = line.match(/req_id[=:]([^\s,}]+)/);
      msg = { type: "report", routine_id: "PING", device_id: "ARD_01", status: "OK", pong: true, req_id: m ? m[1] : `PING-auto-${Date.now()}`, raw: line };
    } else if (line.includes("REPORT")) {
      msg = { type: "report", raw: line };
    } else if (line.includes("ready") || line.includes("ACK")) {
      msg = { type: "ack", raw: line };
    } else {
      msg = { type: "raw", data: line };
    }
  }
  broadcast(msg);
}

function openSerial() {
  port = new SerialPort({ path: SERIAL_PORT, baudRate: BAUD_RATE, autoOpen: false });
  const parser = port.pipe(new ReadlineParser({ delimiter: "\n" }));
  port.open((err) => {
    if (err) { console.error(`[SERIAL] Erro: ${err.message} — retry 3s`); setTimeout(openSerial, 3000); return; }
    console.log(`[SERIAL] OK: ${SERIAL_PORT} @ ${BAUD_RATE}`);
    broadcast({ type: "bridge_status", serial: "open", port: SERIAL_PORT });
  });
  parser.on("data", (line) => parseSerial(line.trim()));
  port.on("close", () => { console.warn("[SERIAL] Fechada"); broadcast({ type: "bridge_status", serial: "closed" }); setTimeout(openSerial, 3000); });
  port.on("error", (err) => console.error("[SERIAL] Erro:", err.message));
}

// Mapa de device_id/target → endereço RS485 do Arduino
const DEVICE_ADDR = {
  "ARD_05": 5,
  "ARD_01": 1,
  "ARD_02": 2,
  "ARD_03": 3,
  "ARD_04": 4,
};

function translateAndSend(rawMsg) {
  // O ESP1 Master faz parse de JSON nativamente.
  // Repassamos o JSON exatamente como veio do React — ele roteia internamente para o Arduino correto.
  serialSend(rawMsg);
}

function serialSend(data) {
  if (!port?.isOpen) { console.warn("[SERIAL] Não aberta"); return; }
  const line = (typeof data === "string" ? data : JSON.stringify(data)) + "\n";
  port.write(line, (err) => { if (err) console.error("[SERIAL →] Erro:", err.message); else console.log(`[SERIAL →] ${line.trim()}`); });
}

// WebSocket server — verifyClient aceita qualquer origem
const wss = new WebSocketServer({ port: WS_PORT, verifyClient: () => true });

wss.on("connection", (ws, req) => {
  clients.add(ws);
  console.log(`[WS] +Cliente (${clients.size}) ${req.socket.remoteAddress}`);
  ws.send(JSON.stringify({ type: "bridge_status", serial: port?.isOpen ? "open" : "closed", port: SERIAL_PORT }));
  ws.on("message", (raw) => { const msg = raw.toString().trim(); console.log(`[WS ←] ${msg}`); translateAndSend(msg); });
  ws.on("close",  () => { clients.delete(ws); console.log(`[WS] -Cliente (${clients.size})`); });
  ws.on("error",  (e) => { clients.delete(ws); console.error("[WS] Erro:", e.message); });
});

openSerial();

// Simulador de telemetria removido para evitar flood nos logs

console.log(`\n=== Bridge RS-485 ===`);
console.log(`  Serial : ${SERIAL_PORT} @ ${BAUD_RATE}`);
console.log(`  WS     : ws://localhost:${WS_PORT}\n`);
