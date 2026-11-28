import React, { useState, useRef, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { Bell, ChevronDown, User as UserIcon, CheckCheck } from 'lucide-react';

export default function Header() {
  const { activeTab, setActiveTab, currentUser, notifications, setNotifications } = useApp();
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

  const userMenuRef = useRef(null);
  const notifRef = useRef(null);

  // Đóng menu khi click ra ngoài
  useEffect(() => {
    function handleClickOutside(event) {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target)) {
        setShowUserMenu(false);
      }
      if (notifRef.current && !notifRef.current.contains(event.target)) {
        setShowNotifications(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const getPageTitle = () => {
    switch (activeTab) {
      case 'dashboard':
        return 'Dashboard';
      case 'sensors':
        return 'Data Sensors';
      case 'actions':
        return 'Action history';
      case 'user':
        return 'Hồ sơ cá nhân';
      default:
        return 'Dashboard';
    }
  };

  const unreadCount = notifications.filter(n => !n.read).length;

  const markAllAsRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  };

  return (
    <header className="top-header" id="app-top-header">
      <h1 className="page-title">{getPageTitle()}</h1>

      <div className="header-right">
        {/* Chuông thông báo */}
        <div style={{ position: 'relative' }} ref={notifRef}>
          <button 
            id="btn-header-notifications"
            className="bell-btn" 
            onClick={() => setShowNotifications(!showNotifications)}
            aria-label="Thông báo"
          >
            <Bell size={19} />
            {unreadCount > 0 && <span className="notification-badge-dot"></span>}
          </button>

          {/* Danh sách thông báo thả xuống */}
          {showNotifications && (
            <div className="popover-menu" style={{ width: '320px', right: 0 }}>
              <div style={{ padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #F1F5F9' }}>
                <span style={{ fontWeight: 600, fontSize: '13.5px' }}>Thông báo ({unreadCount})</span>
                {unreadCount > 0 && (
                  <button onClick={markAllAsRead} style={{ fontSize: '12px', color: '#2563EB', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <CheckCheck size={14} /> Đã đọc tất cả
                  </button>
                )}
              </div>
              <div style={{ maxHeight: '280px', overflowY: 'auto' }}>
                {notifications.map(n => (
                  <div key={n.id} style={{ padding: '12px 16px', borderBottom: '1px solid #F8FAFC', backgroundColor: n.read ? '#FFFFFF' : '#F0F7FF' }}>
                    <div style={{ fontSize: '13px', fontWeight: 600, color: '#0F172A', marginBottom: '2px' }}>{n.title}</div>
                    <div style={{ fontSize: '12px', color: '#64748B', marginBottom: '4px' }}>{n.message}</div>
                    <div style={{ fontSize: '11px', color: '#94A3B8' }}>{n.time}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Chip hồ sơ người dùng */}
        <div style={{ position: 'relative' }} ref={userMenuRef}>
          <button 
            id="btn-header-profile"
            className="user-profile-badge" 
            onClick={() => setShowUserMenu(!showUserMenu)}
          >
            <img 
              src={currentUser.avatar} 
              alt={currentUser.name} 
              className="user-avatar-img"
              onError={(e) => {
                e.target.onerror = null;
                e.target.src = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop&crop=face";
              }}
            />
            <div className="user-info-text">
              <span className="user-name-title">
                {activeTab === 'user' ? currentUser.name : 'Admin'}
              </span>
              <span className="user-role-sub">
                {activeTab === 'user' ? currentUser.email : 'Hệ thống'}
              </span>
            </div>
            <ChevronDown size={15} color="#64748B" />
          </button>

          {/* Menu thả xuống người dùng */}
          {showUserMenu && (
            <div className="popover-menu" style={{ width: '180px' }}>
              <button 
                className="popover-item"
                onClick={() => { setActiveTab('user'); setShowUserMenu(false); }}
              >
                <UserIcon size={16} />
                <span>Hồ sơ cá nhân</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
