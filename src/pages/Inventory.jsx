import React, { useEffect, useState } from 'react';
import Modal from '../components/Modal.jsx';
import { money } from '../lib/format.js';
import { useSettings, useToast } from '../App.jsx';

const empty = {
  id: null, sku: '', barcode: '', name: '', category: '',
  cost_price: 0, sell_price: 0, vat_rate: 20, stock: 0, low_stock: 5, unit: 'pcs', active: 1,
};

export default function Inventory() {
  const { settings } = useSettings();
  const toast = useToast();
  const cur = settings.currency || '€';
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(null);
  const [tab, setTab] = useState('all');
  const [low, setLow] = useState([]);

  const load = async (q = '') => setItems(await window.api.listProducts(q));
  const loadLow = async () => setLow(await window.api.lowStockProducts());

  useEffect(() => { load(); loadLow(); }, []);
  useEffect(() => { const t = setTimeout(() => load(query), 200); return () => clearTimeout(t); }, [query]);

  const save = async () => {
    if (!editing.name.trim()) { toast.show('Name is required', 'error'); return; }
    await window.api.upsertProduct(editing);
    setEditing(null);
    load(query); loadLow();
    toast.show('Product saved');
  };

  const remove = async (id) => {
    if (!confirm('Delete this product?')) return;
    await window.api.deleteProduct(id);
    load(query); loadLow();
    toast.show('Product removed');
  };

  const rows = tab === 'low' ? low : items;
  const totalStockValue = items.reduce((s, p) => s + p.stock * p.cost_price, 0);

  return (
    <div>
      <div className="page-head">
        <h2>Inventory</h2>
        <div className="actions">
          <button className="big" onClick={() => setEditing({ ...empty, vat_rate: parseFloat(settings.default_vat || 20) })}>+ Add Product</button>
        </div>
      </div>

      <div className="grid cols-4" style={{ marginBottom: 16 }}>
        <div className="stat blue"><div className="label">Total Products</div><div className="value">{items.length}</div></div>
        <div className="stat amber"><div className="label">Low Stock</div><div className="value">{low.length}</div></div>
        <div className="stat green"><div className="label">Stock Value (Cost)</div><div className="value">{money(totalStockValue, cur)}</div></div>
        <div className="stat"><div className="label">Currency</div><div className="value">{cur}</div></div>
      </div>

      <div className="card">
        <div className="row between" style={{ marginBottom: 12 }}>
          <div className="row">
            <button className={tab === 'all' ? '' : 'secondary'} onClick={() => setTab('all')}>All</button>
            <button className={tab === 'low' ? 'warn' : 'secondary'} onClick={() => setTab('low')}>Low Stock ({low.length})</button>
          </div>
          <div style={{ width: 320 }}>
            <input placeholder="Search by name, SKU, barcode…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
        </div>

        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Barcode</th>
              <th>Category</th>
              <th className="num">Stock</th>
              <th className="num">Cost</th>
              <th className="num">Sell</th>
              <th className="num">VAT %</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={8} className="empty">No products.</td></tr>}
            {rows.map((p) => (
              <tr key={p.id}>
                <td><b>{p.name}</b>{p.sku ? <div className="tag">{p.sku}</div> : null}</td>
                <td>{p.barcode || '—'}</td>
                <td>{p.category || '—'}</td>
                <td className="num">
                  {p.stock} {p.unit || ''}
                  {p.stock <= p.low_stock && <div><span className="badge amber">LOW</span></div>}
                </td>
                <td className="num">{money(p.cost_price, cur)}</td>
                <td className="num">{money(p.sell_price, cur)}</td>
                <td className="num">{p.vat_rate}%</td>
                <td style={{ textAlign: 'right' }}>
                  <button className="secondary" onClick={() => setEditing(p)}>Edit</button>
                  <button className="ghost" onClick={() => remove(p.id)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <Modal
          title={editing.id ? 'Edit Product' : 'New Product'}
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
            <div><label>Category</label><input value={editing.category || ''} onChange={(e) => setEditing({ ...editing, category: e.target.value })} /></div>
            <div><label>Barcode</label><input value={editing.barcode || ''} onChange={(e) => setEditing({ ...editing, barcode: e.target.value })} /></div>
            <div><label>SKU</label><input value={editing.sku || ''} onChange={(e) => setEditing({ ...editing, sku: e.target.value })} /></div>
            <div><label>Cost Price</label><input type="number" step="0.01" value={editing.cost_price} onChange={(e) => setEditing({ ...editing, cost_price: e.target.value })} /></div>
            <div><label>Sell Price</label><input type="number" step="0.01" value={editing.sell_price} onChange={(e) => setEditing({ ...editing, sell_price: e.target.value })} /></div>
            <div><label>VAT %</label><input type="number" step="0.01" value={editing.vat_rate} onChange={(e) => setEditing({ ...editing, vat_rate: e.target.value })} /></div>
            <div><label>Unit</label>
              <select value={editing.unit || 'pcs'} onChange={(e) => setEditing({ ...editing, unit: e.target.value })}>
                <option value="pcs">pcs</option>
                <option value="kg">kg</option>
                <option value="g">g</option>
                <option value="l">l</option>
                <option value="ml">ml</option>
                <option value="m">m</option>
                <option value="box">box</option>
              </select>
            </div>
            <div><label>Stock</label><input type="number" step="0.01" value={editing.stock} onChange={(e) => setEditing({ ...editing, stock: e.target.value })} /></div>
            <div><label>Low Stock Threshold</label><input type="number" step="0.01" value={editing.low_stock} onChange={(e) => setEditing({ ...editing, low_stock: e.target.value })} /></div>
          </div>
        </Modal>
      )}
    </div>
  );
}
