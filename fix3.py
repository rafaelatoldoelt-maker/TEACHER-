# -*- coding: utf-8 -*-
import sys

with open('src/pages/HardwareTest.tsx', 'r', encoding='utf-8') as f:
    content = f.read()

old_run = '''  const handleRun = async () => {
    setRunning(true);
    addCardLog([RUN] Solicitando RUN para ...);
    try {
      const report = await arduinoService.executeRoutine("RUN" as any, ctrl.id, 2500);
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
  };'''

new_run = '''  const handleRun = async () => {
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
  };'''

content = content.replace(old_run, new_run)

with open('src/pages/HardwareTest.tsx', 'w', encoding='utf-8') as f:
    f.write(content)
