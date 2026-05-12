const { BrowserWindow } = require('electron');
const db = require('./db');
const { printReceipt } = require('./print');
const { sendCreditReminderEmail } = require('./mailer');

function getSettings() {
  const rows = db.get().prepare('SELECT key, value FROM settings').all();
  return rows.reduce((acc, r) => ((acc[r.key] = r.value), acc), {});
}

function saveSettings(data) {
  const stmt = db.get().prepare(
    'INSERT INTO settings(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  );
  const tx = db.get().transaction((entries) => {
    for (const [k, v] of entries) stmt.run(k, String(v ?? ''));
  });
  tx(Object.entries(data || {}));
  return getSettings();
}

function listProducts(q) {
  const term = (q || '').trim();
  const sql = term
    ? `SELECT * FROM products WHERE active=1 AND (name LIKE ? OR barcode LIKE ? OR sku LIKE ?) ORDER BY name LIMIT 200`
    : `SELECT * FROM products WHERE active=1 ORDER BY name LIMIT 200`;
  return term
    ? db.get().prepare(sql).all(`%${term}%`, `%${term}%`, `%${term}%`)
    : db.get().prepare(sql).all();
}

function getProductByBarcode(barcode) {
  if (!barcode) return null;
  return db
    .get()
    .prepare('SELECT * FROM products WHERE barcode = ? AND active=1')
    .get(String(barcode).trim());
}

function upsertProduct(p) {
  const d = db.get();
  if (p.id) {
    d.prepare(
      `UPDATE products SET sku=?, barcode=?, name=?, category=?, cost_price=?, sell_price=?, vat_rate=?, stock=?, low_stock=?, unit=?, active=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`
    ).run(
      p.sku || null,
      p.barcode || null,
      p.name,
      p.category || null,
      +p.cost_price || 0,
      +p.sell_price || 0,
      +p.vat_rate || 0,
      +p.stock || 0,
      +p.low_stock || 0,
      p.unit || 'pcs',
      p.active ? 1 : 0,
      p.id
    );
    return d.prepare('SELECT * FROM products WHERE id=?').get(p.id);
  } else {
    const r = d
      .prepare(
        `INSERT INTO products (sku, barcode, name, category, cost_price, sell_price, vat_rate, stock, low_stock, unit, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
      )
      .run(
        p.sku || null,
        p.barcode || null,
        p.name,
        p.category || null,
        +p.cost_price || 0,
        +p.sell_price || 0,
        +p.vat_rate || 0,
        +p.stock || 0,
        +p.low_stock || 5,
        p.unit || 'pcs'
      );
    return d.prepare('SELECT * FROM products WHERE id=?').get(r.lastInsertRowid);
  }
}

function deleteProduct(id) {
  db.get().prepare('UPDATE products SET active=0 WHERE id=?').run(id);
  return { ok: true };
}

function lowStockProducts() {
  return db
    .get()
    .prepare('SELECT * FROM products WHERE active=1 AND stock <= low_stock ORDER BY stock ASC')
    .all();
}

function stockReport() {
  return db
    .get()
    .prepare(
      `SELECT id, name, category, stock, low_stock, cost_price, sell_price,
       (stock * cost_price) AS stock_value
       FROM products WHERE active=1 ORDER BY name`
    )
    .all();
}

// CUSTOMERS

function customerBalance(d, id) {
  const credits =
    d
      .prepare(`SELECT COALESCE(SUM(credit),0) AS x FROM sales WHERE customer_id=?`)
      .get(id).x || 0;
  const payments =
    d
      .prepare(`SELECT COALESCE(SUM(amount),0) AS x FROM customer_payments WHERE customer_id=?`)
      .get(id).x || 0;
  return +(credits - payments).toFixed(2);
}

function listCustomers(q) {
  const d = db.get();
  const term = (q || '').trim();
  const sql = term
    ? `SELECT * FROM customers WHERE name LIKE ? OR phone LIKE ? OR email LIKE ? ORDER BY name`
    : `SELECT * FROM customers ORDER BY name`;
  const rows = term
    ? d.prepare(sql).all(`%${term}%`, `%${term}%`, `%${term}%`)
    : d.prepare(sql).all();
  return rows.map((c) => ({ ...c, balance: customerBalance(d, c.id) }));
}

function upsertCustomer(c) {
  const d = db.get();
  if (c.id) {
    d.prepare(
      `UPDATE customers SET name=?, phone=?, email=?, address=?, credit_limit=?, notes=? WHERE id=?`
    ).run(c.name, c.phone || null, c.email || null, c.address || null, +c.credit_limit || 0, c.notes || null, c.id);
    return d.prepare('SELECT * FROM customers WHERE id=?').get(c.id);
  } else {
    const r = d
      .prepare(
        `INSERT INTO customers (name, phone, email, address, credit_limit, notes) VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(c.name, c.phone || null, c.email || null, c.address || null, +c.credit_limit || 0, c.notes || null);
    return d.prepare('SELECT * FROM customers WHERE id=?').get(r.lastInsertRowid);
  }
}

function deleteCustomer(id) {
  db.get().prepare('DELETE FROM customers WHERE id=?').run(id);
  return { ok: true };
}

function customerLedger(id) {
  const d = db.get();
  const customer = d.prepare('SELECT * FROM customers WHERE id=?').get(id);
  if (!customer) return null;
  const sales = d
    .prepare(
      `SELECT id, receipt_no, total, credit, paid, created_at FROM sales WHERE customer_id=? ORDER BY created_at DESC`
    )
    .all(id);
  const payments = d
    .prepare(`SELECT * FROM customer_payments WHERE customer_id=? ORDER BY created_at DESC`)
    .all(id);
  return { customer, sales, payments, balance: customerBalance(d, id) };
}

function addCustomerPayment({ customer_id, amount, method, note }) {
  db.get()
    .prepare(
      'INSERT INTO customer_payments (customer_id, amount, method, note) VALUES (?, ?, ?, ?)'
    )
    .run(customer_id, +amount, method || 'cash', note || null);
  return customerLedger(customer_id);
}

async function sendCreditReminder(id) {
  const ledger = customerLedger(id);
  if (!ledger) return { ok: false, error: 'Customer not found' };
  const settings = getSettings();
  return sendCreditReminderEmail(settings, ledger);
}

// SALES

function nextReceiptNo(d) {
  const row = d.prepare(`SELECT receipt_no FROM sales ORDER BY id DESC LIMIT 1`).get();
  const today = new Date();
  const ym = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(
    today.getDate()
  ).padStart(2, '0')}`;
  if (!row) return `R${ym}-0001`;
  const last = row.receipt_no || '';
  const m = last.match(/-(\d+)$/);
  const n = m ? parseInt(m[1], 10) + 1 : 1;
  return `R${ym}-${String(n).padStart(4, '0')}`;
}

function createSale(sale) {
  const d = db.get();
  const tx = d.transaction((s) => {
    const receipt_no = nextReceiptNo(d);
    const subtotal = +(s.subtotal || 0).toFixed(2);
    const discount = +(s.discount || 0).toFixed(2);
    const vat_total = +(s.vat_total || 0).toFixed(2);
    const total = +(s.total || 0).toFixed(2);
    const paid = +(s.paid || 0).toFixed(2);
    const credit = +(total - paid).toFixed(2);

    const r = d
      .prepare(
        `INSERT INTO sales (receipt_no, customer_id, subtotal, discount, vat_total, total, paid, credit, payment_method, cashier, note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        receipt_no,
        s.customer_id || null,
        subtotal,
        discount,
        vat_total,
        total,
        paid,
        credit < 0 ? 0 : credit,
        s.payment_method || 'cash',
        s.cashier || null,
        s.note || null
      );
    const saleId = r.lastInsertRowid;

    const itemIns = d.prepare(
      `INSERT INTO sale_items (sale_id, product_id, name, qty, price, cost, vat_rate, discount, line_total)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const stockUpd = d.prepare('UPDATE products SET stock = stock - ? WHERE id=?');

    for (const it of s.items || []) {
      itemIns.run(
        saleId,
        it.product_id || null,
        it.name,
        +it.qty,
        +it.price,
        +it.cost || 0,
        +it.vat_rate || 0,
        +it.discount || 0,
        +it.line_total || 0
      );
      if (it.product_id) stockUpd.run(+it.qty, it.product_id);
    }

    if (paid > 0 && (s.payment_method === 'cash' || !s.payment_method)) {
      d.prepare(
        `INSERT INTO cash_movements (type, amount, note) VALUES ('sale', ?, ?)`
      ).run(paid, `Sale ${receipt_no}`);
    }

    return saleId;
  });

  const id = tx(sale);
  return getSale(id);
}

function getSale(id) {
  const d = db.get();
  const sale = d.prepare('SELECT * FROM sales WHERE id=?').get(id);
  if (!sale) return null;
  const items = d.prepare('SELECT * FROM sale_items WHERE sale_id=?').all(id);
  const customer = sale.customer_id
    ? d.prepare('SELECT * FROM customers WHERE id=?').get(sale.customer_id)
    : null;
  return { ...sale, items, customer };
}

function listSales({ from, to, customer_id, limit } = {}) {
  const d = db.get();
  const params = [];
  let where = '1=1';
  if (from) {
    where += ' AND created_at >= ?';
    params.push(from + ' 00:00:00');
  }
  if (to) {
    where += ' AND created_at <= ?';
    params.push(to + ' 23:59:59');
  }
  if (customer_id) {
    where += ' AND customer_id = ?';
    params.push(customer_id);
  }
  const sql = `SELECT s.*, c.name AS customer_name FROM sales s LEFT JOIN customers c ON c.id = s.customer_id WHERE ${where} ORDER BY s.created_at DESC LIMIT ${
    +limit || 200
  }`;
  return d.prepare(sql).all(...params);
}

async function doPrintReceipt(id) {
  const sale = getSale(id);
  if (!sale) return { ok: false, error: 'Sale not found' };
  const settings = getSettings();
  const win = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
  return printReceipt(win, settings, sale);
}

// REPORTS

function dailyReport(date) {
  const d = db.get();
  const day = date || new Date().toISOString().slice(0, 10);
  const sales = d
    .prepare(
      `SELECT COUNT(*) AS count,
              COALESCE(SUM(total),0) AS total,
              COALESCE(SUM(paid),0) AS paid,
              COALESCE(SUM(credit),0) AS credit,
              COALESCE(SUM(vat_total),0) AS vat,
              COALESCE(SUM(discount),0) AS discount
       FROM sales WHERE date(created_at)=?`
    )
    .get(day);

  const byMethod = d
    .prepare(
      `SELECT payment_method, COUNT(*) AS c, COALESCE(SUM(total),0) AS t
       FROM sales WHERE date(created_at)=? GROUP BY payment_method`
    )
    .all(day);

  const cashIn =
    d
      .prepare(
        `SELECT COALESCE(SUM(amount),0) AS x FROM cash_movements WHERE type IN ('sale','deposit') AND date(created_at)=?`
      )
      .get(day).x || 0;
  const cashOut =
    d
      .prepare(
        `SELECT COALESCE(SUM(amount),0) AS x FROM cash_movements WHERE type IN ('withdraw','expense') AND date(created_at)=?`
      )
      .get(day).x || 0;

  const profit =
    d
      .prepare(
        `SELECT COALESCE(SUM((si.price - si.cost) * si.qty - si.discount), 0) AS p
         FROM sale_items si JOIN sales s ON s.id = si.sale_id
         WHERE date(s.created_at)=?`
      )
      .get(day).p || 0;

  const topItems = d
    .prepare(
      `SELECT si.name, SUM(si.qty) AS qty, SUM(si.line_total) AS revenue
       FROM sale_items si JOIN sales s ON s.id = si.sale_id
       WHERE date(s.created_at)=? GROUP BY si.name ORDER BY revenue DESC LIMIT 10`
    )
    .all(day);

  return {
    date: day,
    sales,
    byMethod,
    cashInHand: +(cashIn - cashOut).toFixed(2),
    profit: +profit.toFixed(2),
    topItems,
  };
}

function monthlyReport(ym) {
  const d = db.get();
  const month = ym || new Date().toISOString().slice(0, 7);
  const summary = d
    .prepare(
      `SELECT COUNT(*) AS count,
              COALESCE(SUM(total),0) AS total,
              COALESCE(SUM(paid),0) AS paid,
              COALESCE(SUM(credit),0) AS credit,
              COALESCE(SUM(vat_total),0) AS vat,
              COALESCE(SUM(discount),0) AS discount
       FROM sales WHERE strftime('%Y-%m', created_at)=?`
    )
    .get(month);

  const byDay = d
    .prepare(
      `SELECT date(created_at) AS day, COUNT(*) AS c, COALESCE(SUM(total),0) AS total
       FROM sales WHERE strftime('%Y-%m', created_at)=? GROUP BY day ORDER BY day`
    )
    .all(month);

  const profit =
    d
      .prepare(
        `SELECT COALESCE(SUM((si.price - si.cost) * si.qty - si.discount), 0) AS p
         FROM sale_items si JOIN sales s ON s.id = si.sale_id
         WHERE strftime('%Y-%m', s.created_at)=?`
      )
      .get(month).p || 0;

  return { month, summary, byDay, profit: +profit.toFixed(2) };
}

function profitLoss({ from, to } = {}) {
  const d = db.get();
  from = from || new Date().toISOString().slice(0, 10);
  to = to || new Date().toISOString().slice(0, 10);
  const sales = d
    .prepare(
      `SELECT COALESCE(SUM(total),0) AS revenue,
              COALESCE(SUM(vat_total),0) AS vat,
              COALESCE(SUM(discount),0) AS discount
       FROM sales WHERE date(created_at) BETWEEN ? AND ?`
    )
    .get(from, to);
  const cogs =
    d
      .prepare(
        `SELECT COALESCE(SUM(si.cost * si.qty),0) AS x
         FROM sale_items si JOIN sales s ON s.id = si.sale_id
         WHERE date(s.created_at) BETWEEN ? AND ?`
      )
      .get(from, to).x || 0;
  const profit = +(sales.revenue - sales.vat - cogs).toFixed(2);
  return { from, to, ...sales, cogs: +cogs.toFixed(2), profit };
}

// STAFF

function listStaff() {
  return db.get().prepare('SELECT * FROM staff WHERE active=1 ORDER BY name').all();
}

function upsertStaff(s) {
  const d = db.get();
  if (s.id) {
    d.prepare(
      `UPDATE staff SET name=?, role=?, phone=?, email=?, monthly_salary=?, hourly_rate=?, hire_date=?, active=? WHERE id=?`
    ).run(
      s.name,
      s.role || null,
      s.phone || null,
      s.email || null,
      +s.monthly_salary || 0,
      +s.hourly_rate || 0,
      s.hire_date || null,
      s.active ? 1 : 0,
      s.id
    );
    return d.prepare('SELECT * FROM staff WHERE id=?').get(s.id);
  } else {
    const r = d
      .prepare(
        `INSERT INTO staff (name, role, phone, email, monthly_salary, hourly_rate, hire_date, active) VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
      )
      .run(
        s.name,
        s.role || null,
        s.phone || null,
        s.email || null,
        +s.monthly_salary || 0,
        +s.hourly_rate || 0,
        s.hire_date || null
      );
    return d.prepare('SELECT * FROM staff WHERE id=?').get(r.lastInsertRowid);
  }
}

function deleteStaff(id) {
  db.get().prepare('UPDATE staff SET active=0 WHERE id=?').run(id);
  return { ok: true };
}

function markAttendance({ staff_id, date, status, hours, note }) {
  db.get()
    .prepare(
      `INSERT INTO attendance (staff_id, date, status, hours, note) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(staff_id, date) DO UPDATE SET status=excluded.status, hours=excluded.hours, note=excluded.note`
    )
    .run(staff_id, date, status || 'present', +hours || 0, note || null);
  return { ok: true };
}

function listAttendance({ staff_id, from, to } = {}) {
  const d = db.get();
  const params = [];
  let where = '1=1';
  if (staff_id) {
    where += ' AND staff_id=?';
    params.push(staff_id);
  }
  if (from) {
    where += ' AND date >= ?';
    params.push(from);
  }
  if (to) {
    where += ' AND date <= ?';
    params.push(to);
  }
  return d
    .prepare(
      `SELECT a.*, s.name AS staff_name FROM attendance a JOIN staff s ON s.id = a.staff_id WHERE ${where} ORDER BY date DESC`
    )
    .all(...params);
}

function calculateSalary({ staff_id, ym }) {
  const d = db.get();
  const staff = d.prepare('SELECT * FROM staff WHERE id=?').get(staff_id);
  if (!staff) return null;
  const month = ym || new Date().toISOString().slice(0, 7);
  const rows = d
    .prepare(
      `SELECT status, hours FROM attendance WHERE staff_id=? AND strftime('%Y-%m', date)=?`
    )
    .all(staff_id, month);
  const present = rows.filter((r) => r.status === 'present').length;
  const absent = rows.filter((r) => r.status === 'absent').length;
  const halfDays = rows.filter((r) => r.status === 'half').length;
  const leave = rows.filter((r) => r.status === 'leave').length;
  const hoursTotal = rows.reduce((sum, r) => sum + (+r.hours || 0), 0);

  let salary = 0;
  if (staff.hourly_rate > 0) {
    salary = hoursTotal * staff.hourly_rate;
  } else {
    const workedDays = present + halfDays * 0.5;
    const monthlyDays = 26;
    salary = (staff.monthly_salary / monthlyDays) * workedDays;
  }

  return {
    staff,
    month,
    present,
    absent,
    halfDays,
    leave,
    hoursTotal: +hoursTotal.toFixed(2),
    salary: +salary.toFixed(2),
  };
}

function registerHandlers(ipcMain) {
  ipcMain.handle('settings:get', () => getSettings());
  ipcMain.handle('settings:save', (_e, d) => saveSettings(d));

  ipcMain.handle('products:list', (_e, q) => listProducts(q));
  ipcMain.handle('products:byBarcode', (_e, b) => getProductByBarcode(b));
  ipcMain.handle('products:upsert', (_e, p) => upsertProduct(p));
  ipcMain.handle('products:delete', (_e, id) => deleteProduct(id));
  ipcMain.handle('products:lowStock', () => lowStockProducts());
  ipcMain.handle('products:stockReport', () => stockReport());

  ipcMain.handle('customers:list', (_e, q) => listCustomers(q));
  ipcMain.handle('customers:upsert', (_e, c) => upsertCustomer(c));
  ipcMain.handle('customers:delete', (_e, id) => deleteCustomer(id));
  ipcMain.handle('customers:ledger', (_e, id) => customerLedger(id));
  ipcMain.handle('customers:payment', (_e, d) => addCustomerPayment(d));
  ipcMain.handle('customers:reminder', (_e, id) => sendCreditReminder(id));

  ipcMain.handle('sales:create', (_e, s) => createSale(s));
  ipcMain.handle('sales:get', (_e, id) => getSale(id));
  ipcMain.handle('sales:list', (_e, f) => listSales(f));
  ipcMain.handle('sales:print', (_e, id) => doPrintReceipt(id));

  ipcMain.handle('reports:daily', (_e, d) => dailyReport(d));
  ipcMain.handle('reports:monthly', (_e, m) => monthlyReport(m));
  ipcMain.handle('reports:pl', (_e, r) => profitLoss(r));

  ipcMain.handle('staff:list', () => listStaff());
  ipcMain.handle('staff:upsert', (_e, s) => upsertStaff(s));
  ipcMain.handle('staff:delete', (_e, id) => deleteStaff(id));
  ipcMain.handle('staff:attendance', (_e, a) => markAttendance(a));
  ipcMain.handle('staff:attendanceList', (_e, f) => listAttendance(f));
  ipcMain.handle('staff:salary', (_e, d) => calculateSalary(d));
}

module.exports = { registerHandlers };
