# Moon Grill Mobile (Expo / React Native)

Customer ordering + staff role app sharing the RMS backend API. Dark/gold
branding, official logo, secure token storage (Expo SecureStore).

## Setup
1. Start the backend from the repo root: `npm run dev` (port 3000).
2. `cd mobile && npm install`
3. Copy `.env.example` to `.env` and set `EXPO_PUBLIC_API_URL`:
   - Android emulator: `http://10.0.2.2:3000`
   - iOS simulator: `http://localhost:3000`
   - Physical phone (Expo Go): `http://<your-computer-LAN-IP>:3000`
4. `npx expo start` and scan the QR code with Expo Go, or press `a`/`i`.

## Checks
- `npm run typecheck` — TypeScript strict
- `npx expo config --type public` — config validation
- `npm run export` — Android JS bundle export (no store submission)

## Notes
- All prices/availability are calculated by the server; the app never
  duplicates pricing logic. Receipt upload uses the image picker and the
  existing pending-verification flow.
- Push notifications are not wired (needs provider/device registration,
  project.md §31.3). Staff tabs appear only with matching permissions;
  branch scope is enforced by the backend.
