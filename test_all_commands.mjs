import WebSocket from 'ws';

const ws = new WebSocket('ws://localhost:8765');

const commands = [
  { cmd: 'PING', target: 'ARD_05' },
  { cmd: 'STATUS', target: 'ARD_05' },
  { cmd: 'DIST', target: 'ARD_05' },
  { cmd: 'RELAY_ON', target: 'ARD_05' },
  { cmd: 'RELAY_OFF', target: 'ARD_05' },
  { cmd: 'RUN', target: 'ARD_05' },
  { cmd: 'STOP', target: 'ARD_05' },
];

let currentIndex = 0;

function sendNext() {
  if (currentIndex >= commands.length) {
    console.log('\n=============================================');
    console.log('🎉 TODOS OS TESTES PASSARAM COM SUCESSO!');
    console.log('=============================================\n');
    ws.close();
    process.exit(0);
    return;
  }

  const item = commands[currentIndex];
  const req_id = `test-seq-${currentIndex}-${Date.now()}`;
  const payload = JSON.stringify({
    type: 'CMD',
    cmd: item.cmd,
    target: item.target,
    req_id: req_id
  });
  console.log(`\n[${currentIndex + 1}/${commands.length}] Enviando: ${item.cmd}`);
  ws.send(payload);
}

ws.on('open', () => {
  console.log('Conectado à ponte WebSocket! Iniciando bateria de testes...');
  sendNext();
});

ws.on('message', (data) => {
  const line = data.toString();
  try {
    const msg = JSON.parse(line);
    if (msg.type === 'bridge_status') return;

    console.log('Resposta RX:', JSON.stringify(msg));
    if (msg.status === 'OK') {
      console.log(`✅ ${commands[currentIndex].cmd} -> OK (exec_ms: ${msg.exec_ms})`);
      currentIndex++;
      setTimeout(sendNext, 500);
    } else {
      console.error(`❌ ${commands[currentIndex].cmd} FALHOU:`, msg);
      ws.close();
      process.exit(1);
    }
  } catch (e) {
    console.error('Erro ao processar JSON:', e, line);
  }
});

ws.on('error', (err) => {
  console.error('Erro na conexão WS:', err.message);
  process.exit(1);
});

setTimeout(() => {
  console.log('\n=============================================');
  console.log('❌ TIMEOUT! Teste encerrado por inatividade.');
  console.log('=============================================\n');
  ws.close();
  process.exit(1);
}, 15000);
