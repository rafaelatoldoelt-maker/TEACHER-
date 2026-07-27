import { SerialPort } from 'serialport';
import { ReadlineParser } from '@serialport/parser-readline';

const ESP_PORT = 'COM6';
const BAUD = 115200;

console.log(`=== MONITORANDO ESP32 (${ESP_PORT} @ ${BAUD}) ===`);

const esp = new SerialPort({ path: ESP_PORT, baudRate: BAUD });
const parser = esp.pipe(new ReadlineParser({ delimiter: '\n' }));

parser.on('data', (data) => {
  console.log(`[ESP32]: ${data.trim()}`);
});

// Fecha após 40 segundos
setTimeout(() => {
  console.log('Finalizando monitoramento...');
  esp.close();
  process.exit(0);
}, 40000);
