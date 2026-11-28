import React, { useState } from 'react';
import { X, Check } from 'lucide-react';

export default function ChangePasswordModal({ onClose }) {
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (newPwd !== confirmPwd) {
      setError('Mật khẩu mới không trùng khớp!');
      return;
    }
    if (newPwd.length < 6) {
      setError('Mật khẩu mới phải có ít nhất 6 ký tự!');
      return;
    }
    setError('');
    setSuccess(true);
    setTimeout(() => {
      onClose();
    }, 800);
  };

  return (
    <div className="modal-overlay" id="change-pwd-modal-overlay">
      <div className="modal-card" id="change-pwd-modal">
        <div className="modal-header">
          <h3 className="modal-title">Đổi mật khẩu</h3>
          <button className="modal-close-btn" onClick={onClose} aria-label="Đóng">
            <X size={20} />
          </button>
        </div>

        {error && (
          <div style={{ backgroundColor: '#FEF2F2', color: '#DC2626', padding: '10px 14px', borderRadius: '8px', fontSize: '13px', marginBottom: '16px' }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-group-field">
            <label className="form-field-label" htmlFor="current-pwd">Mật khẩu hiện tại</label>
            <input 
              type="password" 
              id="current-pwd" 
              className="form-input-control"
              placeholder="••••••••••••"
              value={currentPwd}
              onChange={(e) => setCurrentPwd(e.target.value)}
              required
            />
          </div>

          <div className="form-group-field">
            <label className="form-field-label" htmlFor="new-pwd">Mật khẩu mới</label>
            <input 
              type="password" 
              id="new-pwd" 
              className="form-input-control"
              placeholder="••••••••••••"
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
              required
            />
          </div>

          <div className="form-group-field">
            <label className="form-field-label" htmlFor="confirm-pwd">Xác nhận mật khẩu mới</label>
            <input 
              type="password" 
              id="confirm-pwd" 
              className="form-input-control"
              placeholder="••••••••••••"
              value={confirmPwd}
              onChange={(e) => setConfirmPwd(e.target.value)}
              required
            />
          </div>

          <div style={{ display: 'flex', gap: '12px', marginTop: '24px' }}>
            <button 
              type="button" 
              className="btn-profile-outline" 
              onClick={onClose}
              style={{ flex: 1 }}
            >
              Hủy
            </button>
            <button 
              type="submit" 
              id="btn-submit-change-pwd"
              className="btn-profile-primary" 
              style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
            >
              {success ? <Check size={16} /> : null}
              {success ? 'Thành công!' : 'Đổi mật khẩu'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
