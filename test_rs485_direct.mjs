// Teste direto RS485: envia comando ao ESP32 via serial e monitora as duas portas
// Objetivo: confirmar se o Arduino (COM7) RECEBE o sinal RS485 do ESP32 (COM6)
import { SerialPort } from 'serialport';
import { ReadlineParser } from '@serialport/parser-readline';

const ESP_PORT  = 'COM6'; // ESP32 (CP210x)
const ARD_PORT  = 'COM7'; // Arduino (CH340)
const BAUD      = 115200;
const TEST_CMD  = 'RDIST 5'; // Comando raw (sem JSON) — ESP32 vai encaminhar direto pro RS485

console.log('=== Teste RS485 Direto ===');
console.log(`ESP32: ${ESP_PORT} | Arduino: ${ARD_PORT}`);
console.log(`Comando a enviar: "${TEST_CMD}"`);
console.log('Aguardando 5s de saída das duas portas...\n');

const esp = new SerialPort({ path: ESP_PORT, baudRate: BAUD });
const ard = new SerialPort({ path: ARD_PORT, baudRate: BAUD });

const espParser = esp.pipe(new ReadlineParser({ delimiter: '\n' }));
const ardParser = ard.pipe(new ReadlineParser({ delimiter: '\n' }));

espParser.on('data', line => {
  const t = line.trim();
  if (t) console.log(`[ESP32 COM6] ${t}`);
});

ardParser.on('data', line => {
  const t = line.trim();
  if (t) console.log(`\x1b[33m[ARD05 COM7] ${t}\x1b[0m`);  // Amarelo = Arduino
});

// Aguarda as portas abrirem e envia o comando
setTimeout(() => {
  console.log(`\n>>> Enviando "${TEST_CMD}" para ESP32 via USB serial...\n`);
  esp.write(TEST_CMD + '\n');
}, 1500);

// Encerra após 6 segundos
setTimeout(() => {
  console.log('\n=== Teste Encerrado ===');
  console.log('Se "ARD05 COM7" não apareceu: RS485 não está chegando ao Arduino (verificar cabeamento).');
  console.log('Se "ARD05 COM7" apareceu: Arduino recebe mas não responde via RS485 (verificar RE/DE).');
  esp.close();
  ard.close();
  process.exit(0);
}, 6000);

esp.on('error', e => console.error('[ERRO ESP32]', e.message));
ard.on('error', e => console.error('[ERRO ARD]', e.message));
