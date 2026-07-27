// Diagnóstico: captura o que bridge.mjs manda via WS ao fazer RDIST
import WebSocket from 'ws';

const ws = new WebSocket('ws://localhost:8765');

let count = 0;
ws.on('open', () => {
  console.log('[DIAG] Conectado. Enviando RDIST...');
  ws.send(JSON.stringify({ type: 'CMD', cmd: 'RDIST', target: 'ARD_05', req_id: 'diag-1' }));
});

ws.on('message', (data) => {
  const line = data.toString();
  count++;
  console.log(`\n[MSG #${count}] Raw String:`);
  console.log(line);
  console.log(`[MSG #${count}] Comprimento: ${line.length} chars`);
  
  try {
    const parsed = JSON.parse(line);
    console.log(`[MSG #${count}] ✅ JSON VÁLIDO. type=${parsed.type} status=${parsed.status}`);
    if (parsed.data) {
      console.log(`[MSG #${count}]   data:`, JSON.stringify(parsed.data));
    }
    if (parsed._recovered) {
      console.log(`[MSG #${count}]   ⚠️ RECUPERADO via EMI Recovery! raw:`, parsed.raw?.substring(0, 80));
    }
    if (parsed.type === 'bridge_status') return;
  } catch (e) {
    console.error(`[MSG #${count}] ❌ JSON INVÁLIDO: ${e.message}`);
    // Mostra onde está o problema
    console.log(`[MSG #${count}]   Primeiros 100 chars:`, JSON.stringify(line.substring(0, 100)));
    console.log(`[MSG #${count}]   Últimos 50 chars:`, JSON.stringify(line.substring(line.length - 50)));
  }

  if (count >= 5) {
    ws.close();
    process.exit(0);
  }
  // Envia mais um RDIST
  setTimeout(() => {
    ws.send(JSON.stringify({ type: 'CMD', cmd: 'RDIST', target: 'ARD_05', req_id: `diag-${count+1}` }));
  }, 600);
});

ws.on('error', (e) => { console.error('WS Error:', e.message); process.exit(1); });
setTimeout(() => { ws.close(); process.exit(0); }, 10000);
