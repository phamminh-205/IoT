import json
import math
import os
import random
import signal
import threading
import time

from common import PREFIX, connect_with_retry, new_client


INTERVAL = float(os.getenv("SENSOR_INTERVAL", "5"))

TOPIC_TEMPERATURE = f"{PREFIX}/temperature"
TOPIC_HUMIDITY = f"{PREFIX}/humidity"
TOPIC_LIGHT_ANALOG = f"{PREFIX}/light/analog"
TOPIC_LIGHT_DIGITAL = f"{PREFIX}/light/digital"

TOPIC_LED1_SET = f"{PREFIX}/led1/set"
TOPIC_LED1_STATUS = f"{PREFIX}/led1/status"
TOPIC_LED2_SET = f"{PREFIX}/led2/set"
TOPIC_LED2_STATUS = f"{PREFIX}/led2/status"
TOPIC_LED3_SET = f"{PREFIX}/led3/set"
TOPIC_LED3_STATUS = f"{PREFIX}/led3/status"
TOPIC_LED4_SET = f"{PREFIX}/led4/set"
TOPIC_LED4_STATUS = f"{PREFIX}/led4/status"
TOPIC_LED_ALL_SET = f"{PREFIX}/led/set"

stop_requested = threading.Event()
led_states = {1: False, 2: False, 3: False, 4: False}


def set_led(client, led_id: int, state: bool):
    led_states[led_id] = state
    status_topic = f"{PREFIX}/led{led_id}/status"
    state_str = "ON" if state else "OFF"
    client.publish(status_topic, state_str, qos=1, retain=True)
    print(f"LED {led_id} -> {'SÁNG (ON)' if state else 'TẮT (OFF)'}", flush=True)


def on_connect(client, userdata, flags, reason_code, properties):
    if reason_code == 0:
        print("Hardware giả lập đã kết nối Broker!", flush=True)
        # Subscribe các topic điều khiển
        client.subscribe([(TOPIC_LED1_SET, 1), (TOPIC_LED2_SET, 1), (TOPIC_LED3_SET, 1), (TOPIC_LED4_SET, 1), (TOPIC_LED_ALL_SET, 1)])
        # Cập nhật trạng thái mặc định ban đầu
        for led_id in (1, 2, 3, 4):
            set_led(client, led_id, False)
    else:
        print(f"Kết nối thất bại: {reason_code}", flush=True)


def on_message(client, userdata, message):
    topic = message.topic
    command = message.payload.decode("utf-8", errors="replace").strip().upper()
    print(f"Nhận lệnh [{topic}]: {command}", flush=True)

    if topic == TOPIC_LED1_SET:
        if command in {"ON", "OFF"}:
            set_led(client, 1, command == "ON")
    elif topic == TOPIC_LED2_SET:
        if command in {"ON", "OFF"}:
            set_led(client, 2, command == "ON")
    elif topic == TOPIC_LED3_SET:
        if command in {"ON", "OFF"}:
            set_led(client, 3, command == "ON")
    elif topic == TOPIC_LED4_SET:
        if command in {"ON", "OFF"}:
            set_led(client, 4, command == "ON")
    elif topic == TOPIC_LED_ALL_SET:
        if command in {"ON", "ALL ON"}:
            for i in (1, 2, 3, 4):
                set_led(client, i, True)
        elif command in {"OFF", "ALL OFF"}:
            for i in (1, 2, 3, 4):
                set_led(client, i, False)
        elif command == "LED1 ON":
            set_led(client, 1, True)
        elif command == "LED1 OFF":
            set_led(client, 1, False)
        elif command == "LED2 ON":
            set_led(client, 2, True)
        elif command == "LED2 OFF":
            set_led(client, 2, False)
        elif command == "LED3 ON":
            set_led(client, 3, True)
        elif command == "LED3 OFF":
            set_led(client, 3, False)
        elif command == "LED4 ON":
            set_led(client, 4, True)
        elif command == "LED4 OFF":
            set_led(client, 4, False)


def stop(*_):
    stop_requested.set()


client = new_client("hardware")
client.on_connect = on_connect
client.on_message = on_message
connect_with_retry(client)
client.loop_start()

signal.signal(signal.SIGTERM, stop)
signal.signal(signal.SIGINT, stop)

started = time.monotonic()
try:
    while not stop_requested.is_set():
        elapsed = time.monotonic() - started

        # Giả lập DHT11 (Nhiệt độ & Độ ẩm)
        temperature = round(28.0 + 2.0 * math.sin(elapsed / 20) + random.uniform(-0.3, 0.3), 1)
        humidity = round(65.0 + 5.0 * math.sin(elapsed / 30) + random.uniform(-0.5, 0.5), 1)

        # Giả lập LDR (AO: 0 - 4095, DO: BRIGHT hoặc DARK)
        light_analog = int(2000 + 1500 * math.sin(elapsed / 15) + random.randint(-50, 50))
        light_analog = max(0, min(4095, light_analog))
        light_digital = "BRIGHT" if light_analog < 2200 else "DARK"

        # Publish dữ liệu lên MQTT
        client.publish(TOPIC_TEMPERATURE, str(temperature), qos=1)
        client.publish(TOPIC_HUMIDITY, str(humidity), qos=1)
        client.publish(TOPIC_LIGHT_ANALOG, str(light_analog), qos=1)
        client.publish(TOPIC_LIGHT_DIGITAL, light_digital, qos=1)

        print(
            json.dumps({
                "DHT11": {"temperature_c": temperature, "humidity_pct": humidity},
                "LDR": {"analog_ao": light_analog, "digital_do": light_digital},
                "LEDs": {f"led{k}": "ON" if v else "OFF" for k, v in led_states.items()},
            }),
            flush=True,
        )
        stop_requested.wait(INTERVAL)
finally:
    client.loop_stop()
    client.disconnect()
