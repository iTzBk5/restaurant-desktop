import type { OrderRecord } from '../../shared/api'

export function formatReceiptHtml(order: OrderRecord): string {
  const date = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(order.createdAt)
  )
  const esc = (value: string): string =>
    value.replace(
      /[&<>"']/g,
      (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!
    )
  const money = (minor: number): string => `${(minor / 100).toFixed(2)} DZD`
  const lines = order.items
    .map(
      (item) =>
        `<div class="line"><span>${item.quantity} × ${esc(item.nameSnapshot)}${item.modifiers.length ? `<small>${item.modifiers.map((m) => esc(m.nameSnapshot)).join(', ')}</small>` : ''}${item.notes ? `<small>${esc(item.notes)}</small>` : ''}</span><b>${money(item.lineTotalMinor)}</b></div>`
    )
    .join('')
  const payments = order.payment.payments
    .map(
      (payment) =>
        `<div class="line"><span>${esc(payment.method)}${payment.reference ? ` · ${esc(payment.reference)}` : ''}</span><b>${money(payment.amountMinor)}</b></div>${payment.method === 'CASH' && payment.tenderedMinor !== null ? `<div class="line"><span>Cash received</span><b>${money(payment.tenderedMinor)}</b></div><div class="line"><span>Change returned</span><b>${money(payment.changeMinor)}</b></div>` : ''}${payment.refundedMinor ? `<div class="line"><span>Refunded</span><b>− ${money(payment.refundedMinor)}</b></div>` : ''}`
    )
    .join('')
  return `<!doctype html><html><head><meta charset="utf-8"><title>Receipt ${esc(order.orderNumber)}</title><style>
    *{box-sizing:border-box}body{font:12px/1.45 Arial,sans-serif;color:#111;margin:0 auto;padding:18px;width:78mm}h1{font-size:19px;text-align:center;margin:0}header{text-align:center;border-bottom:1px dashed #555;padding-bottom:10px;margin-bottom:10px}header p{margin:3px 0}.meta{margin:8px 0}.line{display:flex;justify-content:space-between;gap:10px;padding:4px 0}.line small{display:block;color:#444}.totals{border-top:1px dashed #555;margin-top:8px;padding-top:6px}.grand{font-size:15px;font-weight:bold;border-top:1px solid #111;margin-top:5px;padding-top:7px}.muted{text-align:center;margin-top:13px}@media print{body{width:72mm;padding:2mm}}
  </style></head><body><header><h1>Restaurant</h1><p>Customer receipt</p></header><div class="meta"><b>${esc(order.orderNumber)}</b><br>${date}<br>${esc(order.type.replace('_', ' '))}${order.tableName ? ` · ${esc(order.tableName)}` : ''}${order.customerName ? `<br>${esc(order.customerName)}` : ''}${order.customerPhone ? `<br>${esc(order.customerPhone)}` : ''}</div>${lines}<div class="totals"><div class="line"><span>Subtotal</span><b>${money(order.subtotalMinor)}</b></div>${order.discountMinor ? `<div class="line"><span>Discount</span><b>− ${money(order.discountMinor)}</b></div>` : ''}${order.taxMinor ? `<div class="line"><span>Tax</span><b>${money(order.taxMinor)}</b></div>` : ''}<div class="line grand"><span>Total</span><b>${money(order.totalMinor)}</b></div></div><h3>Payments</h3>${payments || '<div class="line"><span>No payments recorded</span></div>'}<div class="line"><span>Remaining balance</span><b>${money(order.payment.dueMinor)}</b></div><p class="muted">Thank you</p></body></html>`
}
