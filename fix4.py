# -*- coding: utf-8 -*-
import sys

with open('src/pages/HardwareTest.tsx', 'r', encoding='utf-8') as f:
    content = f.read()

content = content.replace(
'''  // Live Polling & Sensor Logs
  const [livePoll, setLivePoll]     = useState(false);
  const [sensorLogs, setSensorLogs] = useState<string[]>([]);''',
'''  // Live Polling & Sensor Logs
  const [livePoll, setLivePoll]     = useState(false);
  const [sensorLogs, setSensorLogs] = useState<string[]>([]);
  const [programMode, setProgramMode] = useState<number>(0);''')

content = content.replace(
'''  // Restore UI polling to prevent RS485 flooding
  useEffect(() => {
    if (!livePoll && !sensorAtivo) return;
    const interval = setInterval(() => {
      arduinoService.send({ type: "CMD", cmd: "DIST", target: deviceId });
    }, 500);
    return () => clearInterval(interval);
  }, [livePoll, sensorAtivo, deviceId]);''',
'''  // Restore UI polling to prevent RS485 flooding
  useEffect(() => {
    if (!livePoll && !sensorAtivo && !programMode) return;
    const interval = setInterval(() => {
      arduinoService.send({ type: "CMD", cmd: "DIST", target: deviceId });
    }, 500);
    return () => clearInterval(interval);
  }, [livePoll, sensorAtivo, programMode, deviceId]);''')

content = content.replace(
'''      if (Date.now() > ignoreTelemetryUntil.current) {
        if (data.sensor_ativo !== undefined) setSensorAtivo(Number(data.sensor_ativo));
      }''',
'''      if (Date.now() > ignoreTelemetryUntil.current) {
        if (data.sensor_ativo !== undefined) setSensorAtivo(Number(data.sensor_ativo));
        if (data.program_mode !== undefined) setProgramMode(Number(data.program_mode));
        if (msg.cmd === "PROGRAM_START" || msg.cmd === "RUN") setProgramMode(1);
        if (msg.cmd === "STOP") setProgramMode(0);
      }''')

with open('src/pages/HardwareTest.tsx', 'w', encoding='utf-8') as f:
    f.write(content)
