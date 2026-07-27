import serial
import time
import sys

port = 'COM4' # Arduino 5 port
try:
    ser = serial.Serial(port, 115200, timeout=1)
    print(f"Conectado ao Arduino na porta {port}. Lendo dados...")
    
    start_time = time.time()
    while time.time() - start_time < 8:
        if ser.in_waiting:
            line = ser.readline().decode('utf-8', errors='ignore').strip()
            if line:
                print(line)
                sys.stdout.flush()
    ser.close()
except Exception as e:
    print(f"Erro: {e}")
    sys.stdout.flush()
