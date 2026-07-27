import serial
import time

ARD_PORT = 'COM4'
BAUD = 115200

def testar_arduino_direto():
    print(f"Abrindo porta do Arduino {ARD_PORT}...")
    ser = serial.Serial(ARD_PORT, BAUD, timeout=1)
    time.sleep(2)
    ser.read_all()
    
    # Manda um PING
    print("\n--- Testando PING ---")
    ser.write(b'PING 5\n')
    t0 = time.time()
    while time.time() - t0 < 2:
        if ser.in_waiting:
            print("[ARDUINO]", ser.readline().decode('utf-8', errors='ignore').strip())
            
    # Manda DIST
    print("\n--- Testando DIST ---")
    ser.write(b'DIST 5\n')
    t0 = time.time()
    while time.time() - t0 < 2:
        if ser.in_waiting:
            print("[ARDUINO]", ser.readline().decode('utf-8', errors='ignore').strip())
            
    # Manda ROT_07
    print("\n--- Testando ROT_07 ---")
    ser.write(b'ROT_07 5\n')
    t0 = time.time()
    while time.time() - t0 < 2:
        if ser.in_waiting:
            print("[ARDUINO]", ser.readline().decode('utf-8', errors='ignore').strip())

    ser.close()

if __name__ == "__main__":
    testar_arduino_direto()
