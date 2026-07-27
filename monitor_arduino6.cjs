const { SerialPort } = require('serialport');
const { ReadlineParser } = require('@serialport/parser-readline');
const WebSocket = require('ws');

// Connect to Arduino 6 on COM3
const port = new SerialPort({ path: 'COM3', baudRate: 115200 });
const parser = port.pipe(new ReadlineParser({ delimiter: '\n' }));

parser.on('data', data => {
  console.log('[ARDUINO 6] %s', data.trim());
});

port.on('open', () => {
  console.log('Opened COM3 at 115200');
  
  // Wait 2s for boot, then send WS commands
  setTimeout(() => {
    const ws = new WebSocket('ws://192.168.2.105:81');
    
    ws.on('open', () => {
      console.log('[WS] Connected to ESP Junior');
      
      console.log('[WS] Sending PING to ARD-6...');
      ws.send(JSON.stringify({ type: 'CMD', cmd: 'PING', target: 'ARD-6', req_id: 'PING-6' }));
      
      setTimeout(() => {
        console.log('[WS] Sending BLINK to ARD-6...');
        ws.send(JSON.stringify({ type: 'CMD', cmd: 'BLINK', target: 'ARD-6', req_id: 'BLINK-6' }));
      }, 3000);

      setTimeout(() => {
        console.log('[WS] Sending RUN to ARD-6...');
        ws.send(JSON.stringify({ type: 'CMD', action: 'run', device: 'ARD-6', req_id: 'RUN-6' }));
      }, 6000);

      setTimeout(() => {
        console.log('[WS] Sending STOP to ARD-6...');
        ws.send(JSON.stringify({ type: 'CMD', action: 'stop', device: 'ARD-6', req_id: 'STOP-6' }));
      }, 10000);

      setTimeout(() => {
        console.log('Test finished. Closing.');
        ws.close();
        port.close();
        process.exit(0);
      }, 13000);
    });
    
    ws.on('message', data => {
      console.log('[WS RESPOSTA] %s', data);
    });
    
    ws.on('error', err => {
      console.error('[WS ERROR]', err);
    });
  }, 2000);
});
