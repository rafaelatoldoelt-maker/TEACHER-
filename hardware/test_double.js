const { SerialPort, ReadlineParser } = require('serialport');
const esp = new SerialPort({ path: 'COM5', baudRate: 115200 });
const ard = new SerialPort({ path: 'COM4', baudRate: 115200 });
const pEsp = esp.pipe(new ReadlineParser({ delimiter: '\n' }));
const pArd = ard.pipe(new ReadlineParser({ delimiter: '\n' }));

pEsp.on('data', l => console.log('ESP:', l.trim()));
pArd.on('data', l => console.log('ARD:', l.trim()));

setTimeout(() => {
  console.log('>>> ENVIANDO PING VIA ESP32');
  esp.write('{"type":"CMD","cmd":"PING","target":"ARD_05"}\n');
}, 3000);

setTimeout(() => process.exit(), 7000);
