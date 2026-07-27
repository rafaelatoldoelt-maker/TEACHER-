const { SerialPort } = require('serialport');
const { ReadlineParser } = require('@serialport/parser-readline');

const portName = process.argv[2] || 'COM3';
console.log(`Conectando em ${portName}...`);

const port = new SerialPort({ path: portName, baudRate: 115200 }, (err) => {
  if (err) {
    console.error(`Erro ao abrir porta ${portName}:`, err.message);
    process.exit(1);
  }
});

const parser = port.pipe(new ReadlineParser({ delimiter: '\n' }));

parser.on('data', data => {
  console.log(data.trim());
});

port.on('open', () => {
  console.log(`--- PORTA ${portName} ABERTA ---`);
  // Força o reinício do Arduino Nano dando um pulso no DTR
  port.set({ dtr: false }, () => {
    setTimeout(() => {
      port.set({ dtr: true }, () => {
        // Espera 6 segundos para capturar todo o relatório
        setTimeout(() => {
          console.log('\n--- FIM DA LEITURA ---');
          port.close();
          process.exit(0);
        }, 6000);
      });
    }, 100);
  });
});
