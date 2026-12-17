// Moon Grill mobile (Phase 11): customer ordering + staff role app in one
// Expo codebase. State-based navigation; every price/availability decision
// is revalidated by the backend API (project.md §31).
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, Modal, Pressable, RefreshControl,
  ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import { api, imageUrl, money, store, type Branch, type CartLine, type Category,
  type Customer, type MenuItem, type StaffUser } from './src/api';

const C = { bg: '#0d0b09', card: '#1a1611', gold: '#d9b878', text: '#f5efe4', muted: '#a89c88',
  line: '#3a3125', red: '#e0655a', green: '#7fc97f' };
type Screen = 'home' | 'cart' | 'checkout' | 'track' | 'account' | 'reserve' | 'staff';
const NEXT: Record<string, string[]> = { PENDING_CONFIRMATION: ['ACCEPTED', 'CANCELLED'],
  CONFIRMED: ['ACCEPTED', 'CANCELLED'], ACCEPTED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY'], READY: ['OUT_FOR_DELIVERY', 'COMPLETED'], OUT_FOR_DELIVERY: ['COMPLETED'] };
const K_NEXT: Record<string, string> = { NEW: 'ACCEPTED', ACCEPTED: 'PREPARING', PREPARING: 'READY', READY: 'SERVED' };

export default function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branch, setBranch] = useState<Branch | null>(null);
  const [currency, setCurrency] = useState('PKR');
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [cat, setCat] = useState('');
  const [query, setQuery] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [customerToken, setCustomerToken] = useState<string | null>(null);
  const [staff, setStaff] = useState<StaffUser | null>(null);
  const [staffToken, setStaffToken] = useState<string | null>(null);
  const [detail, setDetail] = useState<MenuItem | null>(null);
  const [branchModal, setBranchModal] = useState(false);

  const loadMenu = useCallback(async (b: Branch, q = query, c = cat) => {
    const m = await api.menu(b.id, q, c);
    setCategories(m.categories); setItems(m.items); setCurrency(m.currency);
  }, [query, cat]);

  const boot = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const data = await api.branches();
      setBranches(data.branches); setCurrency(data.currency);
      const saved = await store.get('branch');
      const chosen = data.branches.find((b) => b.id === saved) ?? null;
      if (chosen) { setBranch(chosen); await loadMenu(chosen, '', ''); }
      else setBranchModal(true);
      const ct = await store.get('customer');
      if (ct) { try { const me = await api.customerMe(ct); setCustomer(me.customer); setCustomerToken(ct); }
        catch { await store.del('customer'); } }
      const st = await store.get('staff');
      if (st) { try { setStaff(await api.staffMe(st)); setStaffToken(st); }
        catch { await store.del('staff'); } }
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load.'); }
    setLoading(false);
  }, [loadMenu]);
  useEffect(() => { void boot(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const chooseBranch = async (b: Branch) => {
    if (branch && branch.id !== b.id && cart.length) setCart([]);
    setBranch(b); setBranchModal(false); await store.set('branch', b.id);
    setLoading(true); try { await loadMenu(b, '', ''); setCat(''); setQuery(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'Menu failed.'); } setLoading(false);
  };
  const cartCount = cart.reduce((n, l) => n + l.quantity, 0);
  const cartSubtotal = cart.reduce((n, l) => n + l.unitPrice * l.quantity, 0);

  if (loading && !branch) return <View style={s.center}><ActivityIndicator color={C.gold} size="large" />
    <Text style={s.muted}>Loading Moon Grill…</Text><StatusBar style="light" /></View>;

  return (
    <View style={s.root}>
      <StatusBar style="light" />
      <View style={s.header}>
        <Image source={require('./assets/logo.png')} style={s.logo} resizeMode="contain" />
        <Pressable onPress={() => setBranchModal(true)} style={{ flex: 1 }}>
          <Text style={s.branchName}>{branch?.name ?? 'Select branch'} ▾</Text>
          <Text style={s.muted}>{branch ? `${branch.status.label}` : ''}</Text>
        </Pressable>
        <Pressable onPress={() => setScreen('cart')} style={s.cartBtn}>
          <Text style={s.cartBtnText}>Cart {cartCount ? `(${cartCount})` : ''}</Text></Pressable>
      </View>
      {error ? <View style={s.errorBox}><Text style={s.errorText}>{error}</Text>
        <Pressable onPress={boot}><Text style={s.link}>Retry</Text></Pressable></View> : null}

      {screen === 'home' && branch && (
        <Home branch={branch} categories={categories} items={items} cat={cat} query={query} currency={currency}
          onCat={(c) => { setCat(c); void loadMenu(branch, query, c); }}
          onQuery={(q) => { setQuery(q); }}
          onSearch={() => void loadMenu(branch)}
          onItem={setDetail} refreshing={loading} onRefresh={boot} />
      )}
      {screen === 'cart' && <Cart cart={cart} setCart={setCart} currency={currency}
        onCheckout={() => setScreen('checkout')} onContinue={() => setScreen('home')} />}
      {screen === 'checkout' && branch && <Checkout branch={branch} cart={cart} currency={currency}
        customer={customer} token={customerToken}
        onDone={() => { setCart([]); setScreen('track'); }} />}
      {screen === 'track' && <Track />}
      {screen === 'reserve' && branch && <Reserve branch={branch} customer={customer} token={customerToken} />}
      {screen === 'account' && <Account customer={customer} token={customerToken}
        onAuth={(c, t) => { setCustomer(c); setCustomerToken(t); }}
        onLogout={() => { setCustomer(null); setCustomerToken(null); }} />}
      {screen === 'staff' && <Staff staff={staff} token={staffToken} branch={branch} items={items}
        onAuth={(u, t) => { setStaff(u); setStaffToken(t); }}
        onLogout={() => { setStaff(null); setStaffToken(null); }} />}

      <View style={s.tabs}>
        {([['home', 'Menu'], ['reserve', 'Reserve'], ['track', 'Track'], ['account', 'Account'], ['staff', 'Staff']] as [Screen, string][])
          .map(([key, label]) => (
            <Pressable key={key} onPress={() => setScreen(key)} style={s.tab}>
              <Text style={[s.tabText, screen === key && s.tabActive]}>{label}</Text></Pressable>))}
      </View>

      <Modal visible={branchModal} animationType="slide" transparent>
        <View style={s.modalWrap}><View style={s.modal}>
          <Image source={require('./assets/logo.png')} style={s.modalLogo} resizeMode="contain" />
          <Text style={s.h1}>Choose your branch</Text>
          {branches.map((b) => (
            <Pressable key={b.id} style={s.branchCard} onPress={() => void chooseBranch(b)}>
              <Text style={s.h2}>{b.name}</Text>
              <Text style={s.muted}>{[b.address, b.city].filter(Boolean).join(', ') || 'Address in admin'}</Text>
              <Text style={{ color: b.isAcceptingOrders ? C.green : C.red }}>
                {b.status.label}</Text>
            </Pressable>))}
          {branch ? <Pressable onPress={() => setBranchModal(false)}><Text style={s.link}>Cancel</Text></Pressable> : null}
        </View></View>
      </Modal>

      {detail && <ProductModal item={detail} currency={currency} onClose={() => setDetail(null)}
        onAdd={(line) => { setCart((c) => [...c, line]); setDetail(null); }} />}
      {cartCount > 0 && screen === 'home' && (
        <Pressable style={s.floatingCart} onPress={() => setScreen('cart')}>
          <Text style={s.floatingText}>View cart · {cartCount} items · {money(cartSubtotal, currency)}</Text>
        </Pressable>)}
    </View>
  );
}

function Home(p: { branch: Branch; categories: Category[]; items: MenuItem[]; cat: string; query: string;
  currency: string; onCat: (c: string) => void; onQuery: (q: string) => void; onSearch: () => void;
  onItem: (i: MenuItem) => void; refreshing: boolean; onRefresh: () => void }) {
  return (
    <FlatList data={p.items} keyExtractor={(i) => i.id}
      refreshControl={<RefreshControl refreshing={p.refreshing} onRefresh={p.onRefresh} tintColor={C.gold} />}
      ListHeaderComponent={<View>
        <Text style={s.h1}>Moon Grill</Text>
        <Text style={s.muted}>{p.branch.name} · ready in ~{p.branch.prepMinutes} min</Text>
        <View style={s.row}>
          <TextInput style={[s.input, { flex: 1 }]} placeholder="Search dishes…" placeholderTextColor={C.muted}
            value={p.query} onChangeText={p.onQuery} onSubmitEditing={p.onSearch} returnKeyType="search" />
          <Pressable style={s.btn} onPress={p.onSearch}><Text style={s.btnText}>Search</Text></Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 10 }}>
          <Pressable style={[s.chip, !p.cat && s.chipOn]} onPress={() => p.onCat('')}>
            <Text style={s.chipText}>All</Text></Pressable>
          {p.categories.map((c) => (
            <Pressable key={c.id} style={[s.chip, p.cat === c.slug && s.chipOn]} onPress={() => p.onCat(c.slug)}>
              <Text style={s.chipText}>{c.name}</Text></Pressable>))}
        </ScrollView>
      </View>}
      ListEmptyComponent={<Text style={s.muted}>No dishes found for this branch.</Text>}
      renderItem={({ item }) => (
        <Pressable style={s.card} onPress={() => p.onItem(item)}>
          {imageUrl(item.imagePath) ? <Image source={{ uri: imageUrl(item.imagePath)! }} style={s.food} /> : null}
          <View style={{ flex: 1, padding: 12 }}>
            <Text style={s.h2}>{item.name}{item.isFeatured ? ' ★' : ''}</Text>
            <Text style={s.muted} numberOfLines={2}>{item.description ?? item.category.name}</Text>
            <Text style={s.price}>{money(item.price, p.currency)}
              {item.compareAtPrice ? <Text style={s.strike}>  {money(item.compareAtPrice, p.currency)}</Text> : null}</Text>
            {!item.availability.available ? <Text style={{ color: C.red }}>{item.availability.reason ?? 'Unavailable'}</Text> : null}
          </View>
        </Pressable>)} />
  );
}

function ProductModal(p: { item: MenuItem; currency: string; onClose: () => void; onAdd: (l: CartLine) => void }) {
  const [variant, setVariant] = useState(p.item.variants.find((v) => v.isDefault) ?? p.item.variants[0] ?? null);
  const [addons, setAddons] = useState<string[]>([]);
  const [qty, setQty] = useState(1);
  const [notes, setNotes] = useState('');
  const addonPrice = p.item.addOnGroups.flatMap((g) => g.addOns)
    .filter((a) => addons.includes(a.id)).reduce((n, a) => n + Number(a.price), 0);
  const unit = Number(variant?.price ?? p.item.price) + addonPrice;
  const add = () => {
    for (const g of p.item.addOnGroups) {
      const n = g.addOns.filter((a) => addons.includes(a.id)).length;
      if (n < g.minSelections || (g.isRequired && n === 0))
        return Alert.alert(g.name, `Please choose at least ${Math.max(g.minSelections, g.isRequired ? 1 : 0)}.`);
      if (g.maxSelections && n > g.maxSelections)
        return Alert.alert(g.name, `Choose at most ${g.maxSelections}.`);
    }
    p.onAdd({ menuItemId: p.item.id, name: p.item.name, quantity: qty,
      variantId: variant?.id ?? null, variantName: variant?.name ?? null, addOnIds: addons,
      addOnNames: p.item.addOnGroups.flatMap((g) => g.addOns).filter((a) => addons.includes(a.id)).map((a) => a.name),
      notes: notes || null, unitPrice: unit });
  };
  return (
    <Modal visible animationType="slide" transparent>
      <View style={s.modalWrap}><ScrollView style={s.modal}>
        {imageUrl(p.item.imagePath) ? <Image source={{ uri: imageUrl(p.item.imagePath)! }} style={s.hero} /> : null}
        <Text style={s.h1}>{p.item.name}</Text>
        <Text style={s.muted}>{p.item.description}</Text>
        {p.item.ingredients ? <Text style={s.muted}>Ingredients: {p.item.ingredients}</Text> : null}
        {p.item.allergens ? <Text style={s.muted}>Allergens: {p.item.allergens}</Text> : null}
        {p.item.variants.length > 0 && <><Text style={s.h2}>Size</Text>
          {p.item.variants.map((v) => (
            <Pressable key={v.id} style={s.option} onPress={() => setVariant(v)}>
              <Text style={s.text}>{variant?.id === v.id ? '◉' : '○'} {v.name}</Text>
              <Text style={s.price}>{money(Number(v.price), p.currency)}</Text></Pressable>))}</>}
        {p.item.addOnGroups.map((g) => <View key={g.id}>
          <Text style={s.h2}>{g.name}{g.isRequired ? ' (required)' : ''}</Text>
          {g.addOns.map((a) => (
            <Pressable key={a.id} style={s.option} onPress={() =>
              setAddons((x) => x.includes(a.id) ? x.filter((i) => i !== a.id) : [...x, a.id])}>
              <Text style={s.text}>{addons.includes(a.id) ? '☑' : '☐'} {a.name}</Text>
              <Text style={s.price}>+{money(Number(a.price), p.currency)}</Text></Pressable>))}
        </View>)}
        <TextInput style={s.input} placeholder="Special cooking instructions" placeholderTextColor={C.muted}
          value={notes} onChangeText={setNotes} />
        <View style={s.row}>
          <Pressable style={s.qtyBtn} onPress={() => setQty(Math.max(1, qty - 1))}><Text style={s.text}>−</Text></Pressable>
          <Text style={s.h2}>{qty}</Text>
          <Pressable style={s.qtyBtn} onPress={() => setQty(qty + 1)}><Text style={s.text}>+</Text></Pressable>
        </View>
        <Pressable style={s.btn} onPress={add} disabled={!p.item.availability.available}>
          <Text style={s.btnText}>{p.item.availability.available
            ? `Add to cart · ${money(unit * qty, p.currency)}` : 'Unavailable'}</Text></Pressable>
        <Pressable onPress={p.onClose}><Text style={s.link}>Close</Text></Pressable>
      </ScrollView></View>
    </Modal>
  );
}

function Cart(p: { cart: CartLine[]; setCart: (c: CartLine[]) => void; currency: string;
  onCheckout: () => void; onContinue: () => void }) {
  if (!p.cart.length) return <View style={s.center}><Text style={s.h1}>Your cart is empty</Text>
    <Pressable style={s.btn} onPress={p.onContinue}><Text style={s.btnText}>Browse menu</Text></Pressable></View>;
  return <ScrollView style={s.page}><Text style={s.h1}>Your order</Text>
    {p.cart.map((l, i) => <View key={i} style={s.card}><View style={{ flex: 1, padding: 12 }}>
      <Text style={s.h2}>{l.name}{l.variantName ? ` · ${l.variantName}` : ''}</Text>
      {l.addOnNames.length ? <Text style={s.muted}>+ {l.addOnNames.join(', ')}</Text> : null}
      {l.notes ? <Text style={s.muted}>“{l.notes}”</Text> : null}
      <View style={s.row}>
        <Pressable style={s.qtyBtn} onPress={() => p.setCart(p.cart.map((x, j) =>
          j === i ? { ...x, quantity: Math.max(1, x.quantity - 1) } : x))}><Text style={s.text}>−</Text></Pressable>
        <Text style={s.text}>{l.quantity}</Text>
        <Pressable style={s.qtyBtn} onPress={() => p.setCart(p.cart.map((x, j) =>
          j === i ? { ...x, quantity: x.quantity + 1 } : x))}><Text style={s.text}>+</Text></Pressable>
        <Pressable onPress={() => p.setCart(p.cart.filter((_, j) => j !== i))}>
          <Text style={{ color: C.red }}>Remove</Text></Pressable>
      </View></View>
      <Text style={[s.price, { padding: 12 }]}>{money(l.unitPrice * l.quantity, p.currency)}</Text></View>)}
    <Pressable style={s.btn} onPress={p.onCheckout}><Text style={s.btnText}>Checkout</Text></Pressable>
    <Pressable onPress={p.onContinue}><Text style={s.link}>Continue shopping</Text></Pressable>
  </ScrollView>;
}

function Checkout(p: { branch: Branch; cart: CartLine[]; currency: string;
  customer: Customer | null; token: string | null; onDone: () => void }) {
  const [service, setService] = useState<'DELIVERY' | 'PICKUP' | 'DINE_IN'>(
    p.branch.deliveryEnabled ? 'DELIVERY' : 'PICKUP');
  const [name, setName] = useState(p.customer?.name ?? '');
  const [phone, setPhone] = useState(p.customer?.phone ?? '');
  const [address, setAddress] = useState('');
  const [zoneId, setZoneId] = useState(p.branch.deliveryZones[0]?.id ?? '');
  const [coupon, setCoupon] = useState('');
  const [payment, setPayment] = useState('COD');
  const [totals, setTotals] = useState<Record<string, number> | null>(null);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<{ uri: string; name: string; type: string } | null>(null);
  const [txnRef, setTxnRef] = useState('');
  const lines = p.cart.map((l) => ({ menuItemId: l.menuItemId, quantity: l.quantity,
    variantId: l.variantId, addOnIds: l.addOnIds, notes: l.notes }));
  const body = { service, branchId: p.branch.id, customerName: name, customerPhone: phone, lines,
    couponCode: coupon || null, deliveryZoneId: service === 'DELIVERY' ? zoneId || null : null,
    deliveryAddress: service === 'DELIVERY' ? address : null,
    walkIn: service === 'DINE_IN', paymentMethodChoice: payment,
    transactionReference: txnRef || null,
    idempotencyKey: useMemo(() => `mob-${Date.now()}-${Math.random().toString(36).slice(2)}`, []) };
  const quote = async () => { try { setTotals((await api.quote(body, p.token)).totals); }
    catch (e) { Alert.alert('Quote', e instanceof Error ? e.message : 'Failed'); } };
  useEffect(() => { void quote(); }, [service, zoneId, coupon]); // eslint-disable-line
  const pickReceipt = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (!r.canceled && r.assets[0]) setReceipt({ uri: r.assets[0].uri,
      name: r.assets[0].fileName ?? 'receipt.jpg', type: r.assets[0].mimeType ?? 'image/jpeg' });
  };
  const place = async () => {
    setBusy(true);
    try {
      let receiptToken: string | null = null;
      if ((payment === 'BANK_TRANSFER' || payment === 'QR') && receipt) {
        const form = new FormData();
        form.append('file', { uri: receipt.uri, name: receipt.name, type: receipt.type } as never);
        form.append('branchId', p.branch.id); form.append('method', payment);
        form.append('customerPhone', phone); form.append('transactionReference', txnRef);
        receiptToken = (await api.uploadReceipt(form)).token;
      }
      const order = await api.placeOrder({ ...body, receiptToken }, p.token);
      Alert.alert('Thank you! 🎉', `Order ${order.number}\n${p.branch.name}\nTotal ${money(order.grandTotal, p.currency)}\nPayment: ${order.paymentStatus}`,
        [{ text: 'Track order', onPress: p.onDone }]);
    } catch (e) { Alert.alert('Order', e instanceof Error ? e.message : 'Could not place order.'); }
    setBusy(false);
  };
  const payments = [['COD', 'Cash on Delivery', p.branch.payments.cod],
    ['CASH_AT_RESTAURANT', 'Cash at Restaurant', p.branch.payments.cashAtRestaurant],
    ['BANK_TRANSFER', 'Bank Transfer', p.branch.payments.bankTransfer],
    ['QR', 'QR Payment', p.branch.payments.qr]].filter((x) => x[2]);
  return <ScrollView style={s.page}><Text style={s.h1}>Checkout · {p.branch.name}</Text>
    <View style={s.row}>{(['DELIVERY', 'PICKUP', 'DINE_IN'] as const).map((x) => (
      <Pressable key={x} style={[s.chip, service === x && s.chipOn]} onPress={() => setService(x)}>
        <Text style={s.chipText}>{x.replace('_', ' ')}</Text></Pressable>))}</View>
    <TextInput style={s.input} placeholder="Your name" placeholderTextColor={C.muted} value={name} onChangeText={setName} />
    <TextInput style={s.input} placeholder="Phone" placeholderTextColor={C.muted} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
    {service === 'DELIVERY' && <>
      <TextInput style={s.input} placeholder="Complete delivery address" placeholderTextColor={C.muted}
        value={address} onChangeText={setAddress} multiline />
      {p.branch.deliveryZones.map((z) => <Pressable key={z.id} style={s.option} onPress={() => setZoneId(z.id)}>
        <Text style={s.text}>{zoneId === z.id ? '◉' : '○'} {z.name}</Text>
        <Text style={s.price}>{money(z.fee, p.currency)}</Text></Pressable>)}
    </>}
    {service === 'PICKUP' && <Text style={s.muted}>Collect from {p.branch.name} in ~{p.branch.prepMinutes} minutes.</Text>}
    <TextInput style={s.input} placeholder="Coupon code (optional)" placeholderTextColor={C.muted}
      value={coupon} onChangeText={setCoupon} autoCapitalize="characters" />
    <Text style={s.h2}>Payment</Text>
    {payments.map(([key, label]) => <Pressable key={key as string} style={s.option} onPress={() => setPayment(key as string)}>
      <Text style={s.text}>{payment === key ? '◉' : '○'} {label}</Text></Pressable>)}
    {(payment === 'BANK_TRANSFER' || payment === 'QR') && <View style={s.card}><View style={{ padding: 12 }}>
      <Text style={s.text}>{p.branch.payments.bankName ?? ''} {p.branch.payments.bankAccountTitle ?? ''}</Text>
      <Text style={s.muted}>{p.branch.payments.bankAccountNumber ?? ''} {p.branch.payments.bankIban ?? ''}</Text>
      {p.branch.payments.qrImagePath && imageUrl(p.branch.payments.qrImagePath)
        ? <Image source={{ uri: imageUrl(p.branch.payments.qrImagePath)! }} style={s.qr} /> : null}
      <Text style={s.muted}>Transfer {totals ? money(totals.grandTotal, p.currency) : 'the total'}, upload the receipt — staff will verify it.</Text>
      <Pressable style={s.btn} onPress={pickReceipt}><Text style={s.btnText}>{receipt ? 'Receipt selected ✓' : 'Upload receipt'}</Text></Pressable>
      <TextInput style={s.input} placeholder="Transaction reference (optional)" placeholderTextColor={C.muted}
        value={txnRef} onChangeText={setTxnRef} />
    </View></View>}
    {totals && <View style={{ marginVertical: 12 }}>
      {Object.entries(totals).map(([k, v]) => <View key={k} style={s.option}>
        <Text style={s.muted}>{k}</Text><Text style={s.text}>{money(Number(v), p.currency)}</Text></View>)}
    </View>}
    <Pressable style={s.btn} onPress={quote}><Text style={s.btnText}>Refresh total</Text></Pressable>
    <Pressable style={[s.btn, { backgroundColor: C.gold }]} onPress={place} disabled={busy}>
      <Text style={[s.btnText, { color: '#14100a' }]}>{busy ? 'Placing…' : 'Place order'}</Text></Pressable>
  </ScrollView>;
}

function Track() {
  const [number, setNumber] = useState(''); const [phone, setPhone] = useState('');
  const [order, setOrder] = useState<Record<string, any> | null>(null);
  const go = async () => { try { setOrder(await api.track(number.trim(), phone.trim())); }
    catch (e) { Alert.alert('Track', e instanceof Error ? e.message : 'Not found'); } };
  return <ScrollView style={s.page}><Text style={s.h1}>Track order</Text>
    <TextInput style={s.input} placeholder="Order number" placeholderTextColor={C.muted} value={number} onChangeText={setNumber} />
    <TextInput style={s.input} placeholder="Phone" placeholderTextColor={C.muted} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
    <Pressable style={s.btn} onPress={go}><Text style={s.btnText}>Track</Text></Pressable>
    {order && <View style={s.card}><View style={{ padding: 12 }}>
      <Text style={s.h2}>{order.number} · {order.status}</Text>
      <Text style={s.muted}>{order.branch?.name} · {order.service} · {money(order.grandTotal)}</Text>
      <Text style={s.muted}>Payment: {order.paymentStatus} ({order.paymentVerificationStatus})</Text>
      {(order.items as any[]).map((i, x) => <Text key={x} style={s.text}>{i.quantity} × {i.name} — {money(i.lineTotal)}</Text>)}
    </View></View>}
  </ScrollView>;
}

function Reserve(p: { branch: Branch; customer: Customer | null; token: string | null }) {
  const [name, setName] = useState(p.customer?.name ?? ''); const [phone, setPhone] = useState(p.customer?.phone ?? '');
  const [guests, setGuests] = useState('4'); const [when, setWhen] = useState(
    new Date(Date.now() + 864e5).toISOString().slice(0, 16));
  const [info, setInfo] = useState('');
  const check = async () => { try {
      const r = await api.availability(new Date(when).toISOString(), Number(guests) || 2);
      setInfo(r.withinHours ? `${r.availableCount} table(s) available` : 'Outside opening hours');
    } catch (e) { setInfo(e instanceof Error ? e.message : 'Failed'); } };
  const book = async () => { try {
      const r = await api.reserve({ customerName: name, customerPhone: phone,
        guestCount: Number(guests), startsAt: new Date(when).toISOString(), branchId: p.branch.id }, p.token);
      Alert.alert('Reservation', `${r.reference} · ${r.status}`);
    } catch (e) { Alert.alert('Reservation', e instanceof Error ? e.message : 'Failed'); } };
  return <ScrollView style={s.page}><Text style={s.h1}>Reserve a table</Text>
    <Text style={s.muted}>{p.branch.name}</Text>
    <TextInput style={s.input} placeholder="Name" placeholderTextColor={C.muted} value={name} onChangeText={setName} />
    <TextInput style={s.input} placeholder="Phone" placeholderTextColor={C.muted} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
    <TextInput style={s.input} placeholder="Guests" placeholderTextColor={C.muted} value={guests} onChangeText={setGuests} keyboardType="number-pad" />
    <TextInput style={s.input} placeholder="YYYY-MM-DDTHH:mm" placeholderTextColor={C.muted} value={when} onChangeText={setWhen} />
    {info ? <Text style={s.muted}>{info}</Text> : null}
    <Pressable style={s.btn} onPress={check}><Text style={s.btnText}>Check availability</Text></Pressable>
    <Pressable style={[s.btn, { backgroundColor: C.gold }]} onPress={book}>
      <Text style={[s.btnText, { color: '#14100a' }]}>Book table</Text></Pressable>
  </ScrollView>;
}

function Account(p: { customer: Customer | null; token: string | null;
  onAuth: (c: Customer, t: string) => void; onLogout: () => void }) {
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [name, setName] = useState(''); const [phone, setPhone] = useState('');
  const [history, setHistory] = useState<{ orders: any[]; reservations: any[] } | null>(null);
  useEffect(() => { if (p.token) api.history(p.token).then(setHistory).catch(() => {}); }, [p.token]);
  if (!p.customer) return <ScrollView style={s.page}><Text style={s.h1}>Account</Text>
    <TextInput style={s.input} placeholder="Name (register)" placeholderTextColor={C.muted} value={name} onChangeText={setName} />
    <TextInput style={s.input} placeholder="Phone (register)" placeholderTextColor={C.muted} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
    <TextInput style={s.input} placeholder="Email" placeholderTextColor={C.muted} value={email} onChangeText={setEmail} autoCapitalize="none" />
    <TextInput style={s.input} placeholder="Password" placeholderTextColor={C.muted} value={password} onChangeText={setPassword} secureTextEntry />
    <Pressable style={s.btn} onPress={async () => { try {
        const r = await api.customerLogin(email, password); await store.set('customer', r.token); p.onAuth(r.customer, r.token);
      } catch (e) { Alert.alert('Sign in', e instanceof Error ? e.message : 'Failed'); } }}>
      <Text style={s.btnText}>Sign in</Text></Pressable>
    <Pressable style={s.btn} onPress={async () => { try {
        const r = await api.customerRegister({ name, phone, email, password });
        await store.set('customer', r.token); p.onAuth(r.customer, r.token);
      } catch (e) { Alert.alert('Register', e instanceof Error ? e.message : 'Failed'); } }}>
      <Text style={s.btnText}>Create account</Text></Pressable>
  </ScrollView>;
  return <ScrollView style={s.page}><Text style={s.h1}>{p.customer.name}</Text>
    <Text style={s.muted}>{p.customer.email} · {p.customer.phone}</Text>
    <Text style={s.price}>Loyalty: {p.customer.loyaltyPoints} pts (lifetime {p.customer.lifetimePoints})</Text>
    <Text style={s.h2}>Order history</Text>
    {(history?.orders ?? []).map((o) => <View key={o.id} style={s.card}><View style={{ padding: 12 }}>
      <Text style={s.text}>{o.number} · {o.status} · {money(Number(o.grandTotal))}</Text>
      <Text style={s.muted}>{o.branch?.name ?? ''} · {new Date(o.createdAt).toLocaleString()}</Text></View></View>)}
    <Text style={s.h2}>Reservations</Text>
    {(history?.reservations ?? []).map((r) => <Text key={r.id} style={s.text}>
      {r.reference} · {r.status} · {new Date(r.startsAt).toLocaleString()}</Text>)}
    <Pressable style={s.btn} onPress={async () => { await store.del('customer'); p.onLogout(); }}>
      <Text style={s.btnText}>Sign out</Text></Pressable>
  </ScrollView>;
}

function Staff(p: { staff: StaffUser | null; token: string | null; branch: Branch | null; items: MenuItem[];
  onAuth: (u: StaffUser, t: string) => void; onLogout: () => void }) {
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [tab, setTab] = useState('orders'); const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    if (!p.token) return; setError('');
    try {
      if (tab === 'orders') setData((await api.staffOrders(p.token)).orders);
      else if (tab === 'kitchen') setData((await api.kitchen(p.token)).tickets);
      else if (tab === 'tables') setData((await api.tables(p.token)).tables);
      else if (tab === 'reservations') setData((await api.staffReservations(p.token)).reservations);
      else if (tab === 'attendance') setData(await api.attendance(p.token));
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed'); setData(null); }
  }, [p.token, tab]);
  useEffect(() => { void load(); }, [load]);
  if (!p.staff) return <ScrollView style={s.page}><Text style={s.h1}>Staff sign in</Text>
    <TextInput style={s.input} placeholder="Staff email" placeholderTextColor={C.muted} value={email} onChangeText={setEmail} autoCapitalize="none" />
    <TextInput style={s.input} placeholder="Password" placeholderTextColor={C.muted} value={password} onChangeText={setPassword} secureTextEntry />
    <Pressable style={s.btn} onPress={async () => { try {
        const r = await api.staffLogin(email, password);
        const me = await api.staffMe(r.token); await store.set('staff', r.token); p.onAuth(me, r.token);
      } catch (e) { Alert.alert('Staff', e instanceof Error ? e.message : 'Failed'); } }}>
      <Text style={s.btnText}>Sign in</Text></Pressable></ScrollView>;
  const can = (perm: string) => p.staff!.permissions.includes(perm);
  const tabs = [['orders', 'Orders', 'orders.view'], ['kitchen', 'Kitchen', 'kitchen.view'],
    ['tables', 'Tables', 'tables.view'], ['reservations', 'Bookings', 'reservations.view'],
    ['attendance', 'Attendance', 'attendance.view'], ['pos', 'POS', 'orders.create']]
    .filter((t) => can(t[2]));
  return <ScrollView style={s.page}
    refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={C.gold} />}>
    <Text style={s.h1}>{p.staff.firstName} {p.staff.lastName}</Text>
    <Text style={s.muted}>{p.staff.roles.join(', ')}</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 10 }}>
      {tabs.map(([key, label]) => <Pressable key={key} style={[s.chip, tab === key && s.chipOn]}
        onPress={() => setTab(key)}><Text style={s.chipText}>{label}</Text></Pressable>)}
    </ScrollView>
    {error ? <Text style={{ color: C.red }}>{error}</Text> : null}
    {tab === 'orders' && Array.isArray(data) && data.map((o: any) => <View key={o.id} style={s.card}>
      <View style={{ padding: 12 }}>
        <Text style={s.h2}>{o.number} · {o.status}</Text>
        <Text style={s.muted}>{o.branch?.name ?? ''} · {o.service} · {o.customerName} {o.customerPhone}</Text>
        <Text style={s.muted}>{o.items.map((i: any) => `${i.quantity}× ${i.nameSnapshot}`).join(', ')}</Text>
        <Text style={s.price}>{money(Number(o.grandTotal))} · {o.paymentStatus} · {o.paymentVerificationStatus}</Text>
        <View style={s.row}>{(NEXT[o.status] ?? []).map((to) => (
          <Pressable key={to} style={s.chip} onPress={async () => {
            try { await api.staffOrderTransition(p.token!, o.id, to, to === 'CANCELLED' ? 'Cancelled from mobile' : undefined); void load(); }
            catch (e) { Alert.alert('Order', e instanceof Error ? e.message : 'Failed'); } }}>
            <Text style={s.chipText}>{to}</Text></Pressable>))}</View>
      </View></View>)}
    {tab === 'kitchen' && Array.isArray(data) && data.map((t: any) => <View key={t.id} style={s.card}>
      <View style={{ padding: 12 }}>
        <Text style={s.h2}>{t.order.number} · {t.stationName} · {t.status}</Text>
        <Text style={s.muted}>{t.elapsedMinutes} min elapsed · expected {t.expectedMinutes} · {t.delay}</Text>
        <Text style={s.muted}>{t.items.map((i: any) => `${i.quantity}× ${i.nameSnapshot}`).join(', ')}</Text>
        {K_NEXT[t.status] && <Pressable style={s.chip} onPress={async () => {
          try { await api.kitchenTransition(p.token!, t.id, K_NEXT[t.status]); void load(); }
          catch (e) { Alert.alert('Kitchen', e instanceof Error ? e.message : 'Failed'); } }}>
          <Text style={s.chipText}>Mark {K_NEXT[t.status]}</Text></Pressable>}
      </View></View>)}
    {tab === 'tables' && Array.isArray(data) && data.map((t: any) => <View key={t.id} style={s.card}>
      <View style={{ padding: 12 }}><Text style={s.h2}>Table {t.number} · {t.status}</Text>
      <Text style={s.muted}>{t.branch?.name ?? ''} {t.section?.name ?? ''} · seats {t.capacity}
        {t.waiter ? ` · ${t.waiter.firstName}` : ''}</Text></View></View>)}
    {tab === 'reservations' && Array.isArray(data) && data.map((r: any) => <View key={r.id} style={s.card}>
      <View style={{ padding: 12 }}>
        <Text style={s.h2}>{r.reference} · {r.status}</Text>
        <Text style={s.muted}>{r.customerName} · {r.guestCount} guests · {new Date(r.startsAt).toLocaleString()}</Text>
        <View style={s.row}>{['CONFIRMED', 'ARRIVED', 'SEATED', 'COMPLETED', 'NO_SHOW', 'CANCELLED'].map((to) => (
          <Pressable key={to} style={s.chip} onPress={async () => {
            try { await api.reservationTransition(p.token!, r.id, to); void load(); }
            catch (e) { Alert.alert('Booking', e instanceof Error ? e.message : 'Failed'); } }}>
            <Text style={s.chipText}>{to}</Text></Pressable>))}</View>
      </View></View>)}
    {tab === 'attendance' && data && <View>
      <Text style={s.text}>{data.employee ? data.employee.name : 'No employee profile linked.'}</Text>
      <Text style={s.muted}>{data.today ? `In: ${data.today.checkIn ?? '—'} Out: ${data.today.checkOut ?? '—'}` : 'Not checked in today.'}</Text>
      <Pressable style={s.btn} onPress={async () => { await api.attendanceMark(p.token!, 'in'); void load(); }}>
        <Text style={s.btnText}>Check in</Text></Pressable>
      <Pressable style={s.btn} onPress={async () => { await api.attendanceMark(p.token!, 'out'); void load(); }}>
        <Text style={s.btnText}>Check out</Text></Pressable></View>}
    {tab === 'pos' && <PosLite token={p.token!} branch={p.branch} items={p.items} />}
    <Pressable style={s.btn} onPress={async () => { await store.del('staff'); p.onLogout(); }}>
      <Text style={s.btnText}>Staff sign out</Text></Pressable>
  </ScrollView>;
}

function PosLite(p: { token: string; branch: Branch | null; items: MenuItem[] }) {
  const [lines, setLines] = useState<{ menuItemId: string; name: string; quantity: number }[]>([]);
  const [name, setName] = useState('Walk-in'); const [phone, setPhone] = useState('03000000000');
  return <View><Text style={s.h2}>POS-lite (pickup)</Text>
    <TextInput style={s.input} value={name} onChangeText={setName} placeholder="Customer" placeholderTextColor={C.muted} />
    <TextInput style={s.input} value={phone} onChangeText={setPhone} placeholder="Phone" placeholderTextColor={C.muted} />
    {p.items.slice(0, 30).map((i) => <Pressable key={i.id} style={s.option} onPress={() =>
      setLines((l) => { const ex = l.find((x) => x.menuItemId === i.id);
        return ex ? l.map((x) => x.menuItemId === i.id ? { ...x, quantity: x.quantity + 1 } : x)
          : [...l, { menuItemId: i.id, name: i.name, quantity: 1 }]; })}>
      <Text style={s.text}>{i.name}</Text><Text style={s.price}>{money(i.price)}</Text></Pressable>)}
    <Text style={s.muted}>{lines.map((l) => `${l.quantity}× ${l.name}`).join(', ') || 'Tap dishes to add.'}</Text>
    <Pressable style={[s.btn, { backgroundColor: C.gold }]} onPress={async () => { try {
        const r = await api.staffPosOrder(p.token, { service: 'PICKUP', branchId: p.branch?.id,
          customerName: name, customerPhone: phone,
          lines: lines.map((l) => ({ menuItemId: l.menuItemId, quantity: l.quantity, addOnIds: [] })) });
        Alert.alert('POS', `Order ${r.order.number} created.`); setLines([]);
      } catch (e) { Alert.alert('POS', e instanceof Error ? e.message : 'Failed'); } }}>
      <Text style={[s.btnText, { color: '#14100a' }]}>Create order</Text></Pressable>
  </View>;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg, paddingTop: 44 },
  center: { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  page: { flex: 1, padding: 16 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingBottom: 10,
    borderBottomWidth: 1, borderBottomColor: C.line },
  logo: { width: 54, height: 54 }, modalLogo: { width: 140, height: 140, alignSelf: 'center' },
  branchName: { color: C.text, fontSize: 16, fontWeight: '700' },
  cartBtn: { backgroundColor: C.gold, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 },
  cartBtnText: { color: '#14100a', fontWeight: '700' },
  h1: { color: C.text, fontSize: 26, fontWeight: '800', marginVertical: 8 },
  h2: { color: C.text, fontSize: 17, fontWeight: '700', marginVertical: 6 },
  text: { color: C.text, fontSize: 15 }, muted: { color: C.muted, fontSize: 14, marginVertical: 3 },
  price: { color: C.gold, fontWeight: '700', fontSize: 15 },
  strike: { color: C.muted, textDecorationLine: 'line-through', fontWeight: '400' },
  link: { color: C.gold, fontSize: 15, marginVertical: 10, textAlign: 'center' },
  input: { backgroundColor: C.card, color: C.text, borderColor: C.line, borderWidth: 1,
    borderRadius: 10, padding: 12, marginVertical: 6, fontSize: 15 },
  btn: { backgroundColor: '#2a2115', borderColor: C.gold, borderWidth: 1, borderRadius: 12,
    padding: 14, marginVertical: 6, alignItems: 'center' },
  btnText: { color: C.gold, fontWeight: '700', fontSize: 15 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginVertical: 6 },
  chip: { borderColor: C.line, borderWidth: 1, borderRadius: 18, paddingHorizontal: 14,
    paddingVertical: 8, marginRight: 8 },
  chipOn: { backgroundColor: C.gold }, chipText: { color: C.text, fontWeight: '600' },
  card: { backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: 14,
    marginVertical: 6, marginHorizontal: 4, flexDirection: 'row', overflow: 'hidden' },
  food: { width: 104, height: 104 }, hero: { width: '100%', height: 200, borderRadius: 12 },
  qr: { width: 180, height: 180, alignSelf: 'center', marginVertical: 8 },
  option: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10,
    borderBottomWidth: 1, borderBottomColor: C.line },
  qtyBtn: { borderColor: C.gold, borderWidth: 1, borderRadius: 20, width: 36, height: 36,
    alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: C.line, paddingVertical: 10 },
  tab: { flex: 1, alignItems: 'center' }, tabText: { color: C.muted, fontWeight: '600' },
  tabActive: { color: C.gold },
  modalWrap: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'flex-end' },
  modal: { backgroundColor: C.bg, borderTopLeftRadius: 22, borderTopRightRadius: 22,
    padding: 20, maxHeight: '92%' },
  branchCard: { backgroundColor: C.card, borderColor: C.gold, borderWidth: 1, borderRadius: 14,
    padding: 16, marginVertical: 8 },
  floatingCart: { position: 'absolute', bottom: 76, left: 20, right: 20, backgroundColor: C.gold,
    borderRadius: 16, padding: 16, alignItems: 'center' },
  floatingText: { color: '#14100a', fontWeight: '800' },
  errorBox: { backgroundColor: '#3a1d18', padding: 12, margin: 12, borderRadius: 10 },
  errorText: { color: '#ffb4a8' },
});
