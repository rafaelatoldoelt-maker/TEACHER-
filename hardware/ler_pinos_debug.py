import serial
import time

ARD_PORT = 'COM4'
BAUD = 115200

def monitor_pinos_live():
    print(f"Abrindo Arduino em {ARD_PORT} para monitoramento de chaves em tempo real...")
    ser = serial.Serial(ARD_PORT, BAUD, timeout=1)
    time.sleep(2)
    ser.read_all()
    
    print("\n" + "="*60)
    print("   MONITOR DE BOTOES - PRESSIONE OS BOTOES PARA TESTAR")
    print("   (Verifique se os valores mudam de 0 para 1)")
    print("   CTRL+C para sair")
    print("="*60 + "\n")
    
    try:
        while True:
            ser.write(b'DIST 5\n')
            t0 = time.time()
            got_resp = False
            while time.time() - t0 < 0.4:
                if ser.in_waiting:
                    line = ser.readline().decode('utf-8', errors='ignore').strip()
                    if "REPORT DIST OK" in line:
                        parts = {p.split('=')[0]: p.split('=')[1] for p in line.split() if '=' in p}
                        p5 = parts.get('p5', '?')
                        p6 = parts.get('p6', '?')
                        dist = parts.get('distance_cm', '?')
                        print(f"[{time.strftime('%H:%M:%S')}] Pino 5 (Reverter) = {p5} | Pino 6 (Parar) = {p6} | Dist: {dist} cm")
                        got_resp = True
            time.sleep(0.1)
    except KeyboardInterrupt:
        print("\nSaindo...")
    finally:
        ser.close()

if __name__ == "__main__":
    monitor_pinos_live()
