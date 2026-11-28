import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import DashboardPage from './pages/DashboardPage';
import DataSensorsPage from './pages/DataSensorsPage';
import ActionHistoryPage from './pages/ActionHistoryPage';
import UserProfilePage from './pages/UserProfilePage';

function MainAppLayout() {
  const { activeTab } = useApp();

  return (
    <div className="app-container">
      <Sidebar />
      <div className="main-content">
        <Header />
        {activeTab === 'dashboard' && <DashboardPage />}
        {activeTab === 'sensors' && <DataSensorsPage />}
        {activeTab === 'actions' && <ActionHistoryPage />}
        {activeTab === 'user' && <UserProfilePage />}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <MainAppLayout />
    </AppProvider>
  );
}
