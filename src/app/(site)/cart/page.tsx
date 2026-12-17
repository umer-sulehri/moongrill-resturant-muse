import CartView from '@/components/site/CartView';
import { getRestaurant } from '@/server/cms';
export const metadata = { title: 'Your Cart — Moon Grill', robots: { index: false } };
export default async function CartPage() {
  const restaurant = await getRestaurant();
  return (<div className="mx-auto max-w-5xl px-4 py-16">
    <p className="text-xs uppercase tracking-[0.4em] text-gold">Moon Grill</p>
    <h1 className="font-display mt-3 text-5xl">Your Cart</h1>
    <div className="mt-10"><CartView currency={restaurant?.currency ?? 'PKR'} /></div>
  </div>);
}
