import serial
import time
import sys

port = 'COM5' # ESP32 port
try:
    ser = serial.Serial(port, 115200, timeout=1)
    print(f"Conectado ao ESP32 na porta {port}, aguardando inicializacao...")
    
    # Aguarda o ESP32 estar pronto
    ready = False
    start_wait = time.time()
    while time.time() - start_wait < 10:
        if ser.in_waiting:
            line = ser.readline().decode('utf-8', errors='ignore').strip()
            if line:
                if "PRONTO" in line or "===" in line:
                    ready = True
                    break
    
    time.sleep(1) # Aguarda estabilizar RS485
    print("\nIniciando 5 leituras para o Arduino 5...")
    
    for i in range(5):
        # Limpa o buffer de entrada
        ser.read_all()
        
        # Envia o comando para o Arduino 5
        ser.write(b"DIST 5\n")
        sys.stdout.flush()
        
        # Aguarda resposta
        start_time = time.time()
        resp_found = False
        while time.time() - start_time < 1.5:
            if ser.in_waiting:
                line = ser.readline().decode('utf-8', errors='ignore').strip()
                if line:
                    print(f"Leitura {i+1}: {line}")
                    sys.stdout.flush()
                    if "distance_cm=" in line:
                        resp_found = True
                        break
        if not resp_found:
            print(f"Leitura {i+1}: Sem resposta do sensor (Timeout)")
            sys.stdout.flush()
            
        time.sleep(1) # Intervalo entre leituras
        
    ser.close()
except Exception as e:
    print(f"Erro: {e}")
    sys.stdout.flush()
