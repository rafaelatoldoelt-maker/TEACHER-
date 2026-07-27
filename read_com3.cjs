const { SerialPort } = require('serialport');
const { ReadlineParser } = require('@serialport/parser-readline');

const port = new SerialPort({ path: 'COM3', baudRate: 115200 });
const parser = port.pipe(new ReadlineParser({ delimiter: '\n' }));

parser.on('data', data => {
  console.log(data.trim());
});

port.on('open', () => {
  console.log('--- ABRINDO COM3 ---');
  setTimeout(() => {
    console.log('--- FIM DO DIAGNOSTICO ---');
    port.close();
    process.exit(0);
  }, 4000);
});
