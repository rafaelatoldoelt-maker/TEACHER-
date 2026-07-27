import serial
import time
import threading

ESP_PORT = 'COM5'
ARD_PORT = 'COM4'
BAUD = 115200

def ouvir_porta(ser, label, duracao):
    t0 = time.time()
    while time.time() - t0 < duracao:
        if ser.in_waiting:
            try:
                line = ser.readline().decode('utf-8', errors='ignore').strip()
                if line:
                    ts = time.strftime('%H:%M:%S')
                    print(f"[{ts}] [{label}] {line}")
            except:
                pass
        time.sleep(0.01)

def testar_rot07():
    print("Abrindo portas...")
    ser_esp = serial.Serial(ESP_PORT, BAUD, timeout=1)
    ser_ard = serial.Serial(ARD_PORT, BAUD, timeout=1)
    
    time.sleep(2)
    ser_esp.read_all()
    ser_ard.read_all()
    
    print("Enviando comando direto (bypass do JSON) para testar o DRV8833!")
    print("=> Mova o objeto perto (<30cm) e longe (>30cm) durante o teste! <=")
    print("="*55)
    
    t_esp = threading.Thread(target=ouvir_porta, args=(ser_esp, "ESP32  ", 25), daemon=True)
    t_ard = threading.Thread(target=ouvir_porta, args=(ser_ard, "ARDUINO", 25), daemon=True)
    t_esp.start()
    t_ard.start()
    
    for i in range(1, 8):
        time.sleep(1)
        # O ESP32 encaminha qualquer coisa que nao seja JSON direto pro RS485
        cmd = 'ROT_07 5\n'
        ser_esp.write(cmd.encode('utf-8'))
        print(f"\n>>> Ciclo {i}: ROT_07 5 enviado diretamente ao RS485 via ESP")
        time.sleep(2)
    
    t_esp.join()
    t_ard.join()
    
    ser_esp.close()
    ser_ard.close()
    print("\n" + "="*55)

if __name__ == "__main__":
    testar_rot07()
