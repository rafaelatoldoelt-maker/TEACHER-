const { SerialPort } = require('serialport');
const { ReadlineParser } = require('@serialport/parser-readline');

const port = new SerialPort({ path: 'COM6', baudRate: 115200 }, (err) => {
  if (err) {
    console.error('Erro ao conectar no ESP32 (COM6):', err.message);
    process.exit(1);
  }
});

const parser = port.pipe(new ReadlineParser({ delimiter: '\n' }));

parser.on('data', data => {
  const line = data.trim();
  console.log(`[ESP32] ${line}`);
  if (line.includes('"status":"OK"') || line.includes('"pong":true')) {
    console.log('\n✅ PING-PONG CONCLUÍDO COM SUCESSO! O Arduino 5 respondeu ao ESP32! ✅');
  }
});

port.on('open', () => {
  console.log('Conectado ao ESP32 na porta COM6.');
  console.log('Aguardando a inicialização do ESP32 (2 segundos)...');
  
  setTimeout(() => {
    const command = JSON.stringify({
      type: "CMD",
      cmd: "PING",
      target: "ARD_05",
      req_id: "PING-PONG-INTEGRATION"
    });
    
    console.log(`Enviando comando para o ESP32: ${command}`);
    port.write(command + '\n');
  }, 2500);

  // Fecha o script após 8 segundos
  setTimeout(() => {
    console.log('Fechando conexão.');
    port.close();
    process.exit(0);
  }, 8000);
});
