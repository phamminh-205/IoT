import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { Search, Calendar } from 'lucide-react';
import Pagination from '../components/Pagination';

// Hàm kiểm tra ngày giờ linh hoạt (hỗ trợ YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, HH:mm, ...)
const matchesDateTime = (targetStr, query) => {
  if (!query || !query.trim()) return true;
  if (!targetStr) return false;
  const q = query.trim().toLowerCase();
  const target = targetStr.toLowerCase();

  // 1. So khớp chuỗi trực tiếp (ví dụ: 2025-09-02, 15:30, 2025, ...)
  if (target.includes(q)) return true;

  // 2. Định dạng DD/MM/YYYY hoặc DD-MM-YYYY (ví dụ: 02/09/2025) → chuyển sang YYYY-MM-DD
  const ddmmyyyy = q.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (ddmmyyyy) {
    const [_, d, m, y] = ddmmyyyy;
    const iso = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    if (target.includes(iso)) return true;
  }

  // 3. Định dạng DD/MM hoặc DD-MM (ví dụ: 02/09) → chuyển sang -MM-DD
  const ddmm = q.match(/^(\d{1,2})[\/\-](\d{1,2})$/);
  if (ddmm) {
    const [_, d, m] = ddmm;
    const isoMonthDay = `-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    if (target.includes(isoMonthDay)) return true;
  }

  return false;
};

// Các loại cảm biến được nhận biết (suffix ở cuối tên)
const KNOWN_TYPES = ['DHT11', 'LDR', 'GP2Y10'];

// Tách suffix loại khỏi tên hiển thị
const stripSuffix = (name) => {
  if (!name) return name || '';
  for (const type of KNOWN_TYPES) {
    const regex = new RegExp(`\\s+${type}$`, 'i');
    if (regex.test(name.trim())) {
      return name.trim().replace(regex, '').trim();
    }
  }
  return name.trim();
};

// Ánh xạ loại cảm biến logic → phần cứng thực tế
const TYPE_TO_HARDWARE = {
  TEMPERATURE: 'DHT11',
  HUMIDITY: 'DHT11',
  LIGHT: 'LDR',
  DUST: 'GP2Y10',
};

// Cấu hình ID cố định cho từng loại cảm biến (cố định theo yêu cầu)
const SENSOR_FIXED_IDS = {
  TEMPERATURE: 'TEM01', // Cảm biến nhiệt độ
  HUMIDITY: 'MOIS01',   // Cảm biến độ ẩm
  LIGHT: 'LIGHT01',     // Cảm biến ánh sáng
  DUST: 'DUST01',       // Cảm biến độ bụi
};

// Danh sách tên cảm biến tiêu chuẩn cố định của hệ thống
const DEFAULT_SENSOR_NAMES = [
  'Cảm biến nhiệt độ',
  'Cảm biến độ ẩm',
  'Cảm biến ánh sáng',
  'Cảm biến độ bụi'
];

export default function DataSensorsPage() {
  const { sensorData } = useApp();
  const [nameSearch, setNameSearch] = useState('');
  const [valueSearch, setValueSearch] = useState('');
  const [timeSearch, setTimeSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10); // Default page size: 10

  // Danh sách tên cảm biến cơ bản hiển thị trong dropdown (luôn giữ đủ 4 cảm biến chuẩn)
  const sensorNames = useMemo(() => {
    const names = new Set(DEFAULT_SENSOR_NAMES);
    (sensorData || []).forEach(item => {
      const base = stripSuffix(item.name);
      if (base) names.add(base);
    });
    return Array.from(names);
  }, [sensorData]);

  // Filtered sensor records
  const filteredData = useMemo(() => {
    return (sensorData || []).filter(item => {
      const base = stripSuffix(item.name);

      // 1. Lọc theo tên cảm biến
      const matchName = !nameSearch || base === nameSearch;

      // 2. Tìm kiếm theo giá trị cảm biến
      const hasValueQuery = valueSearch.trim().length > 0;
      const matchValue = !hasValueQuery ||
        String(item.value).toLowerCase().includes(valueSearch.trim().toLowerCase());

      // 3. Tìm kiếm theo thời gian
      const matchTime = !timeSearch.trim() ||
        matchesDateTime(item.time, timeSearch);

      return matchName && matchValue && matchTime;
    });
  }, [sensorData, nameSearch, valueSearch, timeSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredData.length / pageSize));

  // Automatically reset to page 1 if current page exceeds total pages
  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(1);
    }
  }, [totalPages, currentPage]);

  const currentRecords = filteredData.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setCurrentPage(1);
  };

  const handlePageSizeChange = (newSize) => {
    setPageSize(newSize);
    setCurrentPage(1);
  };

  return (
    <div className="page-body">
      <div className="card-box" id="data-sensors-card" style={{ minHeight: '600px' }}>
        {/* Thanh bộ lọc */}
        <form onSubmit={handleSearchSubmit} className="table-filter-bar" style={{ alignItems: 'flex-end', gap: '14px' }}>
          {/* 1. Chọn tên cảm biến (dropdown) */}
          <div className="filter-label-group">
            <label className="filter-label-text" htmlFor="select-sensor-name">Tên cảm biến</label>
            <select
              id="select-sensor-name"
              className="filter-select"
              value={nameSearch}
              onChange={(e) => { setNameSearch(e.target.value); setCurrentPage(1); }}
              style={{ width: '180px' }}
            >
              <option value="">Tất cả</option>
              {sensorNames.map(name => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
          </div>

          {/* 2. Tìm theo giá trị cảm biến */}
          <div className="filter-label-group">
            <label className="filter-label-text" htmlFor="input-sensor-value-search" >Giá trị</label>
            <div className="filter-input-wrap">
              <Search size={16} className="filter-input-icon" />
              <input
                type="text"
                id="input-sensor-value-search"
                className="filter-input"
                placeholder="Tìm theo giá trị..."
                value={valueSearch}
                onChange={(e) => { setValueSearch(e.target.value); setCurrentPage(1); }}
                style={{ width: '180px', paddingLeft: '34px' }}
              />
            </div>
          </div>

          {/* 3. Tìm kiếm theo thời gian */}
          <div className="filter-label-group">
            <label className="filter-label-text" htmlFor="input-sensor-time-search">Thời gian</label>
            <div className="filter-input-wrap">
              <input
                type="text"
                id="input-sensor-time-search"
                className="filter-input"
                placeholder="YYYY-MM-DD / DD-MM..."
                value={timeSearch}
                onChange={(e) => { setTimeSearch(e.target.value); setCurrentPage(1); }}
                style={{ width: '180px', paddingLeft: '14px', paddingRight: '36px' }}
              />
              <Calendar size={16} color="#64748B" style={{ position: 'absolute', right: '12px', pointerEvents: 'none' }} />
            </div>
          </div>

          {/* 4. Nút Tìm kiếm */}
          <button
            type="submit"
            id="btn-sensor-search"
            className="btn-search-primary"
            style={{ height: '38px' }}
          >
            <Search size={16} />
            <span>Search</span>
          </button>
        </form>

        {/* Bảng dữ liệu cảm biến */}
        <div style={{ overflowX: 'auto', marginTop: '14px' }}>
          <table className="custom-table" id="sensor-data-table">
            <thead>
              <tr>
                <th style={{ width: '8%' }}>ID</th>
                <th style={{ width: '28%' }}>Tên cảm biến</th>
                <th style={{ width: '15%' }}>Loại</th>
                <th style={{ width: '22%' }}>Giá trị</th>
                <th style={{ width: '27%' }}>Thời gian</th>
              </tr>
            </thead>
            <tbody>
              {currentRecords.length > 0 ? (
                currentRecords.map((item, index) => {
                  const baseName = stripSuffix(item.name);
                  const hardware = TYPE_TO_HARDWARE[item.type?.toUpperCase()] || '';
                  const fixedSensorId = item.sensorId ?? SENSOR_FIXED_IDS[item.type?.toUpperCase()] ?? item.id;
                  const rowKey = item.recordId ? `sensor-rec-${item.recordId}` : `${item.time || ''}-${index}`;
                  return (
                    <tr key={rowKey} id={`sensor-row-${item.recordId || index}`}>
                      <td style={{ fontWeight: 600 }}>{fixedSensorId}</td>
                      <td style={{ fontWeight: 600, color: '#0F172A' }}>{baseName}</td>
                      <td>
                        {hardware ? (
                          <span style={{
                            display: 'inline-block',
                            padding: '2px 8px',
                            borderRadius: '999px',
                            fontSize: '11px',
                            fontWeight: 700,
                            letterSpacing: '0.5px',
                            background: '#EFF6FF',
                            color: '#3B82F6',
                            border: '1px solid #BFDBFE',
                          }}>{hardware}</span>
                        ) : (
                          <span style={{ color: '#CBD5E1', fontSize: '12px' }}>—</span>
                        )}
                      </td>
                      <td style={{ color: '#334155' }}>
                        {item.value} {item.unit && <span style={{ color: '#94A3B8', fontSize: '12px' }}>{item.unit}</span>}
                      </td>
                      <td style={{ color: '#475569', fontFamily: 'monospace', fontSize: '13px' }}>
                        {item.time}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="5" style={{ textAlign: 'center', padding: '40px', color: '#94A3B8' }}>
                    Không tìm thấy dữ liệu cảm biến phù hợp
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Phân trang */}
        <div style={{ marginTop: '28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
          <div style={{ fontSize: '13px', color: '#64748B' }}>
            Hiển thị {currentRecords.length > 0 ? (currentPage - 1) * pageSize + 1 : 0} - {Math.min(currentPage * pageSize, filteredData.length)} trong tổng số {filteredData.length} dòng
          </div>

          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={handlePageSizeChange}
            pageSizeOptions={[10, 20, 50]}
          />
        </div>
      </div>
    </div>
  );
}
