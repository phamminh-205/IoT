import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  Cpu,
  Thermometer,
  Droplet,
  Zap,
  Wind,
  Lightbulb,
  Waves,
  AirVent,
  Loader2
} from 'lucide-react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import AllDevicesModal from '../components/AllDevicesModal';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

export default function DashboardPage() {
  const { stats, devices, toggleDevice, loadingDevices, chartHistory } = useApp();
  const [timeFilter, setTimeFilter] = useState('today');
  const [showAllDevices, setShowAllDevices] = useState(false);

  // Bật/tắt hiển thị các đường trên biểu đồ
  const [visibleLines, setVisibleLines] = useState({
    temp: true,
    humidity: true,
    light: true
  });

  const toggleLine = (key) => {
    setVisibleLines(prev => ({ ...prev, [key]: !prev[key] }));
  };

  // Thiết bị điều khiển nhanh hiển thị ở Dashboard (4 Đèn LED: Đèn 1 - Đèn 4)
  const quickDevices = devices.slice(0, 4);

  // Nhãn thời gian & giá trị đo thực tế khớp với thống kê:
  const getChartDataByFilter = () => {
    if (timeFilter === '7days') {
      return {
        labels: ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'],
        temp: [27.5, 28.1, 28.6, 29.2, 28.8, 28.0, 28.4],
        humidity: [67, 65, 64, 62, 66, 68, 65],
        light: [310, 335, 320, 360, 315, 290, 325],
        dust: [34, 38, 41, 45, 39, 33, 36]
      };
    }
    if (timeFilter === '30days') {
      return {
        labels: ['Tuần 1', 'Tuần 2', 'Tuần 3', 'Tuần 4'],
        temp: [28.2, 28.9, 28.4, 28.6],
        humidity: [66, 63, 65, 65],
        light: [305, 345, 315, 320],
        dust: [35, 37, 40, 36]
      };
    }
    // Mặc định: 'today' (6 mốc thời gian chuẩn đồng bộ tuyệt đối HH:mm:ss)
    return {
      labels: ['00:00:00', '04:00:00', '08:00:00', '12:00:00', '16:00:00', '20:00:00'],
      temp: [26.2, 25.6, 28.4, 31.5, 29.8, 27.4],
      humidity: [74, 76, 66, 56, 63, 68],
      light: [50, 40, 420, 640, 320, 110],
      dust: [28, 32, 42, 48, 38, 34]
    };
  };

  // Hàm định dạng nhãn thời gian trục hoành cho biểu đồ thời gian thực (chuẩn hóa tuyệt đối HH:mm:ss)
  const formatTimeLabel = (rawTime) => {
    if (!rawTime) return '';
    const str = String(rawTime).trim();

    // Tách phần giờ từ chuỗi ISO (2026-11-26T05:00:15) hoặc chuỗi ngày giờ (2026-11-26 05:00:15)
    let timePart = str;
    if (str.includes('T')) {
      timePart = str.split('T')[1];
    } else if (str.includes(' ')) {
      timePart = str.split(' ')[1];
    }
    // Cắt bỏ phần timezone nếu có (ví dụ +07:00 hoặc Z)
    timePart = timePart.split('+')[0].replace('Z', '').trim();

    // 1. Nếu đã có dạng HH:mm:ss hoặc H:mm:ss hoặc H:m:s
    const matchHms = timePart.match(/^(\d{1,2}):(\d{1,2}):(\d{1,2})$/);
    if (matchHms) {
      return `${matchHms[1].padStart(2, '0')}:${matchHms[2].padStart(2, '0')}:${matchHms[3].padStart(2, '0')}`;
    }

    // 2. Nếu là dạng HH:mm hoặc H:mm -> bổ sung :00 thành HH:mm:00
    const matchHm = timePart.match(/^(\d{1,2}):(\d{1,2})$/);
    if (matchHm) {
      return `${matchHm[1].padStart(2, '0')}:${matchHm[2].padStart(2, '0')}:00`;
    }

    // 3. Nếu là đối tượng Date hoặc timestamp số
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      const ss = String(d.getSeconds()).padStart(2, '0');
      return `${hh}:${mm}:${ss}`;
    }

    return str;
  };

  // Đồng bộ trục thời gian chung và dữ liệu cho cả 2 biểu đồ khi xem 'today' / Realtime
  const synchronizedTimeline = React.useMemo(() => {
    // Nếu người dùng chọn lọc theo 7 ngày hoặc 30 ngày -> hiển thị mốc ngày/tuần
    if (timeFilter === '7days' || timeFilter === '30days') {
      const fallback = getChartDataByFilter();
      return {
        labels: fallback.labels,
        temp: fallback.temp,
        humidity: fallback.humidity,
        light: fallback.light,
        dust: fallback.dust
      };
    }

    // Mặc định 'today' (Thời gian thực / Hôm nay)
    const dustItems = chartHistory?.dusts || [];
    const tempItems = chartHistory?.temps || [];
    const humItems = chartHistory?.hums || [];
    const lightItems = chartHistory?.lights || [];

    // Chọn chuỗi làm mốc thời gian chuẩn (ưu tiên chuỗi có dữ liệu mới nhất/dài nhất)
    const sourceItems = dustItems.length >= tempItems.length ? dustItems : tempItems;

    if (sourceItems.length > 0) {
      // Nhãn thời gian chuẩn hóa 100% về định dạng HH:mm:ss
      const labels = sourceItems.map((item, idx) => {
        const timeStr = formatTimeLabel(item.time);
        return timeStr || `T-${sourceItems.length - idx}`;
      });

      const count = labels.length;

      const getValues = (items, fallbackVal) => {
        if (items && items.length > 0) {
          const vals = items.map(i => i.value);
          if (vals.length === count) return vals;
          if (vals.length > count) return vals.slice(-count);
          const padCount = count - vals.length;
          const padArr = Array(padCount).fill(vals[0] ?? fallbackVal);
          return [...padArr, ...vals];
        }
        return Array(count).fill(fallbackVal);
      };

      const temp = getValues(tempItems, stats.avgTemp || 28.5);
      const humidity = getValues(humItems, stats.avgHumidity || 65);
      const light = getValues(lightItems, stats.avgLight || 320);
      const dust = getValues(dustItems, stats.avgDust || 34.5);

      return { labels, temp, humidity, light, dust };
    }

    // Fallback mặc định
    const fallback = getChartDataByFilter();
    return {
      labels: fallback.labels,
      temp: fallback.temp,
      humidity: fallback.humidity,
      light: fallback.light,
      dust: fallback.dust
    };
  }, [chartHistory, timeFilter, stats]);

  const chartData = {
    labels: synchronizedTimeline.labels,
    datasets: [
      visibleLines.temp && {
        label: 'Nhiệt độ (°C)',
        data: synchronizedTimeline.temp,
        borderColor: '#2563EB',
        backgroundColor: 'rgba(37, 99, 235, 0.08)',
        borderWidth: 2.5,
        fill: true,
        tension: 0.38,
        pointBackgroundColor: '#2563EB',
        pointBorderColor: '#FFFFFF',
        pointBorderWidth: 2,
        pointRadius: 4.5,
        pointHoverRadius: 7,
        yAxisID: 'y', // Trục bên trái (°C)
      },
      visibleLines.humidity && {
        label: 'Độ ẩm (%)',
        data: synchronizedTimeline.humidity,
        borderColor: '#10B981',
        backgroundColor: 'rgba(16, 185, 129, 0.06)',
        borderWidth: 2.5,
        fill: true,
        tension: 0.38,
        pointBackgroundColor: '#10B981',
        pointBorderColor: '#FFFFFF',
        pointBorderWidth: 2,
        pointRadius: 4.5,
        pointHoverRadius: 7,
        yAxisID: 'y', // Trục bên trái (%)
      },
      visibleLines.light && {
        label: 'Ánh sáng (LUX)',
        data: synchronizedTimeline.light,
        borderColor: '#EF4444',
        backgroundColor: 'rgba(239, 68, 68, 0.05)',
        borderWidth: 2.5,
        fill: false,
        tension: 0.38,
        pointBackgroundColor: '#EF4444',
        pointBorderColor: '#FFFFFF',
        pointBorderWidth: 2,
        pointRadius: 4.5,
        pointHoverRadius: 7,
        yAxisID: 'y_lux', // Trục bên phải (LUX)
      }
    ].filter(Boolean)
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      mode: 'index',
      intersect: false,
    },
    plugins: {
      legend: {
        display: false // Dùng chú thích tương tác tùy chỉnh theo thiết kế
      },
      tooltip: {
        backgroundColor: '#0F172A',
        titleFont: { family: 'Inter', size: 12.5, weight: 'bold' },
        bodyFont: { family: 'Inter', size: 12 },
        padding: 12,
        cornerRadius: 8,
        displayColors: true,
        callbacks: {
          title: function (context) {
            return `Thời gian: ${context[0]?.label || ''}`;
          },
          label: function (context) {
            const label = context.dataset.label || '';
            const val = context.parsed.y;
            if (label.includes('Nhiệt độ')) return ` ${label}: ${val} °C`;
            if (label.includes('Độ ẩm')) return ` ${label}: ${val} %`;
            if (label.includes('Ánh sáng')) return ` ${label}: ${val} LUX`;
            return ` ${label}: ${val}`;
          }
        }
      }
    },
    scales: {
      x: {
        grid: {
          display: false
        },
        ticks: {
          color: '#94A3B8',
          font: { family: 'Inter', size: 11 },
          maxRotation: 0,
          autoSkip: true,
          maxTicksLimit: 7
        }
      },
      // Trục bên trái: dành cho Nhiệt độ (°C) & Độ ẩm (%)
      y: {
        type: 'linear',
        display: true,
        position: 'left',
        min: 0,
        max: 100,
        title: {
          display: true,
          text: 'Nhiệt độ (°C) & Độ ẩm (%)',
          color: '#64748B',
          font: { family: 'Inter', size: 11, weight: '500' }
        },
        ticks: {
          stepSize: 20,
          color: '#94A3B8',
          font: { family: 'Inter', size: 11 }
        },
        grid: {
          color: '#F1F5F9',
          borderDash: [4, 4]
        }
      },
      // Trục bên phải: dành cho Ánh sáng (LUX)
      y_lux: {
        type: 'linear',
        display: true,
        position: 'right',
        min: 0,
        max: 800,
        title: {
          display: true,
          text: 'Ánh sáng (LUX)',
          color: '#EF4444',
          font: { family: 'Inter', size: 11, weight: '500' }
        },
        ticks: {
          stepSize: 200,
          color: '#EF4444',
          font: { family: 'Inter', size: 11 }
        },
        grid: {
          drawOnChartArea: false // Không vẽ lưới đè lên trục Y chính
        }
      }
    }
  };

  // Cấu hình biểu đồ riêng cho cảm biến fake độ bụi PM2.5 (DUST01 - Đồng bộ chung trục thời gian HH:mm:ss với Biểu đồ Môi trường)
  const dustChartData = {
    labels: synchronizedTimeline.labels,
    datasets: [
      {
        label: 'Độ bụi (µg/m³)',
        data: synchronizedTimeline.dust,
        borderColor: '#8B5CF6',
        backgroundColor: 'rgba(139, 92, 246, 0.12)',
        borderWidth: 2.5,
        fill: true,
        tension: 0.38,
        pointBackgroundColor: '#8B5CF6',
        pointBorderColor: '#FFFFFF',
        pointBorderWidth: 2,
        pointRadius: 4.5,
        pointHoverRadius: 7,
      }
    ]
  };

  const dustChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      mode: 'index',
      intersect: false,
    },
    plugins: {
      legend: {
        display: false
      },
      tooltip: {
        backgroundColor: '#0F172A',
        titleFont: { family: 'Inter', size: 12.5, weight: 'bold' },
        bodyFont: { family: 'Inter', size: 12 },
        padding: 12,
        cornerRadius: 8,
        displayColors: true,
        callbacks: {
          title: function (context) {
            return `Thời gian: ${context[0]?.label || ''}`;
          },
          label: function (context) {
            const val = context.parsed.y;
            return ` Độ bụi: ${val} µg/m³`;
          }
        }
      }
    },
    scales: {
      x: {
        grid: {
          display: false
        },
        ticks: {
          color: '#94A3B8',
          font: { family: 'Inter', size: 11 },
          maxRotation: 0,
          autoSkip: true,
          maxTicksLimit: 7
        }
      },
      y: {
        type: 'linear',
        display: true,
        position: 'left',
        min: 0,
        max: 100,
        title: {
          display: true,
          text: 'Độ bụi (µg/m³)',
          color: '#8B5CF6',
          font: { family: 'Inter', size: 11, weight: '500' }
        },
        ticks: {
          stepSize: 20,
          color: '#8B5CF6',
          font: { family: 'Inter', size: 11 }
        },
        grid: {
          color: '#F1F5F9',
          borderDash: [4, 4]
        }
      }
    }
  };

  const getDeviceIcon = (dev) => {
    const color = dev.state ? '#2563EB' : '#94A3B8';
    const size = 20;
    if (dev.name.includes('Quạt') || dev.type === 'fan') return <Wind size={size} color={color} />;
    if (dev.name.includes('Đèn') || dev.type === 'light') return <Lightbulb size={size} color={color} />;
    if (dev.name.includes('Bơm') || dev.type === 'pump') return <Waves size={size} color={color} />;
    if (dev.type === 'ac') return <AirVent size={size} color={color} />;
    return <Cpu size={size} color={color} />;
  };

  const getDeviceIconBoxClass = (dev) => {
    const base = 'device-icon-box';
    if (!dev.state) return `${base} device-icon-off`;
    if (dev.name.includes('Quạt') || dev.type === 'fan') return `${base} device-icon-fan`;
    if (dev.name.includes('Đèn') || dev.type === 'light') return `${base} device-icon-light`;
    if (dev.name.includes('Bơm') || dev.type === 'pump') return `${base} device-icon-pump`;
    if (dev.type === 'ac') return `${base} device-icon-fan`;
    return `${base} device-icon-fan`;
  };

  return (
    <div className="page-body">
      {/* 5 Thẻ thống kê tổng quan (bao gồm cảm biến fake độ bụi DUST01) */}
      <section className="stat-cards-grid" aria-label="Thống kê tổng quan">
        {/* Thẻ 1: Thiết bị */}
        <div className="stat-card" id="stat-card-devices">
          <div className="stat-info">
            <span className="stat-title">Thiết bị</span>
            <span className="stat-value">{stats.totalDevices}</span>
            <span className="stat-subtitle">Tổng số thiết bị</span>
          </div>
          <div className="stat-icon-wrapper icon-chip">
            <Cpu size={22} strokeWidth={2} />
          </div>
        </div>

        {/* Thẻ 2: Nhiệt độ */}
        <div className="stat-card" id="stat-card-temp">
          <div className="stat-info">
            <span className="stat-title">Nhiệt độ TB</span>
            <span className="stat-value">{stats.avgTemp} °C</span>
            <span className="stat-subtitle">Nhiệt độ trung bình</span>
          </div>
          <div className="stat-icon-wrapper icon-temp">
            <Thermometer size={22} strokeWidth={2} />
          </div>
        </div>

        {/* Thẻ 3: Độ ẩm */}
        <div className="stat-card" id="stat-card-humidity">
          <div className="stat-info">
            <span className="stat-title">Độ ẩm TB</span>
            <span className="stat-value">{stats.avgHumidity}%</span>
            <span className="stat-subtitle">Độ ẩm trung bình</span>
          </div>
          <div className="stat-icon-wrapper icon-humidity">
            <Droplet size={22} strokeWidth={2} />
          </div>
        </div>

        {/* Thẻ 4: Ánh sáng */}
        <div className="stat-card" id="stat-card-light">
          <div className="stat-info">
            <span className="stat-title">Ánh sáng TB</span>
            <span className="stat-value">{stats.avgLight} LUX</span>
            <span className="stat-subtitle">Ánh sáng trung bình</span>
          </div>
          <div className="stat-icon-wrapper icon-light">
            <Zap size={22} strokeWidth={2} />
          </div>
        </div>

        {/* Thẻ 5: Độ bụi PM2.5 (Cảm biến fake DUST01) */}
        <div className="stat-card" id="stat-card-dust">
          <div className="stat-info">
            <span className="stat-title">Độ bụi TB</span>
            <span className="stat-value">{stats.avgDust ?? 35} µg/m³</span>
            <span className="stat-subtitle">PM2.5 (DUST01 - Fake)</span>
          </div>
          <div className="stat-icon-wrapper icon-dust">
            <Wind size={22} strokeWidth={2} />
          </div>
        </div>
      </section>

      {/* Hàng 2: Biểu đồ cảm biến (Môi trường & Độ bụi PM2.5) */}
      <section className="charts-split-grid" aria-label="Biểu đồ cảm biến">
        {/* Biểu đồ 1: Vi khí hậu (Nhiệt độ, Độ ẩm, Ánh sáng) */}
        <div className="card-box" id="sensor-chart-card">
          <div className="chart-card-header">
            <h2 className="chart-card-title">Biểu đồ Môi trường</h2>
            <select
              className="chart-time-badge"
              value={timeFilter}
              onChange={(e) => setTimeFilter(e.target.value)}
              aria-label="Chọn khoảng thời gian"
            >
              <option value="today">Hôm nay</option>
              <option value="7days">7 ngày qua</option>
              <option value="30days">30 ngày qua</option>
            </select>
          </div>

          {/* Chú thích tương tác tùy chỉnh với nút bật/tắt */}
          <div className="chart-legend-custom">
            <button
              type="button"
              className="legend-item"
              onClick={() => toggleLine('temp')}
              style={{ cursor: 'pointer', opacity: visibleLines.temp ? 1 : 0.4 }}
              title="Nhấn để ẩn/hiện Nhiệt độ"
            >
              <span className="legend-box legend-blue"></span>
              <span style={{ fontWeight: visibleLines.temp ? 600 : 400 }}>Nhiệt độ (°C)</span>
            </button>

            <button
              type="button"
              className="legend-item"
              onClick={() => toggleLine('humidity')}
              style={{ cursor: 'pointer', opacity: visibleLines.humidity ? 1 : 0.4 }}
              title="Nhấn để ẩn/hiện Độ ẩm"
            >
              <span className="legend-box legend-green"></span>
              <span style={{ fontWeight: visibleLines.humidity ? 600 : 400 }}>Độ ẩm (%)</span>
            </button>

            <button
              type="button"
              className="legend-item"
              onClick={() => toggleLine('light')}
              style={{ cursor: 'pointer', opacity: visibleLines.light ? 1 : 0.4 }}
              title="Nhấn để ẩn/hiện Ánh sáng"
            >
              <span className="legend-box legend-red"></span>
              <span style={{ fontWeight: visibleLines.light ? 600 : 400 }}>Ánh sáng (LUX)</span>
            </button>
          </div>

          <div style={{ height: '320px', width: '100%', position: 'relative' }}>
            <Line data={chartData} options={chartOptions} />
          </div>
        </div>

        {/* Biểu đồ 2: Cảm biến độ bụi PM2.5 (Cảm biến fake DUST01) */}
        <div className="card-box" id="dust-chart-card">
          <div className="chart-card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h2 className="chart-card-title">Biểu đồ Độ bụi (PM2.5)</h2>
              <span className="badge-dust-live">DUST01</span>
            </div>
            <span className="chart-time-badge" style={{ color: '#8B5CF6', fontWeight: 600 }}>Thời gian thực</span>
          </div>

          <div className="chart-legend-custom">
            <div className="legend-item">
              <span className="legend-box legend-purple"></span>
              <span style={{ fontWeight: 600, color: '#8B5CF6' }}>Bụi mịn (µg/m³) - Cảm biến fake GP2Y10</span>
            </div>
          </div>

          <div style={{ height: '320px', width: '100%', position: 'relative' }}>
            <Line data={dustChartData} options={dustChartOptions} />
          </div>
        </div>
      </section>

      {/* Hàng 3: Ô Thiết bị hoạt động chuyển xuống hàng dưới đồ thị gồm 4 box LED */}
      <section className="devices-section" aria-label="Thiết bị hoạt động">
        <div className="devices-section-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <h2 className="section-title">Thiết bị hoạt động</h2>
            <span className="badge-device-count">4 Đèn LED</span>
          </div>
          <button
            id="btn-view-all-devices"
            className="btn-view-all-link"
            onClick={() => setShowAllDevices(true)}
          >
            Xem tất cả thiết bị →
          </button>
        </div>

        <div className="devices-four-grid">
          {quickDevices.map((dev) => {
            const isLoading = !!(loadingDevices && loadingDevices[dev.id]);
            const ledCode = dev.code || `LED${dev.id}`;
            const pinMap = { 1: 'GPIO 21 (D21)', 2: 'GPIO 19 (D19)', 3: 'GPIO 18 (D18)', 4: 'GPIO 23 (D23)' };
            const pinText = pinMap[dev.id] || '';

            return (
              <div
                key={dev.id}
                className={`device-led-box ${isLoading ? 'device-item-loading' : ''} ${dev.state ? 'is-active' : 'is-inactive'}`}
                id={`device-box-${dev.id}`}
              >
                <div className="device-led-box-top">
                  <div
                    className={`${getDeviceIconBoxClass(dev)} ${isLoading ? 'is-loading' : ''}`}
                    style={{
                      position: 'relative',
                      transition: 'background 0.35s, box-shadow 0.35s, opacity 0.35s',
                      opacity: dev.state ? 1 : 0.45,
                      filter: dev.state ? 'none' : 'grayscale(0.65)',
                      boxShadow: dev.state
                        ? '0 0 12px 3px rgba(245,158,11,0.35)'
                        : 'none',
                    }}
                  >
                    <Lightbulb size={22} color={dev.state ? '#F59E0B' : '#94A3B8'} />
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {isLoading && (
                      <Loader2
                        size={17}
                        className="spin-animation"
                        color="#2563EB"
                        title="Đang gửi lệnh đến thiết bị..."
                      />
                    )}
                    <label
                      className={`switch-control ${isLoading ? 'is-loading' : ''}`}
                      id={`switch-label-${dev.id}`}
                      style={{ cursor: isLoading ? 'wait' : 'pointer' }}
                    >
                      <input
                        type="checkbox"
                        id={`toggle-device-${dev.id}`}
                        checked={dev.state}
                        disabled={isLoading}
                        onChange={() => toggleDevice(dev.id)}
                      />
                      <span className="slider-round"></span>
                    </label>
                  </div>
                </div>

                <div className="device-led-box-middle">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span className="device-name-title">{dev.name}</span>
                    <span className="device-code-badge">{ledCode}</span>
                  </div>
                  {pinText && <span className="device-pin-desc">{pinText}</span>}
                </div>

                <div className="device-led-box-bottom">
                  {isLoading ? (
                    <span className="status-loading-text">
                      <Loader2 size={12} className="spin-animation" />
                      <span>{dev.state ? 'Đang bật...' : 'Đang tắt...'}</span>
                    </span>
                  ) : (
                    <span className={`status-indicator-text ${dev.state ? 'is-on' : 'is-off'}`}>
                      {dev.state ? '● Đang bật' : '○ Đang tắt'}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Modal xem tất cả thiết bị */}
      {showAllDevices && (
        <AllDevicesModal onClose={() => setShowAllDevices(false)} />
      )}
    </div>
  );
}
