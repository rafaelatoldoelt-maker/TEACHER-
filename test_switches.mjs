import WebSocket from 'ws';

const ws = new WebSocket('ws://127.0.0.1:8765');

ws.on('open', () => {
  console.log('--- TEST START ---');
  
  // Step 1: Send SW1_ON
  console.log('1. Sending SW1_ON...');
  ws.send(JSON.stringify({ type: 'CMD', cmd: 'SW1_ON', target: 'ARD_05', req_id: 'SW1-ON-TEST' }));
  
  // Step 2: Request status to check btn_rev_ativo injection
  setTimeout(() => {
    console.log('\n2. Requesting DIST...');
    ws.send(JSON.stringify({ type: 'CMD', cmd: 'DIST', target: 'ARD_05', req_id: 'DIST-TEST-1' }));
  }, 1000);

  // Step 3: Send SW2_ON (should set btn_stop_ativo=1, btn_rev_ativo=0)
  setTimeout(() => {
    console.log('\n3. Sending SW2_ON...');
    ws.send(JSON.stringify({ type: 'CMD', cmd: 'SW2_ON', target: 'ARD_05', req_id: 'SW2-ON-TEST' }));
  }, 2000);

  // Step 4: Request status to check btn_stop_ativo injection
  setTimeout(() => {
    console.log('\n4. Requesting DIST...');
    ws.send(JSON.stringify({ type: 'CMD', cmd: 'DIST', target: 'ARD_05', req_id: 'DIST-TEST-2' }));
  }, 3000);

  // Step 5: Send STOP (should clear both)
  setTimeout(() => {
    console.log('\n5. Sending STOP...');
    ws.send(JSON.stringify({ type: 'CMD', cmd: 'STOP', target: 'ARD_05', req_id: 'STOP-TEST' }));
  }, 4000);

  // Step 6: Final check
  setTimeout(() => {
    console.log('\n6. Requesting DIST...');
    ws.send(JSON.stringify({ type: 'CMD', cmd: 'DIST', target: 'ARD_05', req_id: 'DIST-TEST-3' }));
  }, 5000);

  // Close connection
  setTimeout(() => {
    console.log('\n--- TEST END ---');
    ws.close();
  }, 6000);
});

ws.on('message', (data) => {
  const msg = JSON.parse(data.toString());
  // Print only relevant reports to keep output clean
  if (msg.type === 'report' && (msg.cmd === 'DIST' || msg.routine_id === 'DIST')) {
    console.log('Received DIST report:', JSON.stringify(msg.data || msg.raw?.data || msg));
  } else {
    console.log('Received raw msg:', data.toString().substring(0, 150));
  }
});

ws.on('error', (err) => {
  console.error('WebSocket Error:', err);
});
