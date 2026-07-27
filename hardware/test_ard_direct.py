import serial
import time

try:
    print("Conectando ao Arduino na COM4...")
    ser = serial.Serial('COM4', 115200, timeout=2)
    time.sleep(2)  # aguarda reset
    ser.read_all() # limpa buffer

    print("Enviando PING...")
    ser.write(b"PING ARD_05\n")
    
    start = time.time()
    while time.time() - start < 3:
        if ser.in_waiting:
            print("[RX]:", ser.readline().decode('utf-8', errors='ignore').strip())
        time.sleep(0.01)
        
    print("Enviando DIST ARD_05...")
    ser.write(b"DIST ARD_05\n")
    
    start = time.time()
    while time.time() - start < 3:
        if ser.in_waiting:
            print("[RX]:", ser.readline().decode('utf-8', errors='ignore').strip())
        time.sleep(0.01)

    ser.close()
    print("Teste concluido.")
except Exception as e:
    print("Erro:", e)
