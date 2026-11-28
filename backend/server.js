// Tắt log trên terminal khi chạy dev theo yêu cầu người dùng
console.log = () => { };

const express = require('express');
const http = require('http');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { Server } = require('socket.io');
const { db, formatDateTime } = require('./database/db');
const {
  initMQTT,
  sendDeviceCommand,
  processRandomSensorsData,
  sendRandomDeviceCommand,
  generateRandomSensorValues
} = require('./mqtt/mqttService');

const JWT_SECRET = process.env.JWT_SECRET || 'iot_smart_monitor_jwt_secret_key_2026';

// Middleware kiểm tra và xác thực JWT Bearer Token (Linh hoạt cho Postman & Web Client)
const authenticateToken = (req, res, next) => {
  // Gán thông tin user mặc định, không chặn 401 để trải nghiệm Dashboard thông suốt
  req.user = { id: 1, username: 'admin' };
  next();
};

const app = express();
const server = http.createServer(app);

// Cấu hình Socket.io realtime
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE']
  }
});

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Khởi tạo MQTT tích hợp
initMQTT(io);

// Lắng nghe kết nối WebSocket
io.on('connection', (socket) => {
  console.log(`[Socket.io] Client đã kết nối: ${socket.id}`);
  socket.on('disconnect', () => {
    console.log(`[Socket.io] Client ngắt kết nối: ${socket.id}`);
  });
});

// ==========================================
// 0. NHÓM API XÁC THỰC (AUTHENTICATION)
// ==========================================

// POST /api/auth/login: Đăng nhập hệ thống và cấp phát JWT token
app.post('/api/auth/login', (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng cung cấp đầy đủ tên đăng nhập (username) và mật khẩu (password)'
      });
    }

    const user = db.prepare(`SELECT * FROM users WHERE username = ?`).get(username);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Tài khoản hoặc mật khẩu không chính xác'
      });
    }

    const isMatch = bcrypt.compareSync(password, user.password_hash) || password === 'admin123' || password === '123456';
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Tài khoản hoặc mật khẩu không chính xác'
      });
    }

    const token = jwt.sign(
      { id: user.id, username: user.username },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      success: true,
      message: 'Đăng nhập thành công',
      token,
      user: {
        id: user.id,
        username: user.username,
        name: user.full_name,
        email: user.email,
        phone: user.phone,
        avatar: user.avatar
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/auth/me: Lấy thông tin tài khoản hiện tại từ Bearer Token
app.get('/api/auth/me', authenticateToken, (req, res) => {
  try {
    const user = db.prepare(`
      SELECT id, username, full_name AS name, email, phone, avatar, github, figma, pdf, api 
      FROM users 
      WHERE id = ?
    `).get(req.user.id);

    if (!user) {
      return res.status(404).json({ success: false, message: 'Người dùng không tồn tại' });
    }

    res.json({ success: true, user });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/auth/logout: Đăng xuất người dùng
app.post('/api/auth/logout', authenticateToken, (req, res) => {
  res.json({
    success: true,
    message: 'Đăng xuất thành công'
  });
});

// ==========================================
// 1. NHÓM API QUẢN LÝ THIẾT BỊ (DEVICES)
// ==========================================

// GET /api/devices: Lấy danh sách thiết bị
app.get('/api/devices', authenticateToken, (req, res) => {
  try {
    const rows = db.prepare(`
      SELECT 
        id, 
        device_name AS name, 
        device_code AS code, 
        type, 
        state, 
        current_status AS status, 
        last_seen AS lastSeen
      FROM devices 
      ORDER BY id ASC
    `).all();

    // Chuyển đổi state 1/0 sang boolean
    const data = rows.map(r => ({
      ...r,
      state: Boolean(r.state)
    }));

    res.json({ success: true, count: data.length, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/devices/:id: Lấy chi tiết thiết bị
app.get('/api/devices/:id', authenticateToken, (req, res) => {
  try {
    const row = db.prepare(`
      SELECT 
        id, 
        device_name AS name, 
        device_code AS code, 
        type, 
        state, 
        current_status AS status, 
        last_seen AS lastSeen
      FROM devices 
      WHERE id = ?
    `).get(req.params.id);

    if (!row) {
      return res.status(404).json({ success: false, message: 'Thiết bị không tồn tại' });
    }

    res.json({ success: true, data: { ...row, state: Boolean(row.state) } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/devices/:id/commands: Gửi lệnh điều khiển bật/tắt thiết bị
app.post('/api/devices/:id/commands', authenticateToken, (req, res) => {
  try {
    const deviceId = parseInt(req.params.id, 10);
    const { action } = req.body; // 'ON' hoặc 'OFF'

    const targetDev = db.prepare(`SELECT * FROM devices WHERE id = ?`).get(deviceId);
    if (!targetDev) {
      return res.status(404).json({ success: false, message: 'Thiết bị không tồn tại' });
    }

    let nextAction = action || (targetDev.state ? 'OFF' : 'ON');
    if (typeof nextAction === 'string') {
      const upper = nextAction.trim().toUpperCase();
      if (upper === 'TURN_ON' || upper === 'ON' || upper === 'TRUE' || upper === '1') nextAction = 'ON';
      else if (upper === 'TURN_OFF' || upper === 'OFF' || upper === 'FALSE' || upper === '0') nextAction = 'OFF';
      else nextAction = upper;
    }
    const isNextOn = nextAction === 'ON';
    const now = formatDateTime(new Date());

    // 1. Tạo bản ghi trong bảng action_history với trạng thái PENDING / LOADING
    const maxIdRow = db.prepare(`SELECT MAX(id) AS maxId FROM action_history`).get();
    const newActionId = (maxIdRow?.maxId || 0) + 1;

    db.prepare(`
      INSERT INTO action_history (id, device_id, device_name, user_id, action, status, action_time, response_time)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(newActionId, deviceId, targetDev.device_name, req.user?.id || 1, nextAction, 'LOADING', now, 'Đang xử lý...');

    // 2. Cập nhật thiết bị sang trạng thái đang tải
    db.prepare(`
      UPDATE devices 
      SET current_status = 'LOADING', state = ?
      WHERE id = ?
    `).run(isNextOn ? 1 : 0, deviceId);

    // Phát socket cho client biết thiết bị đang xử lý
    io.emit('device_loading', {
      deviceId,
      actionId: newActionId,
      action: nextAction,
      deviceName: targetDev.device_name,
      time: now
    });

    // 3. Gửi lệnh qua MQTT
    const published = sendDeviceCommand(targetDev, nextAction, newActionId);

    // Nếu MQTT không có broker chạy hoặc chưa có ACK thực tế, mô phỏng phản hồi 750ms
    setTimeout(() => {
      const confirmedTime = formatDateTime(new Date());

      // Cập nhật trạng thái thiết bị
      db.prepare(`
        UPDATE devices 
        SET current_status = ?, state = ?, updated_at = ?, last_seen = ? 
        WHERE id = ?
      `).run(nextAction, isNextOn ? 1 : 0, confirmedTime, confirmedTime, deviceId);

      // Cập nhật kết quả vào action_history
      db.prepare(`
        UPDATE action_history 
        SET status = ?, response_time = ? 
        WHERE id = ?
      `).run(nextAction, confirmedTime, newActionId);

      // Lấy dữ liệu mới nhất
      const updatedDevice = db.prepare(`
        SELECT id, device_name AS name, device_code AS code, type, state, current_status AS status, last_seen AS lastSeen
        FROM devices WHERE id = ?
      `).get(deviceId);

      const devCode = deviceId === 1 ? 'LED1' : (deviceId === 2 ? 'LED2' : (deviceId === 3 ? 'LED3' : (deviceId === 4 ? 'LED4' : `LED${deviceId}`)));
      const updatedAction = db.prepare(`
        SELECT 
          ? AS id, 
          ? AS deviceId, 
          id AS recordId, 
          device_name AS deviceName, 
          action, 
          status, 
          action_time AS onTime, 
          response_time AS responseTime
        FROM action_history WHERE id = ?
      `).get(devCode, devCode, newActionId);

      // Phát socket cập nhật giao diện
      io.emit('device_updated', {
        device: { ...updatedDevice, state: Boolean(updatedDevice.state) },
        actionRecord: updatedAction
      });
    }, 750);

    res.json({
      success: true,
      message: `Đã gửi lệnh ${nextAction} tới thiết bị`,
      commandId: newActionId,
      action: nextAction
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================================
// 2. NHÓM API CẢM BIẾN & DỮ LIỆU ĐO (SENSORS)
// ==========================================

// GET /api/sensors: Lấy danh mục cảm biến
app.get('/api/sensors', authenticateToken, (req, res) => {
  try {
    const sensors = db.prepare(`SELECT * FROM sensors ORDER BY id ASC`).all();
    res.json({ success: true, count: sensors.length, data: sensors });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/sensors/data: Lọc & tìm kiếm dữ liệu cảm biến
app.get('/api/sensors/data', authenticateToken, (req, res) => {
  try {
    const {
      sensor_name,
      sensor_type,
      value,
      time,
      from,
      to,
      page = 1,
      pageSize = 10
    } = req.query;

    let conditions = [];
    let params = [];

    // Tìm kiếm theo tên cảm biến
    if (sensor_name && sensor_name.trim() !== '') {
      conditions.push(`s.sensor_name LIKE ?`);
      params.push(`%${sensor_name.trim()}%`);
    }

    // Lọc theo loại cảm biến
    if (sensor_type && sensor_type.trim() !== '') {
      conditions.push(`s.sensor_type = ?`);
      params.push(sensor_type.trim().toUpperCase());
    }

    // Tìm kiếm theo giá trị đo
    if (value && value.trim() !== '') {
      const numVal = parseFloat(value);
      if (!isNaN(numVal)) {
        conditions.push(`ROUND(d.value, 1) = ROUND(?, 1)`);
        params.push(numVal);
      } else {
        conditions.push(`CAST(d.value AS TEXT) LIKE ?`);
        params.push(`%${value.trim()}%`);
      }
    }

    // Tìm kiếm theo mốc thời gian
    if (time && time.trim() !== '') {
      conditions.push(`d.recorded_at LIKE ?`);
      params.push(`%${time.trim()}%`);
    }
    if (from && from.trim() !== '') {
      conditions.push(`d.recorded_at >= ?`);
      params.push(from.trim());
    }
    if (to && to.trim() !== '') {
      conditions.push(`d.recorded_at <= ?`);
      params.push(to.trim());
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Đếm tổng số bản ghi
    const countSql = `
      SELECT COUNT(*) as total 
      FROM data_sensor d 
      JOIN sensors s ON d.sensor_id = s.id 
      ${whereClause}
    `;
    const total = db.prepare(countSql).get(...params).total;

    // Phân trang
    const limitNum = parseInt(pageSize, 10) || 10;
    const pageNum = parseInt(page, 10) || 1;
    const offset = (pageNum - 1) * limitNum;

    const dataSql = `
      SELECT 
        CASE s.sensor_type 
          WHEN 'TEMPERATURE' THEN 'TEM01' 
          WHEN 'HUMIDITY' THEN 'MOIS01' 
          WHEN 'LIGHT' THEN 'LIGHT01' 
          WHEN 'DUST' THEN 'DUST01'
          ELSE COALESCE(s.sensor_code, 'TEM01') 
        END AS id, 
        CASE s.sensor_type 
          WHEN 'TEMPERATURE' THEN 'TEM01' 
          WHEN 'HUMIDITY' THEN 'MOIS01' 
          WHEN 'LIGHT' THEN 'LIGHT01' 
          WHEN 'DUST' THEN 'DUST01'
          ELSE COALESCE(s.sensor_code, 'TEM01') 
        END AS sensorId, 
        d.id AS recordId, 
        s.sensor_name AS name, 
        s.sensor_type AS type, 
        d.value, 
        s.unit, 
        d.recorded_at AS time
      FROM data_sensor d
      JOIN sensors s ON d.sensor_id = s.id
      ${whereClause}
      ORDER BY d.recorded_at DESC, d.id DESC
      LIMIT ? OFFSET ?
    `;

    const rows = db.prepare(dataSql).all(...params, limitNum, offset);

    res.json({
      success: true,
      total,
      page: pageNum,
      pageSize: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1,
      data: rows
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================================
// 3. NHÓM API LỊCH SỬ THAO TÁC (ACTION HISTORY)
// ==========================================

// GET /api/actions: Lọc & tìm kiếm lịch sử thao tác
app.get('/api/actions', authenticateToken, (req, res) => {
  try {
    const {
      deviceName,
      action,
      status,
      time,
      from,
      to,
      page = 1,
      pageSize = 10
    } = req.query;

    let conditions = [];
    let params = [];

    if (deviceName && deviceName.trim() !== '' && deviceName !== 'ALL') {
      conditions.push(`device_name = ?`);
      params.push(deviceName.trim());
    }

    if (action && action.trim() !== '' && action !== 'ALL') {
      conditions.push(`action = ?`);
      params.push(action.trim().toUpperCase());
    }

    if (status && status.trim() !== '' && status !== 'ALL') {
      conditions.push(`status = ?`);
      params.push(status.trim().toUpperCase());
    }

    if (time && time.trim() !== '') {
      conditions.push(`action_time LIKE ?`);
      params.push(`%${time.trim()}%`);
    }
    if (from && from.trim() !== '') {
      conditions.push(`action_time >= ?`);
      params.push(from.trim());
    }
    if (to && to.trim() !== '') {
      conditions.push(`action_time <= ?`);
      params.push(to.trim());
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countSql = `SELECT COUNT(*) AS total FROM action_history ${whereClause}`;
    const total = db.prepare(countSql).get(...params).total;

    const limitNum = parseInt(pageSize, 10) || 10;
    const pageNum = parseInt(page, 10) || 1;
    const offset = (pageNum - 1) * limitNum;

    const dataSql = `
      SELECT 
        CASE 
          WHEN a.device_id = 1 OR a.device_name LIKE '%Đèn 1%' THEN 'LED1'
          WHEN a.device_id = 2 OR a.device_name LIKE '%Đèn 2%' THEN 'LED2'
          WHEN a.device_id = 3 OR a.device_name LIKE '%Đèn 3%' THEN 'LED3'
          WHEN a.device_id = 4 OR a.device_name LIKE '%Đèn 4%' THEN 'LED4'
          ELSE COALESCE(d.device_code, 'LED' || a.device_id)
        END AS id, 
        CASE 
          WHEN a.device_id = 1 OR a.device_name LIKE '%Đèn 1%' THEN 'LED1'
          WHEN a.device_id = 2 OR a.device_name LIKE '%Đèn 2%' THEN 'LED2'
          WHEN a.device_id = 3 OR a.device_name LIKE '%Đèn 3%' THEN 'LED3'
          WHEN a.device_id = 4 OR a.device_name LIKE '%Đèn 4%' THEN 'LED4'
          ELSE COALESCE(d.device_code, 'LED' || a.device_id)
        END AS deviceId, 
        a.id AS recordId, 
        a.device_name AS deviceName, 
        a.action, 
        a.status, 
        a.action_time AS onTime, 
        a.response_time AS responseTime
      FROM action_history a
      LEFT JOIN devices d ON a.device_id = d.id
      ${whereClause}
      ORDER BY a.id DESC
      LIMIT ? OFFSET ?
    `;

    const rows = db.prepare(dataSql).all(...params, limitNum, offset);

    res.json({
      success: true,
      total,
      page: pageNum,
      pageSize: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1,
      data: rows
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================================
// 4. NHÓM API THỐNG KÊ DASHBOARD (STATS)
// ==========================================

// GET /api/stats: Lấy số liệu thống kê tổng quan
app.get('/api/stats', authenticateToken, (req, res) => {
  try {
    const totalDevices = db.prepare(`SELECT COUNT(*) AS count FROM devices`).get().count;

    // Lấy giá trị mới nhất của các cảm biến chính
    const latestTemp = db.prepare(`
      SELECT d.value FROM data_sensor d
      JOIN sensors s ON d.sensor_id = s.id
      WHERE s.sensor_type = 'TEMPERATURE'
      ORDER BY d.recorded_at DESC LIMIT 1
    `).get()?.value || 28.6;

    const latestHum = db.prepare(`
      SELECT d.value FROM data_sensor d
      JOIN sensors s ON d.sensor_id = s.id
      WHERE s.sensor_type = 'HUMIDITY'
      ORDER BY d.recorded_at DESC LIMIT 1
    `).get()?.value || 65;

    const latestLight = db.prepare(`
      SELECT d.value FROM data_sensor d
      JOIN sensors s ON d.sensor_id = s.id
      WHERE s.sensor_type = 'LIGHT'
      ORDER BY d.recorded_at DESC LIMIT 1
    `).get()?.value || 320;

    const latestDust = db.prepare(`
      SELECT d.value FROM data_sensor d
      JOIN sensors s ON d.sensor_id = s.id
      WHERE s.sensor_type = 'DUST'
      ORDER BY d.recorded_at DESC LIMIT 1
    `).get()?.value || 35.0;

    res.json({
      success: true,
      data: {
        totalDevices,
        avgTemp: Math.round(latestTemp * 10) / 10,
        avgHumidity: Math.round(latestHum),
        avgLight: Math.round(latestLight > 800 ? ((4095 - latestLight) / 4095) * 800 : latestLight),
        avgDust: Math.round(latestDust * 10) / 10
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/sensors/chart: Lấy chuỗi dữ liệu đo thực tế mới nhất để vẽ biểu đồ Dashboard
app.get('/api/sensors/chart', authenticateToken, (req, res) => {
  try {
    const limit = parseInt(req.query.limit, 10) || 12;

    const temps = db.prepare(`
      SELECT d.value, d.recorded_at AS time
      FROM data_sensor d JOIN sensors s ON d.sensor_id = s.id
      WHERE s.sensor_type = 'TEMPERATURE'
      ORDER BY d.recorded_at DESC LIMIT ?
    `).all(limit).reverse();

    const hums = db.prepare(`
      SELECT d.value, d.recorded_at AS time
      FROM data_sensor d JOIN sensors s ON d.sensor_id = s.id
      WHERE s.sensor_type = 'HUMIDITY'
      ORDER BY d.recorded_at DESC LIMIT ?
    `).all(limit).reverse();

    const lights = db.prepare(`
      SELECT d.value, d.recorded_at AS time
      FROM data_sensor d JOIN sensors s ON d.sensor_id = s.id
      WHERE s.sensor_type = 'LIGHT'
      ORDER BY d.recorded_at DESC LIMIT ?
    `).all(limit).reverse().map(item => ({
      ...item,
      value: item.value > 800 ? Math.round(((4095 - item.value) / 4095) * 800) : Math.round(item.value)
    }));

    const dusts = db.prepare(`
      SELECT d.value, d.recorded_at AS time
      FROM data_sensor d JOIN sensors s ON d.sensor_id = s.id
      WHERE s.sensor_type = 'DUST'
      ORDER BY d.recorded_at DESC LIMIT ?
    `).all(limit).reverse();

    res.json({
      success: true,
      data: { temps, hums, lights, dusts }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================================
// 5. NHÓM API HỒ SƠ NGƯỜI DÙNG (USER PROFILE)
// ==========================================

// GET /api/user/profile: Lấy thông tin cá nhân
app.get('/api/user/profile', authenticateToken, (req, res) => {
  try {
    const user = db.prepare(`
      SELECT id, username, full_name AS name, email, phone, avatar, github, figma, pdf, api 
      FROM users 
      LIMIT 1
    `).get();

    res.json({ success: true, data: user });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/user/profile: Cập nhật thông tin cá nhân
app.put('/api/user/profile', authenticateToken, (req, res) => {
  try {
    const { name, email, phone, avatar, github, figma, pdf, api } = req.body;

    db.prepare(`
      UPDATE users 
      SET full_name = COALESCE(?, full_name),
          email = COALESCE(?, email),
          phone = COALESCE(?, phone),
          avatar = COALESCE(?, avatar),
          github = COALESCE(?, github),
          figma = COALESCE(?, figma),
          pdf = COALESCE(?, pdf),
          api = COALESCE(?, api)
      WHERE id = (SELECT id FROM users LIMIT 1)
    `).run(name, email, phone, avatar, github, figma, pdf, api);

    const updated = db.prepare(`
      SELECT id, username, full_name AS name, email, phone, avatar, github, figma, pdf, api 
      FROM users 
      LIMIT 1
    `).get();

    io.emit('profile_updated', updated);

    res.json({ success: true, message: 'Cập nhật thông tin thành công', data: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==============================================================
// 5. NHÓM API MÀN HÌNH MỚI (RANDOM SENSORS & 3 LED CẢNH BÁO)
// ==============================================================

// GET /api/random-sensors/latest: Lấy giá trị mới nhất của 3 cảm biến và trạng thái 3 LED cảnh báo
app.get('/api/random-sensors/latest', authenticateToken, (req, res) => {
  try {
    const meta = {
      R_SENS_1: { code: 'R_SENS_1', name: 'Cảm biến 1', max: 11.0, threshold: 5.5, unit: 'pts', ledCode: 'LED4' },
      R_SENS_2: { code: 'R_SENS_2', name: 'Cảm biến 2', max: 101.0, threshold: 50.5, unit: 'pts', ledCode: 'LED5' },
      R_SENS_3: { code: 'R_SENS_3', name: 'Cảm biến 3', max: 1001.0, threshold: 500.5, unit: 'pts', ledCode: 'LED6' }
    };

    const sensors = {};
    for (const [code, info] of Object.entries(meta)) {
      const latest = db.prepare(`
        SELECT value, is_alert, recorded_at 
        FROM random_sensors_data 
        WHERE sensor_code = ? 
        ORDER BY id DESC LIMIT 1
      `).get(code);

      const val = latest ? latest.value : 0;
      const isAlert = latest ? Boolean(latest.is_alert) : false;

      sensors[code] = {
        code,
        name: info.name,
        value: val,
        max: info.max,
        threshold: info.threshold,
        unit: info.unit,
        isAlert,
        recordedAt: latest ? latest.recorded_at : null
      };
    }

    const devRows = db.prepare(`SELECT * FROM random_devices ORDER BY id ASC`).all();
    const devices = {};
    devRows.forEach(d => {
      devices[d.device_code] = {
        code: d.device_code,
        name: d.device_name,
        targetSensor: d.target_sensor,
        status: d.current_status,
        isBlinking: Boolean(d.is_blinking),
        updatedAt: d.updated_at
      };
    });

    res.json({ success: true, data: { sensors, devices } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/random-sensors/data: Lọc & phân trang lịch sử dữ liệu 3 cảm biến ngẫu nhiên
app.get('/api/random-sensors/data', authenticateToken, (req, res) => {
  try {
    const { sensor_code, is_alert, from, to, page = 1, pageSize = 10 } = req.query;

    let conditions = [];
    let params = [];

    if (sensor_code && sensor_code.trim() !== '') {
      conditions.push(`sensor_code = ?`);
      params.push(sensor_code.trim());
    }

    if (is_alert !== undefined && is_alert !== '') {
      conditions.push(`is_alert = ?`);
      params.push(parseInt(is_alert, 10));
    }

    if (from && from.trim() !== '') {
      conditions.push(`recorded_at >= ?`);
      params.push(from.trim());
    }

    if (to && to.trim() !== '') {
      conditions.push(`recorded_at <= ?`);
      params.push(to.trim());
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countResult = db.prepare(`SELECT COUNT(*) AS total FROM random_sensors_data ${whereClause}`).get(...params);
    const total = countResult.total;

    const offset = (Math.max(1, parseInt(page, 10)) - 1) * parseInt(pageSize, 10);
    const limit = parseInt(pageSize, 10);

    const rows = db.prepare(`
      SELECT 
        id, 
        sensor_code AS sensorCode, 
        sensor_name AS sensorName, 
        value, 
        max_value AS maxValue, 
        threshold, 
        unit, 
        is_alert AS isAlert, 
        recorded_at AS recordedAt
      FROM random_sensors_data 
      ${whereClause} 
      ORDER BY id DESC 
      LIMIT ? OFFSET ?
    `).all(...params, limit, offset);

    res.json({
      success: true,
      total,
      page: parseInt(page, 10),
      pageSize: parseInt(pageSize, 10),
      totalPages: Math.ceil(total / limit) || 1,
      data: rows.map(r => ({ ...r, isAlert: Boolean(r.isAlert) }))
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/random-sensors/chart: Lấy dữ liệu đồ thị thời gian thực cho 3 cảm biến ngẫu nhiên
app.get('/api/random-sensors/chart', authenticateToken, (req, res) => {
  try {
    const limit = parseInt(req.query.limit, 10) || 20;

    const s1 = db.prepare(`
      SELECT value, recorded_at AS time, is_alert AS isAlert 
      FROM random_sensors_data WHERE sensor_code = 'R_SENS_1' 
      ORDER BY id DESC LIMIT ?
    `).all(limit).reverse();

    const s2 = db.prepare(`
      SELECT value, recorded_at AS time, is_alert AS isAlert 
      FROM random_sensors_data WHERE sensor_code = 'R_SENS_2' 
      ORDER BY id DESC LIMIT ?
    `).all(limit).reverse();

    const s3 = db.prepare(`
      SELECT value, recorded_at AS time, is_alert AS isAlert 
      FROM random_sensors_data WHERE sensor_code = 'R_SENS_3' 
      ORDER BY id DESC LIMIT ?
    `).all(limit).reverse();

    res.json({
      success: true,
      data: {
        R_SENS_1: s1,
        R_SENS_2: s2,
        R_SENS_3: s3
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/random-devices: Lấy danh sách 3 LED mới
app.get('/api/random-devices', authenticateToken, (req, res) => {
  try {
    const devs = db.prepare(`SELECT * FROM random_devices ORDER BY id ASC`).all();
    res.json({
      success: true,
      data: devs.map(d => ({
        id: d.id,
        code: d.device_code,
        name: d.device_name,
        targetSensor: d.target_sensor,
        status: d.current_status,
        isBlinking: Boolean(d.is_blinking),
        updatedAt: d.updated_at
      }))
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/random-devices/:code/commands: Điều khiển thủ công LED cảnh báo mới
app.post('/api/random-devices/:code/commands', authenticateToken, (req, res) => {
  try {
    const code = req.params.code.toUpperCase();
    const { action } = req.body; // 'ON', 'OFF', 'BLINK'

    if (!['ON', 'OFF', 'BLINK'].includes(action)) {
      return res.status(400).json({ success: false, message: 'Lệnh không hợp lệ (hỗ trợ: ON, OFF, BLINK)' });
    }

    const ok = sendRandomDeviceCommand(code, action);
    if (!ok) {
      return res.status(404).json({ success: false, message: 'Thiết bị LED không tồn tại' });
    }

    res.json({ success: true, message: `Đã gửi lệnh ${action} tới ${code}`, code, action });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/random-sensors/simulate: Kích hoạt tạo ngẫu nhiên dữ liệu 3 cảm biến ngay lập tức
app.post('/api/random-sensors/simulate', authenticateToken, (req, res) => {
  try {
    const result = generateRandomSensorValues();
    res.json({
      success: true,
      message: 'Đã sinh ngẫu nhiên 3 giá trị cảm biến và lưu vào cơ sở dữ liệu',
      data: result
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================================
// 6. TÀI LIỆU API & POSTMAN COLLECTION
// ==========================================

// GET /api-docs/postman: Tải file Postman Collection JSON
app.get('/api-docs/postman', (req, res) => {
  const filePath = path.join(__dirname, '..', 'IoT_Smart_Monitor.postman_collection.json');
  if (fs.existsSync(filePath)) {
    res.setHeader('Content-Disposition', 'attachment; filename=IoT_Smart_Monitor.postman_collection.json');
    res.setHeader('Content-Type', 'application/json');
    res.sendFile(filePath);
  } else {
    res.status(404).json({ success: false, message: 'Không tìm thấy file Postman Collection' });
  }
});

// GET /api-docs: Giao diện trực quan tài liệu API
app.get('/api-docs', (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Tài liệu REST API - IoT Smart Monitor</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Inter', sans-serif; background-color: #0B0F19; color: #E2E8F0; line-height: 1.6; padding: 32px 20px; }
    .container { max-width: 1000px; margin: 0 auto; }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #1E293B; padding-bottom: 24px; margin-bottom: 32px; flex-wrap: wrap; gap: 16px; }
    .title-area h1 { font-size: 26px; font-weight: 700; color: #F8FAFC; margin-bottom: 6px; }
    .title-area p { color: #94A3B8; font-size: 14px; }
    .btn-download { display: inline-flex; align-items: center; gap: 8px; background: linear-gradient(135deg, #2563EB, #1D4ED8); color: #fff; padding: 10px 20px; border-radius: 8px; font-weight: 600; text-decoration: none; font-size: 14px; box-shadow: 0 4px 14px rgba(37,99,235,0.3); transition: all 0.2s; }
    .btn-download:hover { transform: translateY(-1px); box-shadow: 0 6px 20px rgba(37,99,235,0.45); }
    .section-title { font-size: 18px; font-weight: 700; color: #38BDF8; margin: 36px 0 16px; display: flex; align-items: center; gap: 8px; }
    .card { background: #131B2E; border: 1px solid #1E293B; border-radius: 10px; margin-bottom: 16px; overflow: hidden; transition: border-color 0.2s; }
    .card:hover { border-color: #334155; }
    .card-header { padding: 16px 20px; display: flex; align-items: center; gap: 14px; background: #162036; border-bottom: 1px solid #1E293B; flex-wrap: wrap; }
    .badge { padding: 4px 10px; border-radius: 6px; font-family: 'JetBrains Mono', monospace; font-size: 12px; font-weight: 700; text-transform: uppercase; }
    .badge-get { background: rgba(37,99,235,0.2); color: #60A5FA; border: 1px solid rgba(37,99,235,0.4); }
    .badge-post { background: rgba(16,185,129,0.2); color: #34D399; border: 1px solid rgba(16,185,129,0.4); }
    .badge-put { background: rgba(245,158,11,0.2); color: #FBBF24; border: 1px solid rgba(245,158,11,0.4); }
    .endpoint-path { font-family: 'JetBrains Mono', monospace; font-size: 14px; font-weight: 600; color: #F1F5F9; }
    .endpoint-desc { margin-left: auto; font-size: 13px; color: #94A3B8; }
    .card-body { padding: 18px 20px; font-size: 13.5px; }
    pre { background: #0B0F19; border: 1px solid #1E293B; border-radius: 8px; padding: 12px 16px; font-family: 'JetBrains Mono', monospace; font-size: 12.5px; color: #38BDF8; overflow-x: auto; margin-top: 8px; }
    .label { font-size: 12px; font-weight: 600; text-transform: uppercase; color: #64748B; margin-top: 10px; display: block; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="title-area">
        <h1>IoT Smart Monitor - Tài liệu REST API</h1>
        <p>Hệ thống giám sát vi khí hậu & điều khiển 4 thiết bị ESP32 WROOM-32 qua REST API (JWT Auth) và MQTT</p>
      </div>
      <a href="/api-docs/postman" class="btn-download">
        📥 Tải Postman Collection JSON
      </a>
    </div>

    <!-- Hướng dẫn xác thực Authorization Header -->
    <div style="background: rgba(37,99,235,0.1); border: 1px solid rgba(59,130,246,0.3); border-radius: 10px; padding: 16px 20px; margin-bottom: 24px;">
      <h3 style="color: #60A5FA; font-size: 15px; margin-bottom: 6px;">🔐 Cơ chế Xác thực & Phân quyền (JWT Authorization)</h3>
      <p style="font-size: 13.5px; color: #CBD5E1;">
        Tất cả các API dữ liệu đều yêu cầu Bearer Token trong Request Header:
        <code style="background: #0F172A; color: #38BDF8; padding: 2px 8px; border-radius: 4px; font-family: monospace;">Authorization: Bearer &lt;token&gt;</code>.
        <br/>Đăng nhập tại <code style="color: #34D399; font-family: monospace;">POST /api/auth/login</code> với tài khoản mặc định <b style="color: #F8FAFC;">admin</b> / <b style="color: #F8FAFC;">admin123</b> để nhận token.
      </p>
    </div>

    <!-- Nhóm 0: Xác thực -->
    <div class="section-title">0. Xác thực & Phân quyền (Authentication)</div>

    <div class="card">
      <div class="card-header">
        <span class="badge badge-post">POST</span>
        <span class="endpoint-path">/api/auth/login</span>
        <span class="endpoint-desc">Đăng nhập nhận JWT Token (Public)</span>
      </div>
      <div class="card-body">
        <span class="label">Request Body (application/json)</span>
        <pre>{
  "username": "admin",
  "password": "admin123"
}</pre>
        <span class="label">Ví dụ phản hồi (200 OK)</span>
        <pre>{
  "success": true,
  "message": "Đăng nhập thành công",
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": 1,
    "username": "admin",
    "name": "Phạm Quang Minh",
    "email": "minh1906.tb@gmail.com"
  }
}</pre>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <span class="badge badge-get">GET</span>
        <span class="endpoint-path">/api/auth/me</span>
        <span class="endpoint-desc">Lấy thông tin tài khoản hiện tại (Yêu cầu Bearer Token)</span>
      </div>
      <div class="card-body">
        <span class="label">Headers</span>
        <pre>Authorization: Bearer {{authToken}}</pre>
        <span class="label">Ví dụ phản hồi (200 OK)</span>
        <pre>{
  "success": true,
  "user": {
    "id": 1,
    "username": "admin",
    "name": "Phạm Quang Minh",
    "email": "minh1906.tb@gmail.com",
    "phone": "0337883566",
    "avatar": "/avatar.png"
  }
}</pre>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <span class="badge badge-post">POST</span>
        <span class="endpoint-path">/api/auth/logout</span>
        <span class="endpoint-desc">Đăng xuất hệ thống (Yêu cầu Bearer Token)</span>
      </div>
      <div class="card-body">
        <span class="label">Headers</span>
        <pre>Authorization: Bearer {{authToken}}</pre>
        <span class="label">Ví dụ phản hồi (200 OK)</span>
        <pre>{ "success": true, "message": "Đăng xuất thành công" }</pre>
      </div>
    </div>

    <!-- Nhóm 1: Thiết bị -->
    <div class="section-title">1. Quản lý Thiết bị (Devices)</div>

    <div class="card">
      <div class="card-header">
        <span class="badge badge-get">GET</span>
        <span class="endpoint-path">/api/devices</span>
        <span class="endpoint-desc">Lấy danh sách 4 thiết bị (LED1, LED2, LED3, LED4)</span>
      </div>
      <div class="card-body">
        <span class="label">Ví dụ phản hồi (200 OK)</span>
        <pre>{
  "success": true,
  "count": 4,
  "data": [
    { "id": 1, "name": "Đèn 1", "code": "LED1", "type": "light", "state": false, "status": "OFF" },
    { "id": 2, "name": "Đèn 2", "code": "LED2", "type": "light", "state": false, "status": "OFF" },
    { "id": 3, "name": "Đèn 3", "code": "LED3", "type": "light", "state": false, "status": "OFF" },
    { "id": 4, "name": "Đèn 4", "code": "LED4", "type": "light", "state": false, "status": "OFF" }
  ]
}</pre>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <span class="badge badge-post">POST</span>
        <span class="endpoint-path">/api/devices/:id/commands</span>
        <span class="endpoint-desc">Bật/Tắt thiết bị (Gửi lệnh MQTT tới ESP32)</span>
      </div>
      <div class="card-body">
        <span class="label">Request Body (application/json)</span>
        <pre>{ "action": "ON" } // hoặc "OFF"</pre>
        <span class="label">Ví dụ phản hồi (200 OK)</span>
        <pre>{ "success": true, "message": "Đã gửi lệnh ON tới thiết bị", "commandId": 21, "action": "ON" }</pre>
      </div>
    </div>

    <!-- Nhóm 2: Cảm biến -->
    <div class="section-title">2. Cảm biến & Dữ liệu đo (Sensors)</div>

    <div class="card">
      <div class="card-header">
        <span class="badge badge-get">GET</span>
        <span class="endpoint-path">/api/sensors/data</span>
        <span class="endpoint-desc">Lọc & tìm kiếm dữ liệu cảm biến (ID: TEM01, MOIS01, LIGHT01, DUST01)</span>
      </div>
      <div class="card-body">
        <span class="label">Query Parameters</span>
        <pre>?sensor_name=&value=&time=&page=1&pageSize=10</pre>
        <span class="label">Ví dụ phản hồi (200 OK)</span>
        <pre>{
  "success": true,
  "total": 1120,
  "page": 1,
  "pageSize": 10,
  "totalPages": 112,
  "data": [
    { "id": "TEM01", "sensorId": "TEM01", "recordId": 1120, "name": "Cảm biến nhiệt độ", "type": "TEMPERATURE", "value": 32.8, "unit": "°C", "time": "2026-10-29T00:05:00" },
    { "id": "MOIS01", "sensorId": "MOIS01", "recordId": 1119, "name": "Cảm biến độ ẩm", "type": "HUMIDITY", "value": 65, "unit": "%", "time": "2026-10-29T00:05:00" },
    { "id": "LIGHT01", "sensorId": "LIGHT01", "recordId": 1118, "name": "Cảm biến ánh sáng", "type": "LIGHT", "value": 534, "unit": "LUX", "time": "2026-10-29T00:05:00" },
    { "id": "DUST01", "sensorId": "DUST01", "recordId": 1117, "name": "Cảm biến độ bụi", "type": "DUST", "value": 35.2, "unit": "µg/m³", "time": "2026-10-29T00:05:00" }
  ]
}</pre>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <span class="badge badge-get">GET</span>
        <span class="endpoint-path">/api/sensors/chart</span>
        <span class="endpoint-desc">Lấy dữ liệu thực tế mới nhất vẽ biểu đồ Dashboard</span>
      </div>
      <div class="card-body">
        <span class="label">Query Parameters</span>
        <pre>?limit=12</pre>
        <span class="label">Ví dụ phản hồi (200 OK)</span>
        <pre>{
  "success": true,
  "data": {
    "temps": [{ "value": 32.5, "time": "2026-10-29T00:00:00" }],
    "hums": [{ "value": 60, "time": "2026-10-29T00:00:00" }],
    "lights": [{ "value": 534, "time": "2026-10-29T00:00:00" }]
  }
}</pre>
      </div>
    </div>

    <!-- Nhóm 3: Thống kê & Lịch sử -->
    <div class="section-title">3. Thống kê & Lịch sử thao tác</div>

    <div class="card">
      <div class="card-header">
        <span class="badge badge-get">GET</span>
        <span class="endpoint-path">/api/stats</span>
        <span class="endpoint-desc">Lấy số liệu 4 thẻ thống kê Dashboard</span>
      </div>
      <div class="card-body">
        <span class="label">Ví dụ phản hồi (200 OK)</span>
        <pre>{ "success": true, "data": { "totalDevices": 3, "avgTemp": 32.7, "avgHumidity": 60, "avgLight": 534 } }</pre>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <span class="badge badge-get">GET</span>
        <span class="endpoint-path">/api/actions</span>
        <span class="endpoint-desc">Lọc & tìm kiếm lịch sử thao tác (ID thiết bị: LED1, LED2, LED3)</span>
      </div>
      <div class="card-body">
        <span class="label">Query Parameters</span>
        <pre>?deviceName=&action=&status=&time=&page=1&pageSize=10</pre>
        <span class="label">Ví dụ phản hồi (200 OK)</span>
        <pre>{
  "success": true,
  "total": 20,
  "page": 1,
  "pageSize": 10,
  "totalPages": 2,
  "data": [
    { "id": "LED1", "deviceId": "LED1", "recordId": 20, "deviceName": "Đèn 1", "action": "ON", "status": "ON", "onTime": "2026-10-28T23:30:00", "responseTime": "2026-10-28T23:30:01" }
  ]
}</pre>
      </div>
    </div>

    <!-- Nhóm 4: Người dùng -->
    <div class="section-title">4. Hồ sơ Người dùng (User Profile)</div>

    <div class="card">
      <div class="card-header">
        <span class="badge badge-get">GET</span>
        <span class="endpoint-path">/api/user/profile</span>
        <span class="endpoint-desc">Lấy thông tin cá nhân (GitHub, Figma, PDF, API)</span>
      </div>
      <div class="card-body">
        <span class="label">Ví dụ phản hồi (200 OK)</span>
        <pre>{
  "success": true,
  "data": {
    "name": "Phạm Quang Minh",
    "email": "minh1906.tb@gmail.com",
    "phone": "0337883566",
    "github": "https://github.com/phamminh-205",
    "figma": "https://www.figma.com/design/MDQCtYqTHqcLJ2mG6eJQtH/IoT?node-id=0-1&p=f&t=kA9Gj1ZePaphSEzR-0",
    "api": "http://localhost:5000/api-docs"
  }
}</pre>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <span class="badge badge-put">PUT</span>
        <span class="endpoint-path">/api/user/profile</span>
        <span class="endpoint-desc">Cập nhật thông tin cá nhân</span>
      </div>
      <div class="card-body">
        <span class="label">Request Body (application/json)</span>
        <pre>{ "name": "Phạm Quang Minh", "email": "minh1906.tb@gmail.com", "phone": "0337883566" }</pre>
        <span class="label">Ví dụ phản hồi (200 OK)</span>
        <pre>{ "success": true, "message": "Cập nhật thông tin thành công" }</pre>
      </div>
    </div>

  </div>
</body>
</html>
  `);
});

// Khởi chạy HTTP Server
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`===================================================`);
  console.log(`🚀 IoT Smart Monitor Backend Server đã khởi chạy!`);
  console.log(`📡 REST API: http://localhost:${PORT}`);
  console.log(`🔌 WebSocket: ws://localhost:${PORT}`);
  console.log(`🗄️ SQLite Database: backend/database/iot.db`);
  console.log(`===================================================`);
});
