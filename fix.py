# -*- coding: utf-8 -*-
import sys

with open('src/pages/HardwareTest.tsx', 'r', encoding='utf-8') as f:
    content = f.read()

# 1. Add ignoreTelemetryUntil
content = content.replace(
'''function EmpacotadoraPanel({ deviceId, addLog }: { deviceId: string; addLog: (t: string) => void }) {
  const { dispatch } = useFactory();

  // HC-SR04 state''',
'''function EmpacotadoraPanel({ deviceId, addLog }: { deviceId: string; addLog: (t: string) => void }) {
  const { dispatch } = useFactory();
  const ignoreTelemetryUntil = useRef<number>(0);

  // HC-SR04 state''')

# 2. Restore UI polling loop
content = content.replace(
'''  // Poll não é mais necessário pois o Arduino faz push automático a cada 300ms.
  // Mantemos o useEffect vazio ou removemos a lógica de poll.
  useEffect(() => {
    // Arduino 5 agora envia a telemetria proativamente (Push)
  }, [livePoll, deviceId]);''',
'''  // Restore UI polling to prevent RS485 flooding
  useEffect(() => {
    if (!livePoll && !sensorAtivo && !programMode) return;
    const interval = setInterval(() => {
      arduinoService.send({ type: "CMD", cmd: "DIST", target: deviceId });
    }, 500);
    return () => clearInterval(interval);
  }, [livePoll, sensorAtivo, programMode, deviceId]);''')

# 3. Add ignore logic to telemetry
content = content.replace(
'''      // Resposta do STATUS ou DIST (com distance_cm ou dist_cm)
      const data = msg.raw?.data ?? msg.raw ?? msg.data ?? msg;
      const distanceVal = data.distance_cm !== undefined ? data.distance_cm : data.dist_cm;
      if (msg.cmd === "PROGRAM_START") setProgramMode(1);
        if (msg.cmd === "STOP") setProgramMode(0);
        if (distanceVal !== undefined) {''',
'''      // Resposta do STATUS ou DIST (com distance_cm ou dist_cm)
      const data = msg.raw?.data ?? msg.raw ?? msg.data ?? msg;
      const distanceVal = data.distance_cm !== undefined ? data.distance_cm : data.dist_cm;

      if (Date.now() > ignoreTelemetryUntil.current) {
        if (msg.cmd === "PROGRAM_START") setProgramMode(1);
        if (msg.cmd === "STOP") setProgramMode(0);
        if (data.sensor_ativo !== undefined) setSensorAtivo(Number(data.sensor_ativo));
        if (data.program_mode !== undefined) setProgramMode(Number(data.program_mode));
      }

      if (distanceVal !== undefined) {''')

content = content.replace(
'''        dispatch({ type: "SET_SENSOR_VALUE", payload: { sensorId: "M15-S1", value: d } });
        if (data.sw_rev !== undefined) setSwRev(Number(data.sw_rev));
        if (data.sw_stop !== undefined) setSwStop(Number(data.sw_stop));
        if (data.btn_rev_ativo !== undefined) setBtnRevAtivo(Number(data.btn_rev_ativo));
        if (data.btn_stop_ativo !== undefined) setBtnStopAtivo(Number(data.btn_stop_ativo));
        if (data.sensor_ativo !== undefined) setSensorAtivo(Number(data.sensor_ativo));
          if (data.program_mode !== undefined) setProgramMode(Number(data.program_mode));''',
'''        dispatch({ type: "SET_SENSOR_VALUE", payload: { sensorId: "M15-S1", value: d } });
      }

      if (Date.now() > ignoreTelemetryUntil.current) {
        if (data.sw_rev !== undefined) setSwRev(Number(data.sw_rev));
        if (data.sw_stop !== undefined) setSwStop(Number(data.sw_stop));
        if (data.btn_rev_ativo !== undefined) setBtnRevAtivo(Number(data.btn_rev_ativo));
        if (data.btn_stop_ativo !== undefined) setBtnStopAtivo(Number(data.btn_stop_ativo));
      }''')

# 4. Buttons
content = content.replace(
'''              <button 
                onClick={async () => {
                  await arduinoService.send({ type: "CMD", cmd: "SENSOR_ON", target: deviceId }); setSensorAtivo(1);
                  addLog([SENSOR] ON → ); toast.success("Sensor Ativado");
                }} ''',
'''              <button 
                onClick={async () => {
                  ignoreTelemetryUntil.current = Date.now() + 2000;
                  setLivePoll(true);
                  await arduinoService.send({ type: "CMD", cmd: "SENSOR_ON", target: deviceId }); setSensorAtivo(1);
                  addLog([SENSOR] ON → ); toast.success("Sensor Ativado");
                }} ''')

content = content.replace(
'''              <button 
                onClick={async () => {
                  await arduinoService.send({ type: "CMD", cmd: "SENSOR_OFF", target: deviceId }); setSensorAtivo(0); setDistance(999);
                  addLog([SENSOR] OFF → ); toast("Sensor Desativado");
                }} ''',
'''              <button 
                onClick={async () => {
                  ignoreTelemetryUntil.current = Date.now() + 2000;
                  setLivePoll(false);
                  await arduinoService.send({ type: "CMD", cmd: "SENSOR_OFF", target: deviceId }); setSensorAtivo(0); setDistance(999);
                  addLog([SENSOR] OFF → ); toast("Sensor Desativado");
                }} ''')

# 5. handleRun
content = content.replace(
'''  const handleRun = async () => {
    setRunning(true);
    addCardLog([RUN] Solicitando RUN para ...);
    try {
      const report = await arduinoService.executeRoutine("PROGRAM_START" as any, ctrl.id, 2500);
      if (report && report.status === "OK") {
        addLog([RUN ✅] Programa iniciado em );
        addCardLog([RUN ✅] Programa iniciado);
        toast.success(${ctrl.id} ➜ PROGRAMA RODANDO);
      } else {
        const reason = report?.message || "Sem resposta";
        addLog([RUN ❌] Falha em : );
        addCardLog([RUN ❌] Falha: );
        toast.error(Falha ao iniciar : );
        setRunning(false);
      }
    } catch (e: any) {
      addCardLog([RUN ❌] Timeout: );
      toast.error(Timeout ao iniciar );
      setRunning(false);
    }
  };''',
'''  const handleRun = async () => {
    setRunning(true);
    addCardLog([RUN] Solicitando PROGRAM_START para ...);
    try {
      await sendCmd({ type: "CMD", cmd: "PROGRAM_START", target: ctrl.id }, PROGRAM_START );
      addLog([RUN ✅] Programa iniciado em );
      addCardLog([RUN ✅] Programa iniciado);
      toast.success(${ctrl.id} ➜ PROGRAMA RODANDO);
    } catch (e: any) {
      addCardLog([RUN ❌] Erro: );
      toast.error(Erro ao iniciar );
      setRunning(false);
    }
  };''')

with open('src/pages/HardwareTest.tsx', 'w', encoding='utf-8') as f:
    f.write(content)
