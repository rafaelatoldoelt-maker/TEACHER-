import { WebSocketServer } from "ws";

const WS_PORT = parseInt(process.env.WS_PORT || "8765");
const clients = new Set();

function broadcast(msg) {
  const payload = JSON.stringify(msg);
  clients.forEach((ws) => { if (ws.readyState === 1) ws.send(payload); });
}

const wss = new WebSocketServer({ port: WS_PORT, verifyClient: () => true });

wss.on("connection", (ws, req) => {
  clients.add(ws);
  console.log(`[WS] +Cliente MOCK (${clients.size})`);
  ws.send(JSON.stringify({ type: "bridge_status", serial: "open", port: "COM_MOCK" }));
  
  ws.on("message", (raw) => {
    const msg = raw.toString().trim();
    console.log(`[WS ← App] ${msg}`);
    try {
      const doc = JSON.parse(msg);
      if (doc.type === "CMD") {
        setTimeout(() => {
          if (doc.cmd === "DIST") {
            broadcast({
              type: "telemetry",
              device_id: doc.target || "ARD-5",
              data: { distance_cm: Math.round(15 + Math.random() * 5), sw_rev: 1, sw_stop: 0, relay: "ON", motor: "CW" }
            });
            console.log("[MOCK → App] Enviando telemetria simulada");
          } else if (doc.cmd === "TEST_ALL") {
            broadcast({
              routine_id: "TEST_ALL",
              device_id: doc.target || "ARD-5",
              status: "OK",
              data: { dist_cm: 25, sw_rev: 0, sw_stop: 0, relay: "OK", motor: "OK" }
            });
            console.log("[MOCK → App] Enviando resultado do TEST_ALL simulado");
          } else if (doc.cmd === "BLINK") {
            broadcast({ type: "ack", cmd: "BLINK", device_id: doc.target || "ARD-5", status: "OK" });
            console.log("[MOCK → App] Enviando ACK do BLINK");
          } else {
            broadcast({ type: "ack", cmd: doc.cmd, target: doc.target || "ARD-5", status: "OK" });
            console.log(`[MOCK → App] Enviando ACK do comando ${doc.cmd}`);
          }
        }, 800); // delay realista
      }
    } catch (e) {
      console.log("Erro parse WS:", e.message);
    }
  });
  ws.on("close",  () => { clients.delete(ws); });
});

console.log(`=== MOCK Bridge RS-485 (Simulador Ativo) ===\n  WS: ws://localhost:${WS_PORT}\n`);
