const WebSocket = require('ws');

const ws = new WebSocket('ws://localhost:8765');

ws.on('open', () => {
    console.log("Conectado ao bridge WS. Solicitando DIST a cada 500ms...");
    setInterval(() => {
        ws.send(JSON.stringify({ type: "cmd", device: "ARD-5", cmd: "DIST" }));
    }, 500);
});

ws.on('message', (data) => {
    try {
        const msg = JSON.parse(data);
        if (msg.type === "report" && msg.cmd === "DIST") {
            const d = msg.data;
            console.log(`[TELEMETRIA] Motor: ${d.motor} | SW1(Pino 7): ${d.sw1} | SW2(Pino A0): ${d.sw2} | Sensor: ${d.distance_cm}cm`);
        }
    } catch (e) {
        console.log("Raw:", data.toString());
    }
});

ws.on('error', (err) => console.log("Erro:", err));
