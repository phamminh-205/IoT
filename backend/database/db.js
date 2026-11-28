const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

// Đường dẫn file database SQLite
const dbDir = path.join(__dirname);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}
const dbPath = path.join(dbDir, 'iot.db');
const db = new Database(dbPath);

// Kích hoạt foreign key & tối ưu tốc độ WAL
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// 1. Tạo bảng theo đặc tả Báo cáo Bài tập lớn IoT
db.exec(`
  -- Bảng Users: Lưu thông tin tài khoản người dùng
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username VARCHAR(50) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(100),
    email VARCHAR(100),
    phone VARCHAR(20),
    avatar VARCHAR(255),
    github VARCHAR(255),
    figma VARCHAR(255),
    pdf VARCHAR(255),
    api VARCHAR(255)
  );

  -- Bảng Devices: Lưu thông tin thiết bị ESP32 / thiết bị chấp hành
  CREATE TABLE IF NOT EXISTS devices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    device_code VARCHAR(50) UNIQUE NOT NULL,
    device_name VARCHAR(100) NOT NULL,
    type VARCHAR(30) DEFAULT 'fan',
    current_status VARCHAR(20) NOT NULL DEFAULT 'OFF',
    state INTEGER NOT NULL DEFAULT 0,
    updated_at DATETIME NOT NULL,
    last_seen DATETIME NOT NULL
  );

  -- Bảng Sensors: Lưu thông tin các cảm biến gắn trên thiết bị
  CREATE TABLE IF NOT EXISTS sensors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sensor_code VARCHAR(50) UNIQUE NOT NULL,
    sensor_name VARCHAR(100) NOT NULL,
    sensor_type VARCHAR(50) NOT NULL, -- 'TEMPERATURE', 'HUMIDITY', 'LIGHT'
    unit VARCHAR(10)
  );

  -- Bảng Data_Sensor: Lưu dữ liệu đo được của từng cảm biến
  CREATE TABLE IF NOT EXISTS data_sensor (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sensor_id INTEGER NOT NULL REFERENCES sensors(id) ON DELETE CASCADE,
    value REAL NOT NULL,
    recorded_at DATETIME NOT NULL
  );

  -- Bảng Action: Lưu lịch sử thao tác điều khiển thiết bị
  CREATE TABLE IF NOT EXISTS action_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id INTEGER NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    device_name VARCHAR(100) NOT NULL,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(20) NOT NULL, -- 'ON', 'OFF'
    status VARCHAR(20) NOT NULL, -- 'PENDING', 'SUCCESS', 'FAILED', 'ON', 'OFF'
    action_time DATETIME NOT NULL,
    response_time DATETIME
  );

  -- Chỉ mục tìm kiếm hiệu năng cao
  CREATE INDEX IF NOT EXISTS idx_data_sensor_recorded_at ON data_sensor(recorded_at);
  CREATE INDEX IF NOT EXISTS idx_action_history_time ON action_history(action_time);

  -- Bảng bổ trợ màn hình ngẫu nhiên (phục vụ bộ test Postman nếu có)
  CREATE TABLE IF NOT EXISTS random_sensors_data (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sensor_code VARCHAR(30) NOT NULL,
    value REAL NOT NULL,
    is_alert INTEGER DEFAULT 0,
    recorded_at DATETIME NOT NULL
  );

  CREATE TABLE IF NOT EXISTS random_devices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    device_code VARCHAR(30) UNIQUE NOT NULL,
    device_name VARCHAR(100) NOT NULL,
    target_sensor VARCHAR(30),
    current_status VARCHAR(20) DEFAULT 'OFF',
    is_blinking INTEGER DEFAULT 0,
    updated_at DATETIME NOT NULL
  );

  CREATE TABLE IF NOT EXISTS random_action_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    device_code VARCHAR(30) NOT NULL,
    device_name VARCHAR(100) NOT NULL,
    action VARCHAR(20) NOT NULL,
    status VARCHAR(20) NOT NULL,
    action_time DATETIME NOT NULL
  );

  -- Trigger tự động đồng bộ đầy đủ cả 4 cảm biến (TEM01, MOIS01, LIGHT01) khi có bản ghi DUST01
  -- Đảm bảo không bao giờ bị lệch dữ liệu hay mất tên các cảm biến khác trên trang Data Sensors
  CREATE TRIGGER IF NOT EXISTS trg_sync_fake_sensors
  AFTER INSERT ON data_sensor
  WHEN NEW.sensor_id = 4
    AND NOT EXISTS (SELECT 1 FROM data_sensor WHERE sensor_id = 1 AND recorded_at = NEW.recorded_at)
  BEGIN
    INSERT INTO data_sensor (sensor_id, value, recorded_at)
    VALUES (1, ROUND(28.0 + (ABS(RANDOM()) % 15) / 10.0, 1), NEW.recorded_at);

    INSERT INTO data_sensor (sensor_id, value, recorded_at)
    VALUES (2, 60 + (ABS(RANDOM()) % 11), NEW.recorded_at);

    INSERT INTO data_sensor (sensor_id, value, recorded_at)
    VALUES (3, 300 + (ABS(RANDOM()) % 60), NEW.recorded_at);
  END;
`);

// Hàm định dạng ngày giờ YYYY-MM-DDTHH:mm:ss
const formatDateTime = (date = new Date()) => {
  const d = typeof date === 'string' ? new Date(date) : date;
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

// 2. Nạp dữ liệu mẫu ban đầu (Seed data) nếu chưa có dữ liệu
const seedDatabase = () => {
  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
  if (userCount === 0) {
    console.log('[DB] Đang nạp dữ liệu người dùng ban đầu...');
    db.prepare(`
      INSERT INTO users (username, password_hash, full_name, email, phone, avatar, github, figma, pdf, api)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'admin',
      '$2b$10$SzeRqZDdQbOAxXJNKp47Ou/DYxK4jWT7ocYYUUYWd9ZQdwPeZNzvW', // Mật khẩu mặc định: admin123
      'Phạm Quang Minh',
      'minh1906.tb@gmail.com',
      '0337883566',
      '/avatar.png',
      'https://github.com/phamminh-205',
      'https://www.figma.com/design/MDQCtYqTHqcLJ2mG6eJQtH/IoT?node-id=0-1&p=f&t=kA9Gj1ZePaphSEzR-0',
      'https://example.com/bao-cao-bai-tap-lon-iot.pdf',
      'http://localhost:5000/api-docs'
    );
  }

  const devCount = db.prepare('SELECT COUNT(*) as count FROM devices').get().count;
  if (devCount === 0) {
    console.log('[DB] Đang nạp danh sách thiết bị...');
    const initialDevices = [
      { id: 1, name: 'Đèn 1', code: 'LED1', type: 'light', state: 0, status: 'OFF', lastSeen: '2025-09-02T15:30:00' },
      { id: 2, name: 'Đèn 2', code: 'LED2', type: 'light', state: 0, status: 'OFF', lastSeen: '2025-09-02T15:30:00' },
      { id: 3, name: 'Đèn 3', code: 'LED3', type: 'light', state: 0, status: 'OFF', lastSeen: '2025-09-02T15:30:00' },
      { id: 4, name: 'Đèn 4', code: 'LED4', type: 'light', state: 0, status: 'OFF', lastSeen: '2025-09-02T15:30:00' }
    ];

    const insertDev = db.prepare(`
      INSERT INTO devices (id, device_code, device_name, type, state, current_status, updated_at, last_seen)
      VALUES (@id, @code, @name, @type, @state, @status, @lastSeen, @lastSeen)
    `);
    const insertManyDevs = db.transaction((devices) => {
      for (const dev of devices) insertDev.run(dev);
    });
    insertManyDevs(initialDevices);
  }

  const sensorCount = db.prepare('SELECT COUNT(*) as count FROM sensors').get().count;
  if (sensorCount === 0) {
    console.log('[DB] Đang nạp danh mục cảm biến...');
    const initialSensors = [
      { id: 1, code: 'TEM01', name: 'Cảm biến nhiệt độ', type: 'TEMPERATURE', unit: '°C' },
      { id: 2, code: 'MOIS01', name: 'Cảm biến độ ẩm', type: 'HUMIDITY', unit: '%' },
      { id: 3, code: 'LIGHT01', name: 'Cảm biến ánh sáng', type: 'LIGHT', unit: 'LUX' },
      { id: 4, code: 'DUST01', name: 'Cảm biến độ bụi', type: 'DUST', unit: 'µg/m³' }
    ];

    const insertSensor = db.prepare(`
      INSERT INTO sensors (id, sensor_code, sensor_name, sensor_type, unit)
      VALUES (@id, @code, @name, @type, @unit)
    `);
    const insertManySensors = db.transaction((sensors) => {
      for (const s of sensors) insertSensor.run(s);
    });
    insertManySensors(initialSensors);
  }

  const dataSensorCount = db.prepare('SELECT COUNT(*) as count FROM data_sensor').get().count;
  if (dataSensorCount === 0) {
    console.log('[DB] Đang nạp dữ liệu đo cảm biến ban đầu...');
    const sensorRecords = [
      { sensor_id: 3, value: 320, time: '2025-09-02T15:30:00' },
      { sensor_id: 2, value: 65,  time: '2025-09-02T15:30:00' },
      { sensor_id: 1, value: 28,  time: '2025-09-02T15:30:00' },
      { sensor_id: 1, value: 29.2, time: '2025-09-02T15:25:00' },
      { sensor_id: 2, value: 68,  time: '2025-09-02T15:25:00' },
      { sensor_id: 3, value: 310, time: '2025-09-02T15:25:00' },
      { sensor_id: 1, value: 27.8, time: '2025-09-02T15:20:00' },
      { sensor_id: 2, value: 64,  time: '2025-09-02T15:20:00' },
      { sensor_id: 3, value: 335, time: '2025-09-02T15:20:00' },
      { sensor_id: 1, value: 28.5, time: '2025-09-02T15:15:00' },
      { sensor_id: 2, value: 66,  time: '2025-09-02T15:15:00' },
      { sensor_id: 3, value: 325, time: '2025-09-02T15:15:00' },
      { sensor_id: 1, value: 29.0, time: '2025-09-02T15:10:00' },
      { sensor_id: 2, value: 67,  time: '2025-09-02T15:10:00' },
      { sensor_id: 3, value: 315, time: '2025-09-02T15:10:00' },
      { sensor_id: 1, value: 28.1, time: '2025-09-02T15:05:00' },
      { sensor_id: 2, value: 65,  time: '2025-09-02T15:05:00' },
      { sensor_id: 3, value: 322, time: '2025-09-02T15:05:00' },
      { sensor_id: 1, value: 27.9, time: '2025-09-02T15:00:00' }
    ];

    const insertRecord = db.prepare(`
      INSERT INTO data_sensor (sensor_id, value, recorded_at)
      VALUES (@sensor_id, @value, @time)
    `);
    const insertManyData = db.transaction((data) => {
      for (const d of data) insertRecord.run(d);
    });
    insertManyData(sensorRecords);
  }

  const actionCount = db.prepare('SELECT COUNT(*) as count FROM action_history').get().count;
  if (actionCount === 0) {
    console.log('[DB] Đang nạp lịch sử thao tác ban đầu...');
    const initialActions = [
      { id: 1, device_id: 1, device_name: 'Đèn 1', action: 'ON', status: 'ON', on_time: '2025-09-02T15:30:00', resp_time: '2025-09-02T15:30:00' },
      { id: 2, device_id: 2, device_name: 'Đèn 2', action: 'ON', status: 'ON', on_time: '2025-09-02T15:30:00', resp_time: '2025-09-02T15:30:00' },
      { id: 3, device_id: 3, device_name: 'Đèn 3', action: 'ON', status: 'ON', on_time: '2025-09-02T15:30:00', resp_time: '2025-09-02T15:30:00' },
      { id: 4, device_id: 4, device_name: 'Đèn 4', action: 'ON', status: 'ON', on_time: '2025-09-02T15:30:00', resp_time: '2025-09-02T15:30:00' },
      { id: 5, device_id: 1, device_name: 'Đèn 1', action: 'OFF', status: 'OFF', on_time: '2025-09-02T14:20:00', resp_time: '2025-09-02T14:20:00' },
      { id: 6, device_id: 2, device_name: 'Đèn 2', action: 'OFF', status: 'OFF', on_time: '2025-09-02T14:20:00', resp_time: '2025-09-02T14:20:00' },
      { id: 7, device_id: 3, device_name: 'Đèn 3', action: 'OFF', status: 'OFF', on_time: '2025-09-02T14:20:00', resp_time: '2025-09-02T14:20:00' },
      { id: 8, device_id: 4, device_name: 'Đèn 4', action: 'OFF', status: 'OFF', on_time: '2025-09-02T14:20:00', resp_time: '2025-09-02T14:20:00' }
    ];

    const insertAction = db.prepare(`
      INSERT INTO action_history (id, device_id, device_name, action, status, action_time, response_time)
      VALUES (@id, @device_id, @device_name, @action, @status, @on_time, @resp_time)
    `);
    const insertManyActions = db.transaction((actions) => {
      for (const a of actions) insertAction.run(a);
    });
    insertManyActions(initialActions);
  }
};

seedDatabase();

module.exports = {
  db,
  formatDateTime
};
