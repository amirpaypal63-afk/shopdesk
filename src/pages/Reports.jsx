import React, { useEffect, useState } from 'react';
import { money, today, thisMonth, formatDate } from '../lib/format.js';
import { useSettings } from '../App.jsx';

export default function Reports() {
  const { settings } = useSettings();
  const cur = settings.currency || '€';
  const [tab, setTab] = useState('daily');
  const [date, setDate] = useState(today());
  const [month, setMonth] = useState(thisMonth());
  const [plRange, setPlRange] = useState({ from: today(), to: today() });
  const [daily, setDaily] = useState(null);
  const [monthly, setMonthly] = useState(null);
  const [pl, setPl] = useState(null);
  const [stock, setStock] = useState([]);
  const [low, setLow] = useState([]);

  useEffect(() => { if (tab === 'daily') window.api.dailyReport(date).then(setDaily); }, [tab, date]);
  useEffect(() => { if (tab === 'monthly') window.api.monthlyReport(month).then(setMonthly); }, [tab, month]);
  useEffect(() => { if (tab === 'pl') window.api.profitLoss(plRange).then(setPl); }, [tab, plRange]);
  useEffect(() => {
    if (tab === 'stock') {
      window.api.stockReport().then(setStock);
      window.api.lowStockProducts().then(setLow);
    }
  }, [tab]);

  return (
    <div>
      <div className="page-head">
        <h2>Reports</h2>
        <div className="row">
          <button className={tab === 'daily' ? '' : 'secondary'} onClick={() => setTab('daily')}>Daily</button>
          <button className={tab === 'monthly' ? '' : 'secondary'} onClick={() => setTab('monthly')}>Monthly</button>
          <button className={tab === 'pl' ? '' : 'secondary'} onClick={() => setTab('pl')}>Profit / Loss</button>
          <button className={tab === 'stock' ? '' : 'secondary'} onClick={() => setTab('stock')}>Stock</button>
        </div>
      </div>

      {tab === 'daily' && daily && (
        <>
          <div className="card">
            <div className="row between">
              <h3 style={{ margin: 0 }}>Daily Summary</h3>
              <input type="date" style={{ width: 200 }} value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
          </div>
          <div className="grid cols-4">
            <div className="stat blue"><div className="label">Total Sales</div><div className="value">{daily.sales.count}</div></div>
            <div className="stat green"><div className="label">Revenue</div><div className="value">{money(daily.sales.total, cur)}</div></div>
            <div className="stat amber"><div className="label">Cash in Hand</div><div className="value">{money(daily.cashInHand, cur)}</div></div>
            <div className="stat green"><div className="label">Profit</div><div className="value">{money(daily.profit, cur)}</div></div>
          </div>
          <div className="grid cols-3">
            <div className="stat"><div className="label">Paid</div><div className="value">{money(daily.sales.paid, cur)}</div></div>
            <div className="stat red"><div className="label">Credit Given</div><div className="value">{money(daily.sales.credit, cur)}</div></div>
            <div className="stat"><div className="label">VAT Collected</div><div className="value">{money(daily.sales.vat, cur)}</div></div>
          </div>
          <div className="grid cols-2">
            <div className="card">
              <h3>By Payment Method</h3>
              <table className="table">
                <thead><tr><th>Method</th><th className="num">Count</th><th className="num">Total</th></tr></thead>
                <tbody>
                  {daily.byMethod.length === 0 && <tr><td colSpan={3} className="empty">No sales</td></tr>}
                  {daily.byMethod.map((m) => (
                    <tr key={m.payment_method}><td>{m.payment_method}</td><td className="num">{m.c}</td><td className="num">{money(m.t, cur)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="card">
              <h3>Top Items</h3>
              <table className="table">
                <thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Revenue</th></tr></thead>
                <tbody>
                  {daily.topItems.length === 0 && <tr><td colSpan={3} className="empty">No items</td></tr>}
                  {daily.topItems.map((it, i) => (
                    <tr key={i}><td>{it.name}</td><td className="num">{it.qty}</td><td className="num">{money(it.revenue, cur)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {tab === 'monthly' && monthly && (
        <>
          <div className="card">
            <div className="row between">
              <h3 style={{ margin: 0 }}>Monthly Summary</h3>
              <input type="month" style={{ width: 200 }} value={month} onChange={(e) => setMonth(e.target.value)} />
            </div>
          </div>
          <div className="grid cols-4">
            <div className="stat blue"><div className="label">Sales Count</div><div className="value">{monthly.summary.count}</div></div>
            <div className="stat green"><div className="label">Revenue</div><div className="value">{money(monthly.summary.total, cur)}</div></div>
            <div className="stat amber"><div className="label">Credit Given</div><div className="value">{money(monthly.summary.credit, cur)}</div></div>
            <div className="stat green"><div className="label">Profit</div><div className="value">{money(monthly.profit, cur)}</div></div>
          </div>
          <div className="card">
            <h3>By Day</h3>
            <table className="table">
              <thead><tr><th>Date</th><th className="num">Sales</th><th className="num">Revenue</th></tr></thead>
              <tbody>
                {monthly.byDay.length === 0 && <tr><td colSpan={3} className="empty">No sales</td></tr>}
                {monthly.byDay.map((d) => (
                  <tr key={d.day}><td>{d.day}</td><td className="num">{d.c}</td><td className="num">{money(d.total, cur)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === 'pl' && pl && (
        <>
          <div className="card">
            <div className="row between">
              <h3 style={{ margin: 0 }}>Profit & Loss</h3>
              <div className="row">
                <input type="date" value={plRange.from} onChange={(e) => setPlRange({ ...plRange, from: e.target.value })} />
                <input type="date" value={plRange.to} onChange={(e) => setPlRange({ ...plRange, to: e.target.value })} />
              </div>
            </div>
          </div>
          <div className="grid cols-4">
            <div className="stat green"><div className="label">Revenue</div><div className="value">{money(pl.revenue, cur)}</div></div>
            <div className="stat"><div className="label">VAT</div><div className="value">{money(pl.vat, cur)}</div></div>
            <div className="stat amber"><div className="label">Cost of Goods</div><div className="value">{money(pl.cogs, cur)}</div></div>
            <div className={`stat ${pl.profit >= 0 ? 'green' : 'red'}`}><div className="label">Net Profit</div><div className="value">{money(pl.profit, cur)}</div></div>
          </div>
        </>
      )}

      {tab === 'stock' && (
        <>
          <div className="grid cols-3">
            <div className="stat blue"><div className="label">Items</div><div className="value">{stock.length}</div></div>
            <div className="stat amber"><div className="label">Low Stock</div><div className="value">{low.length}</div></div>
            <div className="stat green"><div className="label">Total Stock Value</div>
              <div className="value">{money(stock.reduce((s, p) => s + p.stock_value, 0), cur)}</div>
            </div>
          </div>
          <div className="card">
            <h3>Stock Report</h3>
            <table className="table">
              <thead>
                <tr><th>Item</th><th>Category</th><th className="num">Stock</th><th className="num">Cost</th><th className="num">Value</th><th></th></tr>
              </thead>
              <tbody>
                {stock.length === 0 && <tr><td colSpan={6} className="empty">No products</td></tr>}
                {stock.map((p) => (
                  <tr key={p.id}>
                    <td>{p.name}</td>
                    <td>{p.category || '—'}</td>
                    <td className="num">{p.stock}</td>
                    <td className="num">{money(p.cost_price, cur)}</td>
                    <td className="num">{money(p.stock_value, cur)}</td>
                    <td>{p.stock <= p.low_stock ? <span className="badge amber">LOW</span> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
