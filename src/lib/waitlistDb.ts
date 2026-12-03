import { getDb } from './mongodb';
import { sendWaitlistEmail } from './email';

export type WaitlistEntry = { productId: string; phone: string; createdAt: string };

export async function waitlistCol() {
  return (await getDb()).collection<WaitlistEntry>('waitlist');
}

const SITE_URL = 'https://tienda-mates.vercel.app';

/** El producto volvió a tener stock: le manda al dueño los números para avisar. La lista queda hasta que la borra en el admin. */
export async function notifyRestock(product: { id: string; name: string; href?: string }): Promise<void> {
  try {
    const entries = await (await waitlistCol()).find({ productId: product.id }).toArray();
    await sendWaitlistEmail({ name: product.name, href: `${SITE_URL}/producto/${product.href || product.id}` }, entries.map((e) => e.phone));
  } catch (e) {
    console.error('[waitlist] aviso de reposición', e);
  }
}
