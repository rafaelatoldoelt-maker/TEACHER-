import { SerialPort } from 'serialport';
import { ReadlineParser } from '@serialport/parser-readline';

const portName = 'COM11';
const baudRate = 115200;

console.log(`Abring porta ${portName} para leitura de diagnostico...`);

const port = new SerialPort({
  path: portName,
  baudRate: baudRate,
  autoOpen: false
});

const parser = port.pipe(new ReadlineParser({ delimiter: '\n' }));

let timeout;

port.open((err) => {
  if (err) {
    console.error('Erro ao abrir porta:', err.message);
    process.exit(1);
  }
  console.log('Porta aberta. Aguardando saída do diagnóstico (5s)...');

  // Alterna DTR para resetar o Arduino 3 e forçar re-execução do setup()
  port.set({ dtr: false }, () => {
    setTimeout(() => {
      port.set({ dtr: true }, () => {
        console.log('--- DIAGNOSTIC OUTPUT START ---');
      });
    }, 100);
  });

  timeout = setTimeout(() => {
    console.log('--- DIAGNOSTIC OUTPUT END ---');
    port.close();
    process.exit(0);
  }, 6000);
});

parser.on('data', (line) => {
  console.log(line.trim());
});
