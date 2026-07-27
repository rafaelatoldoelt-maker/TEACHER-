import serial
import time

ARD_PORT = 'COM4'
BAUD = 115200

def testar_motor_continuo():
    print(f"Abrindo Arduino em {ARD_PORT}...")
    ser = serial.Serial(ARD_PORT, BAUD, timeout=1)
    time.sleep(2)
    ser.read_all()
    
    print("\n" + "="*60)
    print("   MONITORAMENTO CONTINUO - CTRL+C para parar")
    print("="*60)
    print("  >= 30 cm  => PARADO")
    print("  15-29 cm  => HORARIO  (coloque a mao a 20 cm)")
    print("   5-14 cm  => ANTI-HORARIO (coloque a mao a 10 cm)")
    print("   < 5 cm   => PARADO (seguranca)")
    print("="*60 + "\n")
    
    ciclo = 0
    try:
        while True:
            ciclo += 1
            ser.write(b'ROT_07 5\n')
            t0 = time.time()
            got_resp = False
            while time.time() - t0 < 0.8:
                if ser.in_waiting:
                    line = ser.readline().decode('utf-8', errors='ignore').strip()
                    if "REPORT ROT_07 OK" in line:
                        # Extrai distance e motor
                        parts = {p.split('=')[0]: p.split('=')[1] for p in line.split() if '=' in p}
                        dist = parts.get('distance_cm', '?')
                        motor = parts.get('motor', '?')
                        barra = ""
                        try:
                            d = int(dist)
                            barra_len = min(d // 2, 50)
                            barra = "|" * barra_len
                        except:
                            pass
                        
                        icon = "[STOP]" if motor == "PARADO" else ("[CW>>]" if motor == "HORARIO" else "[<<CCW]")
                        ts = time.strftime('%H:%M:%S')
                        print(f"[{ts}] {icon} {motor:<12} | {dist:>3} cm | {barra}")
                        got_resp = True
            if not got_resp:
                print(f"[{time.strftime('%H:%M:%S')}] Timeout - sem resposta do Arduino")
            time.sleep(0.2)
    except KeyboardInterrupt:
        print("\n\nParando monitoramento...")
    finally:
        ser.close()

if __name__ == "__main__":
    testar_motor_continuo()
