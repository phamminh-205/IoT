import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { X, Check } from 'lucide-react';

export default function EditProfileModal({ onClose }) {
  const { currentUser, updateProfile } = useApp();
  const [formData, setFormData] = useState({
    name: currentUser.name || '',
    email: currentUser.email || '',
    phone: currentUser.phone || '',
    github: currentUser.github || '',
    figma: currentUser.figma || '',
    pdf: currentUser.pdf || '',
    api: currentUser.api || ''
  });
  const [savedSuccess, setSavedSuccess] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    updateProfile(formData);
    setSavedSuccess(true);
    setTimeout(() => {
      onClose();
    }, 600);
  };

  return (
    <div className="modal-overlay" id="edit-profile-modal-overlay">
      <div className="modal-card" id="edit-profile-modal" style={{ maxWidth: '560px', maxHeight: '90vh', overflowY: 'auto' }}>
        <div className="modal-header">
          <h3 className="modal-title">Chỉnh sửa hồ sơ &amp; Liên kết</h3>
          <button className="modal-close-btn" onClick={onClose} aria-label="Đóng">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          {/* Thông tin cá nhân */}
          <div style={{ fontSize: '13px', fontWeight: 700, color: '#2563EB', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Thông tin cá nhân
          </div>

          <div className="form-group-field">
            <label className="form-field-label" htmlFor="edit-name">Họ và tên</label>
            <input 
              type="text" 
              id="edit-name" 
              className="form-input-control"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
            />
          </div>

          <div className="form-group-field">
            <label className="form-field-label" htmlFor="edit-email">Email</label>
            <input 
              type="email" 
              id="edit-email" 
              className="form-input-control"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              required
            />
          </div>

          <div className="form-group-field">
            <label className="form-field-label" htmlFor="edit-phone">Số điện thoại</label>
            <input 
              type="text" 
              id="edit-phone" 
              className="form-input-control"
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              required
            />
          </div>

          {/* Các liên kết tài nguyên */}
          <div style={{ height: '1px', backgroundColor: '#F1F5F9', margin: '20px 0 16px 0' }}></div>
          <div style={{ fontSize: '13px', fontWeight: 700, color: '#2563EB', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Liên kết tài nguyên dự án
          </div>

          <div className="form-group-field">
            <label className="form-field-label" htmlFor="edit-github">GitHub Repository Link</label>
            <input 
              type="url" 
              id="edit-github" 
              className="form-input-control"
              placeholder="https://github.com/..."
              value={formData.github}
              onChange={(e) => setFormData({ ...formData, github: e.target.value })}
            />
          </div>

          <div className="form-group-field">
            <label className="form-field-label" htmlFor="edit-figma">Figma Design Link</label>
            <input 
              type="url" 
              id="edit-figma" 
              className="form-input-control"
              placeholder="https://www.figma.com/..."
              value={formData.figma}
              onChange={(e) => setFormData({ ...formData, figma: e.target.value })}
            />
          </div>

          <div className="form-group-field">
            <label className="form-field-label" htmlFor="edit-pdf">Báo cáo PDF Link</label>
            <input 
              type="text" 
              id="edit-pdf" 
              className="form-input-control"
              placeholder="https://... hoặc /Bao_cao_IoT.pdf"
              value={formData.pdf}
              onChange={(e) => setFormData({ ...formData, pdf: e.target.value })}
            />
          </div>

          <div className="form-group-field">
            <label className="form-field-label" htmlFor="edit-api">API Documentation Link</label>
            <input 
              type="text" 
              id="edit-api" 
              className="form-input-control"
              placeholder="http://localhost:5000/api-docs"
              value={formData.api}
              onChange={(e) => setFormData({ ...formData, api: e.target.value })}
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
              id="btn-save-profile"
              className="btn-profile-primary" 
              style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
            >
              {savedSuccess ? <Check size={16} /> : null}
              {savedSuccess ? 'Đã lưu!' : 'Lưu thay đổi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
