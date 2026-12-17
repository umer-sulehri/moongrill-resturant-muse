# Go-Live Checklist — needs Umer

## Data (blocking)
- [ ] Real branch addresses, phones, opening hours (Admin → Branches)
- [ ] Real menu, prices, Full/Half variants, add-ons per branch
- [ ] Real food photography (replace placeholder images)
- [ ] Real bank account/IBAN + QR code image per branch (remove DEMO)
- [ ] Delivery zones/fees/minimums confirmed per branch
- [ ] Remove/rename demo "Main Branch", demo orders/customers if seeded

## Accounts & infrastructure (blocking)
- [ ] Domain + hosting decision (VPS Docker recommended, see deployment.md)
- [ ] Production DATABASE_URL + strong AUTH_SECRET; change seeded admin password
- [ ] HTTPS certificate; `/api/health` green
- [ ] Daily backups scheduled + one restore tested
- [ ] Staff accounts with correct roles/branch assignments

## Providers (optional, currently console/manual)
- [ ] Email provider for password reset/notifications
- [ ] WhatsApp Business provider if order updates via WhatsApp wanted
- [ ] Payment gateway if online card payments wanted (COD/bank/QR work now)
- [ ] Expo/Apple/Google accounts for mobile store release; push notifications

## Final checks
- [ ] Place a real test order per branch + receipt verification
- [ ] Reservation double-booking spot check; POS + register close
- [ ] `npm audit` in CI; Lighthouse pass; privacy/terms pages reviewed
