import WebSocket from 'ws';

const ws = new WebSocket('ws://127.0.0.1:8765');

ws.on('open', () => {
  console.log('Connected to Bridge');
  
  const send = (cmd) => {
    const payload = { type: 'CMD', cmd: cmd, target: 'ARD_05' };
    console.log('SEND:', payload);
    ws.send(JSON.stringify(payload));
  };

  setTimeout(() => send('RUN'), 500);
  setTimeout(() => send('STOP'), 1000);
  setTimeout(() => send('RUN_CCW'), 1500);
  setTimeout(() => send('RELAY_ON'), 2000);
  setTimeout(() => send('RELAY_OFF'), 2500);
  setTimeout(() => send('RELAY_AUTO'), 3000);
  setTimeout(() => send('SENSOR_OFF'), 3500);
  setTimeout(() => send('SENSOR_ON'), 4000);
  setTimeout(() => send('PROGRAM_START'), 4500);
  setTimeout(() => send('TEST_ALL'), 5000);

  setTimeout(() => ws.close(), 6000);
});

ws.on('message', (data) => console.log('RECV:', data.toString()));
