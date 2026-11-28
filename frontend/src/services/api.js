import { io } from 'socket.io-client';

const API_BASE = 'http://localhost:5000/api';
const SOCKET_URL = 'http://localhost:5000';

let socket = null;

// Khởi tạo kết nối Socket.io
export const getSocket = () => {
  if (!socket) {
    socket = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
      reconnectionDelay: 2000,
      timeout: 5000
    });

    socket.on('connect', () => {
      console.log('[Socket.io Client] Đã kết nối tới Backend realtime server!');
    });

    socket.on('disconnect', () => {
      console.log('[Socket.io Client] Ngắt kết nối từ Backend server');
    });
  }
  return socket;
};

// ==========================================
// QUẢN LÝ XÁC THỰC & BEARER TOKEN
// ==========================================

export const getAuthToken = () => {
  return localStorage.getItem('iot_auth_token') || '';
};

export const setAuthToken = (token) => {
  if (token) {
    localStorage.setItem('iot_auth_token', token);
  } else {
    localStorage.removeItem('iot_auth_token');
  }
};

// Đăng nhập hệ thống
export const apiLogin = async (username = 'admin', password = 'admin123') => {
  try {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const json = await res.json();
    if (res.ok && json.token) {
      setAuthToken(json.token);
      return json;
    }
    throw new Error(json.message || 'Đăng nhập thất bại');
  } catch (err) {
    console.warn('[API Auth] Lỗi đăng nhập:', err.message);
    throw err;
  }
};

// Lấy thông tin tài khoản hiện tại từ token
export const apiGetMe = async () => {
  try {
    const res = await authFetch(`${API_BASE}/auth/me`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    console.warn('[API Auth] Lỗi lấy thông tin tài khoản:', err.message);
    return null;
  }
};

// Đăng xuất
export const apiLogout = async () => {
  try {
    await authFetch(`${API_BASE}/auth/logout`, { method: 'POST' });
  } finally {
    setAuthToken(null);
  }
};

// Fetch helper tự động đính kèm Authorization: Bearer <token>
const authFetch = async (url, options = {}) => {
  let token = getAuthToken();

  // Nếu chưa có token, tự động đăng nhập ngầm để đảm bảo ứng dụng hoạt động liền mạch
  if (!token) {
    try {
      const loginRes = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password: 'admin123' })
      });
      if (loginRes.ok) {
        const data = await loginRes.json();
        if (data.token) {
          token = data.token;
          setAuthToken(token);
        }
      }
    } catch (e) {
      console.warn('[API Auth] Lỗi auto-login ngầm:', e.message);
    }
  }

  const headers = {
    ...(options.headers || {})
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  let res = await fetch(url, { ...options, headers });

  // Nếu token hết hạn hoặc không hợp lệ (401/403), thử làm mới bằng cách đăng nhập lại 1 lần
  if (res.status === 401 || res.status === 403) {
    try {
      const loginRes = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password: 'admin123' })
      });
      if (loginRes.ok) {
        const data = await loginRes.json();
        if (data.token) {
          token = data.token;
          setAuthToken(token);
          headers['Authorization'] = `Bearer ${token}`;
          res = await fetch(url, { ...options, headers });
        }
      }
    } catch (e) {
      console.warn('[API Auth] Lỗi làm mới token:', e.message);
    }
  }

  return res;
};

// ==========================================
// CÁC HÀM GỌI API CHỨC NĂNG
// ==========================================

// API: Lấy danh sách thiết bị
export const apiGetDevices = async () => {
  try {
    const res = await authFetch(`${API_BASE}/devices`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    return json.data;
  } catch (err) {
    console.warn('[API] Không thể tải danh sách thiết bị từ Backend, sử dụng dữ liệu cục bộ:', err.message);
    return null;
  }
};

// API: Bật / tắt thiết bị
export const apiToggleDevice = async (deviceId, action) => {
  try {
    const res = await authFetch(`${API_BASE}/devices/${deviceId}/commands`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action })
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    console.warn('[API] Lỗi gửi lệnh điều khiển tới Backend:', err.message);
    return null;
  }
};

// API: Lấy dữ liệu cảm biến
export const apiGetSensorsData = async (params = {}) => {
  try {
    const query = new URLSearchParams(params).toString();
    const res = await authFetch(`${API_BASE}/sensors/data?${query}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    console.warn('[API] Không thể tải dữ liệu cảm biến từ Backend:', err.message);
    return null;
  }
};

// API: Lấy lịch sử thao tác
export const apiGetActionHistory = async (params = {}) => {
  try {
    const query = new URLSearchParams(params).toString();
    const res = await authFetch(`${API_BASE}/actions?${query}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    console.warn('[API] Không thể tải lịch sử thao tác từ Backend:', err.message);
    return null;
  }
};

// API: Lấy số liệu thống kê Dashboard
export const apiGetStats = async () => {
  try {
    const res = await authFetch(`${API_BASE}/stats`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    return json.data;
  } catch (err) {
    console.warn('[API] Không thể tải thống kê từ Backend:', err.message);
    return null;
  }
};

// API: Lấy hồ sơ người dùng
export const apiGetUserProfile = async () => {
  try {
    const res = await authFetch(`${API_BASE}/user/profile`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    return json.data;
  } catch (err) {
    console.warn('[API] Không thể tải hồ sơ người dùng từ Backend:', err.message);
    return null;
  }
};

// API: Cập nhật hồ sơ người dùng
export const apiUpdateUserProfile = async (data) => {
  try {
    const res = await authFetch(`${API_BASE}/user/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    console.warn('[API] Lỗi cập nhật hồ sơ người dùng:', err.message);
    return null;
  }
};

// API: Lấy chuỗi dữ liệu vẽ biểu đồ cảm biến thực tế
export const apiGetChartData = async (limit = 12) => {
  try {
    const res = await authFetch(`${API_BASE}/sensors/chart?limit=${limit}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    return json.data;
  } catch (err) {
    console.warn('[API] Không thể tải dữ liệu biểu đồ từ Backend:', err.message);
    return null;
  }
};
