import { SerialPort } from 'serialport';
const port = new SerialPort({ path: 'COM5', baudRate: 115200 });
port.on('data', d => console.log(d.toString()));
port.write('PING 5\n');
setTimeout(() => process.exit(0), 3000);
