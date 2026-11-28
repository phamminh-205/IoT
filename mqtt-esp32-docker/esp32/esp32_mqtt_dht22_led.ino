#include <WiFi.h>
#include <PubSubClient.h>
#include <DHT.h>
#include <Preferences.h>

// ================= CẤU HÌNH WI-FI & MQTT BROKER =================
const char* WIFI_SSID = "Oneplus 15";
const char* WIFI_PASSWORD = "12345678";
const char* MQTT_HOST = "10.118.98.45";  // Đổi thành IP LAN của máy tính chạy Docker
const uint16_t MQTT_PORT = 1883;

// ================= CẤU HÌNH TOPIC =================
const char* TOPIC_TEMPERATURE    = "lab/esp32/temperature";
const char* TOPIC_HUMIDITY       = "lab/esp32/humidity";
const char* TOPIC_LIGHT_ANALOG   = "lab/esp32/light/analog";
const char* TOPIC_LIGHT_DIGITAL  = "lab/esp32/light/digital";

const char* TOPIC_LED1_SET       = "lab/esp32/led1/set";
const char* TOPIC_LED1_STATUS    = "lab/esp32/led1/status";
const char* TOPIC_LED2_SET       = "lab/esp32/led2/set";
const char* TOPIC_LED2_STATUS    = "lab/esp32/led2/status";
const char* TOPIC_LED3_SET       = "lab/esp32/led3/set";
const char* TOPIC_LED3_STATUS    = "lab/esp32/led3/status";
const char* TOPIC_LED4_SET       = "lab/esp32/led4/set";
const char* TOPIC_LED4_STATUS    = "lab/esp32/led4/status";
const char* TOPIC_LED_ALL_SET    = "lab/esp32/led/set";

// ================= ĐỊNH NGHĨA CHÂN (ESP32 WROOM-32 NodeMCU-32S 30 PIN) =================
// 1. Cảm biến DHT11 (3 chân: VCC -> 3V3, GND -> GND, DATA -> GPIO 4 / D4)
constexpr uint8_t DHT_PIN = 4;
#define DHT_TYPE DHT11

// 2. Module LDR quang trở (4 chân: VCC -> 3V3, GND -> GND)
// AO nối GPIO 34 / D34 (Bắt buộc dùng ADC1 vì ADC2 bị vô hiệu hóa khi bật Wi-Fi)
constexpr uint8_t LDR_AO_PIN = 34;
constexpr uint8_t LDR_DO_PIN = 35;  // DO nối GPIO 35 / D35 (báo ngưỡng sáng/tối)

// 3. 4 Đèn LED (nối cực dương qua trở 220-330 Ohm vào GPIO, cực âm về GND)
constexpr uint8_t LED1_PIN = 21;  // LED 1 (Đỏ) - GPIO 21 / D21
constexpr uint8_t LED2_PIN = 19;  // LED 2 (Vàng) - GPIO 19 / D19
constexpr uint8_t LED3_PIN = 18;  // LED 3 (Xanh) - GPIO 18 / D18
constexpr uint8_t LED4_PIN = 23;  // LED 4 (Trắng/Cam) - GPIO 23 / D23 (GPIO chuẩn, an toàn tuyệt đối)

constexpr uint32_t PUBLISH_INTERVAL_MS = 5000;

WiFiClient wifiClient;
PubSubClient mqtt(wifiClient);
DHT dht(DHT_PIN, DHT_TYPE);
Preferences prefs;
uint32_t lastPublish = 0;

void connectWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Đang kết nối Wi-Fi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print('.');
  }
  Serial.println();
  Serial.print("Wi-Fi OK, IP: ");
  Serial.println(WiFi.localIP());
}

// Bật/tắt đèn và lưu trạng thái vào bộ nhớ Flash NVS để khi rút nguồn cắm lại đèn vẫn giữ nguyên trạng thái
void setLedState(uint8_t pin, const char* statusTopic, bool state, const char* ledName, const char* prefKey = nullptr) {
  digitalWrite(pin, state ? HIGH : LOW);
  if (prefKey) {
    prefs.putBool(prefKey, state);
  }
  mqtt.publish(statusTopic, state ? "ON" : "OFF", true);
  Serial.printf("%s: %s (Đã lưu NVS Flash)\n", ledName, state ? "ON" : "OFF");
}

void onMqttMessage(char* topic, byte* payload, unsigned int length) {
  String command;
  for (unsigned int i = 0; i < length; ++i) {
    command += static_cast<char>(payload[i]);
  }
  command.trim();
  command.toUpperCase();

  String currentTopic = String(topic);
  Serial.printf("Nhận tin nhắn [%s]: %s\n", topic, command.c_str());

  if (currentTopic == TOPIC_LED1_SET) {
    if (command == "ON") setLedState(LED1_PIN, TOPIC_LED1_STATUS, true, "LED 1", "led1");
    else if (command == "OFF") setLedState(LED1_PIN, TOPIC_LED1_STATUS, false, "LED 1", "led1");
  } else if (currentTopic == TOPIC_LED2_SET) {
    if (command == "ON") setLedState(LED2_PIN, TOPIC_LED2_STATUS, true, "LED 2", "led2");
    else if (command == "OFF") setLedState(LED2_PIN, TOPIC_LED2_STATUS, false, "LED 2", "led2");
  } else if (currentTopic == TOPIC_LED3_SET) {
    if (command == "ON") setLedState(LED3_PIN, TOPIC_LED3_STATUS, true, "LED 3", "led3");
    else if (command == "OFF") setLedState(LED3_PIN, TOPIC_LED3_STATUS, false, "LED 3", "led3");
  } else if (currentTopic == TOPIC_LED4_SET) {
    if (command == "ON") setLedState(LED4_PIN, TOPIC_LED4_STATUS, true, "LED 4", "led4");
    else if (command == "OFF") setLedState(LED4_PIN, TOPIC_LED4_STATUS, false, "LED 4", "led4");
  } else if (currentTopic == TOPIC_LED_ALL_SET) {
    if (command == "ON" || command == "ALL ON") {
      setLedState(LED1_PIN, TOPIC_LED1_STATUS, true, "LED 1", "led1");
      setLedState(LED2_PIN, TOPIC_LED2_STATUS, true, "LED 2", "led2");
      setLedState(LED3_PIN, TOPIC_LED3_STATUS, true, "LED 3", "led3");
      setLedState(LED4_PIN, TOPIC_LED4_STATUS, true, "LED 4", "led4");
    } else if (command == "OFF" || command == "ALL OFF") {
      setLedState(LED1_PIN, TOPIC_LED1_STATUS, false, "LED 1", "led1");
      setLedState(LED2_PIN, TOPIC_LED2_STATUS, false, "LED 2", "led2");
      setLedState(LED3_PIN, TOPIC_LED3_STATUS, false, "LED 3", "led3");
      setLedState(LED4_PIN, TOPIC_LED4_STATUS, false, "LED 4", "led4");
    } else if (command == "LED1 ON") {
      setLedState(LED1_PIN, TOPIC_LED1_STATUS, true, "LED 1", "led1");
    } else if (command == "LED1 OFF") {
      setLedState(LED1_PIN, TOPIC_LED1_STATUS, false, "LED 1", "led1");
    } else if (command == "LED2 ON") {
      setLedState(LED2_PIN, TOPIC_LED2_STATUS, true, "LED 2", "led2");
    } else if (command == "LED2 OFF") {
      setLedState(LED2_PIN, TOPIC_LED2_STATUS, false, "LED 2", "led2");
    } else if (command == "LED3 ON") {
      setLedState(LED3_PIN, TOPIC_LED3_STATUS, true, "LED 3", "led3");
    } else if (command == "LED3 OFF") {
      setLedState(LED3_PIN, TOPIC_LED3_STATUS, false, "LED 3", "led3");
    } else if (command == "LED4 ON") {
      setLedState(LED4_PIN, TOPIC_LED4_STATUS, true, "LED 4", "led4");
    } else if (command == "LED4 OFF") {
      setLedState(LED4_PIN, TOPIC_LED4_STATUS, false, "LED 4", "led4");
    }
  }
}

void connectMqtt() {
  while (!mqtt.connected()) {
    String clientId = "esp32-" + String(static_cast<uint32_t>(ESP.getEfuseMac()), HEX);
    if (mqtt.connect(clientId.c_str())) {
      Serial.println("MQTT OK!");
      // Đăng ký nhận lệnh cho từng LED và lệnh tổng
      mqtt.subscribe(TOPIC_LED1_SET, 1);
      mqtt.subscribe(TOPIC_LED2_SET, 1);
      mqtt.subscribe(TOPIC_LED3_SET, 1);
      mqtt.subscribe(TOPIC_LED4_SET, 1);
      mqtt.subscribe(TOPIC_LED_ALL_SET, 1);

      // Cập nhật trạng thái hiện tại của 4 LED lên Broker với retain: true
      mqtt.publish(TOPIC_LED1_STATUS, digitalRead(LED1_PIN) ? "ON" : "OFF", true);
      mqtt.publish(TOPIC_LED2_STATUS, digitalRead(LED2_PIN) ? "ON" : "OFF", true);
      mqtt.publish(TOPIC_LED3_STATUS, digitalRead(LED3_PIN) ? "ON" : "OFF", true);
      mqtt.publish(TOPIC_LED4_STATUS, digitalRead(LED4_PIN) ? "ON" : "OFF", true);
    } else {
      Serial.printf("MQTT lỗi rc=%d, thử lại sau 2 giây\n", mqtt.state());
      delay(2000);
    }
  }
}

void publishSensors() {
  // 1. Đọc dữ liệu từ DHT11
  const float temperature = dht.readTemperature();
  const float humidity = dht.readHumidity();

  if (isnan(temperature) || isnan(humidity)) {
    Serial.println("Không đọc được dữ liệu từ DHT11!");
  } else {
    char temperatureText[16];
    char humidityText[16];
    dtostrf(temperature, 0, 1, temperatureText);
    dtostrf(humidity, 0, 1, humidityText);

    mqtt.publish(TOPIC_TEMPERATURE, temperatureText);
    mqtt.publish(TOPIC_HUMIDITY, humidityText);
    Serial.printf("[DHT11] Nhiệt độ: %.1f °C, Độ ẩm: %.1f %%\n", temperature, humidity);
  }

  // 2. Đọc dữ liệu từ cảm biến quang trở LDR
  const int ldrAnalog = analogRead(LDR_AO_PIN);  // Giá trị ADC: 0 - 4095
  const int ldrDigital = digitalRead(LDR_DO_PIN); // Mức DO: LOW khi sáng vượt ngưỡng, HIGH khi tối
  const char* ldrDigitalStatus = (ldrDigital == LOW) ? "BRIGHT" : "DARK";

  char ldrAnalogText[16];
  snprintf(ldrAnalogText, sizeof(ldrAnalogText), "%d", ldrAnalog);

  mqtt.publish(TOPIC_LIGHT_ANALOG, ldrAnalogText);
  mqtt.publish(TOPIC_LIGHT_DIGITAL, ldrDigitalStatus);
  Serial.printf("[LDR] Cường độ sáng (AO): %d (0-4095), Trạng thái (DO): %s\n", ldrAnalog, ldrDigitalStatus);
}

void setup() {
  Serial.begin(115200);

  // Mở namespace NVS Flash để lưu và khôi phục trạng thái đèn sau khi mất nguồn
  prefs.begin("iot_leds", false);
  bool led1_saved = prefs.getBool("led1", false);
  bool led2_saved = prefs.getBool("led2", false);
  bool led3_saved = prefs.getBool("led3", false);
  bool led4_saved = prefs.getBool("led4", false);

  // Cấu hình chân 4 LED và khôi phục ngay trạng thái cuối cùng
  pinMode(LED1_PIN, OUTPUT);
  pinMode(LED2_PIN, OUTPUT);
  pinMode(LED3_PIN, OUTPUT);
  pinMode(LED4_PIN, OUTPUT);
  digitalWrite(LED1_PIN, led1_saved ? HIGH : LOW);
  digitalWrite(LED2_PIN, led2_saved ? HIGH : LOW);
  digitalWrite(LED3_PIN, led3_saved ? HIGH : LOW);
  digitalWrite(LED4_PIN, led4_saved ? HIGH : LOW);

  Serial.println("[NVS] Khôi phục trạng thái 4 đèn sau khởi động:");
  Serial.printf("  LED1 (D21): %s\n", led1_saved ? "ON" : "OFF");
  Serial.printf("  LED2 (D19): %s\n", led2_saved ? "ON" : "OFF");
  Serial.printf("  LED3 (D18): %s\n", led3_saved ? "ON" : "OFF");
  Serial.printf("  LED4 (D23): %s\n", led4_saved ? "ON" : "OFF");

  // Cấu hình chân cảm biến
  pinMode(LDR_AO_PIN, INPUT);
  pinMode(LDR_DO_PIN, INPUT);

  dht.begin();
  connectWiFi();
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(onMqttMessage);
  mqtt.setBufferSize(512);
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) connectWiFi();
  if (!mqtt.connected()) connectMqtt();
  mqtt.loop();

  const uint32_t now = millis();
  if (now - lastPublish >= PUBLISH_INTERVAL_MS) {
    lastPublish = now;
    publishSensors();
  }
}
