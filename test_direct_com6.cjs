const { SerialPort } = require('serialport');
const { ReadlineParser } = require('@serialport/parser-readline');

const port = new SerialPort({ path: 'COM6', baudRate: 115200 }, (err) => {
  if (err) {
    console.error('Error opening COM6:', err.message);
    process.exit(1);
  }
});

const parser = port.pipe(new ReadlineParser({ delimiter: '\n' }));

parser.on('data', data => {
  console.log('[ESP32 -> PC]:', data.trim());
});

port.on('open', () => {
  console.log('COM6 opened. Waiting 2s...');
  setTimeout(() => {
    const cmd1 = JSON.stringify({ target: 'ARD_05', cmd: 'STATUS', req_id: 'test-status' }) + '\n';
    console.log('[PC -> ESP32]:', cmd1.trim());
    port.write(cmd1);
  }, 2000);

  setTimeout(() => {
    const cmd2 = JSON.stringify({ target: 'ARD_05', cmd: 'DIST', req_id: 'test-dist' }) + '\n';
    console.log('[PC -> ESP32]:', cmd2.trim());
    port.write(cmd2);
  }, 4000);

  setTimeout(() => {
    console.log('Done.');
    port.close();
    process.exit(0);
  }, 7000);
});
