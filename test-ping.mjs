import WebSocket from 'ws';

const ws = new WebSocket('ws://localhost:8765');

ws.on('open', () => {
  console.log('Conectado ao bridge. Enviando PING para ARD-5...');
  const msg = {
    type: "CMD",
    cmd: "PING",
    target: "ARD-5",
    req_id: "TEST-PING-ARD5"
  };
  ws.send(JSON.stringify(msg));
});

ws.on('message', (data) => {
  const str = data.toString();
  console.log('Recebido:', str);
  if (str.includes("TEST-PING-ARD5") || str.includes("PONG 5")) {
     console.log('Sucesso!');
     process.exit(0);
  }
});

ws.on('error', (err) => {
  console.error('Erro no WebSocket:', err);
  process.exit(1);
});

setTimeout(() => {
  console.log('Timeout aguardando resposta do Arduino 5 (está ligado no RS485?).');
  process.exit(1);
}, 6000);
