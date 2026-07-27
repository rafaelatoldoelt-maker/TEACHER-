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
                if "PRONTO" in line or "=== ESP" in line:
                    ready = True
                    break
    
    time.sleep(1) # Aguarda estabilizar RS485
    print("\nEnviando comando PING (JSON) para testar comunicacao ESP32 <-> Arduino 5...")
    cmd = '{"type":"CMD","cmd":"PING","target":"ARD_05"}\n'
    ser.write(cmd.encode('utf-8'))
    sys.stdout.flush()
    
    # Aguarda resposta
    start_time = time.time()
    pong_found = False
    while time.time() - start_time < 5:
        if ser.in_waiting:
            line = ser.readline().decode('utf-8', errors='ignore').strip()
            if line:
                print(f"Recebido da ESP32: {line}")
                sys.stdout.flush()
                if "PONG" in line or "pong" in line or "raw" in line:
                    if "status\":\"OK\"" in line or "PONG 6" in line:
                        print("\n==============================================")
                        print("=> SUCESSO: ESP32 e Arduino 6 estão se comunicando!")
                        print("==============================================\n")
                        pong_found = True
                        break
                    elif "TIMEOUT" in line:
                        print("\n==============================================")
                        print("=> FALHA: ESP32 enviou PING, mas Arduino 6 não respondeu (TIMEOUT).")
                        print("==============================================\n")
                        pong_found = True
                        break
                        
    if not pong_found:
        print("\n=> Sem resposta da ESP32 para o comando PING.")
    ser.close()
except Exception as e:
    print(f"Erro: {e}")
    sys.stdout.flush()
