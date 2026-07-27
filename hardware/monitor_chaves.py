import serial
import time

ARD_PORT = 'COM4'
BAUD = 115200

def monitorar_chaves_rele():
    print(f"Abrindo Arduino em {ARD_PORT} com Logica de Chaves + Rele (Pino 7)...")
    ser = serial.Serial(ARD_PORT, BAUD, timeout=1)
    time.sleep(2)
    ser.read_all()
    
    print("\n" + "="*70)
    print("   MONITORAMENTO DE BOTOES, RELE E SENSOR (DIST/MOTOR)")
    print("="*70)
    print("  1. Aproxime objeto (< 30 cm)  => Aciona HORARIO + Rele (Pino 7)")
    print("  *  O Rele desligara AUTOMATICAMENTE apos 10 segundos.")
    print("  2. Aperte Switch no Pino 5   => Muda para ANTI-HORARIO")
    print("  3. Aperte Switch no Pino 6   => Para motor e Rele completamente")
    print("="*70 + "\n")
    
    try:
        while True:
            ser.write(b'ROT_07 5\n')
            t0 = time.time()
            got_resp = False
            while time.time() - t0 < 0.8:
                if ser.in_waiting:
                    line = ser.readline().decode('utf-8', errors='ignore').strip()
                    if "REPORT ROT_07 OK" in line:
                        parts = {p.split('=')[0]: p.split('=')[1] for p in line.split() if '=' in p}
                        dist = parts.get('distance_cm', '?')
                        motor = parts.get('motor', '?')
                        relay = parts.get('relay', '?')
                        state = parts.get('state', '?')
                        
                        state_desc = "ESPERANDO" if state == '0' else ("RODANDO" if state == '1' else "TRAVADO (PARADO)")
                        icon = "[STOP]" if motor == "PARADO" else ("[CW>>]" if motor == "HORARIO" else "[<<CCW]")
                        
                        print(f"[{time.strftime('%H:%M:%S')}] {icon} Motor: {motor:<12} | Rele: {relay:<9} | Dist: {dist:>3} cm | Estado: {state_desc}")
                        got_resp = True
            if not got_resp:
                print(f"[{time.strftime('%H:%M:%S')}] Timeout / Nenhuma resposta")
            time.sleep(0.2)
    except KeyboardInterrupt:
        print("\nFinalizando...")
    finally:
        ser.close()

if __name__ == "__main__":
    monitorar_chaves_rele()
