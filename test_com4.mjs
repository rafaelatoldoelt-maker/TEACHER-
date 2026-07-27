import { SerialPort } from 'serialport';

console.log('Connecting to COM4 (Arduino)...');
const port = new SerialPort({ path: 'COM4', baudRate: 115200 });

port.on('open', () => {
  console.log('COM4 open. Waiting for boot...');
  setTimeout(() => {
    console.log('Sending DIST 5...');
    port.write('DIST 5\n');
  }, 2000);
});

port.on('data', (d) => {
  console.log('[COM4 RX]:', d.toString());
});

setTimeout(() => {
  console.log('Timeout. Exiting.');
  process.exit(0);
}, 5000);
