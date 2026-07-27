import WebSocket from 'ws';

const ws = new WebSocket('ws://localhost:8765');

ws.on('open', () => {
  console.log('[DIAG] Conectado. Enviando RUN...');
  ws.send(JSON.stringify({ type: 'CMD', cmd: 'RUN', target: 'ARD_05', req_id: 'diag-run' }));
});

ws.on('message', (data) => {
  const parsed = JSON.parse(data.toString());
  if (parsed.type === 'bridge_status') return;
  console.log('[DIAG] Resposta recebida:');
  console.log(JSON.stringify(parsed, null, 2));
  ws.close();
  process.exit(0);
});

ws.on('error', (e) => {
  console.error('WS Error:', e.message);
  process.exit(1);
});
