import { SerialPort } from 'serialport';
import { ReadlineParser } from '@serialport/parser-readline';
import WebSocket from 'ws';

const ARD_PORT = 'COM7';
const BAUD = 115200;

console.log(`Abrindo monitor serial no Arduino (${ARD_PORT} @ ${BAUD})...`);
const ard = new SerialPort({ path: ARD_PORT, baudRate: BAUD });

// Usamos parser por caractere ou linha
const parser = ard.pipe(new ReadlineParser({ delimiter: '\n' }));

parser.on('data', (data) => {
  console.log(`[ARD SERIAL OUT]: ${data.trim()}`);
});

ard.on('open', () => {
  console.log('Monitor serial do Arduino aberto com sucesso.');
  
  // Agora conecta no WebSocket do Bridge
  console.log('Conectando no WebSocket do Bridge...');
  const ws = new WebSocket('ws://localhost:8765');
  
  ws.on('open', () => {
    console.log('WS conectado. Aguardando 1.5s antes de enviar PING...');
    setTimeout(() => {
      const payload = JSON.stringify({
        type: 'CMD',
        cmd: 'PING',
        target: 'ARD_05',
        req_id: 'mon-test-' + Date.now()
      });
      console.log('WS TX:', payload);
      ws.send(payload);
    }, 1500);
  });
  
  ws.on('message', (data) => {
    console.log('WS RX:', data.toString());
  });
});

ard.on('error', (err) => {
  console.error('Erro na serial do Arduino:', err.message);
});

// Finaliza após 8 segundos
setTimeout(() => {
  console.log('Finalizando monitoramento...');
  ard.close();
  process.exit(0);
}, 8000);
