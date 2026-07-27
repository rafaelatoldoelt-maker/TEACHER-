import serial
import time

ARD_PORT = 'COM4'
BAUD = 115200

def testar_sensor_motor():
    print(f"Enviando ROT_07 direto para o Arduino ({ARD_PORT}) a cada 1 seg...")
    print("=> MOVA O OBJETO PERTO E LONGE DO SENSOR <=")
    ser = serial.Serial(ARD_PORT, BAUD, timeout=1)
    time.sleep(2)
    ser.read_all()
    
    for i in range(15):
        ser.write(b'ROT_07 5\n')
        t0 = time.time()
        got_resp = False
        while time.time() - t0 < 1:
            if ser.in_waiting:
                line = ser.readline().decode('utf-8', errors='ignore').strip()
                if "REPORT ROT_07 OK" in line:
                    print(f"[{time.strftime('%H:%M:%S')}] {line}")
                    got_resp = True
        if not got_resp:
            print(f"[{time.strftime('%H:%M:%S')}] Timeout / Nenhuma leitura")
        time.sleep(0.5)

    ser.close()

if __name__ == "__main__":
    testar_sensor_motor()
