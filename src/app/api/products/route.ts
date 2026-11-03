import { NextResponse } from 'next/server';
import { getStoreNested } from '@/lib/productsDb';

// ISR: se regenera cada 30 s o al instante cuando el admin llama revalidatePath('/api/products').
export const revalidate = 30;

export async function GET() {
  return NextResponse.json(await getStoreNested(), {
    headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=120' },
  });
}
