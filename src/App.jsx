import React, { useEffect, useState, createContext, useContext } from 'react';
import { Routes, Route, NavLink, Navigate } from 'react-router-dom';
import POS from './pages/POS.jsx';
import Customers from './pages/Customers.jsx';
import Inventory from './pages/Inventory.jsx';
import Reports from './pages/Reports.jsx';
import Staff from './pages/Staff.jsx';
import Settings from './pages/Settings.jsx';

const SettingsCtx = createContext({ settings: {}, refresh: () => {} });
const ToastCtx = createContext({ show: () => {} });

export function useSettings() { return useContext(SettingsCtx); }
export function useToast() { return useContext(ToastCtx); }

export default function App() {
  const [settings, setSettings] = useState({});
  const [toast, setToast] = useState(null);

  const refresh = async () => {
    const s = await window.api.getSettings();
    setSettings(s || {});
  };

  useEffect(() => { refresh(); }, []);

  const show = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 2500);
  };

  return (
    <SettingsCtx.Provider value={{ settings, refresh }}>
      <ToastCtx.Provider value={{ show }}>
        <div className="app">
          <aside className="sidebar">
            <div className="brand">
              <h1>ShopDesk</h1>
              <small>{settings.shop_name || 'Retail POS'}</small>
            </div>
            <nav>
              <NavLink to="/pos"><span className="icon">🧾</span> POS Billing</NavLink>
              <NavLink to="/customers"><span className="icon">👥</span> Customers</NavLink>
              <NavLink to="/inventory"><span className="icon">📦</span> Inventory</NavLink>
              <NavLink to="/reports"><span className="icon">📊</span> Reports</NavLink>
              <NavLink to="/staff"><span className="icon">🧑‍💼</span> Staff</NavLink>
              <NavLink to="/settings"><span className="icon">⚙️</span> Settings</NavLink>
            </nav>
            <div className="foot">v1.0 · Offline · SQLite</div>
          </aside>
          <main className="main">
            <Routes>
              <Route path="/" element={<Navigate to="/pos" replace />} />
              <Route path="/pos" element={<POS />} />
              <Route path="/customers" element={<Customers />} />
              <Route path="/inventory" element={<Inventory />} />
              <Route path="/reports" element={<Reports />} />
              <Route path="/staff" element={<Staff />} />
              <Route path="/settings" element={<Settings />} />
            </Routes>
          </main>
        </div>
        {toast && <div className={`toast ${toast.type === 'error' ? 'error' : ''}`}>{toast.message}</div>}
      </ToastCtx.Provider>
    </SettingsCtx.Provider>
  );
}
