const { BrowserWindow } = require('electron');

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function money(n, cur = '€') {
  return `${cur}${(+n || 0).toFixed(2)}`;
}

function receiptHtml(settings, sale) {
  const cur = settings.currency || '€';
  const date = new Date(sale.created_at).toLocaleString('en-GB');
  const itemRows = (sale.items || [])
    .map(
      (it) => `
      <tr>
        <td class="l">${esc(it.name)}<br><span class="sm">${it.qty} × ${money(it.price, cur)}</span></td>
        <td class="r">${money(it.line_total, cur)}</td>
      </tr>`
    )
    .join('');

  return `<!doctype html>
<html><head><meta charset="utf-8"/>
<title>Receipt ${esc(sale.receipt_no)}</title>
<style>
  @page { size: 80mm auto; margin: 0; }
  html, body { margin:0; padding:0; }
  body { width: 76mm; font-family: 'Consolas', 'Courier New', monospace; font-size: 12px; color:#000; padding: 4mm; }
  h1 { font-size: 16px; margin: 0 0 2mm 0; text-align:center; }
  .sm { font-size: 10px; color:#444; }
  .center { text-align:center; }
  .l { text-align:left; }
  .r { text-align:right; }
  table { width: 100%; border-collapse: collapse; }
  td { padding: 1mm 0; vertical-align: top; }
  .hr { border-top: 1px dashed #000; margin: 2mm 0; }
  .tot td { font-weight: bold; font-size: 13px; }
  .footer { margin-top: 3mm; text-align:center; font-size: 11px; }
</style></head>
<body>
  <h1>${esc(settings.shop_name || 'ShopDesk')}</h1>
  <div class="center sm">
    ${esc(settings.address || '')}<br>
    ${settings.phone ? 'Tel: ' + esc(settings.phone) + '<br>' : ''}
    ${settings.vat_id ? 'VAT: ' + esc(settings.vat_id) : ''}
  </div>
  <div class="hr"></div>
  <div class="sm">
    Receipt: <b>${esc(sale.receipt_no)}</b><br>
    Date: ${esc(date)}<br>
    ${sale.cashier ? 'Cashier: ' + esc(sale.cashier) + '<br>' : ''}
    ${sale.customer ? 'Customer: ' + esc(sale.customer.name) + '<br>' : ''}
  </div>
  <div class="hr"></div>
  <table>${itemRows}</table>
  <div class="hr"></div>
  <table>
    <tr><td class="l">Subtotal</td><td class="r">${money(sale.subtotal, cur)}</td></tr>
    ${sale.discount ? `<tr><td class="l">Discount</td><td class="r">-${money(sale.discount, cur)}</td></tr>` : ''}
    <tr><td class="l">VAT</td><td class="r">${money(sale.vat_total, cur)}</td></tr>
    <tr class="tot"><td class="l">TOTAL</td><td class="r">${money(sale.total, cur)}</td></tr>
    <tr><td class="l">Paid (${esc(sale.payment_method)})</td><td class="r">${money(sale.paid, cur)}</td></tr>
    ${sale.credit > 0 ? `<tr><td class="l">Credit</td><td class="r">${money(sale.credit, cur)}</td></tr>` : ''}
  </table>
  <div class="hr"></div>
  <div class="footer">${esc(settings.receipt_footer || 'Thank you!')}</div>
</body></html>`;
}

async function printReceipt(parentWindow, settings, sale) {
  const html = receiptHtml(settings, sale);
  const win = new BrowserWindow({
    show: false,
    width: 320,
    height: 800,
    webPreferences: { sandbox: true },
  });
  try {
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    await new Promise((resolve, reject) => {
      win.webContents.print(
        {
          silent: false,
          printBackground: true,
          pageSize: { width: 80000, height: 297000 },
          margins: { marginType: 'none' },
        },
        (success, failureReason) => {
          if (success) resolve();
          else reject(new Error(failureReason || 'print failed'));
        }
      );
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    if (!win.isDestroyed()) win.destroy();
  }
}

module.exports = { printReceipt, receiptHtml };
