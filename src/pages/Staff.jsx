import React, { useEffect, useState } from 'react';
import Modal from '../components/Modal.jsx';
import { money, today, thisMonth, formatDate } from '../lib/format.js';
import { useSettings, useToast } from '../App.jsx';

const empty = { id: null, name: '', role: '', phone: '', email: '', monthly_salary: 0, hourly_rate: 0, hire_date: '', active: 1 };

export default function Staff() {
  const { settings } = useSettings();
  const toast = useToast();
  const cur = settings.currency || '€';
  const [list, setList] = useState([]);
  const [editing, setEditing] = useState(null);
  const [attendDate, setAttendDate] = useState(today());
  const [todayAtt, setTodayAtt] = useState([]);
  const [salaryFor, setSalaryFor] = useState(null);
  const [salaryMonth, setSalaryMonth] = useState(thisMonth());
  const [salary, setSalary] = useState(null);

  const load = async () => setList(await window.api.listStaff());
  const loadAttendance = async () => {
    setTodayAtt(await window.api.listAttendance({ from: attendDate, to: attendDate }));
  };

  useEffect(() => { load(); }, []);
  useEffect(() => { loadAttendance(); }, [attendDate]);

  const save = async () => {
    if (!editing.name.trim()) { toast.show('Name required', 'error'); return; }
    await window.api.upsertStaff(editing);
    setEditing(null); load(); toast.show('Saved');
  };

  const remove = async (id) => {
    if (!confirm('Remove this employee?')) return;
    await window.api.deleteStaff(id);
    load(); loadAttendance();
  };

  const mark = async (staff_id, status, hours = 0) => {
    await window.api.markAttendance({ staff_id, date: attendDate, status, hours });
    loadAttendance();
    toast.show('Attendance saved');
  };

  const setHours = async (staff_id, hours) => {
    const row = todayAtt.find((a) => a.staff_id === staff_id);
    await window.api.markAttendance({
      staff_id, date: attendDate, status: row?.status || 'present', hours: parseFloat(hours) || 0,
    });
    loadAttendance();
  };

  const openSalary = (s) => {
    setSalaryFor(s);
    setSalary(null);
  };

  const calcSalary = async () => {
    const r = await window.api.calculateSalary({ staff_id: salaryFor.id, ym: salaryMonth });
    setSalary(r);
  };

  useEffect(() => { if (salaryFor) calcSalary(); /* eslint-disable-next-line */ }, [salaryFor, salaryMonth]);

  const getAtt = (sid) => todayAtt.find((a) => a.staff_id === sid);

  return (
    <div>
      <div className="page-head">
        <h2>Staff</h2>
        <div className="actions">
          <button className="big" onClick={() => setEditing({ ...empty, hire_date: today() })}>+ Add Employee</button>
        </div>
      </div>

      <div className="card">
        <div className="row between" style={{ marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>Attendance</h3>
          <input type="date" style={{ width: 200 }} value={attendDate} onChange={(e) => setAttendDate(e.target.value)} />
        </div>
        <table className="table">
          <thead>
            <tr>
              <th>Employee</th><th>Role</th><th>Status</th><th className="num">Hours</th><th></th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && <tr><td colSpan={5} className="empty">No employees yet.</td></tr>}
            {list.map((s) => {
              const a = getAtt(s.id);
              return (
                <tr key={s.id}>
                  <td><b>{s.name}</b></td>
                  <td>{s.role || '—'}</td>
                  <td>
                    {a ? (
                      <span className={`badge ${a.status === 'present' ? 'green' : a.status === 'absent' ? 'red' : 'amber'}`}>
                        {a.status.toUpperCase()}
                      </span>
                    ) : <span className="tag">—</span>}
                  </td>
                  <td className="num">
                    <input
                      type="number" step="0.25"
                      style={{ width: 90, padding: '4px 8px' }}
                      defaultValue={a?.hours || 0}
                      onBlur={(e) => setHours(s.id, e.target.value)}
                    />
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <button className="success" onClick={() => mark(s.id, 'present', a?.hours || 8)}>Present</button>
                    <button className="warn" onClick={() => mark(s.id, 'half', a?.hours || 4)}>Half</button>
                    <button className="danger" onClick={() => mark(s.id, 'absent', 0)}>Absent</button>
                    <button className="secondary" onClick={() => mark(s.id, 'leave', 0)}>Leave</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h3>Employees</h3>
        <table className="table">
          <thead>
            <tr>
              <th>Name</th><th>Role</th><th>Phone</th><th>Email</th>
              <th className="num">Salary</th><th className="num">Hourly</th><th></th>
            </tr>
          </thead>
          <tbody>
            {list.map((s) => (
              <tr key={s.id}>
                <td><b>{s.name}</b></td><td>{s.role || '—'}</td>
                <td>{s.phone || '—'}</td><td>{s.email || '—'}</td>
                <td className="num">{money(s.monthly_salary, cur)}</td>
                <td className="num">{money(s.hourly_rate, cur)}</td>
                <td style={{ textAlign: 'right' }}>
                  <button className="success" onClick={() => openSalary(s)}>Salary</button>
                  <button className="secondary" onClick={() => setEditing(s)}>Edit</button>
                  <button className="ghost" onClick={() => remove(s.id)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <Modal
          title={editing.id ? 'Edit Employee' : 'New Employee'}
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
            <div><label>Role</label><input value={editing.role || ''} onChange={(e) => setEditing({ ...editing, role: e.target.value })} /></div>
            <div><label>Phone</label><input value={editing.phone || ''} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} /></div>
            <div><label>Email</label><input value={editing.email || ''} onChange={(e) => setEditing({ ...editing, email: e.target.value })} /></div>
            <div><label>Monthly Salary</label><input type="number" step="0.01" value={editing.monthly_salary} onChange={(e) => setEditing({ ...editing, monthly_salary: e.target.value })} /></div>
            <div><label>Hourly Rate</label><input type="number" step="0.01" value={editing.hourly_rate} onChange={(e) => setEditing({ ...editing, hourly_rate: e.target.value })} /></div>
            <div><label>Hire Date</label><input type="date" value={editing.hire_date || ''} onChange={(e) => setEditing({ ...editing, hire_date: e.target.value })} /></div>
            <div><label>Status</label>
              <select value={editing.active ? 1 : 0} onChange={(e) => setEditing({ ...editing, active: +e.target.value })}>
                <option value={1}>Active</option><option value={0}>Inactive</option>
              </select>
            </div>
          </div>
        </Modal>
      )}

      {salaryFor && (
        <Modal
          title={`${salaryFor.name} — Salary`}
          onClose={() => setSalaryFor(null)}
          wide
          actions={<button className="secondary" onClick={() => setSalaryFor(null)}>Close</button>}
        >
          <div className="row" style={{ marginBottom: 16 }}>
            <div style={{ flex: 1 }}>
              <label>Month</label>
              <input type="month" value={salaryMonth} onChange={(e) => setSalaryMonth(e.target.value)} />
            </div>
          </div>
          {salary && (
            <>
              <div className="grid cols-4">
                <div className="stat green"><div className="label">Present</div><div className="value">{salary.present}</div></div>
                <div className="stat amber"><div className="label">Half-days</div><div className="value">{salary.halfDays}</div></div>
                <div className="stat red"><div className="label">Absent</div><div className="value">{salary.absent}</div></div>
                <div className="stat blue"><div className="label">Leave</div><div className="value">{salary.leave}</div></div>
              </div>
              <div className="grid cols-2">
                <div className="stat"><div className="label">Total Hours</div><div className="value">{salary.hoursTotal}</div></div>
                <div className="stat green"><div className="label">Salary Payable</div><div className="value">{money(salary.salary, cur)}</div></div>
              </div>
              <div style={{ color: 'var(--muted)', fontSize: 12, marginTop: 8 }}>
                {salaryFor.hourly_rate > 0
                  ? `Calculated from total hours × hourly rate (${money(salaryFor.hourly_rate, cur)}/hr).`
                  : `Calculated from monthly salary pro-rated over 26 working days.`}
              </div>
            </>
          )}
        </Modal>
      )}
    </div>
  );
}
