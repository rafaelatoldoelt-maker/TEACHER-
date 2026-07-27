# -*- coding: utf-8 -*-
import sys

with open('src/pages/HardwareTest.tsx', 'r', encoding='utf-8') as f:
    content = f.read()

content = content.replace(
'''      arduinoService.connectWS("ESP2", "ws://192.168.2.101:81");''',
'''      arduinoService.connectWS("ESP_MASTER", ws://:8765);
      arduinoService.connectWS("ESP2", "ws://192.168.2.101:81");''')

with open('src/pages/HardwareTest.tsx', 'w', encoding='utf-8') as f:
    f.write(content)
