import React, { useEffect, useState } from 'react';
import Modal from '../components/Modal.jsx';
import { money, formatDate } from '../lib/format.js';
import { useSettings, useToast } from '../App.jsx';

const empty = { id: null, name: '', phone: '', email: '', address: '', credit_limit: 0, notes: '' };

export default function Customers() {
  const { settings } = useSettings();
  const toast = useToast();
  const cur = settings.currency || '€';
  const [list, setList] = useState([]);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(null);
  const [ledger, setLedger] = useState(null);
  const [payment, setPayment] = useState({ amount: '', method: 'cash', note: '' });

  const load = async (q = '') => setList(await window.api.listCustomers(q));
  useEffect(() => { load(); }, []);
  useEffect(() => { const t = setTimeout(() => load(query), 200); return () => clearTimeout(t); }, [query]);

  const save = async () => {
    if (!editing.name.trim()) { toast.show('Name is required', 'error'); return; }
    await window.api.upsertCustomer(editing);
    setEditing(null); load(query); toast.show('Customer saved');
  };

  const remove = async (id) => {
    if (!confirm('Delete this customer? This also deletes their payment records.')) return;
    await window.api.deleteCustomer(id);
    load(query); toast.show('Customer deleted');
  };

  const openLedger = async (id) => setLedger(await window.api.customerLedger(id));

  const addPayment = async () => {
    if (!ledger) return;
    const amt = parseFloat(payment.amount);
    if (!amt || amt <= 0) { toast.show('Enter amount', 'error'); return; }
    const updated = await window.api.addCustomerPayment({
      customer_id: ledger.customer.id, amount: amt, method: payment.method, note: payment.note,
    });
    setLedger(updated);
    setPayment({ amount: '', method: 'cash', note: '' });
    load(query);
    toast.show('Payment recorded');
  };

  const sendReminder = async () => {
    if (!ledger) return;
    const res = await window.api.sendCreditReminder(ledger.customer.id);
    if (res.ok) toast.show('Reminder email sent');
    else toast.show(res.error || 'Failed', 'error');
  };

  const totalOwed = list.reduce((s, c) => s + (c.balance > 0 ? c.balance : 0), 0);

  return (
    <div>
      <div className="page-head">
        <h2>Customers & Credit</h2>
        <div className="actions">
          <button className="big" onClick={() => setEditing({ ...empty })}>+ Add Customer</button>
        </div>
      </div>

      <div className="grid cols-3" style={{ marginBottom: 16 }}>
        <div className="stat blue"><div className="label">Total Customers</div><div className="value">{list.length}</div></div>
        <div className="stat amber"><div className="label">Total Outstanding</div><div className="value">{money(totalOwed, cur)}</div></div>
        <div className="stat"><div className="label">In Credit</div><div className="value">{list.filter((c) => c.balance > 0).length}</div></div>
      </div>

      <div className="card">
        <div className="row between" style={{ marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>Customers</h3>
          <div style={{ width: 320 }}>
            <input placeholder="Search by name, phone, email…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
        </div>

        <table className="table">
          <thead>
            <tr>
              <th>Name</th><th>Phone</th><th>Email</th>
              <th className="num">Credit Limit</th>
              <th className="num">Balance</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && <tr><td colSpan={6} className="empty">No customers yet.</td></tr>}
            {list.map((c) => (
              <tr key={c.id}>
                <td><b>{c.name}</b></td>
                <td>{c.phone || '—'}</td>
                <td>{c.email || '—'}</td>
                <td className="num">{money(c.credit_limit, cur)}</td>
                <td className="num">
                  {c.balance > 0
                    ? <span className="badge red">{money(c.balance, cur)}</span>
                    : c.balance < 0
                      ? <span className="badge green">+{money(-c.balance, cur)}</span>
                      : <span className="badge green">Clear</span>}
                </td>
                <td style={{ textAlign: 'right' }}>
                  <button className="secondary" onClick={() => openLedger(c.id)}>Ledger</button>
                  <button className="ghost" onClick={() => setEditing(c)}>Edit</button>
                  <button className="ghost" onClick={() => remove(c.id)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <Modal
          title={editing.id ? 'Edit Customer' : 'New Customer'}
          onClose={() => setEditing(null)}
          wide
          actions={
            <>
              <button className="secondary" onClick={() => setEditing(null)}>Cancel</button>
              <button className="success" onClick={save}>Save</button>
            </>
          }
        >
          <div className="grid cols-2">
            <div><label>Name *</label><input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></div>
            <div><label>Phone</label><input value={editing.phone || ''} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} /></div>
            <div><label>Email</label><input value={editing.email || ''} onChange={(e) => setEditing({ ...editing, email: e.target.value })} /></div>
            <div><label>Credit Limit</label><input type="number" step="0.01" value={editing.credit_limit} onChange={(e) => setEditing({ ...editing, credit_limit: e.target.value })} /></div>
            <div style={{ gridColumn: '1 / -1' }}><label>Address</label><input value={editing.address || ''} onChange={(e) => setEditing({ ...editing, address: e.target.value })} /></div>
            <div style={{ gridColumn: '1 / -1' }}><label>Notes</label><textarea rows={3} value={editing.notes || ''} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} /></div>
          </div>
        </Modal>
      )}

      {ledger && (
        <Modal
          title={`${ledger.customer.name} — Ledger`}
          onClose={() => setLedger(null)}
          wide
          actions={<button className="secondary" onClick={() => setLedger(null)}>Close</button>}
        >
          <div className="grid cols-3" style={{ marginBottom: 16 }}>
            <div className="stat amber"><div className="label">Outstanding Balance</div><div className="value">{money(ledger.balance, cur)}</div></div>
            <div className="stat blue"><div className="label">Credit Limit</div><div className="value">{money(ledger.customer.credit_limit, cur)}</div></div>
            <div className="stat"><div className="label">Email</div><div className="value" style={{ fontSize: 14 }}>{ledger.customer.email || '—'}</div></div>
          </div>

          <div className="card">
            <h3>Record Payment</h3>
            <div className="grid cols-3">
              <div><label>Amount</label><input type="number" step="0.01" value={payment.amount} onChange={(e) => setPayment({ ...payment, amount: e.target.value })} /></div>
              <div><label>Method</label>
                <select value={payment.method} onChange={(e) => setPayment({ ...payment, method: e.target.value })}>
                  <option value="cash">Cash</option><option value="card">Card</option><option value="bank">Bank</option>
                </select>
              </div>
              <div><label>Note</label><input value={payment.note} onChange={(e) => setPayment({ ...payment, note: e.target.value })} /></div>
            </div>
            <div className="row" style={{ marginTop: 10, gap: 8 }}>
              <button className="success" onClick={addPayment}>Record Payment</button>
              <button className="secondary" disabled={!ledger.customer.email} onClick={sendReminder}>
                ✉ Send Email Reminder
              </button>
            </div>
          </div>

          <div className="card">
            <h3>Sales</h3>
            <table className="table">
              <thead><tr><th>Receipt</th><th>Date</th><th className="num">Total</th><th className="num">Paid</th><th className="num">Credit</th></tr></thead>
              <tbody>
                {ledger.sales.length === 0 && <tr><td colSpan={5} className="empty">No sales</td></tr>}
                {ledger.sales.map((s) => (
                  <tr key={s.id}>
                    <td>{s.receipt_no}</td>
                    <td>{formatDate(s.created_at)}</td>
                    <td className="num">{money(s.total, cur)}</td>
                    <td className="num">{money(s.paid, cur)}</td>
                    <td className="num">{s.credit > 0 ? <span className="badge red">{money(s.credit, cur)}</span> : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="card">
            <h3>Payments</h3>
            <table className="table">
              <thead><tr><th>Date</th><th>Method</th><th className="num">Amount</th><th>Note</th></tr></thead>
              <tbody>
                {ledger.payments.length === 0 && <tr><td colSpan={4} className="empty">No payments</td></tr>}
                {ledger.payments.map((p) => (
                  <tr key={p.id}>
                    <td>{formatDate(p.created_at)}</td>
                    <td>{p.method}</td>
                    <td className="num">{money(p.amount, cur)}</td>
                    <td>{p.note || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Modal>
      )}
    </div>
  );
}
