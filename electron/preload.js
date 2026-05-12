const { contextBridge, ipcRenderer } = require('electron');

const invoke = (channel, payload) => ipcRenderer.invoke(channel, payload);

contextBridge.exposeInMainWorld('api', {
  // Settings
  getSettings: () => invoke('settings:get'),
  saveSettings: (data) => invoke('settings:save', data),

  // Products / Inventory
  listProducts: (q) => invoke('products:list', q),
  getProductByBarcode: (barcode) => invoke('products:byBarcode', barcode),
  upsertProduct: (p) => invoke('products:upsert', p),
  deleteProduct: (id) => invoke('products:delete', id),
  lowStockProducts: () => invoke('products:lowStock'),
  stockReport: () => invoke('products:stockReport'),

  // Customers
  listCustomers: (q) => invoke('customers:list', q),
  upsertCustomer: (c) => invoke('customers:upsert', c),
  deleteCustomer: (id) => invoke('customers:delete', id),
  customerLedger: (id) => invoke('customers:ledger', id),
  addCustomerPayment: (data) => invoke('customers:payment', data),
  sendCreditReminder: (id) => invoke('customers:reminder', id),

  // Sales
  createSale: (sale) => invoke('sales:create', sale),
  listSales: (filter) => invoke('sales:list', filter),
  getSale: (id) => invoke('sales:get', id),
  printReceipt: (id) => invoke('sales:print', id),

  // Reports
  dailyReport: (date) => invoke('reports:daily', date),
  monthlyReport: (ym) => invoke('reports:monthly', ym),
  profitLoss: (range) => invoke('reports:pl', range),

  // Staff
  listStaff: () => invoke('staff:list'),
  upsertStaff: (s) => invoke('staff:upsert', s),
  deleteStaff: (id) => invoke('staff:delete', id),
  markAttendance: (a) => invoke('staff:attendance', a),
  listAttendance: (filter) => invoke('staff:attendanceList', filter),
  calculateSalary: (data) => invoke('staff:salary', data),
});
