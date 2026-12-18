import { z } from 'zod';
import { type CustomerOrder, money } from '../../src/shared/contracts.js';
import { now } from './platform.js';

export type EmailContext = { origin: string; support: string };
const entities: Record<string,string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = (text: unknown) => String(text ?? '').replace(/[&<>"']/g, character => entities[character]);

function imageUrl(media: string | undefined, origin: string) {
  if (!media) return undefined;
  try {
    const url = new URL(media, origin);
    if (url.protocol === 'https:' && (media.startsWith('/media/') || ['firebasestorage.googleapis.com','res.cloudinary.com'].includes(url.hostname)) && !url.username && !url.password) return url.href;
  } catch { /* Omit an invalid image without delaying the order. */ }
  return undefined;
}
function layout(title: string, intro: string, content: string, button: string, link: string) {
  return '<!doctype html><html lang="en"><body style="margin:0;background:#eeece4;color:#111;font-family:Arial,sans-serif">' +
    '<main style="max-width:640px;margin:auto;padding:28px 20px"><header style="background:#080808;color:#f4f1ea;padding:22px;border-bottom:4px solid #d7ff00;font-size:20px;font-weight:bold">AUREN WEAR</header>' +
    '<section style="background:#fff;padding:24px"><h1 style="margin:0 0 14px;font-size:28px;line-height:1.1">' + escape(title) + '</h1><p>' + escape(intro) + '</p>' + content +
    '<p style="margin:26px 0 0"><a href="' + escape(link) + '" style="display:inline-block;background:#d7ff00;color:#080808;text-decoration:none;font-weight:bold;padding:12px 16px">' + escape(button) + '</a></p></section></main></body></html>';
}
function body(order: CustomerOrder, context: EmailContext, admin: boolean) {
  const amount = (minor: number) => money(minor, order.currency);
  const charges = [
    ['Subtotal',amount(order.subtotal)], ['Discount',amount(order.discount)], ['Shipping',amount(order.shipping)],
    ['Tax',amount(order.tax)], ['Total',amount(order.total)]
  ];
  const address = order.address;
  const shipping = [address.name,address.line1,address.line2,[address.city,address.region,address.postalCode].filter(Boolean).join(', '),address.country,address.phone].filter(Boolean);
  const payment = 'Cash on Delivery · ' + (order.paymentStatus === 'paid' ? 'paid' : 'payment due on delivery');
  const products = order.lines.map(line => {
    const image = imageUrl(line.media, context.origin);
    const variation = line.size + ' / ' + line.color + ' × ' + line.quantity;
    return { text: line.name + ' · ' + variation + ' · ' + amount(line.unitPrice) + ' each · ' + amount(line.total),
      html: '<tr><td style="padding:12px 4px;border-bottom:1px solid #ddd">' + (image ? '<img alt="" width="42" style="vertical-align:middle;margin-right:10px" src="' + escape(image) + '">' : '') +
      '<strong>' + escape(line.name) + '</strong><br><small>' + escape(variation + ' · ' + amount(line.unitPrice) + ' each') + '</small></td>' +
      '<td style="padding:12px 4px;text-align:right;border-bottom:1px solid #ddd">' + escape(amount(line.total)) + '</td></tr>' };
  });
  const summary = charges.map(([name,value]) => '<tr><td>' + escape(name) + '</td><td style="text-align:right">' + escape(value) + '</td></tr>').join('');
  const support = z.email().safeParse(context.support).success && !context.support.endsWith('.example') ? context.support : '';
  const title = (admin ? 'New order received' : 'Order confirmed') + ' · #' + order.number;
  const intro = admin ? 'Placed ' + order.createdAt + ' by ' + address.name + ' (' + order.email + ').' : 'Hi ' + address.name + ', your order is confirmed.';
  const button = admin ? 'Open admin order' : 'Track your order';
  const link = new URL(admin ? '/admin/orders/' + order._id : '/track-order?number=' + order.number, context.origin).href;
  const content = '<table style="width:100%;border-collapse:collapse" aria-label="Items">' + products.map(item => item.html).join('') + '</table>' +
    '<table style="width:100%;margin:16px 0" aria-label="Totals">' + summary + '</table><p>' + escape(payment) + '</p>' +
    '<h2 style="font-size:16px">Standard delivery</h2><p>' + shipping.map(escape).join('<br>') + '</p>' +
    (support ? '<p>Questions? <a href="mailto:' + escape(support) + '">' + escape(support) + '</a></p>' : '<p>Questions? <a href="' + escape(new URL('/contact',context.origin).href) + '">Contact the studio</a></p>');
  return {
    subject: (admin ? 'New Order Received' : 'Order Confirmed') + ' — AUREN WEAR #' + order.number,
    text: ['AUREN WEAR',title,intro,'',...products.map(item => item.text),'',...charges.map(([label,value]) => label + ': ' + value),payment,'','Standard delivery',...shipping,'',button + ': ' + link,'Support: ' + (support || new URL('/contact',context.origin).href)].join('\n'),
    html: layout(title,intro,content,button,link),
  };
}
export function orderEmail(order: CustomerOrder, recipient: string, context: EmailContext, kind: 'customer' | 'admin', suffix = '') {
  const key = order._id + '-' + kind + '-confirmation' + suffix;
  return { key, data: { to: [recipient], orderId: order._id, kind, createdAt: now(),
    message: { messageId: '<' + key + '@' + new URL(context.origin).hostname + '>', ...body(order,context,kind === 'admin') } } };
}
export function statusEmail(order: CustomerOrder, context: EmailContext) {
  const key = order._id + '-status-' + order.status;
  const link = new URL('/track-order?number=' + order.number, context.origin).href;
  const title = 'Order update · #' + order.number;
  const intro = 'Hi ' + order.address.name + ', your order is now ' + order.status + '.';
  const tracking = order.tracking ? 'Tracking number: ' + order.tracking : '';
  return { key, data: { to: [order.email], orderId: order._id, kind:'status', createdAt: now(), message: {
    messageId: '<' + key + '@' + new URL(context.origin).hostname + '>',
    subject: 'Order Update — AUREN WEAR #' + order.number,
    text: ['AUREN WEAR', title, intro, tracking, link].filter(Boolean).join('\n'),
    html: layout(title,intro,tracking ? '<p>' + escape(tracking) + '</p>' : '', 'Track your order',link),
  } } };
}
