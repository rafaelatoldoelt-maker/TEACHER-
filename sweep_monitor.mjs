import { SerialPort } from 'serialport';
import { ReadlineParser } from '@serialport/parser-readline';

const ESP_PORT = 'COM6';
const ARD_PORT = 'COM7';
const BAUD = 115200;

console.log('=== INICIANDO MONITOR DE VARREDURA DE PINOS RS485 ===');
console.log(`Abrindo ESP32 (${ESP_PORT} @ ${BAUD}) e Arduino (${ARD_PORT} @ ${BAUD})...`);

const esp = new SerialPort({ path: ESP_PORT, baudRate: BAUD });
const ard = new SerialPort({ path: ARD_PORT, baudRate: BAUD });

const espParser = esp.pipe(new ReadlineParser({ delimiter: '\n' }));
const ardParser = ard.pipe(new ReadlineParser({ delimiter: '\n' }));

espParser.on('data', (data) => {
  console.log(`[ESP32]: ${data.trim()}`);
});

ardParser.on('data', (data) => {
  console.log(`[ARDUINO]: ${data.trim()}`);
});

// Fecha após 30 segundos
setTimeout(() => {
  console.log('Finalizando monitor de varredura...');
  esp.close();
  ard.close();
  process.exit(0);
}, 30000);
