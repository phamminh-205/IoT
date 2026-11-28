import os
import socket
import time

import paho.mqtt.client as mqtt


HOST = os.getenv("MQTT_HOST", "broker")
PORT = int(os.getenv("MQTT_PORT", "1883"))
PREFIX = os.getenv("MQTT_TOPIC_PREFIX", "lab/esp32").rstrip("/")


def new_client(role: str) -> mqtt.Client:
    client_id = f"{role}-{socket.gethostname()}-{os.getpid()}"
    return mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=client_id)


def connect_with_retry(client: mqtt.Client, attempts: int = 30) -> None:
    for attempt in range(1, attempts + 1):
        try:
            client.connect(HOST, PORT, keepalive=60)
            return
        except OSError as exc:
            if attempt == attempts:
                raise
            print(f"Chưa kết nối được Broker ({exc}), thử lại {attempt}/{attempts}...", flush=True)
            time.sleep(2)

