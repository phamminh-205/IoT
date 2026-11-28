from datetime import datetime

from common import PREFIX, connect_with_retry, new_client


TOPIC_TEMP = f"{PREFIX}/temperature"
TOPIC_HUMID = f"{PREFIX}/humidity"
TOPIC_LIGHT_ANALOG = f"{PREFIX}/light/analog"
TOPIC_LIGHT_DIGITAL = f"{PREFIX}/light/digital"


def on_connect(client, userdata, flags, reason_code, properties):
    if reason_code == 0:
        client.subscribe([
            (TOPIC_TEMP, 1),
            (TOPIC_HUMID, 1),
            (TOPIC_LIGHT_ANALOG, 1),
            (TOPIC_LIGHT_DIGITAL, 1),
        ])
        print("=" * 65, flush=True)
        print("  TERMINAL 1: GIÁM SÁT DỮ LIỆU CẢM BIẾN (DHT11 & LDR)", flush=True)
        print("  Các topic đang theo dõi:", flush=True)
        print(f"    - {TOPIC_TEMP} (Nhiệt độ DHT11)", flush=True)
        print(f"    - {TOPIC_HUMID} (Độ ẩm DHT11)", flush=True)
        print(f"    - {TOPIC_LIGHT_ANALOG} (Quang trở Analog AO)", flush=True)
        print(f"    - {TOPIC_LIGHT_DIGITAL} (Ngưỡng sáng Digital DO)", flush=True)
        print("=" * 65, flush=True)
    else:
        print(f"Kết nối Broker thất bại: {reason_code}", flush=True)


def on_message(client, userdata, message):
    timestamp = datetime.now().strftime("%H:%M:%S")
    payload = message.payload.decode("utf-8", errors="replace")
    topic = message.topic

    if topic == TOPIC_TEMP:
        print(f"[{timestamp}] [NHIỆT ĐỘ]    Topic: {topic:<28} -> {payload:>5} °C", flush=True)
    elif topic == TOPIC_HUMID:
        print(f"[{timestamp}] [ĐỘ ẨM]       Topic: {topic:<28} -> {payload:>5} %", flush=True)
    elif topic == TOPIC_LIGHT_ANALOG:
        print(f"[{timestamp}] [ÁNH SÁNG AO] Topic: {topic:<28} -> {payload:>5} / 4095", flush=True)
    elif topic == TOPIC_LIGHT_DIGITAL:
        trang_thai = "SÁNG (Vượt ngưỡng)" if payload == "BRIGHT" else "TỐI"
        print(f"[{timestamp}] [ÁNH SÁNG DO] Topic: {topic:<28} -> {payload} ({trang_thai})", flush=True)
    else:
        print(f"[{timestamp}] [CẢM BIẾN]    Topic: {topic:<28} -> {payload}", flush=True)


client = new_client("monitor-sensor")
client.on_connect = on_connect
client.on_message = on_message
connect_with_retry(client)
client.loop_forever()
