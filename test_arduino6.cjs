const WebSocket = require('ws');

const ws = new WebSocket('ws://192.168.2.105:81');

ws.on('open', function open() {
  console.log('Conectado ao WebSocket do ESP Junior!');
  
  // Test PING
  console.log('Enviando PING para Arduino 6...');
  ws.send(JSON.stringify({ type: 'CMD', cmd: 'PING', target: 'ARD-6', req_id: 'TEST-PING' }));
  
  // Test BLINK after 4s
  setTimeout(() => {
    console.log('Enviando BLINK para Arduino 6...');
    ws.send(JSON.stringify({ type: 'cmd', action: 'blink', device: 'ARD-6', req_id: 'TEST-BLINK' }));
  }, 4000);
  
  // Test RUN after 8s
  setTimeout(() => {
    console.log('Enviando RUN para Arduino 6...');
    ws.send(JSON.stringify({ type: 'cmd', action: 'run', device: 'ARD-6', req_id: 'TEST-RUN' }));
  }, 8000);
  
  // Test STOP after 12s
  setTimeout(() => {
    console.log('Enviando STOP para Arduino 6...');
    ws.send(JSON.stringify({ type: 'cmd', action: 'stop', device: 'ARD-6', req_id: 'TEST-STOP' }));
  }, 12000);

  // Close connection after 15s
  setTimeout(() => {
    console.log('Testes finalizados!');
    ws.close();
  }, 15000);
});

ws.on('message', function message(data) {
  console.log('RESPOSTA: %s', data);
});

ws.on('error', function error(err) {
  console.error('ERRO WebSocket:', err);
});
