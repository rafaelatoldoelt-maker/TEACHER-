import WebSocket from 'ws';

const ws = new WebSocket('ws://localhost:8765');

console.log('Iniciando conexão WebSocket com a ponte...');

ws.on('open', () => {
  console.log('Conectado à ponte WebSocket! Enviando PING para ARD_05 (Arduino 5)...');
  const payload = JSON.stringify({
    type: 'CMD',
    cmd: 'PING',
    target: 'ARD_05',
    req_id: 'test-autonomo-' + Date.now()
  });
  console.log('TX:', payload);
  ws.send(payload);
});

ws.on('message', (data) => {
  const line = data.toString();
  console.log('RX:', line);
  try {
    const msg = JSON.parse(line);
    if (msg.req_id && msg.req_id.startsWith('test-autonomo-')) {
      if (msg.status === 'OK') {
        console.log('\n=============================================');
        console.log('✅ SUCESSO! O Arduino 5 respondeu no barramento RS485!');
        console.log('=============================================\n');
        ws.close();
        process.exit(0);
      } else {
        console.log('\n=============================================');
        console.log('❌ FALHA! Resposta recebida com erro:', msg.status, msg.message || '');
        console.log('=============================================\n');
        ws.close();
        process.exit(1);
      }
    }
  } catch (e) {
    // Não é JSON válido ou formato inesperado, ignora
  }
});

ws.on('error', (err) => {
  console.error('Erro na conexão WS:', err.message);
  process.exit(1);
});

setTimeout(() => {
  console.log('\n=============================================');
  console.log('❌ TIMEOUT! Nenhuma resposta do Arduino 5 após 8 segundos.');
  console.log('=============================================\n');
  ws.close();
  process.exit(1);
}, 8000);
