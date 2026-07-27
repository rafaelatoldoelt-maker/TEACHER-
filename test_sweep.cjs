const WebSocket = require('ws');

const ws = new WebSocket('ws://localhost:8765');

ws.on('open', () => {
  console.log('Connected to serial bridge!');
  
  // Send PING command first
  const pingCmd = {
    type: 'cmd',
    device: 'ARD-1',
    action: 'PING',
    req_id: 'test-ping-js'
  };
  console.log('Sending PING:', pingCmd);
  ws.send(JSON.stringify(pingCmd));
  
  // Wait 2 seconds, then send RUN command
  setTimeout(() => {
    const runCmd = {
      type: 'cmd',
      device: 'ARD-1',
      action: 'run',
      req_id: 'test-run-js'
    };
    console.log('Sending RUN:', runCmd);
    ws.send(JSON.stringify(runCmd));
  }, 2000);
  
  // Wait 8 seconds, then send STOP command
  setTimeout(() => {
    const stopCmd = {
      type: 'cmd',
      device: 'ARD-1',
      action: 'stop',
      req_id: 'test-stop-js'
    };
    console.log('Sending STOP:', stopCmd);
    ws.send(JSON.stringify(stopCmd));
  }, 8000);
  
  // Close after 12 seconds
  setTimeout(() => {
    console.log('Closing connection.');
    ws.close();
  }, 12000);
});

ws.on('message', (data) => {
  try {
    const msg = JSON.parse(data.toString());
    if (msg.type !== 'telemetry') {
      console.log('Received from bridge:', msg);
    }
  } catch (e) {
    console.log('Received non-JSON from bridge:', data.toString());
  }
});

ws.on('error', (err) => {
  console.error('WebSocket Error:', err);
});
