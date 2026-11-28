# Bài 2 — MQTT với Docker và ESP32 (DHT11 + LDR + 3 LED)

Project triển khai hai phần của bài tập trên cùng một MQTT Broker:

- **Yêu cầu 1**: Ba Terminal mô phỏng Hardware, Laptop giám sát và Laptop điều khiển.
- **Yêu cầu 2**: Thay Hardware mô phỏng bằng phần cứng thật: **ESP32 WROOM-32 NodeMCU-32S (30 pin)** + **DHT11 (3 chân)** + **Module LDR quang trở (4 chân)** + **3 LED**.

---

## 1. Kiến trúc và Topic MQTT

```text
DHT11/LDR/Hardware -- publish --> lab/esp32/temperature -+
                   -- publish --> lab/esp32/humidity ----+
                   -- publish --> lab/esp32/light/analog +--> Mosquitto Broker --> Monitor
                   -- publish --> lab/esp32/light/digital+
                   -- publish --> lab/esp32/led1/status -+
                   -- publish --> lab/esp32/led2/status -+
                   -- publish --> lab/esp32/led3/status -+

Controller ---------- publish --> lab/esp32/led1/set ----> Mosquitto Broker --> ESP32/Hardware
Controller ---------- publish --> lab/esp32/led2/set ----> Mosquitto Broker --> ESP32/Hardware
Controller ---------- publish --> lab/esp32/led3/set ----> Mosquitto Broker --> ESP32/Hardware
Controller ---------- publish --> lab/esp32/led/set -----> Mosquitto Broker --> ESP32/Hardware
```

### Bảng phân bổ Topic

| Topic                       | Bên gửi      | Bên nhận     | Payload                         | Ý nghĩa                                 |
| :-------------------------- | :------------- | :------------- | :------------------------------ | :---------------------------------------- |
| `lab/esp32/temperature`   | Hardware/ESP32 | Monitor        | Số thực (VD:`28.5`)         | Nhiệt độ (°C) từ DHT11               |
| `lab/esp32/humidity`      | Hardware/ESP32 | Monitor        | Số thực (VD:`65.0`)         | Độ ẩm (%) từ DHT11                    |
| `lab/esp32/light/analog`  | Hardware/ESP32 | Monitor        | Số nguyên (`0` – `4095`) | Cường độ sáng từ chân AO của LDR  |
| `lab/esp32/light/digital` | Hardware/ESP32 | Monitor        | `BRIGHT` hoặc `DARK`       | Trạng thái vượt ngưỡng từ chân DO |
| `lab/esp32/led1/set`      | Controller     | Hardware/ESP32 | `ON` hoặc `OFF`            | Điều khiển LED 1                       |
| `lab/esp32/led1/status`   | Hardware/ESP32 | Monitor        | `ON` hoặc `OFF` (retained) | Trạng thái LED 1                        |
| `lab/esp32/led2/set`      | Controller     | Hardware/ESP32 | `ON` hoặc `OFF`            | Điều khiển LED 2                       |
| `lab/esp32/led2/status`   | Hardware/ESP32 | Monitor        | `ON` hoặc `OFF` (retained) | Trạng thái LED 2                        |
| `lab/esp32/led3/set`      | Controller     | Hardware/ESP32 | `ON` hoặc `OFF`            | Điều khiển LED 3                       |
| `lab/esp32/led3/status`   | Hardware/ESP32 | Monitor        | `ON` hoặc `OFF` (retained) | Trạng thái LED 3                        |
| `lab/esp32/led/set`       | Controller     | Hardware/ESP32 | `ALL ON`, `ALL OFF`, ...    | Lệnh điều khiển nhanh cả 3 LED       |

---

## 2. Chuẩn bị môi trường

Cài đặt Docker Desktop hoặc Docker Engine có Docker Compose v2.

Khởi tạo file cấu hình môi trường nếu muốn tùy chỉnh cổng hoặc chu kỳ gửi dữ liệu:

```bash
cp .env.example .env
```

---

## 3. Yêu cầu 1 — Demo bằng ba Terminal mô phỏng

### Bước 1: Khởi động Broker và build image

```bash
docker compose up -d broker
docker compose build
```

Mở 3 cửa sổ Terminal riêng biệt tại thư mục project:

### Terminal 1 — Hardware giả lập:

```bash
docker compose run --rm hardware
```

> Tự động sinh dữ liệu nhiệt độ (DHT11), độ ẩm (DHT11), cường độ sáng (LDR AO & DO) mỗi 5 giây và nhận lệnh điều khiển 3 LED.

### Terminal 2A — Giám sát Cảm biến (Sensor Monitor):

```bash
docker compose run --rm monitor-sensor
```

> Lắng nghe và hiển thị riêng dữ liệu cảm biến: Nhiệt độ (`temperature`), Độ ẩm (`humidity`), Quang trở Analog AO (`light/analog`), Ngưỡng sáng Digital DO (`light/digital`).

### Terminal 2B — Giám sát Phản hồi LED (LED Status Monitor):

```bash
docker compose run --rm monitor-led
```

> Lắng nghe và hiển thị riêng trạng thái phản hồi điều khiển của 3 LED: `led1/status`, `led2/status`, `led3/status`.

*(Tùy chọn: Nếu muốn xem chung tất cả topic trên một màn hình như trước, bạn có thể chạy: `docker compose run --rm monitor`)*

### Terminal 3 — Laptop điều khiển (Controller):

> Cho phép nhập lệnh:
>
> - `1 ON` hoặc `1 OFF` (bật/tắt LED 1)
> - `2 ON` hoặc `2 OFF` (bật/tắt LED 2)
> - `3 ON` hoặc `3 OFF` (bật/tắt LED 3)
> - `ALL ON` hoặc `ALL OFF` (bật/tắt tất cả)
> - `EXIT` để thoát.

Dừng toàn bộ hệ thống sau khi demo:

```bash
docker compose down
```

---

## 4. Yêu cầu 2 — Triển khai trên phần cứng thật

### 4.1. Danh sách linh kiện

1. **ESP32 DevKit WROOM-32 NodeMCU-32S (bản 30 chân)**.
2. **Cảm biến DHT11 (module 3 chân)**: VCC, GND, DATA.
3. **Module quang trở LDR (4 chân)**: VCC, GND, DO, AO.
4. **3 đèn LED** (ví dụ: Đỏ, Vàng, Xanh) kèm **3 điện trở 220–330 Ω**.
5. Breadboard và dây cắm (jumper wires).

### 4.2. Sơ đồ đấu nối chân (Wiring Table)

> [!WARNING]
> **Quy tắc quan trọng của ESP32**: Các chân thuộc bộ chuyển đổi **ADC2** (GPIO 0, 2, 4, 12, 13, 14, 15, 25, 26, 27) sẽ bị lỗi/vô hiệu hóa khi bật Wi-Fi. Do đó, chân **AO** của cảm biến LDR **bắt buộc** phải cắm vào chân thuộc **ADC1** (như **GPIO 34 / D34**).
> Ngoài ra, 3 LED được nối vào cụm chân **D21, D19, D18** liền kề nhau bên phải bo mạch, giúp đi dây gọn và tránh hoàn toàn lỗi treo Boot Strapping Pin của chân D2.

| Thiết bị                | Chân thiết bị       | Chân ESP32 NodeMCU-32S (30 pin)             | Ghi chú                                                                     |
| :------------------------ | :--------------------- | :------------------------------------------- | :--------------------------------------------------------------------------- |
| **DHT11 (3 chân)** | VCC / `+`            | **3V3** (hoặc VIN nếu module 5V)     | Cấp nguồn 3.3V cho cảm biến                                              |
|                           | DATA / `OUT` / `S` | **D4 (GPIO 4)**                        | Chân tín hiệu 1-Wire đọc nhiệt độ & độ ẩm                         |
|                           | GND / `-`            | **GND**                                | Nối mass chung                                                              |
| **LDR (4 chân)**   | VCC                    | **3V3**                                | Nguồn 3.3V                                                                  |
|                           | GND                    | **GND**                                | Nối mass chung                                                              |
|                           | AO (Analog Out)        | **D34 (GPIO 34)**                      | Đọc giá trị tương tự (0 – 4095), thuộc ADC1 an toàn khi bật Wi-Fi |
|                           | DO (Digital Out)       | **D35 (GPIO 35)**                      | Báo ngưỡng sáng/tối (điều chỉnh độ nhạy bằng biến trở xoay)    |
| **LED 1 (Đỏ)**    | Cực dương Anode (+) | **D21 (GPIO 21)** qua trở 220–330 Ω | Anode qua trở tới GPIO 21 (tránh dính chân D2 boot pin)                 |
|                           | Cực âm Cathode (-)   | **GND**                                | Nối mass chung                                                              |
| **LED 2 (Vàng)**   | Cực dương Anode (+) | **D19 (GPIO 19)** qua trở 220–330 Ω | Anode qua trở tới GPIO 19                                                  |
|                           | Cực âm Cathode (-)   | **GND**                                | Nối mass chung                                                              |
| **LED 3 (Xanh)**    | Cực dương Anode (+) | **D18 (GPIO 18)** qua trở 220–330 Ω | Anode qua trở tới GPIO 18                                                  |
|                           | Cực âm Cathode (-)   | **GND**                                | Nối mass chung                                                              |

### 4.3. Cài đặt thư viện trên Arduino IDE

Mở **Arduino IDE** $\to$ **Library Manager** (`Ctrl + Shift + I`), tìm và cài đặt:

1. `PubSubClient` (của Nick O'Leary).
2. `DHT sensor library` (của Adafruit).
3. `Adafruit Unified Sensor` (của Adafruit).

### 4.4. Cấu hình mã nguồn ESP32

Mở file `esp32/esp32_mqtt_dht22_led.ino`, cập nhật thông tin mạng:

```cpp
const char* WIFI_SSID = "TEN_WIFI_CUA_BAN";
const char* WIFI_PASSWORD = "MAT_KHAU_WIFI";
const char* MQTT_HOST = "192.168.1.X"; // Địa chỉ IPv4 của Laptop chạy Docker
```

> **Cách lấy IP Laptop**:
>
> - Trên Ubuntu / Linux: chạy `hostname -I`
> - Trên Windows: chạy `ipconfig` (tìm dòng IPv4 Address)
>   *Lưu ý: ESP32 và Laptop phải kết nối cùng một mạng Wi-Fi (hoặc phát Hotspot từ điện thoại).*

### 4.5. Nạp chương trình và chạy thực tế

1. Cắm cáp Micro-USB / Type-C nối ESP32 vào máy tính.
2. Chọn Board: **ESP32 Dev Module** và chọn đúng Port COM / ttyUSB.
3. Nhấn **Upload** để nạp code.
4. Mở **Serial Monitor** với tốc độ `115200 baud` để kiểm tra IP ESP32 và kết nối MQTT.
5. Trên máy tính, khởi động Broker và các Terminal giám sát riêng biệt:
   - Khởi động broker:
     ```bash
     docker compose up -d broker
     ```
   - **Terminal giám sát cảm biến**:
     ```bash
     docker compose run --rm monitor-sensor
     ```
   - **Terminal giám sát phản hồi LED**:
     ```bash
     docker compose run --rm monitor-led
     ```
6. Mở thêm một Terminal để điều khiển 3 LED thật:
   ```bash
   docker compose run --rm controller
   ```

---

## 5. Kiểm tra nhanh qua lệnh Docker (không cần Python)

Mở 2 cửa sổ terminal riêng biệt để kiểm tra qua `mosquitto_sub`:

- **Terminal 1 — Lắng nghe dữ liệu Cảm biến**:

  ```bash
  docker exec -it mqtt-broker mosquitto_sub -h localhost -t 'lab/esp32/temperature' -t 'lab/esp32/humidity' -t 'lab/esp32/light/#' -v
  ```
- **Terminal 2 — Lắng nghe phản hồi trạng thái LED**:

  ```bash
  docker exec -it mqtt-broker mosquitto_sub -h localhost -t 'lab/esp32/+/status' -v
  ```

Điều khiển LED từ terminal khác:

Bật LED 1:

```bash
docker exec -it mqtt-broker mosquitto_pub -h localhost -t 'lab/esp32/led1/set' -m 'ON' -q 1
```

Bật LED 2:

```bash
docker exec -it mqtt-broker mosquitto_pub -h localhost -t 'lab/esp32/led2/set' -m 'ON' -q 1
```

Tắt tất cả 3 LED:

```bash
docker exec -it mqtt-broker mosquitto_pub -h localhost -t 'lab/esp32/led/set' -m 'ALL OFF' -q 1
```

 
