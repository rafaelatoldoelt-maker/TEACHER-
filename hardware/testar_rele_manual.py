import serial
import time

ARD_PORT = 'COM4'
BAUD = 115200

def testar_rele_manual():
    print(f"Abrindo porta do Arduino {ARD_PORT}...")
    ser = serial.Serial(ARD_PORT, BAUD, timeout=1)
    time.sleep(2)
    ser.read_all()
    
    print("\n" + "="*60)
    print("   TESTE MANUAL DE POLARIDADE DO RELE")
    print("   Digite:")
    print("     H  => Envia sinal HIGH (5V) para o pino 7")
    print("     L  => Envia sinal LOW (GND) para o pino 7")
    print("     Q  => Sair do teste")
    print("="*60 + "\n")
    
    try:
        while True:
            op = input("Digite seu comando (H/L/Q): ").strip().upper()
            if op == 'Q':
                break
            elif op == 'H':
                ser.write(b'RELE_ON 5\n')
            elif op == 'L':
                ser.write(b'RELE_OFF 5\n')
            else:
                print("Opcao invalida.")
                continue
                
            time.sleep(0.1)
            if ser.in_waiting:
                print("[Arduino RX]", ser.readline().decode('utf-8', errors='ignore').strip())
                
    except KeyboardInterrupt:
        pass
    finally:
        ser.close()

if __name__ == "__main__":
    testar_rele_manual()
