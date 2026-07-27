import serial
import time

ESP_PORT = 'COM5'
BAUD = 115200

def testar_fluxo_completo():
    print(f"Conectando ao ESP32 (Master) na porta {ESP_PORT}...")
    ser = serial.Serial(ESP_PORT, BAUD, timeout=1)
    
    print("Aguardando o ESP32 inicializar (procurando telemetria ou Wifi conectado)...")
    t0 = time.time()
    booted = False
    while time.time() - t0 < 8:
        if ser.in_waiting:
            line = ser.readline().decode('utf-8', errors='ignore').strip()
            if line:
                print(f"[BOOT RX] {line}")
                if "CONECTADO" in line or "telemetry" in line:
                    booted = True
                    break
        time.sleep(0.05)
        
    if not booted:
        print("ESP32 nao deu sinal de boot correto. Tentando prosseguir de qualquer forma...")
    else:
        print("ESP32 pronto! Aguardando mais 1 segundo para estabilizar...")
        time.sleep(1)
        
    ser.read_all() # Limpa buffer
    
    print("\n" + "="*75)
    print("   TESTE FINAL SCADA - ENVIANDO COMANDO DE TESTE")
    print("   O Arduino 5 vai rodar a sequencia automatica (CW 3s -> freio -> CCW 3s)")
    print("="*75 + "\n")
    
    cmd = '{"type":"CMD", "cmd":"RUN", "target":"ARD_05"}\n'
    print(f"[{time.strftime('%H:%M:%S')}] Enviando: {cmd.strip()}")
    ser.write(cmd.encode('utf-8'))
    
    t0 = time.time()
    # Esperamos 12 segundos pelo relatorio
    while time.time() - t0 < 12:
        if ser.in_waiting:
            line = ser.readline().decode('utf-8', errors='ignore').strip()
            if line:
                print(f"[{time.strftime('%H:%M:%S')}] [ESP32 RX] {line}")
                if '"device":"ARD_05"' in line and '"cmd":"RUN"' in line:
                    print("\n" + "="*75)
                    print("   SUCESSO! TESTE CONCLUIDO E REGISTRADO VIA RS485!")
                    print("="*75 + "\n")
                    break
        time.sleep(0.01)
        
    ser.close()

if __name__ == "__main__":
    testar_fluxo_completo()
