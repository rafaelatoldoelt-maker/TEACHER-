const { SerialPort } = require('serialport');
const { ReadlineParser } = require('@serialport/parser-readline');

console.log('Iniciando monitoramento duplo...');

const portArduino = new SerialPort({ path: 'COM3', baudRate: 115200 }, (err) => {
  if (err) console.error('Aviso: Não foi possível abrir COM3 (Arduino):', err.message);
});

const portESP = new SerialPort({ path: 'COM5', baudRate: 115200 }, (err) => {
  if (err) {
    console.error('Erro crítico: Não foi possível abrir COM5 (ESP32):', err.message);
    process.exit(1);
  }
});

const parserArduino = portArduino.pipe(new ReadlineParser({ delimiter: '\n' }));
const parserESP = portESP.pipe(new ReadlineParser({ delimiter: '\n' }));

parserArduino.on('data', data => {
  console.log(`[ARDUINO 6 USB] ${data.trim()}`);
});

parserESP.on('data', data => {
  console.log(`[ESP32 USB]     ${data.trim()}`);
});

portESP.on('open', () => {
  console.log('-> Conectado ao ESP32 (COM5).');
  
  setTimeout(() => {
    const cmd = JSON.stringify({
      type: "CMD",
      cmd: "PING",
      target: "ARD_06",
      req_id: "DUAL-MONITOR-TEST"
    });
    console.log(`\n--- ENVIANDO PING DO ESP32: ${cmd} ---\n`);
    portESP.write(cmd + '\n');
  }, 3000);
});

portArduino.on('open', () => {
  console.log('-> Conectado ao Arduino 6 (COM3).');
});

// Encerra após 10 segundos
setTimeout(() => {
  console.log('\n--- FIM DO TESTE ---');
  if (portArduino.isOpen) portArduino.close();
  if (portESP.isOpen) portESP.close();
  process.exit(0);
}, 10000);
