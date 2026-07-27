import serial
import time

ser = serial.Serial('COM4', 115200, timeout=1)
time.sleep(2)
ser.read_all()
print("Lendo serial do motor_test por 20 segundos...")
t0 = time.time()
while time.time() - t0 < 20:
    if ser.in_waiting:
        line = ser.readline().decode('utf-8', errors='ignore').strip()
        if line:
            ts = time.strftime("%H:%M:%S")
            print(f"[{ts}] {line}")
    time.sleep(0.01)
ser.close()
print("Fim da leitura.")
