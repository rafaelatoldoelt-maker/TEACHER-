import serial
import time

ARD_PORT = 'COM4'
BAUD = 115200

def pulsar_rele():
    print(f"Abrindo porta do Arduino {ARD_PORT}...")
    ser = serial.Serial(ARD_PORT, BAUD, timeout=1)
    time.sleep(2)
    ser.read_all()
    
    print("\n" + "="*70)
    print("   PULSADOR DE TESTE DO RELE - OBSERVE O LED DO RELE")
    print("   Observe qual momento o LED acende e me diga!")
    print("="*70 + "\n")
    
    try:
        for ciclo in range(1, 4):
            print(f"\n--- Ciclo {ciclo} ---")
            
            # Teste 1: HIGH (5V)
            print(f"[{time.strftime('%H:%M:%S')}] Enviando: PINO 7 -> HIGH (5V)...")
            ser.write(b'RELE_ON 5\n')
            time.sleep(0.5)
            if ser.in_waiting:
                print("   Resposta:", ser.readline().decode('utf-8', errors='ignore').strip())
            print("   (Verifique se o LED do rele esta aceso agora!)")
            time.sleep(4.5)
            
            # Teste 2: LOW (GND)
            print(f"[{time.strftime('%H:%M:%S')}] Enviando: PINO 7 -> LOW (GND)...")
            ser.write(b'RELE_OFF 5\n')
            time.sleep(0.5)
            if ser.in_waiting:
                print("   Resposta:", ser.readline().decode('utf-8', errors='ignore').strip())
            print("   (Verifique se o LED do rele esta aceso agora!)")
            time.sleep(4.5)
            
    except KeyboardInterrupt:
        pass
    finally:
        ser.close()
        print("\nFim do teste de pulsacao.")

if __name__ == "__main__":
    pulsar_rele()
