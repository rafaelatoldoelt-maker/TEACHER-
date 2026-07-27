import serial
import time
import threading

esp_port = 'COM5'
ard_port = 'COM4'

def read_esp(ser_esp, ser_ard):
    print("[ESP32 Listener] Iniciado.")
    start_time = time.time()
    while time.time() - start_time < 8:
        if ser_esp.in_waiting:
            line = ser_esp.readline().decode('utf-8', errors='ignore').strip()
            if line:
                print(f"[ESP32 RX] {line}")
        time.sleep(0.01)

def read_ard(ser_ard):
    print("[Arduino Listener] Iniciado.")
    start_time = time.time()
    while time.time() - start_time < 8:
        if ser_ard.in_waiting:
            line = ser_ard.readline().decode('utf-8', errors='ignore').strip()
            if line:
                print(f"[Arduino RX] {line}")
        time.sleep(0.01)

try:
    ser_esp = serial.Serial(esp_port, 115200, timeout=1)
    ser_ard = serial.Serial(ard_port, 115200, timeout=1)
    
    print("Aguardando inicializacao das placas...")
    time.sleep(2)
    ser_esp.read_all()
    ser_ard.read_all()
    
    # Inicia as threads de escuta
    t_esp = threading.Thread(target=read_esp, args=(ser_esp, ser_ard))
    t_ard = threading.Thread(target=read_ard, args=(ser_ard,))
    t_esp.start()
    t_ard.start()
    
    time.sleep(1)
    print("\n[TEST] Enviando PING para o Arduino 5 via ESP32...")
    # Envia comando PING via JSON para a ESP32
    cmd = '{"type":"CMD","cmd":"PING","target":"ARD_05"}\n'
    ser_esp.write(cmd.encode('utf-8'))
    
    time.sleep(2)
    print("\n[TEST] Enviando DIST para o Arduino 5 via ESP32...")
    cmd2 = '{"type":"CMD","cmd":"DIST","target":"ARD_05"}\n'
    ser_esp.write(cmd2.encode('utf-8'))

    # Aguarda o fim do teste
    t_esp.join()
    t_ard.join()
    
    ser_esp.close()
    ser_ard.close()
    print("\n[TEST] Fim do teste de diagnostico.")
except Exception as e:
    print(f"Erro: {e}")
