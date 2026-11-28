from common import PREFIX, connect_with_retry, new_client


TOPIC_LED_ALL_SET = f"{PREFIX}/led/set"
TOPIC_LED1_SET = f"{PREFIX}/led1/set"
TOPIC_LED2_SET = f"{PREFIX}/led2/set"
TOPIC_LED3_SET = f"{PREFIX}/led3/set"
TOPIC_LED4_SET = f"{PREFIX}/led4/set"

client = new_client("controller")
connect_with_retry(client)
client.loop_start()

print("=" * 55)
print("  LAPTOP ĐIỀU KHIỂN MQTT (HỖ TRỢ 4 ĐÈN LED)")
print("=" * 55)
print("Các lệnh hỗ trợ:")
print("  - Điều khiển từng đèn:  1 ON, 1 OFF  (hoặc LED1 ON, LED1 OFF)")
print("                          2 ON, 2 OFF  (hoặc LED2 ON, LED2 OFF)")
print("                          3 ON, 3 OFF  (hoặc LED3 ON, LED3 OFF)")
print("                          4 ON, 4 OFF  (hoặc LED4 ON, LED4 OFF)")
print("  - Điều khiển tất cả:    ALL ON, ALL OFF  (hoặc gõ ON, OFF)")
print("  - Thoát:                EXIT hoặc QUIT")
print("=" * 55)

try:
    while True:
        raw_cmd = input("LED Control> ").strip().upper()
        if not raw_cmd:
            continue

        if raw_cmd in {"EXIT", "QUIT"}:
            break

        topic = None
        payload = None

        if raw_cmd in {"1 ON", "LED1 ON"}:
            topic = TOPIC_LED1_SET
            payload = "ON"
        elif raw_cmd in {"1 OFF", "LED1 OFF"}:
            topic = TOPIC_LED1_SET
            payload = "OFF"
        elif raw_cmd in {"2 ON", "LED2 ON"}:
            topic = TOPIC_LED2_SET
            payload = "ON"
        elif raw_cmd in {"2 OFF", "LED2 OFF"}:
            topic = TOPIC_LED2_SET
            payload = "OFF"
        elif raw_cmd in {"3 ON", "LED3 ON"}:
            topic = TOPIC_LED3_SET
            payload = "ON"
        elif raw_cmd in {"3 OFF", "LED3 OFF"}:
            topic = TOPIC_LED3_SET
            payload = "OFF"
        elif raw_cmd in {"4 ON", "LED4 ON"}:
            topic = TOPIC_LED4_SET
            payload = "ON"
        elif raw_cmd in {"4 OFF", "LED4 OFF"}:
            topic = TOPIC_LED4_SET
            payload = "OFF"
        elif raw_cmd in {"ALL ON", "ON"}:
            topic = TOPIC_LED_ALL_SET
            payload = "ALL ON"
        elif raw_cmd in {"ALL OFF", "OFF"}:
            topic = TOPIC_LED_ALL_SET
            payload = "ALL OFF"
        else:
            print("Lệnh không hợp lệ. Ví dụ: '1 ON', '2 OFF', '3 ON', '4 OFF', 'ALL ON', 'ALL OFF', 'EXIT'.")
            continue

        info = client.publish(topic, payload, qos=1)
        info.wait_for_publish(timeout=5)
        print(f"-> Đã gửi lệnh [{payload}] tới topic [{topic}]")
except (EOFError, KeyboardInterrupt):
    pass
finally:
    client.loop_stop()
    client.disconnect()
