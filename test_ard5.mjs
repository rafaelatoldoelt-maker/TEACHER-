import WebSocket from 'ws';

const ws = new WebSocket('ws://127.0.0.1:8765');

ws.on('open', () => {
  console.log('Connected to Bridge');
  
  // Test PING
  const pingCmd = { type: 'CMD', cmd: 'PING', target: 'ARD_05', req_id: 'TEST-1' };
  console.log('Sending PING:', pingCmd);
  ws.send(JSON.stringify(pingCmd));
  
  // Test BLINK after 1 second
  setTimeout(() => {
    const blinkCmd = { type: 'CMD', cmd: 'BLINK', target: 'ARD_05', req_id: 'TEST-2' };
    console.log('Sending BLINK:', blinkCmd);
    ws.send(JSON.stringify(blinkCmd));
  }, 1000);
  
  // Test DIST after 2 seconds
  setTimeout(() => {
    const distCmd = { type: 'CMD', cmd: 'DIST', target: 'ARD_05', req_id: 'TEST-3' };
    console.log('Sending DIST:', distCmd);
    ws.send(JSON.stringify(distCmd));
  }, 2000);

  // Close connection after 3 seconds
  setTimeout(() => {
    console.log('Closing connection');
    ws.close();
  }, 3000);
});

ws.on('message', (data) => {
  console.log('Received:', data.toString());
});

ws.on('error', (err) => {
  console.error('WebSocket Error:', err);
});
