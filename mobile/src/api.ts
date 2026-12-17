// Shared API client/contracts for the Moon Grill mobile app (Phase 11).
// All pricing/availability decisions stay on the server — the client only
// sends selections and displays server-calculated totals (project.md §31.3).
import * as SecureStore from 'expo-secure-store';

export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000').replace(/\/$/, '');

export type Branch = {
  id: string; name: string; address: string | null; city: string | null; phone: string | null;
  isMain: boolean; status: { open: boolean; accepting: boolean; label: string }; isAcceptingOrders: boolean;
  dineInEnabled: boolean; pickupEnabled: boolean; deliveryEnabled: boolean;
  deliveryFee: number | null; deliveryMinOrder: number | null;
  deliveryEstimateMinutes: number; prepMinutes: number;
  payments: { cod: boolean; cashAtRestaurant: boolean; bankTransfer: boolean; qr: boolean;
    bankName: string | null; bankAccountTitle: string | null; bankAccountNumber: string | null;
    bankIban: string | null; qrImagePath: string | null; qrLabel: string | null };
  deliveryZones: { id: string; name: string; fee: number; minOrder: number }[];
};
export type AddOn = { id: string; name: string; price: number };
export type AddOnGroup = { id: string; name: string; isRequired: boolean;
  minSelections: number; maxSelections: number; addOns: AddOn[] };
export type Variant = { id: string; name: string; price: number; isDefault: boolean };
export type MenuItem = {
  id: string; name: string; slug: string; description: string | null; imagePath: string | null;
  price: number; compareAtPrice: number | null; isFeatured: boolean; isAvailable: boolean;
  prepTimeMinutes: number | null; dietary: string[]; allergens: string | null; ingredients: string | null;
  category: { id: string; name: string; slug: string };
  variants: Variant[]; addOnGroups: AddOnGroup[];
  availability: { available: boolean; reason: string | null; services: string[] };
};
export type Category = { id: string; name: string; slug: string; parentId: string | null };
export type CartLine = { menuItemId: string; name: string; quantity: number;
  variantId: string | null; variantName: string | null; addOnIds: string[];
  addOnNames: string[]; notes: string | null; unitPrice: number };
export type Customer = { id: string; name: string; email: string | null; phone: string;
  loyaltyPoints: number; lifetimePoints: number };
export type StaffUser = { id: string; email: string; firstName: string; lastName: string;
  roles: string[]; permissions: string[] };

const KEYS = { customer: 'mg_customer_token', staff: 'mg_staff_token', branch: 'mg_branch_id' } as const;
export const store = {
  get: (k: keyof typeof KEYS) => SecureStore.getItemAsync(KEYS[k]),
  set: (k: keyof typeof KEYS, v: string) => SecureStore.setItemAsync(KEYS[k], v),
  del: (k: keyof typeof KEYS) => SecureStore.deleteItemAsync(KEYS[k]),
};

export class ApiError extends Error { constructor(msg: string, public status: number) { super(msg); } }

async function request<T>(path: string, opts: { method?: string; body?: unknown;
  token?: string | null; form?: FormData } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: opts.method ?? 'GET',
      headers: { ...(opts.form ? {} : { 'Content-Type': 'application/json' }),
        ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}) },
      body: opts.form ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body)),
    });
  } catch { throw new ApiError('Cannot reach the restaurant server. Check your connection and EXPO_PUBLIC_API_URL.', 0); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((data as { error?: string }).error ?? `Request failed (${res.status}).`, res.status);
  return data as T;
}

export const api = {
  branches: () => request<{ currency: string; branches: Branch[] }>('/api/v1/mobile/branches'),
  menu: (branchId: string, q = '', category = '') =>
    request<{ currency: string; categories: Category[]; items: MenuItem[] }>(
      `/api/v1/mobile/menu?branchId=${encodeURIComponent(branchId)}&q=${encodeURIComponent(q)}&category=${encodeURIComponent(category)}`),
  quote: (body: unknown, token?: string | null) =>
    request<{ totals: Record<string, number>; currency: string }>('/api/v1/orders/quote', { method: 'POST', body, token }),
  placeOrder: (body: unknown, token?: string | null) =>
    request<{ number: string; status: string; paymentStatus: string; grandTotal: number }>(
      '/api/v1/orders', { method: 'POST', body, token }),
  track: (number: string, phone: string) =>
    request<Record<string, unknown>>(`/api/v1/orders/${encodeURIComponent(number)}?phone=${encodeURIComponent(phone)}`),
  uploadReceipt: (form: FormData) =>
    request<{ ok: boolean; token: string }>('/api/v1/orders/receipt', { method: 'POST', form }),
  reserve: (body: unknown, token?: string | null) =>
    request<{ reference: string; status: string }>('/api/v1/reservations', { method: 'POST', body, token }),
  availability: (startsAt: string, guests: number) =>
    request<{ withinHours: boolean; availableCount: number; tables: { id: string; number: string; capacity: number }[] }>(
      `/api/v1/reservations/availability?startsAt=${encodeURIComponent(startsAt)}&guests=${guests}`),
  customerLogin: (email: string, password: string) =>
    request<{ customer: Customer; token: string }>('/api/v1/account/login', { method: 'POST', body: { email, password } }),
  customerRegister: (body: unknown) =>
    request<{ customer: Customer; token: string }>('/api/v1/account/register', { method: 'POST', body }),
  customerMe: (token: string) => request<{ customer: Customer & { preferences: unknown };
    addresses: unknown[]; loyalty: unknown }>('/api/v1/account/me', { token }),
  history: (token: string) => request<{ orders: any[]; reservations: any[]; favouriteIds: string[] }>(
    '/api/v1/mobile/account/history', { token }),
  toggleFavourite: (token: string, menuItemId: string) =>
    request('/api/v1/account/favourites', { method: 'POST', body: { menuItemId }, token }),
  staffLogin: (email: string, password: string) =>
    request<{ ok: boolean; token: string }>('/api/v1/auth/login', { method: 'POST', body: { email, password } }),
  staffMe: (token: string) => request<StaffUser>('/api/v1/auth/me', { token }),
  staffOrders: (token: string) => request<{ orders: any[] }>('/api/v1/mobile/staff/orders', { token }),
  staffOrderTransition: (token: string, orderId: string, to: string, reason?: string) =>
    request('/api/v1/mobile/staff/orders', { method: 'PATCH', body: { orderId, to, reason }, token }),
  staffPosOrder: (token: string, body: unknown) =>
    request<{ order: any }>('/api/v1/mobile/staff/orders', { method: 'POST', body, token }),
  kitchen: (token: string) => request<{ stations: any[]; tickets: any[] }>('/api/v1/mobile/staff/kitchen', { token }),
  kitchenTransition: (token: string, ticketId: string, to: string) =>
    request('/api/v1/mobile/staff/kitchen', { method: 'PATCH', body: { ticketId, to }, token }),
  tables: (token: string) => request<{ tables: any[] }>('/api/v1/mobile/staff/tables', { token }),
  staffReservations: (token: string) =>
    request<{ reservations: any[] }>('/api/v1/mobile/staff/reservations', { token }),
  reservationTransition: (token: string, reservationId: string, to: string) =>
    request('/api/v1/mobile/staff/reservations', { method: 'PATCH', body: { reservationId, to }, token }),
  attendance: (token: string) => request<{ employee: { name: string } | null; today: any }>(
    '/api/v1/mobile/staff/attendance', { token }),
  attendanceMark: (token: string, kind: 'in' | 'out') =>
    request('/api/v1/mobile/staff/attendance', { method: 'POST', body: { kind }, token }),
};
export const money = (n: number, currency = 'PKR') => `${currency} ${Number(n).toLocaleString('en-PK')}`;
export const imageUrl = (path: string | null) =>
  !path ? null : path.startsWith('http') ? path : `${API_URL}${path.startsWith('/') ? '' : '/'}${path}`;
