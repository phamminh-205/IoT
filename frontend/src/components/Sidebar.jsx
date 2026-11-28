import React from 'react';
import { useApp } from '../context/AppContext';
import { 
  LayoutGrid, 
  Cpu, 
  Clock, 
  Users, 
  CloudLightning
} from 'lucide-react';

export default function Sidebar() {
  const { activeTab, setActiveTab } = useApp();

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid },
    { id: 'sensors', label: 'Data Sensors', icon: Cpu },
    { id: 'actions', label: 'Action History', icon: Clock },
    { id: 'user', label: 'User', icon: Users },
  ];

  return (
    <aside className="sidebar" id="main-sidebar">
      <div>
        {/* Logo thương hiệu */}
        <div className="brand-header">
          <div className="brand-icon">
            <CloudLightning size={22} strokeWidth={2.2} />
          </div>
          <span className="brand-title">IoT Smart Monitor</span>
        </div>

        {/* Menu điều hướng */}
        <ul className="nav-menu">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <li key={item.id}>
                <button
                  id={`nav-${item.id}`}
                  className={`nav-item-btn ${isActive ? 'active' : ''}`}
                  onClick={() => setActiveTab(item.id)}
                >
                  <Icon size={19} strokeWidth={isActive ? 2.2 : 1.8} />
                  <span>{item.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Chân sidebar – Trạng thái hệ thống */}
      <div className="sidebar-footer">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 12px', fontSize: '12.5px', color: 'var(--text-muted)' }}>
          <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#10B981', display: 'inline-block', boxShadow: '0 0 6px rgba(16, 185, 129, 0.5)' }}></span>
          <span>Hệ thống trực tuyến</span>
        </div>
      </div>
    </aside>
  );
}
