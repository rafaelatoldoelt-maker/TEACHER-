import WebSocket from 'ws';

const ws = new WebSocket('ws://192.168.2.102:81');

ws.on('open', async () => {
  console.log('✅ Conectado ao ESP32 Master!');
  
  // Test Arduino 1
  console.log('\n--- 🚀 Testando Arduino 1 (ARD-1) ---');
  ws.send(JSON.stringify({ type: "cmd", device: "ARD-1", action: "run", req_id: "test1" }));
  await new Promise(r => setTimeout(r, 6000)); // aguarda 6s para a varredura

  // Test Arduino 2
  console.log('\n--- 🚀 Testando Arduino 2 (ARD-2) ---');
  ws.send(JSON.stringify({ type: "cmd", device: "ARD-2", action: "run", req_id: "test2" }));
  await new Promise(r => setTimeout(r, 6000));

  // Test Arduino 3
  console.log('\n--- 🚀 Testando Arduino 3 (ARD-3) ---');
  ws.send(JSON.stringify({ type: "cmd", device: "ARD-3", action: "run", req_id: "test3" }));
  await new Promise(r => setTimeout(r, 6000));

  console.log('\n✅ Teste Sequencial Concluido!');
  process.exit(0);
});

ws.on('message', (data) => {
  console.log('📩 Resposta:', data.toString());
});

ws.on('error', (err) => {
  console.log('❌ Erro de Conexao:', err.message);
});
