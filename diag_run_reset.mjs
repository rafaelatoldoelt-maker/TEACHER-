import { SerialPort } from 'serialport';
import { ReadlineParser } from '@serialport/parser-readline';
import WebSocket from 'ws';

// Monitora COM8 para ver se o Arduino reseta
const port = new SerialPort({ path: 'COM8', baudRate: 115200 });
const parser = port.pipe(new ReadlineParser({ delimiter: '\n' }));

parser.on('data', (line) => {
  const t = line.trim();
  if (t) console.log(`[ARDUINO COM8] ${t}`);
});

port.on('open', () => {
  console.log(`[TESTE] Monitorando COM8... Aguardando 2s antes de enviar RUN via Bridge.`);
  
  setTimeout(() => {
    // Conecta no WS do Bridge e envia RUN
    const ws = new WebSocket('ws://localhost:8765');
    ws.on('open', () => {
      console.log('[TESTE] WS Aberto. Enviando RUN para o ESP32...');
      ws.send(JSON.stringify({ type: 'CMD', cmd: 'RUN', target: 'ARD_05', req_id: 'diag-run' }));
    });
    ws.on('message', (data) => {
      const parsed = JSON.parse(data.toString());
      if (parsed.type === 'bridge_status') return;
      console.log('[TESTE] Resposta WS recebida:');
      console.log(JSON.stringify(parsed, null, 2));
    });
  }, 2000);
});

setTimeout(() => {
  console.log(`[TESTE] Concluído.`);
  port.close();
  process.exit(0);
}, 6000);
