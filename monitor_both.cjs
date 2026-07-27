const { SerialPort } = require('serialport');
const { ReadlineParser } = require('@serialport/parser-readline');
const WebSocket = require('ws');

// Arduino 6 COM3
const portA6 = new SerialPort({ path: 'COM3', baudRate: 115200 });
const parserA6 = portA6.pipe(new ReadlineParser({ delimiter: '\n' }));
parserA6.on('data', data => console.log('[ARDUINO 6 USB] %s', data.trim()));

// ESP Junior COM5
const portESP = new SerialPort({ path: 'COM5', baudRate: 115200 });
const parserESP = portESP.pipe(new ReadlineParser({ delimiter: '\n' }));
parserESP.on('data', data => console.log('[ESP JUNIOR USB] %s', data.trim()));

setTimeout(() => {
  console.log('\n--- INICIANDO TESTE WS -> ESP -> ARDUINO 6 ---');
  const ws = new WebSocket('ws://192.168.2.105:81');
  ws.on('open', () => {
    console.log('[WS] Enviando TESTE DE ESCRITA para a rede!');
    ws.send(JSON.stringify({ type: 'CMD', cmd: 'PING', target: 'ARD-6', req_id: 'PING-TESTE' }));
    
    setTimeout(() => {
      console.log('Teste concluido. Fechando.');
      ws.close();
      portA6.close();
      portESP.close();
      process.exit(0);
    }, 5000);
  });
}, 3000);
