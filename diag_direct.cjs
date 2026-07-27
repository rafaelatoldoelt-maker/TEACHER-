const { SerialPort } = require('serialport');
const { ReadlineParser } = require('@serialport/parser-readline');
const WebSocket = require('ws');

// 1. Open Arduino debug port COM6 @ 115200
console.log('Opening COM6 @ 115200...');
const port = new SerialPort({ path: 'COM6', baudRate: 115200 });
const parser = port.pipe(new ReadlineParser({ delimiter: '\n' }));

parser.on('data', (line) => {
  console.log(`[ARD DEBUG] ${line.trim()}`);
});

port.on('open', () => {
  console.log('COM6 opened successfully.');
  
  // 2. Connect to WebSocket bridge
  console.log('Connecting to WebSocket bridge...');
  const ws = new WebSocket('ws://localhost:8765');
  
  ws.on('open', () => {
    console.log('Connected to bridge. Sending RUN in 5 seconds...');
    
    setTimeout(() => {
      const runCmd = {
        type: 'cmd',
        device: 'ARD-1',
        action: 'run',
        req_id: 'diag-run'
      };
      console.log('Sending RUN:', runCmd);
      ws.send(JSON.stringify(runCmd));
    }, 5000);
  });
  
  ws.on('message', (data) => {
    try {
      const msg = JSON.parse(data.toString());
      if (msg.type !== 'telemetry') {
        console.log('[BRIDGE RECV]', msg);
      }
    } catch (e) {
      console.log('[BRIDGE RECV RAW]', data.toString());
    }
  });

  // Close after 12 seconds
  setTimeout(() => {
    console.log('Closing ports...');
    ws.close();
    port.close();
  }, 12000);
});

port.on('error', (err) => {
  console.error('Serial Error:', err.message);
});
