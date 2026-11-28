const mqtt = require('mqtt');
const { Aedes } = require('aedes');
const net = require('net');
const { db, formatDateTime } = require('../database/db');

let mqttClient = null;
let ioInstance = null;
let embeddedBroker = null;

const MQTT_PORT = process.env.MQTT_PORT || 1883;
const MQTT_BROKER_URL = process.env.MQTT_BROKER_URL || `mqtt://127.0.0.1:${MQTT_PORT}`;

// Khởi tạo MQTT Service
function initMQTT(io) {
  ioInstance = io;

  // Thử kết nối tới Broker hiện tại (Mosquitto Docker hoặc Embedded Aedes)
  connectClientWithFallback();

  // Khởi chạy cảm biến fake độ bụi DUST01
  startFakeDustSensor();
}

async function startEmbeddedBroker(callback) {
  if (embeddedBroker) return callback();

  try {
    const aedesInstance = await Aedes.createBroker();
    const server = net.createServer(aedesInstance.handle);

    // Lắng nghe trên 0.0.0.0 để ESP32 qua Wi-Fi LAN có thể kết nối trực tiếp
    server.listen(MQTT_PORT, '0.0.0.0', () => {
      console.log(`[MQTT] Embedded Aedes MQTT Broker đang lắng nghe tại 0.0.0.0:${MQTT_PORT}`);
      embeddedBroker = server;
      callback();
    });

    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.log(`[MQTT] Cổng ${MQTT_PORT} đã có Broker đang chạy (Mosquitto/Docker), tiến hành kết nối trực tiếp...`);
        callback();
      } else {
        console.error('[MQTT] Lỗi khởi động Embedded Broker:', err.message);
        callback();
      }
    });
  } catch (err) {
    console.warn('[MQTT] Không thể chạy embedded broker:', err.message);
    callback();
  }
}

function connectClientWithFallback() {
  startEmbeddedBroker(() => {
    console.log(`[MQTT] Đang kết nối tới MQTT Broker tại ${MQTT_BROKER_URL}...`);
    mqttClient = mqtt.connect(MQTT_BROKER_URL, {
      reconnectPeriod: 3000,
      connectTimeout: 5000,
      clientId: `backend_server_${Math.random().toString(16).substring(2, 8)}`
    });

    mqttClient.on('connect', () => {
      console.log('[MQTT] Kết nối thành công tới MQTT Broker!');
      // Subscribe các topic theo đặc tả Báo cáo và phần cứng ESP32 thực tế
      mqttClient.subscribe([
        'devices/+/telemetry',
        'devices/+/status',
        'lab/esp32/temperature',
        'lab/esp32/humidity',
        'lab/esp32/light/analog',
        'lab/esp32/light/digital',
        'lab/esp32/+/status'
      ], (err) => {
        if (!err) {
          console.log('[MQTT] Đã đăng ký (subscribe) thành công các topic telemetry và status');
        }
      });

      // Đồng bộ trạng thái cuối cùng của 4 đèn từ DB lên MQTT với retain: true
      syncDeviceStatesToMqtt();
    });

    mqttClient.on('message', (topic, payload) => {
      handleIncomingMessage(topic, payload.toString());
    });

    mqttClient.on('error', (err) => {
      console.warn('[MQTT] Lỗi MQTT Client:', err.message);
    });
  });
}

// Thời điểm cuối nhận telemetry từ ESP32 thực tế
let lastRealEsp32TelemetryTime = 0;

// Xử lý bản tin nhận được từ ESP32 / Simulator
function handleIncomingMessage(topic, message) {
  const now = formatDateTime(new Date());

  try {
    // 1. Topic telemetry theo báo cáo: devices/{device_code}/telemetry
    if (topic.startsWith('devices/') && topic.endsWith('/telemetry')) {
      lastRealEsp32TelemetryTime = Date.now();
      const parts = topic.split('/');
      const deviceCode = parts[1];
      const data = JSON.parse(message);

      if (data.temperature !== undefined) {
        const record = saveSensorReading('TEMPERATURE', 'Cảm biến nhiệt độ', data.temperature, now);
        broadcastNewSensor(record, 'TEMPERATURE', data.temperature, now);
      }
      if (data.humidity !== undefined) {
        const record = saveSensorReading('HUMIDITY', 'Cảm biến độ ẩm', data.humidity, now);
        broadcastNewSensor(record, 'HUMIDITY', data.humidity, now);
      }
      if (data.light !== undefined) {
        let lVal = parseFloat(data.light);
        if (!isNaN(lVal)) {
          if (lVal > 800) {
            lVal = Math.round((lVal / 4095) * 800);
          } else {
            lVal = Math.round(lVal);
          }
          const record = saveSensorReading('LIGHT', 'Cảm biến ánh sáng', lVal, now);
          broadcastNewSensor(record, 'LIGHT', lVal, now);
        }
      }

      db.prepare(`UPDATE devices SET last_seen = ? WHERE device_code = ?`).run(now, deviceCode);

      if (ioInstance) {
        ioInstance.emit('telemetry_update', {
          deviceCode,
          telemetry: data,
          timestamp: now
        });
      }
    }

    // 2. Topic status ack theo báo cáo: devices/{device_code}/status
    else if (topic.startsWith('devices/') && topic.endsWith('/status')) {
      const parts = topic.split('/');
      const deviceCode = parts[1];
      const data = JSON.parse(message);

      const newStatus = data.current_status || 'ON';
      const isStateOn = newStatus === 'ON' ? 1 : 0;

      db.prepare(`
        UPDATE devices 
        SET current_status = ?, state = ?, updated_at = ?, last_seen = ? 
        WHERE device_code = ?
      `).run(newStatus, isStateOn, now, now, deviceCode);

      if (data.command_id) {
        db.prepare(`
          UPDATE action_history 
          SET status = ?, response_time = ? 
          WHERE id = ?
        `).run(data.status || newStatus, now, data.command_id);
      }

      const updatedDev = db.prepare(`SELECT * FROM devices WHERE device_code = ?`).get(deviceCode);
      const devCode = deviceCode.includes('LED1') ? 'LED1' : (deviceCode.includes('LED2') ? 'LED2' : (deviceCode.includes('LED3') ? 'LED3' : (deviceCode.includes('LED4') ? 'LED4' : deviceCode)));
      const updatedAction = data.command_id 
        ? db.prepare(`SELECT ? AS id, ? AS deviceId, id AS recordId, device_name AS deviceName, action, status, action_time AS onTime, response_time AS responseTime FROM action_history WHERE id = ?`).get(devCode, devCode, data.command_id)
        : null;

      if (ioInstance) {
        ioInstance.emit('device_updated', {
          device: { ...updatedDev, state: Boolean(updatedDev.state) },
          actionRecord: updatedAction
        });
      }
    }

    // 3. Topic từ ESP32 thực tế / Docker (DHT11 & LDR)
    else if (topic === 'lab/esp32/temperature') {
      lastRealEsp32TelemetryTime = Date.now();
      const val = parseFloat(message);
      if (!isNaN(val)) {
        const record = saveSensorReading('TEMPERATURE', 'Cảm biến nhiệt độ DHT11', val, now);
        broadcastNewSensor(record, 'TEMPERATURE', val, now);
      }
    } else if (topic === 'lab/esp32/humidity') {
      lastRealEsp32TelemetryTime = Date.now();
      const val = parseFloat(message);
      if (!isNaN(val)) {
        const record = saveSensorReading('HUMIDITY', 'Cảm biến độ ẩm DHT11', val, now);
        broadcastNewSensor(record, 'HUMIDITY', val, now);
      }
    } else if (topic === 'lab/esp32/light/analog') {
      lastRealEsp32TelemetryTime = Date.now();
      let val = parseFloat(message);
      if (!isNaN(val)) {
        // Chuẩn hóa đảo ngược: Sáng vượt ngưỡng (ADC thấp) -> LUX cao (~800), Tối (ADC cao) -> LUX thấp (~0)
        if (val > 800) {
          val = Math.max(0, Math.min(800, Math.round(((4095 - val) / 4095) * 800)));
        } else {
          val = Math.max(0, Math.min(800, Math.round(val)));
        }
        const record = saveSensorReading('LIGHT', 'Cảm biến ánh sáng LDR', val, now);
        broadcastNewSensor(record, 'LIGHT', val, now);
      }
    } else if (topic.startsWith('lab/esp32/') && topic.endsWith('/status')) {
      // Ví dụ: lab/esp32/led1/status -> "ON" hoặc "OFF"
      const ledKey = topic.split('/')[2]; // 'led1', 'led2', 'led3', 'led4'
      const statusStr = message.trim();
      const devName = ledKey === 'led1' ? 'Đèn 1' : (ledKey === 'led2' ? 'Đèn 2' : (ledKey === 'led3' ? 'Đèn 3' : (ledKey === 'led4' ? 'Đèn 4' : 'Đèn')));
      const isStateOn = statusStr === 'ON' ? 1 : 0;

      db.prepare(`
        UPDATE devices 
        SET current_status = ?, state = ?, updated_at = ?, last_seen = ? 
        WHERE device_name = ?
      `).run(statusStr, isStateOn, now, now, devName);

      const targetDev = db.prepare(`SELECT * FROM devices WHERE device_name = ? LIMIT 1`).get(devName);
      if (targetDev) {
        db.prepare(`
          UPDATE action_history 
          SET status = ?, response_time = ? 
          WHERE device_id = ? AND status = 'LOADING'
        `).run(statusStr, now, targetDev.id);

        const devCode = targetDev.id === 1 ? 'LED1' : (targetDev.id === 2 ? 'LED2' : (targetDev.id === 3 ? 'LED3' : 'LED4'));
        const latestAction = db.prepare(`
          SELECT ? AS id, ? AS deviceId, id AS recordId, device_name AS deviceName, action, status, action_time AS onTime, response_time AS responseTime
          FROM action_history WHERE device_id = ? ORDER BY id DESC LIMIT 1
        `).get(devCode, devCode, targetDev.id);

        if (ioInstance) {
          ioInstance.emit('device_updated', {
            device: { ...targetDev, state: Boolean(targetDev.state) },
            actionRecord: latestAction
          });
        }
      }
    }
  } catch (err) {
    console.error('[MQTT] Lỗi xử lý bản tin MQTT:', err.message, 'Topic:', topic);
  }
}

// Lưu dữ liệu cảm biến vào database
function saveSensorReading(type, defaultName, value, recordedAt) {
  let sensor = db.prepare(`SELECT * FROM sensors WHERE sensor_type = ? LIMIT 1`).get(type);
  if (!sensor) {
    const unit = type === 'TEMPERATURE' ? '°C' : (type === 'HUMIDITY' ? '%' : (type === 'LIGHT' ? 'LUX' : 'µg/m³'));
    const code = type === 'TEMPERATURE' ? 'TEM01' : (type === 'HUMIDITY' ? 'MOIS01' : (type === 'LIGHT' ? 'LIGHT01' : 'DUST01'));
    const info = db.prepare(`
      INSERT INTO sensors (sensor_code, sensor_name, sensor_type, unit)
      VALUES (?, ?, ?, ?)
    `).run(code, defaultName, type, unit);
    sensor = { id: info.lastInsertRowid, sensor_name: defaultName, sensor_type: type, unit };
  }

  const result = db.prepare(`
    INSERT INTO data_sensor (sensor_id, value, recorded_at)
    VALUES (?, ?, ?)
  `).run(sensor.id, value, recordedAt);

  const sensorCode = type === 'TEMPERATURE' ? 'TEM01' : (type === 'HUMIDITY' ? 'MOIS01' : (type === 'LIGHT' ? 'LIGHT01' : 'DUST01'));
  return {
    id: sensorCode,
    sensorId: sensorCode,
    recordId: result.lastInsertRowid,
    name: sensor.sensor_name || defaultName,
    type: sensor.sensor_type || type,
    value: Number(value),
    unit: sensor.unit || (type === 'TEMPERATURE' ? '°C' : (type === 'HUMIDITY' ? '%' : (type === 'LIGHT' ? 'LUX' : 'µg/m³'))),
    time: recordedAt
  };
}

// Phát dữ liệu cảm biến thực tế realtime lên Web
function broadcastNewSensor(record, type, value, time) {
  if (!ioInstance) return;

  // 1. Thêm bản ghi mới vào danh sách DataSensors
  ioInstance.emit('new_sensor_record', record);

  // 2. Cập nhật metric tức thời
  ioInstance.emit('sensor_metric', { type, value, time });

  // 3. Cập nhật số liệu thống kê trung bình
  const latestTemp = db.prepare(`
    SELECT d.value FROM data_sensor d JOIN sensors s ON d.sensor_id = s.id
    WHERE s.sensor_type = 'TEMPERATURE' ORDER BY d.recorded_at DESC LIMIT 1
  `).get()?.value;

  const latestHum = db.prepare(`
    SELECT d.value FROM data_sensor d JOIN sensors s ON d.sensor_id = s.id
    WHERE s.sensor_type = 'HUMIDITY' ORDER BY d.recorded_at DESC LIMIT 1
  `).get()?.value;

  const latestLight = db.prepare(`
    SELECT d.value FROM data_sensor d JOIN sensors s ON d.sensor_id = s.id
    WHERE s.sensor_type = 'LIGHT' ORDER BY d.recorded_at DESC LIMIT 1
  `).get()?.value;

  const latestDust = db.prepare(`
    SELECT d.value FROM data_sensor d JOIN sensors s ON d.sensor_id = s.id
    WHERE s.sensor_type = 'DUST' ORDER BY d.recorded_at DESC LIMIT 1
  `).get()?.value;

  const totalDevs = db.prepare(`SELECT COUNT(*) as count FROM devices`).get()?.count || 4;

  ioInstance.emit('stats_update', {
    totalDevices: totalDevs,
    avgTemp: latestTemp !== undefined ? Math.round(latestTemp * 10) / 10 : undefined,
    avgHumidity: latestHum !== undefined ? Math.round(latestHum) : undefined,
    avgLight: latestLight !== undefined ? Math.round(latestLight) : undefined,
    avgDust: latestDust !== undefined ? Math.round(latestDust * 10) / 10 : undefined
  });
}

// Đồng bộ trạng thái hiện tại của tất cả đèn từ DB sang MQTT (retained = true)
function syncDeviceStatesToMqtt() {
  if (!mqttClient || !mqttClient.connected) return;
  try {
    const devices = db.prepare('SELECT * FROM devices').all();
    for (const dev of devices) {
      const stateStr = (dev.state === 1 || dev.current_status === 'ON') ? 'ON' : 'OFF';
      const name = dev.device_name || dev.name || '';
      const code = dev.device_code || '';
      let ledTopic = null;
      if (dev.id === 1 || name.includes('1') || code.includes('1')) ledTopic = 'lab/esp32/led1/set';
      else if (dev.id === 2 || name.includes('2') || code.includes('2')) ledTopic = 'lab/esp32/led2/set';
      else if (dev.id === 3 || name.includes('3') || code.includes('3')) ledTopic = 'lab/esp32/led3/set';
      else if (dev.id === 4 || name.includes('4') || code.includes('4')) ledTopic = 'lab/esp32/led4/set';

      if (ledTopic) {
        mqttClient.publish(ledTopic, stateStr, { qos: 1, retain: true });
      }
    }
    console.log('[MQTT] Đã đồng bộ trạng thái cuối của 4 đèn với Broker (Retain: true)');
  } catch (err) {
    console.warn('[MQTT] Lỗi đồng bộ trạng thái đèn:', err.message);
  }
}

// Bộ sinh dữ liệu định kỳ cho cảm biến độ bụi fake DUST01 & đồng bộ môi trường khi ESP32 offline
let fakeDustTimer = null;
function startFakeDustSensor() {
  if (fakeDustTimer) clearInterval(fakeDustTimer);
  fakeDustTimer = setInterval(() => {
    try {
      const now = formatDateTime(new Date());
      // Nồng độ bụi PM2.5 dao động tự nhiên quanh 28 - 48 µg/m³
      const base = 34.5;
      const variation = Math.sin(Date.now() / 20000) * 8 + (Math.random() - 0.5) * 4;
      const dustVal = Math.max(12, Math.min(85, Math.round((base + variation) * 10) / 10));

      const dustRecord = saveSensorReading('DUST', 'Cảm biến độ bụi', dustVal, now);
      broadcastNewSensor(dustRecord, 'DUST', dustVal, now);

      // Nếu ESP32 chưa gửi dữ liệu telemetry mới (> 12s),
      // tự động cập nhật đồng bộ các chỉ số môi trường (Nhiệt độ, Độ ẩm, Ánh sáng)
      // theo cùng mốc thời gian 'now' (HH:mm:ss) để 2 biểu đồ luôn đồng bộ chính xác từng giây
      if (Date.now() - lastRealEsp32TelemetryTime > 12000) {
        const tempBase = 28.2 + Math.sin(Date.now() / 35000) * 1.6;
        const tempVal = Math.round(tempBase * 10) / 10;
        const humBase = 65.0 - Math.sin(Date.now() / 25000) * 5;
        const humVal = Math.round(humBase);
        const lightBase = 320 + Math.sin(Date.now() / 20000) * 35;
        const lightVal = Math.round(lightBase);

        const tempRec = saveSensorReading('TEMPERATURE', 'Cảm biến nhiệt độ', tempVal, now);
        broadcastNewSensor(tempRec, 'TEMPERATURE', tempVal, now);

        const humRec = saveSensorReading('HUMIDITY', 'Cảm biến độ ẩm', humVal, now);
        broadcastNewSensor(humRec, 'HUMIDITY', humVal, now);

        const lightRec = saveSensorReading('LIGHT', 'Cảm biến ánh sáng', lightVal, now);
        broadcastNewSensor(lightRec, 'LIGHT', lightVal, now);
      }
    } catch (e) {
      // bỏ qua khi database busy
    }
  }, 5000);
}

// Hàm gửi lệnh điều khiển thiết bị qua MQTT (hỗ trợ cả 4 đèn LED, bật/tắt thật và retain: true)
function sendDeviceCommand(device, actionStr, actionId) {
  if (!mqttClient || !mqttClient.connected) {
    console.warn('[MQTT] MQTT Broker chưa kết nối, lệnh sẽ được cập nhật cục bộ');
    return false;
  }

  // 1. Publish theo chuẩn báo cáo: devices/{device_code}/commands
  const topicReport = `devices/${device.device_code}/commands`;
  const payloadReport = JSON.stringify({
    command_id: actionId,
    action: actionStr,
    timestamp: formatDateTime(new Date())
  });
  mqttClient.publish(topicReport, payloadReport, { qos: 1, retain: true });

  // 2. Publish theo chuẩn phần cứng ESP32 (Đèn 1: LED1, Đèn 2: LED2, Đèn 3: LED3, Đèn 4: LED4)
  const devName = device.device_name || device.name || '';
  const devCode = device.device_code || '';
  if (device.id === 1 || devName === 'Đèn 1' || devCode === 'LED1' || devCode === 'ESP32_LED1') {
    mqttClient.publish('lab/esp32/led1/set', actionStr, { qos: 1, retain: true });
  } else if (device.id === 2 || devName === 'Đèn 2' || devCode === 'LED2' || devCode === 'ESP32_LED2') {
    mqttClient.publish('lab/esp32/led2/set', actionStr, { qos: 1, retain: true });
  } else if (device.id === 3 || devName === 'Đèn 3' || devCode === 'LED3' || devCode === 'ESP32_LED3') {
    mqttClient.publish('lab/esp32/led3/set', actionStr, { qos: 1, retain: true });
  } else if (device.id === 4 || devName === 'Đèn 4' || devCode === 'LED4' || devCode === 'ESP32_LED4') {
    mqttClient.publish('lab/esp32/led4/set', actionStr, { qos: 1, retain: true });
  }

  return true;
}

module.exports = {
  initMQTT,
  sendDeviceCommand,
  syncDeviceStatesToMqtt
};
