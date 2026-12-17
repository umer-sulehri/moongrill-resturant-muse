import { z } from 'zod';

const optStr = z.string().trim().max(2000).nullish().transform((v) => (v ? v : undefined));
const optUrl = z.string().trim().max(500).nullish().transform((v) => (v ? v : undefined))
  .refine((v) => !v || /^https?:\/\//i.test(v) || v.startsWith('/'), 'Must be a URL or local path');

export const siteSettingsSchema = z.object({
  name: z.string().trim().min(1).max(120),
  tagline: optStr, logoPath: optUrl, faviconPath: optUrl,
  primaryColor: z.string().trim().max(60).default('hsl(38, 61%, 73%)'),
  accentColor: z.string().trim().max(60).default('hsl(38, 45%, 52%)'),
  phone: optStr, email: z.string().trim().email().nullish().or(z.literal('')).transform((v) => v || undefined),
  address: optStr, city: optStr, mapUrl: optUrl,
  facebookUrl: optUrl, instagramUrl: optUrl, twitterUrl: optUrl, youtubeUrl: optUrl, tiktokUrl: optUrl,
  whatsappNumber: optStr, seoTitle: optStr, seoDescription: optStr, ogImagePath: optUrl,
  footerText: optStr, copyrightText: optStr,
});
export type SiteSettingsInput = z.infer<typeof siteSettingsSchema>;

export const openingHoursSchema = z.object({
  dayOfWeek: z.coerce.number().int().min(0).max(6),
  opensAt: z.string().regex(/^\d{2}:\d{2}$/),
  closesAt: z.string().regex(/^\d{2}:\d{2}$/),
  isClosed: z.boolean().default(false),
  note: optStr,
});

export const newsletterSchema = z.object({
  email: z.string().trim().email().max(200),
  consent: z.boolean().default(true),
});
export const contactSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(200),
  phone: optStr, subject: optStr,
  message: z.string().trim().min(3).max(4000),
});

export const menuItemSchema = z.object({
  categoryId: z.string().min(1),
  name: z.string().trim().min(1).max(160),
  sku: optStr, description: optStr, imagePath: optUrl,
  price: z.coerce.number().min(0).max(1_000_000),
  compareAtPrice: z.coerce.number().min(0).max(1_000_000).optional().nullable(),
  ingredients: optStr,
  allergens: z.array(z.string().trim().max(60)).default([]),
  dietary: z.array(z.string().trim().max(60)).default([]),
  prepTimeMinutes: z.coerce.number().int().min(0).max(600).optional().nullable(),
  kitchenStation: optStr, kitchenStationId: optStr, taxClass: optStr,
  isFeatured: z.boolean().default(false), isPopular: z.boolean().default(false),
  isNew: z.boolean().default(false), isAvailable: z.boolean().default(true),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().default(0),
  dineInEnabled: z.boolean().default(true), pickupEnabled: z.boolean().default(true),
  deliveryEnabled: z.boolean().default(true),
  dineInPrice: z.coerce.number().min(0).max(1_000_000).optional().nullable(),
  pickupPrice: z.coerce.number().min(0).max(1_000_000).optional().nullable(),
  deliveryPrice: z.coerce.number().min(0).max(1_000_000).optional().nullable(),
  costPrice: z.coerce.number().min(0).max(1_000_000).optional().nullable(),
  availableDays: z.array(z.coerce.number().int().min(0).max(6)).default([]),
  availableFrom: z.string().regex(/^\d{2}:\d{2}$/).optional().nullable(),
  availableTo: z.string().regex(/^\d{2}:\d{2}$/).optional().nullable(),
  soldOutUntil: z.coerce.date().optional().nullable(),
  stockManaged: z.boolean().default(false),
  images: z.array(z.object({ imagePath: z.string().min(1).max(500), altText: optStr })).default([]),
});
