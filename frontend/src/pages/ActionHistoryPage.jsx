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

  // 1. So khớp chuỗi trực tiếp (ví dụ: 2026-10-13, 17:15, 2026, 09-02, ...)
  if (target.includes(q)) return true;

  // 2. Định dạng DD/MM/YYYY hoặc DD-MM-YYYY (ví dụ: 13/10/2026, 02/09/2025) → chuyển sang YYYY-MM-DD
  const ddmmyyyy = q.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (ddmmyyyy) {
    const [_, d, m, y] = ddmmyyyy;
    const iso = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    if (target.includes(iso)) return true;
  }

  // 3. Định dạng DD/MM hoặc DD-MM (ví dụ: 13/10, 02/09) → chuyển sang -MM-DD
  const ddmm = q.match(/^(\d{1,2})[\/\-](\d{1,2})$/);
  if (ddmm) {
    const [_, d, m] = ddmm;
    const isoMonthDay = `-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    if (target.includes(isoMonthDay)) return true;
  }

  return false;
};

// Cấu hình ID cố định cho từng thiết bị (cố định theo yêu cầu: Đèn 1: LED1, Đèn 2: LED2, Đèn 3: LED3, Đèn 4: LED4)
const DEVICE_FIXED_IDS = {
  'Đèn 1': 'LED1',
  'Đèn 2': 'LED2',
  'Đèn 3': 'LED3',
  'Đèn 4': 'LED4',
  'LED1': 'LED1',
  'LED2': 'LED2',
  'LED3': 'LED3',
  'LED4': 'LED4',
  'Quạt': 'LED1',
  'Đèn': 'LED2',
  'Điều hòa': 'LED3',
  'Máy bơm': 'LED1',
  'Đèn hành lang': 'LED2',
  'Quạt hút mùi': 'LED3',
  'Rèm che nắng': 'LED1',
};

export default function ActionHistoryPage() {
  const { actionHistory, devices } = useApp();
  const [deviceFilter, setDeviceFilter] = useState('ALL');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Danh sách thiết bị động: tổng hợp tên thiết bị từ devices và actionHistory
  const deviceOptions = useMemo(() => {
    const standardList = ['Đèn 1', 'Đèn 2', 'Đèn 3', 'Đèn 4'];
    const names = new Set(standardList);
    (devices || []).forEach(d => { if (d.name) names.add(d.name); });
    (actionHistory || []).forEach(a => { if (a.deviceName) names.add(a.deviceName); });
    return Array.from(names);
  }, [devices, actionHistory]);

  // Danh sách lịch sử thao tác đã lọc theo các tiêu chí
  const filteredActions = useMemo(() => {
    return (actionHistory || []).filter(item => {
      // 1. Lọc theo thiết bị
      const matchDevice = deviceFilter === 'ALL' || item.deviceName === deviceFilter;

      // 2. Lọc theo hành động: ON / OFF
      const matchAction = actionFilter === 'ALL' || item.action === actionFilter;

      // 3. Lọc theo trạng thái: ON / OFF / LOADING
      const matchStatus = statusFilter === 'ALL' || item.status === statusFilter;

      // 4. Lọc theo thời gian: tìm kiếm linh hoạt trên onTime hoặc responseTime
      const matchDate = !dateFilter.trim()
        ? true
        : matchesDateTime(item.onTime, dateFilter) || matchesDateTime(item.responseTime, dateFilter);

      return matchDevice && matchAction && matchStatus && matchDate;
    });
  }, [actionHistory, deviceFilter, actionFilter, statusFilter, dateFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredActions.length / pageSize));

  // Tự động chuyển về trang 1 nếu trang hiện tại vượt quá tổng số trang
  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(1);
    }
  }, [totalPages, currentPage]);

  const currentRecords = filteredActions.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const getStatusBadge = (status) => {
    if (status === 'ON') {
      return <span className="badge-status badge-on">ON</span>;
    }
    if (status === 'LOADING') {
      return <span className="badge-status badge-loading">LOADING</span>;
    }
    return <span className="badge-status badge-off">OFF</span>;
  };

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
      <div className="card-box" id="action-history-card">
        {/* Thanh bộ lọc: Chọn thiết bị -> Hành động -> Trạng thái -> Thời gian -> Tìm kiếm */}
        <form onSubmit={handleSearchSubmit} className="table-filter-bar" style={{ alignItems: 'flex-end', gap: '14px' }}>
          {/* 1. Chọn thiết bị (Danh sách động từ tất cả thiết bị) */}
          <div className="filter-label-group">
            <label className="filter-label-text" htmlFor="select-action-device">Chọn thiết bị</label>
            <select
              id="select-action-device"
              className="filter-select"
              value={deviceFilter}
              onChange={(e) => { setDeviceFilter(e.target.value); setCurrentPage(1); }}
              style={{ width: '160px' }}
            >
              <option value="ALL">Tất cả</option>
              {deviceOptions.map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
          </div>

          {/* 2. Hành động */}
          <div className="filter-label-group">
            <label className="filter-label-text" htmlFor="select-action-type">Hành động</label>
            <select
              id="select-action-type"
              className="filter-select"
              value={actionFilter}
              onChange={(e) => { setActionFilter(e.target.value); setCurrentPage(1); }}
              style={{ width: '130px' }}
            >
              <option value="ALL">Tất cả</option>
              <option value="ON">ON</option>
              <option value="OFF">OFF</option>
            </select>
          </div>

          {/* 3. Trạng thái */}
          <div className="filter-label-group">
            <label className="filter-label-text" htmlFor="select-action-status">Trạng thái</label>
            <select
              id="select-action-status"
              className="filter-select"
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setCurrentPage(1); }}
              style={{ width: '130px' }}
            >
              <option value="ALL">Tất cả</option>
              <option value="ON">ON</option>
              <option value="OFF">OFF</option>
              <option value="LOADING">LOADING</option>
            </select>
          </div>

          {/* 4. Thời gian (Hỗ trợ YYYY-MM-DD, DD/MM/YYYY, hoặc thời gian) */}
          <div className="filter-label-group">
            <label className="filter-label-text" htmlFor="input-action-date">Thời gian</label>
            <div className="filter-input-wrap">
              <input
                type="text"
                id="input-action-date"
                className="filter-input"
                placeholder="YYYY-MM-DD / DD-MM..."
                value={dateFilter}
                onChange={(e) => { setDateFilter(e.target.value); setCurrentPage(1); }}
                style={{ width: '180px', paddingLeft: '14px', paddingRight: '36px' }}
              />
              <Calendar size={16} color="#64748B" style={{ position: 'absolute', right: '12px', pointerEvents: 'none' }} />
            </div>
          </div>

          {/* 5. Nút Tìm kiếm */}
          <button
            type="submit"
            id="btn-action-search"
            className="btn-search-primary"
            style={{ height: '38px' }}
          >
            <Search size={16} />
            <span>Search</span>
          </button>
        </form>

        {/* Bảng lịch sử thao tác */}
        <div style={{ overflowX: 'auto', marginTop: '16px' }}>
          <table className="custom-table" id="action-history-table">
            <thead>
              <tr>
                <th style={{ width: '8%' }}>ID</th>
                <th style={{ width: '18%' }}>TÊN THIẾT BỊ</th>
                <th style={{ width: '14%' }}>HÀNH ĐỘNG</th>
                <th style={{ width: '14%' }}>TRẠNG THÁI</th>
                <th style={{ width: '23%' }}>THỜI GIAN BẬT</th>
                <th style={{ width: '23%' }}>THỜI GIAN PHẢN HỒI</th>
              </tr>
            </thead>
            <tbody>
              {currentRecords.length > 0 ? (
                currentRecords.map((item, index) => {
                  const fixedDeviceId = item.deviceId ?? DEVICE_FIXED_IDS[item.deviceName] ?? item.id;
                  const rowKey = item.recordId ? `action-rec-${item.recordId}` : `${item.onTime || ''}-${index}`;
                  return (
                    <tr key={rowKey} id={`action-row-${item.recordId || index}`}>
                      <td style={{ fontWeight: 600 }}>{fixedDeviceId}</td>
                      <td style={{ fontWeight: 600, color: '#0F172A' }}>{item.deviceName}</td>
                      <td style={{ fontWeight: 600, color: '#0F172A' }}>{item.action}</td>
                      <td>{getStatusBadge(item.status)}</td>
                      <td style={{ color: '#475569', fontFamily: 'monospace', fontSize: '13px' }}>{item.onTime}</td>
                      <td style={{ color: '#475569', fontFamily: 'monospace', fontSize: '13px' }}>{item.responseTime}</td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="6" style={{ textAlign: 'center', padding: '40px', color: '#94A3B8' }}>
                    Không tìm thấy bản ghi hành động nào phù hợp
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Phân trang */}
        <div style={{ marginTop: '28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
          <div style={{ fontSize: '13px', color: '#64748B' }}>
            Hiển thị {currentRecords.length > 0 ? (currentPage - 1) * pageSize + 1 : 0} - {Math.min(currentPage * pageSize, filteredActions.length)} trong tổng số {filteredActions.length} dòng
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
