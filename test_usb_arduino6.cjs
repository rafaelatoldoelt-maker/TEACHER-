const { SerialPort } = require('serialport');
const { ReadlineParser } = require('@serialport/parser-readline');

const port = new SerialPort({ path: 'COM3', baudRate: 115200 });
const parser = port.pipe(new ReadlineParser({ delimiter: '\n' }));

parser.on('data', data => {
  console.log('[ARDUINO 6] %s', data.trim());
});

port.on('open', () => {
  console.log('Opened COM3 at 115200');
  
  // Wait 4s for Arduino to fully reboot
  setTimeout(() => {
    console.log('[PC] Sending "PING 6" via USB...');
    port.write("PING 6\n");
    
    setTimeout(() => {
      console.log('[PC] Sending "BLINK 6" via USB...');
      port.write("BLINK 6\n");
    }, 2000);

    setTimeout(() => {
      console.log('Test finished. Closing.');
      port.close();
      process.exit(0);
    }, 4000);
  }, 4000);
});
