# FARMORA – Production Deployment Runbook

## 1. Architecture Summary
- **Backend API (`apps/api`):** NestJS 12 REST + SSE server deployed on **Render** (`render.yaml`, `/api/v1/health`, pre-deploy `npx prisma migrate deploy`, security headers, rate limiting, graceful shutdown).
- **Database:** Managed **PostgreSQL 16** with SSL (`DATABASE_SSL=true`) and `pg.Pool` connection pooling (`DATABASE_POOL_MAX`).
- **Admin Dashboard (`apps/admin`):** Next.js 16 console deployed on **Vercel** (`apps/admin/vercel.json`, `NEXT_PUBLIC_API_URL` pointing to HTTPS Render API).
- **Mobile Android App (`apps/mobile`):** Unified Customer, Farmer, and Delivery Partner Expo React Native app released via **Expo EAS** (`apps/mobile/eas.json`, Android AAB `production` profile with HTTPS `EXPO_PUBLIC_API_URL`).
- **Media & KYC Storage:** S3-compatible object storage (`STORAGE_PROVIDER=s3`) with HMAC-SHA256 / S3 SigV4 presigned URLs for private verification documents.
- **Payment Mode:** **Cash on Delivery (COD) ONLY** (`ACTIVE_PAYMENT_METHODS=COD`).

## 2. Backend & PostgreSQL (Render)
1. Push repository to GitHub/GitLab and connect Blueprint (`render.yaml`) in Render Dashboard.
2. Fill all `sync: false` secrets in Render Environment Group (`CORS_ORIGINS`, `RESEND_API_KEY`, `TWILIO_*`, `GOOGLE_MAPS_API_KEY`, `S3_*`).
3. Verify `GET https://<render-domain>/api/v1/health` returns `status: "ok"` and `database: "connected"`.

## 3. Admin Dashboard (Vercel)
1. Import repository in Vercel with Root Directory `apps/admin`.
2. Configure `NEXT_PUBLIC_API_URL=https://<render-api-domain>/api/v1`.
3. Update `CORS_ORIGINS` on Render to include the exact Vercel HTTPS domain.

## 4. Android App Release (Expo EAS)
1. Log into Expo: `npx eas login` and initialize EAS project (`eas init` inside `apps/mobile`).
2. Update `EXPO_PUBLIC_API_URL` in `apps/mobile/eas.json` (`production.env`) or EAS Secrets to your live HTTPS API URL.
3. Build internal test APK (`eas build --platform android --profile preview`) or Play Store AAB (`eas build --platform android --profile production`).
4. Note: Android release builds strictly reject `http://`, `localhost`, `10.0.2.2`, and `192.168.*` API URLs.
