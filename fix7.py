# -*- coding: utf-8 -*-
import sys

with open('src/pages/HardwareTest.tsx', 'r', encoding='utf-8') as f:
    content = f.read()

content = content.replace(
'''    const defaultIp = ctrl.ip === "localhost" ? "ws://localhost:8765" : (ctrl.ip ? ws://:81 : "ws://192.168.2.101:81");''',
'''    const defaultIp = ctrl.ip === "localhost" ? ws://:8765 : (ctrl.ip ? ws://:81 : "ws://192.168.2.101:81");''')

content = content.replace(
'''      arduinoService.connectWS("ESP_MASTER", "ws://localhost:8765");''',
'''      arduinoService.connectWS("ESP_MASTER", ws://:8765);''')

with open('src/pages/HardwareTest.tsx', 'w', encoding='utf-8') as f:
    f.write(content)
