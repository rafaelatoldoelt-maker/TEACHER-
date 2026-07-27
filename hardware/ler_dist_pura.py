import serial
import time

ARD_PORT = 'COM4'
BAUD = 115200

def testar_distancia_pura():
    print(f"Abrindo Arduino em {ARD_PORT} para leitura pura (sem acionar motor)...")
    ser = serial.Serial(ARD_PORT, BAUD, timeout=1)
    time.sleep(2)
    ser.read_all()
    
    print("\n" + "="*50)
    print("   LEITURA PURA DO SENSOR (DIST 5)")
    print("="*50 + "\n")
    
    try:
        for i in range(15):
            ser.write(b'DIST 5\n')
            t0 = time.time()
            got_resp = False
            while time.time() - t0 < 0.8:
                if ser.in_waiting:
                    line = ser.readline().decode('utf-8', errors='ignore').strip()
                    if "REPORT DIST OK" in line:
                        print(f"[{time.strftime('%H:%M:%S')}] {line}")
                        got_resp = True
            if not got_resp:
                print(f"[{time.strftime('%H:%M:%S')}] Timeout / Nenhuma resposta")
            time.sleep(0.5)
    except KeyboardInterrupt:
        pass
    finally:
        ser.close()

if __name__ == "__main__":
    testar_distancia_pura()
