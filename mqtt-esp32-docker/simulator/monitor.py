from datetime import datetime

from common import PREFIX, connect_with_retry, new_client


def on_connect(client, userdata, flags, reason_code, properties):
    if reason_code == 0:
        topic = f"{PREFIX}/#"
        client.subscribe(topic, qos=1)
        print("=" * 60, flush=True)
        print(f"  LAPTOP GIÁM SÁT ĐÃ KẾT NỐI BROKER", flush=True)
        print(f"  Đang lắng nghe mọi topic tại: {topic}", flush=True)
        print("=" * 60, flush=True)
    else:
        print(f"Kết nối thất bại: {reason_code}", flush=True)


def on_message(client, userdata, message):
    timestamp = datetime.now().strftime("%H:%M:%S")
    payload = message.payload.decode("utf-8", errors="replace")
    retained = " [retained]" if message.retain else ""
    topic = message.topic

    # Chú thích rõ loại dữ liệu để tiện quan sát demo
    note = ""
    if topic.endswith("/temperature"):
        note = f" (Nhiệt độ: {payload} °C)"
    elif topic.endswith("/humidity"):
        note = f" (Độ ẩm: {payload} %)"
    elif topic.endswith("/light/analog"):
        note = f" (Quang trở AO: {payload}/4095)"
    elif topic.endswith("/light/digital"):
        note = f" (Ngưỡng sáng DO: {payload})"
    elif topic.endswith("/led1/status"):
        note = f" [LED 1: {payload}]"
    elif topic.endswith("/led2/status"):
        note = f" [LED 2: {payload}]"
    elif topic.endswith("/led3/status"):
        note = f" [LED 3: {payload}]"

    print(f"[{timestamp}] {topic} = {payload}{note}{retained}", flush=True)


client = new_client("monitor")
client.on_connect = on_connect
client.on_message = on_message
connect_with_retry(client)
client.loop_forever()
