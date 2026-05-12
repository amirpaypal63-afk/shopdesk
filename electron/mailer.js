const nodemailer = require('nodemailer');

async function sendCreditReminderEmail(settings, ledger) {
  const { customer, balance, sales } = ledger;
  if (!customer.email) return { ok: false, error: 'Customer has no email' };
  if (!settings.smtp_host || !settings.smtp_user) {
    return { ok: false, error: 'SMTP not configured (Settings)' };
  }
  const transporter = nodemailer.createTransport({
    host: settings.smtp_host,
    port: +settings.smtp_port || 587,
    secure: +settings.smtp_port === 465,
    auth: { user: settings.smtp_user, pass: settings.smtp_pass },
  });

  const cur = settings.currency || '€';
  const recent = (sales || [])
    .filter((s) => s.credit > 0)
    .slice(0, 8)
    .map(
      (s) =>
        `  • ${s.receipt_no}  —  ${cur}${(+s.credit).toFixed(2)}  (${new Date(s.created_at).toLocaleDateString('en-GB')})`
    )
    .join('\n');

  const text = `Dear ${customer.name},

This is a friendly reminder from ${settings.shop_name || 'our shop'} regarding your outstanding balance.

Current balance: ${cur}${balance.toFixed(2)}

Recent open sales:
${recent || '  (no detail)'}

Please settle at your earliest convenience.

Thank you,
${settings.shop_name || 'ShopDesk'}
${settings.phone || ''}`;

  try {
    await transporter.sendMail({
      from: settings.smtp_from || settings.smtp_user,
      to: customer.email,
      subject: `Outstanding balance reminder — ${settings.shop_name || 'ShopDesk'}`,
      text,
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

module.exports = { sendCreditReminderEmail };
