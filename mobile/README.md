# FarmEasy Mobile App

Expo Router app (SDK 54) for tomato leaf disease detection — **no authentication**.

See the root [`../README.md`](../README.md) for the full setup. Quick version:

```bash
npm install
copy .env.example .env    # Supabase URL/anon key + ML service URL (LAN IP for devices)
npx expo start
```

- Type check: `npx tsc --noEmit`
- Scan history lives **only on this device** (SQLite + app-private photos).
- Design tokens: `constants/theme.ts` (spec palette, 8-pt grid).
