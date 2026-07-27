import serial
import time
import json

ESP_PORT = 'COM5'
BAUD = 115200

def testar_esp32_gateway():
    print(f"Conectando ao ESP32 (Master) na porta {ESP_PORT}...")
    ser = serial.Serial(ESP_PORT, BAUD, timeout=3)
    time.sleep(2)
    ser.read_all()
    
    # 1. Envia um PING JSON para o ESP32 para verificar conexao
    print("\n--- 1. Testando PING com o ESP32 ---")
    cmd_ping = '{"type":"CMD", "cmd":"PING", "target":"ESP2"}\n'
    ser.write(cmd_ping.encode('utf-8'))
    
    t0 = time.time()
    while time.time() - t0 < 3:
        if ser.in_waiting:
            line = ser.readline().decode('utf-8', errors='ignore').strip()
            print("[ESP32 RX]", line)
            if "PONG" in line:
                break
                
    # 2. Envia a ordem ROT_07 para o Arduino 5 via gateway RS485 do ESP32
    print("\n--- 2. Enviando ROT_07 do ESP32 para o Arduino 5 ---")
    cmd_rot07 = '{"type":"CMD", "cmd":"ROT_07", "target":"ARD_05"}\n'
    ser.write(cmd_rot07.encode('utf-8'))
    
    t0 = time.time()
    while time.time() - t0 < 6:
        if ser.in_waiting:
            line = ser.readline().decode('utf-8', errors='ignore').strip()
            print("[ESP32 RX]", line)
            # Para quando receber o report
            if '"type":"report"' in line and '"routine_id":"ROT_07"' in line:
                break
                
    ser.close()

if __name__ == "__main__":
    testar_esp32_gateway()
