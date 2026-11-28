import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { FileText, Server, ExternalLink } from 'lucide-react';
import EditProfileModal from '../components/EditProfileModal';
import ChangePasswordModal from '../components/ChangePasswordModal';

const GithubIcon = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
    <path d="M9 18c-4.51 2-5-2-7-2" />
  </svg>
);

const FigmaIcon = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 5.5A3.5 3.5 0 0 1 8.5 2H12v7H8.5A3.5 3.5 0 0 1 5 5.5z" />
    <path d="M12 2h3.5a3.5 3.5 0 1 1 0 7H12V2z" />
    <path d="M12 12.5a3.5 3.5 0 1 1 7 0 3.5 3.5 0 1 1-7 0z" />
    <path d="M5 19.5A3.5 3.5 0 0 1 8.5 16H12v3.5a3.5 3.5 0 1 1-7 0z" />
    <path d="M5 12.5A3.5 3.5 0 0 1 8.5 9H12v7H8.5A3.5 3.5 0 0 1 5 12.5z" />
  </svg>
);

export default function UserProfilePage() {
  const { currentUser } = useApp();
  const [showEditModal, setShowEditModal] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);

  const resourceLinks = [
    {
      id: 'github',
      title: 'GitHub Repository',
      url: currentUser.github || 'https://github.com/phamminh-205',
      icon: <GithubIcon size={22} />,
      iconClass: 'link-icon-github',
      btnLabel: 'Truy cập GitHub'
    },
    {
      id: 'figma',
      title: 'Figma Design',
      url: currentUser.figma || 'https://www.figma.com/design/MDQCtYqTHqcLJ2mG6eJQtH/IoT?node-id=0-1&p=f&t=kA9Gj1ZePaphSEzR-0',
      icon: <FigmaIcon size={22} />,
      iconClass: 'link-icon-figma',
      btnLabel: 'Xem Figma'
    },
    {
      id: 'pdf',
      title: 'Báo cáo BTL (PDF)',
      url: currentUser.pdf || '#',
      icon: <FileText size={22} />,
      iconClass: 'link-icon-pdf',
      btnLabel: 'Xem PDF'
    },
    {
      id: 'api',
      title: 'REST API Documentation',
      url: currentUser.api || 'http://localhost:5000/api-docs',
      icon: <Server size={22} />,
      iconClass: 'link-icon-api',
      btnLabel: 'Truy cập API'
    }
  ];

  return (
    <div className="page-body">
      <div className="profile-grid-layout">
        {/* Card trái: Thông tin cá nhân */}
        <div className="card-box profile-card-left" id="user-profile-card">
          <img 
            src={currentUser.avatar} 
            alt={currentUser.name} 
            className="profile-avatar-large"
            onError={(e) => {
              e.target.onerror = null;
              e.target.src = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&h=120&fit=crop&crop=face";
            }}
          />
          <h2 className="profile-name-lg">{currentUser.name}</h2>

          <div className="profile-info-fields" style={{ marginTop: '16px' }}>
            <div className="profile-field-row">
              <span className="profile-field-label">Họ và tên</span>
              <span className="profile-field-val" id="profile-val-name">{currentUser.name}</span>
            </div>

            <div className="profile-field-row">
              <span className="profile-field-label">Email</span>
              <span className="profile-field-val" id="profile-val-email">{currentUser.email}</span>
            </div>

            <div className="profile-field-row" style={{ borderBottom: 'none' }}>
              <span className="profile-field-label">Số điện thoại</span>
              <span className="profile-field-val" id="profile-val-phone">{currentUser.phone}</span>
            </div>
          </div>

          <div className="profile-buttons-row" style={{ marginTop: '28px' }}>
            <button 
              id="btn-profile-edit"
              className="btn-profile-primary"
              onClick={() => setShowEditModal(true)}
            >
              Chỉnh sửa
            </button>
            <button 
              id="btn-profile-change-pwd"
              className="btn-profile-outline"
              onClick={() => setShowPasswordModal(true)}
            >
              Đổi mật khẩu
            </button>
          </div>
        </div>

        {/* Card phải: Liên kết (GitHub, Figma, PDF, API) */}
        <div className="card-box" id="user-links-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: 700, color: '#0F172A' }}>
              Liên kết dự án &amp; Tài liệu
            </h3>
            <button 
              onClick={() => setShowEditModal(true)} 
              style={{ fontSize: '12.5px', color: '#2563EB', fontWeight: 600 }}
            >
              Cập nhật link
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {resourceLinks.map((link) => (
              <div key={link.id} className="user-link-card" id={`link-card-${link.id}`}>
                <div className="user-link-left">
                  <div className={`user-link-icon-box ${link.iconClass}`}>
                    {link.icon}
                  </div>
                  <div className="user-link-text">
                    <div className="user-link-title">{link.title}</div>
                    <div className="user-link-url" title={link.url}>
                      {link.url || 'Chưa thiết lập liên kết'}
                    </div>
                  </div>
                </div>

                <a 
                  href={link.url} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="user-link-btn"
                  id={`btn-open-${link.id}`}
                  onClick={(e) => {
                    if (!link.url || link.url === '#') {
                      e.preventDefault();
                      setShowEditModal(true);
                    }
                  }}
                >
                  <span>{link.btnLabel}</span>
                  <ExternalLink size={13} />
                </a>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Modal chỉnh sửa hồ sơ và liên kết */}
      {showEditModal && (
        <EditProfileModal onClose={() => setShowEditModal(false)} />
      )}

      {/* Modal đổi mật khẩu */}
      {showPasswordModal && (
        <ChangePasswordModal onClose={() => setShowPasswordModal(false)} />
      )}
    </div>
  );
}
