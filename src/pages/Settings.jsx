import React, { useEffect, useState } from 'react';
import { useSettings, useToast } from '../App.jsx';

export default function Settings() {
  const { settings, refresh } = useSettings();
  const toast = useToast();
  const [form, setForm] = useState({});

  useEffect(() => { setForm(settings); }, [settings]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    await window.api.saveSettings(form);
    await refresh();
    toast.show('Settings saved');
  };

  return (
    <div>
      <div className="page-head">
        <h2>Settings</h2>
        <div className="actions">
          <button className="success big" onClick={save}>Save Settings</button>
        </div>
      </div>

      <div className="card">
        <h3>Shop Information</h3>
        <div className="grid cols-2">
          <div><label>Shop Name</label><input value={form.shop_name || ''} onChange={(e) => set('shop_name', e.target.value)} /></div>
          <div><label>VAT / Tax ID</label><input value={form.vat_id || ''} onChange={(e) => set('vat_id', e.target.value)} /></div>
          <div><label>Phone</label><input value={form.phone || ''} onChange={(e) => set('phone', e.target.value)} /></div>
          <div><label>Currency Symbol</label><input value={form.currency || ''} onChange={(e) => set('currency', e.target.value)} /></div>
          <div style={{ gridColumn: '1 / -1' }}><label>Address</label><input value={form.address || ''} onChange={(e) => set('address', e.target.value)} /></div>
        </div>
      </div>

      <div className="card">
        <h3>POS Defaults</h3>
        <div className="grid cols-2">
          <div><label>Default VAT %</label><input type="number" step="0.01" value={form.default_vat || ''} onChange={(e) => set('default_vat', e.target.value)} /></div>
          <div><label>Cashier Name (for receipts)</label><input value={form.cashier_name || ''} onChange={(e) => set('cashier_name', e.target.value)} /></div>
          <div style={{ gridColumn: '1 / -1' }}><label>Receipt Footer</label><input value={form.receipt_footer || ''} onChange={(e) => set('receipt_footer', e.target.value)} /></div>
        </div>
      </div>

      <div className="card">
        <h3>Email (SMTP) — for credit reminders</h3>
        <div className="grid cols-2">
          <div><label>SMTP Host</label><input value={form.smtp_host || ''} onChange={(e) => set('smtp_host', e.target.value)} placeholder="smtp.example.com" /></div>
          <div><label>SMTP Port</label><input value={form.smtp_port || ''} onChange={(e) => set('smtp_port', e.target.value)} placeholder="587" /></div>
          <div><label>Username</label><input value={form.smtp_user || ''} onChange={(e) => set('smtp_user', e.target.value)} /></div>
          <div><label>Password</label><input type="password" value={form.smtp_pass || ''} onChange={(e) => set('smtp_pass', e.target.value)} /></div>
          <div style={{ gridColumn: '1 / -1' }}><label>From Address</label><input value={form.smtp_from || ''} onChange={(e) => set('smtp_from', e.target.value)} placeholder="shop@example.com" /></div>
        </div>
        <div style={{ color: 'var(--muted)', fontSize: 12, marginTop: 8 }}>
          Leave blank to disable email. SMTP credentials are stored locally in your offline database.
        </div>
      </div>
    </div>
  );
}
