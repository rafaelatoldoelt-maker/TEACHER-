import serial
import time

PORT = "COM5"
BAUD = 115200

print(f"[SYSTEM] Conectando a {PORT} a {BAUD} baud (Sem reset agressivo)...")
try:
    # Abre sem mexer manualmente em DTR/RTS
    ser = serial.Serial(PORT, BAUD, timeout=0.5)
    
    # Limpa buffers
    ser.reset_input_buffer()
    
    print("[SYSTEM] Lendo dados da Serial. Se não aparecer nada em 3 segundos, aperte o botão RST físico do ESP32...")
    start = time.time()
    
    while time.time() - start < 15:
        if ser.in_waiting > 0:
            line = ser.readline().decode('utf-8', errors='replace').strip()
            if line:
                line_safe = "".join(c if ord(c) < 128 else '?' for c in line)
                print(line_safe)
        time.sleep(0.01)
        
    ser.close()
    print("[SYSTEM] Fim da leitura.")
except Exception as e:
    print(f"[SYSTEM ERRO] {e}")
