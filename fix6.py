# -*- coding: utf-8 -*-
import sys

with open('src/pages/HardwareTest.tsx', 'r', encoding='utf-8') as f:
    content = f.read()

content = content.replace(
'''      addLog("Central de Hardware iniciada.");
      addLog("[WS] Tentando conectar automaticamente ao ESP Junior em ws://192.168.2.101:81...");
      // Tenta conectar automaticamente ao ESP Junior via Wi-Fi
      arduinoService.connectWS("ESP2", "ws://192.168.2.101:81");''',
'''      addLog("Central de Hardware iniciada.");
      addLog("[WS] Tentando conectar automaticamente ao Bridge Local (Mestre)...");
      arduinoService.connectWS("ESP_MASTER", "ws://localhost:8765");
      addLog("[WS] Tentando conectar automaticamente ao ESP Junior...");
      arduinoService.connectWS("ESP2", "ws://192.168.2.101:81");''')

with open('src/pages/HardwareTest.tsx', 'w', encoding='utf-8') as f:
    f.write(content)
