import React from 'react';
import { useApp } from '../context/AppContext';
import { X, Cpu, Lightbulb, Loader2 } from 'lucide-react';

export default function AllDevicesModal({ onClose }) {
  const { devices, toggleDevice, loadingDevices } = useApp();

  const getDeviceIcon = (dev) => {
    if (dev.name?.includes('Đèn') || dev.type === 'light') {
      return <Lightbulb size={18} color="#2563EB" />;
    }
    return <Cpu size={18} color="#64748B" />;
  };

  return (
    <div className="modal-overlay" id="all-devices-modal-overlay">
      <div className="modal-card" style={{ maxWidth: '640px' }} id="all-devices-modal">
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Cpu size={22} color="#2563EB" />
            <h3 className="modal-title">Tất cả thiết bị ({devices.length})</h3>
          </div>
          <button className="modal-close-btn" onClick={onClose} aria-label="Đóng">
            <X size={20} />
          </button>
        </div>

        <div style={{ maxHeight: '420px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px', paddingRight: '4px' }}>
          {devices.map(dev => {
            const isLoading = !!(loadingDevices && loadingDevices[dev.id]);
            return (
              <div 
                key={dev.id} 
                className={`device-control-item ${isLoading ? 'device-item-loading' : ''}`} 
                style={{ padding: '12px 16px', transition: 'all 0.3s ease' }}
              >
                <div className="device-left-info">
                  <div className={`device-icon-box ${isLoading ? 'is-loading' : ''}`} style={{ width: '36px', height: '36px', backgroundColor: '#F8FAFC' }}>
                    {getDeviceIcon(dev)}
                  </div>
                  <div>
                    <div className="device-name-text" style={{ fontSize: '14px' }}>{dev.name}</div>
                    <div style={{ fontSize: '11.5px', color: '#94A3B8', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span>Mã: {dev.code}</span>
                      <span>•</span>
                      {isLoading ? (
                        <span style={{ color: '#2563EB', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <Loader2 size={11} className="spin-animation" />
                          <span>Đang xử lý...</span>
                        </span>
                      ) : (
                        <span>Trạng thái: {dev.status}</span>
                      )}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {isLoading && (
                    <Loader2 size={16} className="spin-animation" color="#2563EB" />
                  )}
                  <label className={`switch-control ${isLoading ? 'is-loading' : ''}`} style={{ cursor: isLoading ? 'wait' : 'pointer' }}>
                    <input 
                      type="checkbox" 
                      checked={dev.state} 
                      disabled={isLoading}
                      onChange={() => toggleDevice(dev.id)} 
                    />
                    <span className="slider-round"></span>
                  </label>
                </div>
              </div>
            );
          })}
        </div>

        <div style={{ marginTop: '20px', display: 'flex', justifyContent: 'flex-end' }}>
          <button 
            className="btn-profile-primary" 
            style={{ width: 'auto', padding: '10px 24px' }}
            onClick={onClose}
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
