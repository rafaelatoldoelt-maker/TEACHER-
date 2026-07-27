# -*- coding: utf-8 -*-
import sys

with open('src/pages/HardwareTest.tsx', 'r', encoding='utf-8') as f:
    content = f.read()

content = content.replace(
'''      // Listener especifico para as rotinas Node-to-Node disparadas do Mestre pro Junior
      const unsubNode = arduinoService.onMessage(msg => {
        if (msg.type === "report" && msg.routine_id === "PING_ESP2") {
          if (msg.status === "OK") {
            setLatencyNode(msg.exec_ms);
            addLog([PING_ESP2] Sucesso! Latência UDP Mestre -> Junior: ms);
          } else {
            addLog([PING_ESP2] Falha: );
          }
          setPingingNode(false);
        }
        if (msg.type === "report" && msg.action === "blink_all") {
          setBlinkingNode(false);
        }
      });

      return () => { unsub(); unsubStatus(); unsubNode(); };
    }, []);''',
'''      // Listener especifico para as rotinas Node-to-Node disparadas do Mestre pro Junior
      const unsubNode = arduinoService.onMessage(msg => {
        if (msg.type === "report" && msg.routine_id === "PING_ESP2") {
          if (msg.status === "OK") {
            setLatencyNode(msg.exec_ms);
            addLog([PING_ESP2] Sucesso! Latência UDP Mestre -> Junior: ms);
          } else {
            addLog([PING_ESP2] Falha: );
          }
          setPingingNode(false);
        }
        if (msg.type === "report" && msg.action === "blink_all") {
          setBlinkingNode(false);
        }
      });

      return () => { 
        unsub(); 
        unsubStatus(); 
        unsubNode(); 
      };
    }, []);''')

with open('src/pages/HardwareTest.tsx', 'w', encoding='utf-8') as f:
    f.write(content)
