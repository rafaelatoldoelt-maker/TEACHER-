import { SerialPort } from 'serialport';
import { ReadlineParser } from '@serialport/parser-readline';

// Monitora Arduino
const port8 = new SerialPort({ path: 'COM8', baudRate: 115200 });
const parser8 = port8.pipe(new ReadlineParser({ delimiter: '\n' }));

// Monitora ESP32
const port6 = new SerialPort({ path: 'COM6', baudRate: 115200 });
const parser6 = port6.pipe(new ReadlineParser({ delimiter: '\n' }));

parser8.on('data', (line) => {
  const t = line.trim();
  if (t) console.log(`[ARDUINO COM8] ${t}`);
});

parser6.on('data', (line) => {
  const t = line.trim();
  if (t) console.log(`[ESP32 COM6] ${t}`);
});

port6.on('open', () => {
  console.log(`[TESTE] Portas abertas. Aguardando 4s antes de enviar RDIST e RUN...`);
  setTimeout(() => {
    console.log(`[TESTE] Enviando comando RDIST para o ESP32...`);
    port6.write('{"type":"CMD","cmd":"RDIST","target":"ARD_05","req_id":"test-rdist"}\n');
    
    // Espera 1s e envia RUN
    setTimeout(() => {
        console.log(`[TESTE] Enviando comando RUN para o ESP32...`);
        port6.write('{"type":"CMD","cmd":"RUN","target":"ARD_05","req_id":"test-run"}\n');
    }, 4000);
  }, 4000);
});

setTimeout(() => {
  console.log(`[TESTE] Concluído.`);
  port8.close();
  port6.close();
  process.exit(0);
}, 12000);
