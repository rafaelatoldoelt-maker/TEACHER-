import { SerialPort } from 'serialport';
import { ReadlineParser } from '@serialport/parser-readline';

const port = new SerialPort({ path: 'COM8', baudRate: 115200 });
const parser = port.pipe(new ReadlineParser({ delimiter: '\n' }));

port.on('open', () => {
  console.log('Conectado à COM8 (Arduino 5). Aguardando 2s de bootloader...');
  setTimeout(() => {
    console.log('Enviando PING 5...');
    port.write('PING 5\n');
  }, 2000);
});

parser.on('data', (line) => {
  console.log('Recebido:', line.trim());
  if (line.includes('PONG 5')) {
    console.log('Sucesso! Ping Pong via USB funcionando.');
    process.exit(0);
  }
});

setTimeout(() => {
  console.log('Timeout aguardando resposta direta na COM8.');
  process.exit(1);
}, 6000);
