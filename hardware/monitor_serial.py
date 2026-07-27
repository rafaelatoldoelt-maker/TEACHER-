import serial
import threading
import time
import sys

# Configurações das portas (baseado nos nossos testes anteriores)
PORTA_ARDUINO = 'COM4'  # Arduino 5 (Slave)
PORTA_ESP32 = 'COM5'    # ESP32 (Master)
BAUDRATE = 115200

def monitor_port(port_name, prefix, color_code):
    try:
        ser = serial.Serial(port_name, BAUDRATE, timeout=1)
        print(f"\033[{color_code}m[{prefix}] Conectado na porta {port_name}\033[0m")
        
        while True:
            if ser.in_waiting:
                try:
                    line = ser.readline().decode('utf-8', errors='ignore').strip()
                    if line:
                        timestamp = time.strftime('%H:%M:%S')
                        print(f"\033[{color_code}m[{timestamp}] [{prefix}] {line}\033[0m")
                except Exception as e:
                    pass
            time.sleep(0.01)
            
    except serial.SerialException:
        print(f"Erro: Não foi possível abrir a porta {port_name}. Ela pode estar em uso ou desconectada.")
    except Exception as e:
        print(f"Erro na porta {port_name}: {e}")

if __name__ == '__main__':
    print("Iniciando Monitor Serial Duplo (Pressione Ctrl+C para sair)")
    print("-" * 50)
    
    # Thread para o Arduino (Cor: Verde)
    t_arduino = threading.Thread(target=monitor_port, args=(PORTA_ARDUINO, 'ARDUINO', '92'), daemon=True)
    
    # Thread para o ESP32 (Cor: Azul/Ciano)
    t_esp = threading.Thread(target=monitor_port, args=(PORTA_ESP32, ' ESP32 ', '96'), daemon=True)
    
    t_arduino.start()
    t_esp.start()
    
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        print("\nSaindo do monitor...")
        sys.exit(0)
