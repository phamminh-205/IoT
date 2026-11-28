from datetime import datetime

from common import PREFIX, connect_with_retry, new_client


TOPIC_LED1_STATUS = f"{PREFIX}/led1/status"
TOPIC_LED2_STATUS = f"{PREFIX}/led2/status"
TOPIC_LED3_STATUS = f"{PREFIX}/led3/status"
TOPIC_LED4_STATUS = f"{PREFIX}/led4/status"


def on_connect(client, userdata, flags, reason_code, properties):
    if reason_code == 0:
        client.subscribe([
            (TOPIC_LED1_STATUS, 1),
            (TOPIC_LED2_STATUS, 1),
            (TOPIC_LED3_STATUS, 1),
            (TOPIC_LED4_STATUS, 1),
            (f"{PREFIX}/+/status", 1),
        ])
        print("=" * 65, flush=True)
        print("  TERMINAL 2: GIÁM SÁT PHẢN HỒI ĐIỀU KHIỂN LED (STATUS)", flush=True)
        print("  Các topic đang theo dõi:", flush=True)
        print(f"    - {TOPIC_LED1_STATUS} (Phản hồi LED 1 - Đỏ)", flush=True)
        print(f"    - {TOPIC_LED2_STATUS} (Phản hồi LED 2 - Vàng)", flush=True)
        print(f"    - {TOPIC_LED3_STATUS} (Phản hồi LED 3 - Xanh)", flush=True)
        print(f"    - {TOPIC_LED4_STATUS} (Phản hồi LED 4 - Trắng/Cam)", flush=True)
        print("=" * 65, flush=True)
    else:
        print(f"Kết nối Broker thất bại: {reason_code}", flush=True)


def on_message(client, userdata, message):
    timestamp = datetime.now().strftime("%H:%M:%S")
    payload = message.payload.decode("utf-8", errors="replace").strip().upper()
    retained = " [retained]" if message.retain else ""
    topic = message.topic

    led_name = "LED"
    if topic.endswith("/led1/status"):
        led_name = "LED 1 (Đỏ)      "
    elif topic.endswith("/led2/status"):
        led_name = "LED 2 (Vàng)     "
    elif topic.endswith("/led3/status"):
        led_name = "LED 3 (Xanh)     "
    elif topic.endswith("/led4/status"):
        led_name = "LED 4 (Trắng/Cam)"
    else:
        parts = topic.split("/")
        if len(parts) >= 2:
            led_name = parts[-2].upper()

    state_desc = "ĐANG BẬT [ON] " if payload == "ON" else "ĐANG TẮT [OFF]"
    print(f"[{timestamp}] [PHẢN HỒI LED] {led_name} -> {state_desc:<14} (Topic: {topic}){retained}", flush=True)


client = new_client("monitor-led")
client.on_connect = on_connect
client.on_message = on_message
connect_with_retry(client)
client.loop_forever()
