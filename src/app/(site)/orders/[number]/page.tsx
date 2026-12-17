import OrderTracking from '@/components/site/OrderTracking';
import { getRestaurant } from '@/server/cms';
export const metadata = { title: 'Track Your Order — Moon Grill', robots: { index: false } };
export default async function OrderPage({ params, searchParams }:
  { params: Promise<{ number: string }>; searchParams: Promise<{ phone?: string; placed?: string }> }) {
  const { number } = await params;
  const sp = await searchParams;
  const restaurant = await getRestaurant();
  return (<div className="mx-auto max-w-5xl px-4 py-16">
    <p className="text-xs uppercase tracking-[0.4em] text-gold">Moon Grill</p>
    <h1 className="font-display mt-3 text-5xl">Order Tracking</h1>
    <div className="mt-10">
      <OrderTracking number={decodeURIComponent(number)} phone={sp.phone ?? ''}
        placed={sp.placed === '1'} currency={restaurant?.currency ?? 'PKR'} />
    </div>
  </div>);
}
