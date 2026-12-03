// src/lib/email.ts — envío de emails transaccionales vía Resend
// Requiere: RESEND_API_KEY, ORDER_NOTIFY_FROM (ej. "FFMATES <no-reply@ffmates.com>"), ORDER_NOTIFY_TO

import type { OrderCustomer } from '@/types';
import { waLink } from './pure';

type OrderItem = { name: string; quantity: number; price: number };

interface OrderPayload {
  id: string;
  items: OrderItem[];
  total: number;
  customer?: OrderCustomer;
}

const box = (title: string, body: string) => `
    <div style="font-family:system-ui,sans-serif;max-width:600px;margin:0 auto;padding:24px;color:#1C1C1C">
      <h2 style="color:#3C503A;margin:0 0 16px">${title}</h2>${body}
    </div>`;

export async function sendOrderEmail({ id, items, total, customer }: OrderPayload): Promise<void> {
  const who = customer?.name
    ? `<p style="margin:0 0 20px">Cliente: <strong>${escape(customer.name)}</strong> · ${customer.delivery === 'retiro' ? 'Retira en persona' : `Envío a ${escape(customer.city ?? '')}`}</p>`
    : '';
  const rows = items
    .map(
      (it) =>
        `<tr>
           <td style="padding:8px;border-bottom:1px solid #eee">${escape(it.name)}</td>
           <td style="padding:8px;border-bottom:1px solid #eee;text-align:center">${it.quantity}</td>
           <td style="padding:8px;border-bottom:1px solid #eee;text-align:right">$${it.price.toLocaleString('es-AR')}</td>
         </tr>`
    )
    .join('');

  const html = `
    <div style="font-family:system-ui,sans-serif;max-width:600px;margin:0 auto;padding:24px;color:#1C1C1C">
      <h2 style="color:#3C503A;margin:0 0 8px">Nuevo pedido en FFMATES</h2>
      <p style="color:#666;margin:0 0 20px">ID: <strong>${escape(id)}</strong></p>${who}
      <table style="width:100%;border-collapse:collapse;margin-bottom:20px">
        <thead>
          <tr style="background:#f0f5ef">
            <th style="padding:8px;text-align:left">Producto</th>
            <th style="padding:8px">Cant.</th>
            <th style="padding:8px;text-align:right">Precio</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      <p style="font-size:18px;text-align:right"><strong>Total: $${total.toLocaleString('es-AR')}</strong></p>
    </div>
  `;

  await sendEmail(`Nuevo pedido FFMATES — #${id.slice(-6)}`, html);
}

/** Productos que quedaron en el umbral de "últimas unidades" o sin stock. */
export async function sendLowStockEmail(products: { name: string; stock: number }[]): Promise<void> {
  if (!products.length) return;
  const li = products.map((p) => `<li style="padding:4px 0">${escape(p.name)}: <strong>${p.stock <= 0 ? 'sin stock' : `quedan ${p.stock}`}</strong></li>`).join('');
  const names = products.map((p) => p.name).join(', ');
  await sendEmail(`Stock bajo: ${names.length > 60 ? names.slice(0, 57) + '…' : names}`, box('Hay que reponer', `<ul style="padding-left:18px">${li}</ul>`));
}

/** El producto volvió a tener stock y hay gente esperando el aviso. */
export async function sendWaitlistEmail(product: { name: string; href: string }, phones: string[]): Promise<void> {
  if (!phones.length) return;
  const text = encodeURIComponent(`¡Hola! Te escribimos de FFMates: volvió a entrar ${product.name}. ${product.href}`);
  const li = phones.map((p) => `<li style="padding:4px 0"><a href="${waLink(p)}?text=${text}">${escape(p)}</a></li>`).join('');
  await sendEmail(`Volvió ${product.name}: ${phones.length} persona(s) esperando`, box(`Volvió ${escape(product.name)}`, `<p>Tocá cada número para avisarle por WhatsApp:</p><ul style="padding-left:18px">${li}</ul>`));
}

async function sendEmail(subject: string, html: string): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.ORDER_NOTIFY_FROM;
  const to = process.env.ORDER_NOTIFY_TO;
  if (!key || !from || !to) {
    console.warn('[email] Resend no configurado — salteando envío');
    return;
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to,
        subject,
        html,
      }),
    });
    if (!res.ok) {
      console.error('[email] Resend error', res.status, await res.text());
    }
  } catch (err) {
    console.error('[email] Resend fallo', err);
  }
}

function escape(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
