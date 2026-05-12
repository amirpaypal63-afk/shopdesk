import React, { useEffect, useMemo, useRef, useState } from 'react';
import Modal from '../components/Modal.jsx';
import { money } from '../lib/format.js';
import { useSettings, useToast } from '../App.jsx';

export default function POS() {
  const { settings } = useSettings();
  const toast = useToast();
  const cur = settings.currency || '€';
  const defaultVat = parseFloat(settings.default_vat || '20') || 0;

  const [products, setProducts] = useState([]);
  const [query, setQuery] = useState('');
  const [cart, setCart] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [customerId, setCustomerId] = useState('');
  const [discount, setDiscount] = useState(0);
  const [paid, setPaid] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [lastSale, setLastSale] = useState(null);
  const searchRef = useRef(null);

  const loadProducts = async (q = '') => {
    const list = await window.api.listProducts(q);
    setProducts(list);
  };
  const loadCustomers = async () => {
    const list = await window.api.listCustomers();
    setCustomers(list);
  };

  useEffect(() => { loadProducts(); loadCustomers(); searchRef.current?.focus(); }, []);
  useEffect(() => { const t = setTimeout(() => loadProducts(query), 150); return () => clearTimeout(t); }, [query]);

  const handleBarcode = async (e) => {
    if (e.key !== 'Enter') return;
    const term = query.trim();
    if (!term) return;
    const byBarcode = await window.api.getProductByBarcode(term);
    if (byBarcode) {
      addToCart(byBarcode);
      setQuery('');
    } else if (products.length === 1) {
      addToCart(products[0]);
      setQuery('');
    }
  };

  const addToCart = (p) => {
    if (p.stock <= 0) {
      toast.show(`${p.name} is out of stock`, 'error');
      return;
    }
    setCart((c) => {
      const i = c.findIndex((it) => it.product_id === p.id);
      if (i >= 0) {
        const next = [...c];
        next[i] = { ...next[i], qty: next[i].qty + 1 };
        return next;
      }
      return [
        ...c,
        {
          product_id: p.id,
          name: p.name,
          qty: 1,
          price: p.sell_price,
          cost: p.cost_price,
          vat_rate: p.vat_rate || defaultVat,
          discount: 0,
          stock: p.stock,
        },
      ];
    });
  };

  const updateQty = (idx, delta) => {
    setCart((c) => {
      const next = [...c];
      const nq = Math.max(0, next[idx].qty + delta);
      if (nq === 0) return next.filter((_, i) => i !== idx);
      next[idx] = { ...next[idx], qty: nq };
      return next;
    });
  };

  const setItemPrice = (idx, v) => {
    setCart((c) => {
      const next = [...c];
      next[idx] = { ...next[idx], price: parseFloat(v) || 0 };
      return next;
    });
  };

  const setItemDiscount = (idx, v) => {
    setCart((c) => {
      const next = [...c];
      next[idx] = { ...next[idx], discount: parseFloat(v) || 0 };
      return next;
    });
  };

  const removeItem = (idx) => setCart((c) => c.filter((_, i) => i !== idx));

  const totals = useMemo(() => {
    let subtotal = 0;
    let vat_total = 0;
    let item_discount_total = 0;
    for (const it of cart) {
      const line_gross = it.qty * it.price;
      const line_disc = it.discount || 0;
      const line_net = Math.max(0, line_gross - line_disc);
      const vat = line_net * (it.vat_rate / 100);
      subtotal += line_net;
      vat_total += vat;
      item_discount_total += line_disc;
      it.line_total = +(line_net + vat).toFixed(2);
    }
    const extra_discount = parseFloat(discount) || 0;
    const total = Math.max(0, +(subtotal + vat_total - extra_discount).toFixed(2));
    return {
      subtotal: +subtotal.toFixed(2),
      vat_total: +vat_total.toFixed(2),
      discount: +(item_discount_total + extra_discount).toFixed(2),
      total,
    };
  }, [cart, discount]);

  const openCheckout = () => {
    if (cart.length === 0) {
      toast.show('Cart is empty', 'error');
      return;
    }
    setPaid(totals.total.toFixed(2));
    setCheckoutOpen(true);
  };

  const completeSale = async () => {
    try {
      const sale = await window.api.createSale({
        customer_id: customerId ? +customerId : null,
        items: cart.map((it) => ({
          product_id: it.product_id,
          name: it.name,
          qty: it.qty,
          price: it.price,
          cost: it.cost,
          vat_rate: it.vat_rate,
          discount: it.discount,
          line_total: it.line_total,
        })),
        subtotal: totals.subtotal,
        discount: parseFloat(discount) || 0,
        vat_total: totals.vat_total,
        total: totals.total,
        paid: parseFloat(paid) || 0,
        payment_method: paymentMethod,
        cashier: settings.cashier_name || '',
      });
      setLastSale(sale);
      setCart([]);
      setDiscount(0);
      setPaid('');
      setCustomerId('');
      setCheckoutOpen(false);
      toast.show(`Sale ${sale.receipt_no} saved`);
      loadProducts(query);
    } catch (e) {
      toast.show(e.message || 'Failed to save sale', 'error');
    }
  };

  const printLast = async () => {
    if (!lastSale) return;
    const res = await window.api.printReceipt(lastSale.id);
    if (!res.ok) toast.show(res.error || 'Print failed', 'error');
  };

  return (
    <div className="pos">
      <div className="left">
        <div className="card searchbar">
          <input
            ref={searchRef}
            placeholder="Scan barcode or search product…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleBarcode}
            autoFocus
          />
          {query && <button className="secondary" onClick={() => setQuery('')}>Clear</button>}
        </div>
        <div className="product-grid">
          {products.length === 0 && (
            <div className="empty" style={{ gridColumn: '1 / -1' }}>
              No products. Add some in Inventory.
            </div>
          )}
          {products.map((p) => (
            <button
              key={p.id}
              className={`product-tile ${p.stock <= 0 ? 'out' : ''}`}
              onClick={() => addToCart(p)}
              disabled={p.stock <= 0}
            >
              <div className="name">{p.name}</div>
              <div className="price">{money(p.sell_price, cur)}</div>
              <div className="stock">{p.stock} {p.unit || 'pcs'} {p.barcode ? `· ${p.barcode}` : ''}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="right">
        <div className="card" style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
          <div className="row between" style={{ marginBottom: 8 }}>
            <h3 style={{ margin: 0 }}>Current Sale</h3>
            {cart.length > 0 && <button className="ghost" onClick={() => setCart([])}>Clear</button>}
          </div>

          <div>
            <label>Customer (optional)</label>
            <select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
              <option value="">Walk-in</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>{c.name}{c.phone ? ` · ${c.phone}` : ''}</option>
              ))}
            </select>
          </div>

          <div className="cart" style={{ marginTop: 8 }}>
            {cart.length === 0 && <div className="empty">No items yet</div>}
            {cart.map((it, idx) => (
              <div className="item" key={idx}>
                <div>
                  <div className="name">{it.name}</div>
                  <div className="ctrl">
                    <button className="secondary" onClick={() => updateQty(idx, -1)}>−</button>
                    <span className="qty">{it.qty}</span>
                    <button className="secondary" onClick={() => updateQty(idx, +1)}>+</button>
                    <input
                      style={{ width: 90, padding: '6px 8px' }}
                      type="number" step="0.01"
                      value={it.price}
                      onChange={(e) => setItemPrice(idx, e.target.value)}
                      title="Unit price"
                    />
                    <input
                      style={{ width: 70, padding: '6px 8px' }}
                      type="number" step="0.01"
                      value={it.discount || 0}
                      onChange={(e) => setItemDiscount(idx, e.target.value)}
                      title="Line discount"
                    />
                    <button className="ghost" onClick={() => removeItem(idx)}>✕</button>
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className="line">{money(it.line_total, cur)}</div>
                  <div className="stock" style={{ fontSize: 11, color: 'var(--muted)' }}>VAT {it.vat_rate}%</div>
                </div>
              </div>
            ))}
          </div>

          <div className="totals" style={{ marginTop: 12 }}>
            <div className="row"><span>Subtotal</span><b>{money(totals.subtotal, cur)}</b></div>
            <div className="row">
              <span>Extra discount</span>
              <input
                style={{ width: 110, padding: '6px 10px' }}
                type="number" step="0.01"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
              />
            </div>
            <div className="row"><span>VAT</span><b>{money(totals.vat_total, cur)}</b></div>
            <div className="row big"><span>TOTAL</span><span className="val">{money(totals.total, cur)}</span></div>
          </div>

          <div className="row" style={{ marginTop: 12, gap: 8 }}>
            <button className="big secondary" style={{ flex: 1 }} onClick={() => setCart([])}>Cancel</button>
            <button className="big success xl" style={{ flex: 2 }} onClick={openCheckout}>Checkout</button>
          </div>

          {lastSale && (
            <div className="row" style={{ marginTop: 10, gap: 8, alignItems: 'center' }}>
              <span className="badge green">Last: {lastSale.receipt_no}</span>
              <button className="secondary" onClick={printLast}>🖨 Print receipt</button>
            </div>
          )}
        </div>
      </div>

      {checkoutOpen && (
        <Modal
          title="Complete Sale"
          onClose={() => setCheckoutOpen(false)}
          actions={
            <>
              <button className="secondary" onClick={() => setCheckoutOpen(false)}>Cancel</button>
              <button className="success big" onClick={completeSale}>Confirm & Save</button>
            </>
          }
        >
          <div className="grid cols-2">
            <div>
              <label>Payment Method</label>
              <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                <option value="cash">Cash</option>
                <option value="card">Card</option>
                <option value="bank">Bank Transfer</option>
                <option value="credit">Credit (Tab)</option>
              </select>
            </div>
            <div>
              <label>Amount Paid</label>
              <input type="number" step="0.01" value={paid} onChange={(e) => setPaid(e.target.value)} />
            </div>
          </div>
          <div className="grid cols-2" style={{ marginTop: 12 }}>
            <div className="stat"><div className="label">Total</div><div className="value">{money(totals.total, cur)}</div></div>
            <div className="stat green">
              <div className="label">Change / Credit</div>
              <div className="value">
                {(() => {
                  const p = parseFloat(paid) || 0;
                  const diff = +(p - totals.total).toFixed(2);
                  if (diff >= 0) return money(diff, cur);
                  return <span style={{ color: 'var(--warning)' }}>Credit {money(-diff, cur)}</span>;
                })()}
              </div>
            </div>
          </div>
          {parseFloat(paid) < totals.total && !customerId && (
            <div style={{ marginTop: 10, color: 'var(--warning)' }}>
              ⚠ Selling on credit without a customer — balance will not be tracked. Select a customer for credit sales.
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
