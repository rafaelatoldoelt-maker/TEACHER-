import { SerialPort } from 'serialport';
import { ReadlineParser } from '@serialport/parser-readline';

// Configuração da porta COM do Arduino Uno
const portName = 'COM8';
const baudRate = 115200;

console.log(`[TESTE] Conectando ao Arduino Uno na porta ${portName} a ${baudRate} bps...`);

const port = new SerialPort({ path: portName, baudRate });
const parser = port.pipe(new ReadlineParser({ delimiter: '\n' }));

port.on('open', () => {
  console.log(`[TESTE] Porta aberta com sucesso!`);
  
  // 1. Liga o sensor
  console.log(`[TESTE] Enviando SENSOR_ON...`);
  port.write('SENSOR_ON\n');
  
  // 2. Faz polling do sensor a cada 500ms
  setInterval(() => {
    port.write('RDIST\n');
  }, 500);
});

parser.on('data', (line) => {
  const trimLine = line.trim();
  if (!trimLine) return;
  
  try {
    const json = JSON.parse(trimLine);
    if (json.data && json.data.distance_cm !== undefined) {
      console.log(`[SENSOR] Distância Lida: ${json.data.distance_cm} cm (Raw: ${json.data.distance_cm === 999 ? 'FALHA/DESATIVADO' : 'OK'})`);
    } else if (json.cmd === 'SENSOR_ON') {
      console.log(`[SENSOR] Sensor ativado com sucesso pelo Arduino.`);
    } else {
      console.log(`[RECV] ${trimLine}`);
    }
  } catch (e) {
    // Pode ser log de debug do arduino
    console.log(`[RAW] ${trimLine}`);
  }
});

port.on('error', (err) => {
  console.error(`[ERRO] ${err.message}`);
  process.exit(1);
});

// Finaliza após 15 segundos
setTimeout(() => {
  console.log(`[TESTE] Concluído.`);
  port.close();
  process.exit(0);
}, 15000);
