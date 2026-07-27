import { SerialPort } from "serialport";

const port = new SerialPort({ path: "COM5", baudRate: 115200 });
port.on("open", () => {
  console.log("Port open, reading for 5 seconds...");
  
  // Try to reset the board cleanly
  port.set({ dtr: false, rts: true }, () => {
    setTimeout(() => {
      port.set({ dtr: true, rts: false }, () => {
        setTimeout(() => {
          port.set({ dtr: false, rts: false });
        }, 50);
      });
    }, 100);
  });

  setTimeout(() => process.exit(0), 5000);
});

port.on("data", data => process.stdout.write(data.toString()));
