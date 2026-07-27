import { SerialPort } from 'serialport';
import { ReadlineParser } from '@serialport/parser-readline';

const portName = 'COM8';
const baudRate = 115200;

console.log(`[TESTE] Conectando ao Arduino Uno na porta ${portName} a ${baudRate} bps...`);

const port = new SerialPort({ path: portName, baudRate });
const parser = port.pipe(new ReadlineParser({ delimiter: '\n' }));

port.on('open', () => {
  console.log(`[TESTE] Porta aberta. Aguardando boot...`);
  setTimeout(() => {
    console.log(`[TESTE] Enviando RUN 5...`);
    port.write('RUN 5\n');
  }, 2000);
});

parser.on('data', (line) => {
  console.log(`[RECV] ${line}`);
});

port.on('error', (err) => {
  console.error(`[ERRO] ${err.message}`);
  process.exit(1);
});

setTimeout(() => {
  console.log(`[TESTE] Concluído.`);
  port.close();
  process.exit(0);
}, 4000);
