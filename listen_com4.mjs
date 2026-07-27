import { SerialPort } from "serialport";
import { ReadlineParser } from "@serialport/parser-readline";

const port = new SerialPort({ path: "COM4", baudRate: 115200 });
const parser = port.pipe(new ReadlineParser({ delimiter: "\r\n" }));

parser.on("data", (line) => {
  console.log(`[${new Date().toISOString()}] COM4: ${line}`);
});

setTimeout(() => {
  port.close();
  process.exit(0);
}, 2500);
