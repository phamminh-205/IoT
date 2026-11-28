import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  apiGetDevices,
  apiToggleDevice,
  apiGetStats,
  apiGetUserProfile,
  apiUpdateUserProfile,
  apiGetSensorsData,
  apiGetActionHistory,
  apiGetChartData,
  getSocket
} from '../services/api';

const AppContext = createContext();

// Hàm định dạng thời gian: YYYY-MM-DDTHH:mm:ss
export const formatDateTime = (date = new Date()) => {
  const d = typeof date === 'string' ? new Date(date) : date;
  if (isNaN(d.getTime())) return date;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const seconds = String(d.getSeconds()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}`;
};

// Cấu hình ID cố định cho từng loại cảm biến theo yêu cầu
export const FIXED_SENSOR_IDS = {
  TEMPERATURE: 'TEM01', // Cảm biến nhiệt độ
  HUMIDITY: 'MOIS01',   // Cảm biến độ ẩm
  LIGHT: 'LIGHT01',     // Cảm biến ánh sáng
  DUST: 'DUST01'        // Cảm biến độ bụi PM2.5 (fake mới)
};

// Cấu hình ID cố định cho từng thiết bị theo yêu cầu (Đèn 1: LED1, Đèn 2: LED2, Đèn 3: LED3, Đèn 4: LED4)
export const FIXED_DEVICE_IDS = {
  'Đèn 1': 'LED1',
  'Đèn 2': 'LED2',
  'Đèn 3': 'LED3',
  'Đèn 4': 'LED4',
  'LED1': 'LED1',
  'LED2': 'LED2',
  'LED3': 'LED3',
  'LED4': 'LED4'
};

export const AppProvider = ({ children }) => {
  // Trạng thái đăng nhập & thông tin người dùng
  const [isLoggedIn, setIsLoggedIn] = useState(true);
  const [currentUser, setCurrentUser] = useState({
    name: 'Phạm Quang Minh',
    email: 'minh1906.tb@gmail.com',
    phone: '0337883566',
    avatar: '/avatar.png',
    github: 'https://github.com/phamminh-205',
    figma: 'https://www.figma.com/design/MDQCtYqTHqcLJ2mG6eJQtH/IoT?node-id=0-1&p=f&t=kA9Gj1ZePaphSEzR-0',
    pdf: 'https://example.com/bao-cao-bai-tap-lon-iot.pdf',
    api: 'http://localhost:5000/api-docs'
  });

  // Tab đang hoạt động: 'dashboard' | 'sensors' | 'actions' | 'user'
  const [activeTab, setActiveTab] = useState('dashboard');

  // Dữ liệu thống kê
  const [stats, setStats] = useState({
    totalDevices: 4,
    avgTemp: 28.6,
    avgHumidity: 65,
    avgLight: 320,
    avgDust: 34.5
  });

  // Dữ liệu chuỗi đo vẽ đồ thị thực tế
  const [chartHistory, setChartHistory] = useState({ temps: [], hums: [], lights: [], dusts: [] });

  // Danh sách thiết bị (4 thiết bị: Đèn 1, Đèn 2, Đèn 3, Đèn 4)
  const [devices, setDevices] = useState([
    { id: 1, name: 'Đèn 1', code: 'LED1', type: 'light', state: false, status: 'OFF', lastSeen: '2025-09-02T15:30:00' },
    { id: 2, name: 'Đèn 2', code: 'LED2', type: 'light', state: false, status: 'OFF', lastSeen: '2025-09-02T15:30:00' },
    { id: 3, name: 'Đèn 3', code: 'LED3', type: 'light', state: false, status: 'OFF', lastSeen: '2025-09-02T15:30:00' },
    { id: 4, name: 'Đèn 4', code: 'LED4', type: 'light', state: false, status: 'OFF', lastSeen: '2025-09-02T15:30:00' }
  ]);

  // Dữ liệu đo lường cảm biến ban đầu: ID cảm biến cấu hình cố định (LIGHT01, TEM01, MOIS01, DUST01)
  const generateInitialSensors = () => {
    return [
      { id: 'DUST01', sensorId: 'DUST01', recordId: 1, name: 'Cảm biến độ bụi', type: 'DUST', value: 34.5, unit: 'µg/m³', time: '2025-09-02T15:30:00' },
      { id: 'LIGHT01', sensorId: 'LIGHT01', recordId: 2, name: 'Cảm biến ánh sáng', type: 'LIGHT', value: 320, unit: 'LUX', time: '2025-09-02T15:30:00' },
      { id: 'MOIS01', sensorId: 'MOIS01', recordId: 3, name: 'Cảm biến độ ẩm', type: 'HUMIDITY', value: 65, unit: '%', time: '2025-09-02T15:30:00' },
      { id: 'TEM01', sensorId: 'TEM01', recordId: 4, name: 'Cảm biến nhiệt độ', type: 'TEMPERATURE', value: 28, unit: '°C', time: '2025-09-02T15:30:00' },
      { id: 'DUST01', sensorId: 'DUST01', recordId: 5, name: 'Cảm biến độ bụi', type: 'DUST', value: 36.2, unit: 'µg/m³', time: '2025-09-02T15:25:00' },
      { id: 'TEM01', sensorId: 'TEM01', recordId: 6, name: 'Cảm biến nhiệt độ DHT11', type: 'TEMPERATURE', value: 29.2, unit: '°C', time: '2025-09-02T15:25:00' },
      { id: 'MOIS01', sensorId: 'MOIS01', recordId: 7, name: 'Cảm biến độ ẩm DHT11', type: 'HUMIDITY', value: 68, unit: '%', time: '2025-09-02T15:25:00' },
      { id: 'LIGHT01', sensorId: 'LIGHT01', recordId: 8, name: 'Cảm biến ánh sáng LDR', type: 'LIGHT', value: 310, unit: 'LUX', time: '2025-09-02T15:25:00' },
      { id: 'DUST01', sensorId: 'DUST01', recordId: 9, name: 'Cảm biến độ bụi', type: 'DUST', value: 33.8, unit: 'µg/m³', time: '2025-09-02T15:20:00' },
      { id: 'TEM01', sensorId: 'TEM01', recordId: 10, name: 'Cảm biến nhiệt độ', type: 'TEMPERATURE', value: 27.8, unit: '°C', time: '2025-09-02T15:20:00' },
      { id: 'MOIS01', sensorId: 'MOIS01', recordId: 11, name: 'Cảm biến độ ẩm', type: 'HUMIDITY', value: 64, unit: '%', time: '2025-09-02T15:20:00' },
      { id: 'LIGHT01', sensorId: 'LIGHT01', recordId: 12, name: 'Cảm biến ánh sáng', type: 'LIGHT', value: 335, unit: 'LUX', time: '2025-09-02T15:20:00' }
    ];
  };

  const [sensorData, setSensorData] = useState(generateInitialSensors());

  // Danh sách lịch sử thao tác ban đầu: ID thiết bị cấu hình cố định theo từng thiết bị (LED1, LED2, LED3, LED4)
  const generateInitialActions = () => {
    return [
      { id: 'LED1', deviceId: 'LED1', recordId: 1, deviceName: 'Đèn 1', action: 'ON', status: 'ON', onTime: '2025-09-02T15:30:00', responseTime: '2025-09-02T15:30:00' },
      { id: 'LED2', deviceId: 'LED2', recordId: 2, deviceName: 'Đèn 2', action: 'ON', status: 'ON', onTime: '2025-09-02T15:30:00', responseTime: '2025-09-02T15:30:00' },
      { id: 'LED3', deviceId: 'LED3', recordId: 3, deviceName: 'Đèn 3', action: 'ON', status: 'ON', onTime: '2025-09-02T15:30:00', responseTime: '2025-09-02T15:30:00' },
      { id: 'LED4', deviceId: 'LED4', recordId: 4, deviceName: 'Đèn 4', action: 'ON', status: 'ON', onTime: '2025-09-02T15:30:00', responseTime: '2025-09-02T15:30:00' },
      { id: 'LED1', deviceId: 'LED1', recordId: 5, deviceName: 'Đèn 1', action: 'OFF', status: 'OFF', onTime: '2025-09-02T14:20:00', responseTime: '2025-09-02T14:20:00' },
      { id: 'LED2', deviceId: 'LED2', recordId: 6, deviceName: 'Đèn 2', action: 'OFF', status: 'OFF', onTime: '2025-09-02T14:20:00', responseTime: '2025-09-02T14:20:00' },
      { id: 'LED3', deviceId: 'LED3', recordId: 7, deviceName: 'Đèn 3', action: 'OFF', status: 'OFF', onTime: '2025-09-02T14:20:00', responseTime: '2025-09-02T14:20:00' },
      { id: 'LED4', deviceId: 'LED4', recordId: 8, deviceName: 'Đèn 4', action: 'OFF', status: 'OFF', onTime: '2025-09-02T14:20:00', responseTime: '2025-09-02T14:20:00' }
    ];
  };

  const [actionHistory, setActionHistory] = useState(generateInitialActions());

  // Danh sách thông báo
  const [notifications, setNotifications] = useState([
    { id: 1, title: 'Cảnh báo nhiệt độ', message: 'Nhiệt độ phòng tăng lên 31.5°C', time: '5 phút trước', read: false },
    { id: 2, title: 'Thiết bị sẵn sàng', message: 'ESP32 Node 1 đã kết nối MQTT', time: '20 phút trước', read: false },
    { id: 3, title: 'Cập nhật hệ thống', message: 'Đồng bộ dữ liệu cảm biến thành công', time: '1 giờ trước', read: true }
  ]);

  // Chế độ mô phỏng dữ liệu thời gian thực (Tắt hoàn toàn để dùng dữ liệu cảm biến thật)
  const [isSimulating, setIsSimulating] = useState(false);

  // Theo dõi trạng thái đang xử lý của từng thiết bị khi bật/tắt
  const [loadingDevices, setLoadingDevices] = useState({});

  // 1. Tải dữ liệu ban đầu từ Backend REST API & Lắng nghe Realtime Socket
  useEffect(() => {
    let isMounted = true;

    // Lấy dữ liệu thiết bị từ Backend
    apiGetDevices().then(devs => {
      if (isMounted && devs && devs.length > 0) {
        setDevices(devs);
      }
    });

    // Lấy thống kê
    apiGetStats().then(s => {
      if (isMounted && s) {
        setStats(s);
      }
    });

    // Lấy chuỗi biểu đồ cảm biến thực tế
    apiGetChartData().then(cData => {
      if (isMounted && cData) {
        setChartHistory(cData);
      }
    });

    // Lấy hồ sơ người dùng
    apiGetUserProfile().then(profile => {
      if (isMounted && profile) {
        setCurrentUser(profile);
      }
    });

    // Lấy dữ liệu cảm biến mới nhất
    apiGetSensorsData({ pageSize: 150 }).then(res => {
      if (isMounted && res && res.data && res.data.length > 0) {
        setSensorData(res.data);
      }
    });

    // Lấy lịch sử thao tác mới nhất
    apiGetActionHistory({ pageSize: 50 }).then(res => {
      if (isMounted && res && res.data && res.data.length > 0) {
        setActionHistory(res.data);
      }
    });

    // Lắng nghe sự kiện Realtime qua Socket.io
    const socket = getSocket();

    const handleDeviceLoading = (data) => {
      setLoadingDevices(prev => ({ ...prev, [data.deviceId]: true }));
      setDevices(prev => prev.map(dev =>
        dev.id === data.deviceId ? { ...dev, status: 'LOADING' } : dev
      ));
    };

    const handleDeviceUpdated = (data) => {
      if (data.device) {
        setDevices(prev => prev.map(dev =>
          dev.id === data.device.id ? { ...dev, ...data.device } : dev
        ));
        setLoadingDevices(prev => {
          const next = { ...prev };
          delete next[data.device.id];
          return next;
        });
      }
      if (data.actionRecord) {
        const incoming = {
          ...data.actionRecord,
          id: data.actionRecord.deviceId || FIXED_DEVICE_IDS[data.actionRecord.deviceName] || data.actionRecord.id,
          deviceId: data.actionRecord.deviceId || FIXED_DEVICE_IDS[data.actionRecord.deviceName] || data.actionRecord.id,
          recordId: data.actionRecord.recordId || data.actionRecord.id
        };
        setActionHistory(prev => {
          const exists = prev.some(a => (a.recordId && a.recordId === incoming.recordId) || (a.onTime && a.onTime === incoming.onTime && a.deviceName === incoming.deviceName));
          if (exists) {
            return prev.map(a => ((a.recordId && a.recordId === incoming.recordId) || (a.onTime && a.onTime === incoming.onTime && a.deviceName === incoming.deviceName)) ? { ...a, ...incoming } : a);
          } else {
            return [incoming, ...prev];
          }
        });
      }
    };

    // Nhận bản ghi cảm biến mới từ phần cứng thật
    const handleNewSensorRecord = (record) => {
      if (!record) return;
      const normalizedValue = record.type === 'LIGHT' && record.value > 800
        ? Math.round(((4095 - record.value) / 4095) * 800)
        : record.value;
      const cleanRecord = {
        ...record,
        id: record.sensorId || FIXED_SENSOR_IDS[record.type?.toUpperCase()] || record.id,
        sensorId: record.sensorId || FIXED_SENSOR_IDS[record.type?.toUpperCase()] || record.id,
        recordId: record.recordId || Date.now(),
        value: normalizedValue
      };

      setSensorData(prev => [cleanRecord, ...prev]);

      // Cập nhật chuỗi biểu đồ thời gian thực (giữ nguyên chuỗi timestamp đầy đủ)
      setChartHistory(prev => {
        const item = { value: cleanRecord.value, time: cleanRecord.time };

        if (cleanRecord.type === 'TEMPERATURE') {
          return { ...prev, temps: [...(prev.temps || []).slice(-11), item] };
        } else if (cleanRecord.type === 'HUMIDITY') {
          return { ...prev, hums: [...(prev.hums || []).slice(-11), item] };
        } else if (cleanRecord.type === 'LIGHT') {
          return { ...prev, lights: [...(prev.lights || []).slice(-11), item] };
        } else if (cleanRecord.type === 'DUST') {
          return { ...prev, dusts: [...(prev.dusts || []).slice(-11), item] };
        }
        return prev;
      });
    };

    // Cập nhật metric cảm biến
    const handleSensorMetric = (data) => {
      const val = data.type === 'LIGHT' && data.value > 800
        ? Math.round(((4095 - data.value) / 4095) * 800)
        : data.value;
      setStats(prev => ({
        ...prev,
        avgTemp: data.type === 'TEMPERATURE' ? Math.round(data.value * 10) / 10 : prev.avgTemp,
        avgHumidity: data.type === 'HUMIDITY' ? Math.round(data.value) : prev.avgHumidity,
        avgLight: data.type === 'LIGHT' ? Math.round(val) : prev.avgLight,
        avgDust: data.type === 'DUST' ? Math.round(data.value * 10) / 10 : prev.avgDust
      }));
    };

    // Cập nhật số liệu thống kê tổng thể
    const handleStatsUpdate = (newStats) => {
      setStats(prev => ({ ...prev, ...newStats }));
    };

    socket.on('device_loading', handleDeviceLoading);
    socket.on('device_updated', handleDeviceUpdated);
    socket.on('new_sensor_record', handleNewSensorRecord);
    socket.on('sensor_metric', handleSensorMetric);
    socket.on('stats_update', handleStatsUpdate);

    return () => {
      isMounted = false;
      socket.off('device_loading', handleDeviceLoading);
      socket.off('device_updated', handleDeviceUpdated);
      socket.off('new_sensor_record', handleNewSensorRecord);
      socket.off('sensor_metric', handleSensorMetric);
      socket.off('stats_update', handleStatsUpdate);
    };
  }, []);

  // Bật/tắt thiết bị với hiệu ứng vòng xoay đang tải + gọi Backend API
  const toggleDevice = (deviceId) => {
    // Ngăn nhấn liên tục khi thiết bị đang trong quá trình xử lý
    if (loadingDevices[deviceId]) return;

    const targetDev = devices.find(dev => dev.id === deviceId);
    if (!targetDev) return;

    const nextState = !targetDev.state;
    const actionStr = nextState ? 'ON' : 'OFF';
    const nowFormatted = formatDateTime(new Date());

    // Đánh dấu thiết bị đang tải
    setLoadingDevices(prev => ({ ...prev, [deviceId]: true }));

    // Cập nhật trạng thái tức thời sang 'LOADING' trên giao diện
    setDevices(prev => prev.map(dev =>
      dev.id === deviceId
        ? { ...dev, state: nextState, status: 'LOADING' }
        : dev
    ));

    // Ghi lại thao tác vào lịch sử cục bộ
    let newActionRecordId;
    const fixedDevId = FIXED_DEVICE_IDS[targetDev.name] || (targetDev.id === 1 ? 'LED1' : (targetDev.id === 2 ? 'LED2' : (targetDev.id === 3 ? 'LED3' : (targetDev.id === 4 ? 'LED4' : `LED${targetDev.id}`))));
    setActionHistory(prevActions => {
      const maxRecordId = prevActions.reduce((max, a) => {
        const idVal = a.recordId || a.id;
        return (typeof idVal === 'number' && idVal < 1000000 ? Math.max(max, idVal) : max);
      }, 0);
      newActionRecordId = maxRecordId + 1;

      const newAction = {
        id: fixedDevId, // ID CỐ ĐỊNH CỦA THIẾT BỊ
        deviceId: fixedDevId, // ID CỐ ĐỊNH CỦA THIẾT BỊ
        recordId: newActionRecordId, // ID bản ghi duy nhất
        deviceName: targetDev.name,
        action: actionStr,
        status: 'LOADING',
        onTime: nowFormatted,
        responseTime: 'Đang xử lý...'
      };

      return [newAction, ...prevActions];
    });

    // Gọi Backend API gửi lệnh MQTT
    apiToggleDevice(deviceId, actionStr).catch(err => {
      console.warn('[Toggle Device] Lỗi API:', err);
    });

    // Phản hồi giao diện sau 750ms nếu socket chưa trả về
    setTimeout(() => {
      const confirmedTime = formatDateTime(new Date());

      setDevices(prev => prev.map(dev =>
        dev.id === deviceId && dev.status === 'LOADING'
          ? { ...dev, status: actionStr, lastSeen: confirmedTime }
          : dev
      ));

      setActionHistory(prevActions => prevActions.map(item =>
        (item.recordId === newActionRecordId || (item.deviceId === fixedDevId && item.status === 'LOADING'))
          ? { ...item, status: actionStr, responseTime: confirmedTime }
          : item
      ));

      setLoadingDevices(prev => {
        const next = { ...prev };
        delete next[deviceId];
        return next;
      });
    }, 750);
  };

  // Cập nhật thông tin cá nhân
  const updateProfile = (updatedData) => {
    setCurrentUser(prev => ({ ...prev, ...updatedData }));
    apiUpdateUserProfile(updatedData).catch(err => {
      console.warn('[Profile] Lỗi lưu API:', err);
    });
  };

  // Xử lý đăng nhập / đăng xuất giữ tương thích
  const login = () => setIsLoggedIn(true);
  const logout = () => setIsLoggedIn(false);

  return (
    <AppContext.Provider value={{
      isLoggedIn,
      login,
      logout,
      currentUser,
      updateProfile,
      activeTab,
      setActiveTab,
      stats,
      chartHistory,
      devices,
      toggleDevice,
      loadingDevices,
      sensorData,
      setSensorData,
      actionHistory,
      notifications,
      setNotifications,
      isSimulating,
      setIsSimulating
    }}>
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => useContext(AppContext);
