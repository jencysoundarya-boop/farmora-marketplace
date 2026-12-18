# FARMORA Architecture Overview

**Brand:** FARMORA  
**Tagline:** From Farm to Home.

## 1. Platform & Role Separation

FARMORA serves four core marketplace roles:

1. **Customer** *(Android Mobile App)* — Browse fresh farm produce, manage cart, place orders, and track home deliveries.
2. **Farmer** *(Android Mobile App)* — Publish harvest listings, manage farm inventory and pricing, and confirm/pack orders.
3. **Delivery Partner** *(Android Mobile App)* — View farm pickup assignments, manage delivery routes, and complete home drop-offs.
4. **Administrator** *(Web Dashboard)* — Oversee farmers, customers, delivery partners, catalog moderation, and marketplace operations.

### Role-Based Mobile Navigation

The Expo Router mobile application (`apps/mobile/src/app`) separates mobile role flows into isolated route groups:

- `src/app/index.tsx` — Entry & active role selector (backed by Zustand `useRoleStore`)
- `src/app/(customer)/` — Customer marketplace flow
- `src/app/(farmer)/` — Farmer studio & order flow
- `src/app/(delivery)/` — Delivery partner pickup & drop-off flow

## 2. Monorepo Design

- Applications (`apps/mobile`, `apps/api`, `apps/admin`) maintain independent `node_modules` and runtime tooling so React Native / Metro, NestJS, and Next.js never collide on dependency versions.
- Shared packages (`packages/types`, `packages/shared`, `packages/validation`) compile to TypeScript declarations + CommonJS output and are linked into each app via local file dependencies.

## 3. Data & State Management

- **Client UI & Session State:** Zustand (`useRoleStore` on mobile, `useAdminUIStore` on admin)
- **Server State & Caching:** TanStack Query (`@tanstack/react-query`)
- **Backend API:** NestJS REST API under `/api/v1`

## 4. Phase Roadmap

- **Phase 1 (Complete):** Environment setup, monorepo scaffolding, TypeScript & shared packages, initial FARMORA design system, role-based navigation foundation, and startup verification.
- **Phase 2 (Complete):** PostgreSQL 16 + Prisma 7 schema (`marketplace_architecture_v2`), `CHECK` constraints, partial unique indexes, multi-farm `FarmerOrder` + `DeliveryPickupStop` + `Payment` + `RefreshToken` + `AdminAuditLog`, and Argon2id seeding.
- **Phase 3 (Complete):** Authentication & Role-Based Access Control (Argon2id verification, short-lived JWT access tokens, hashed refresh-token rotation + reuse detection, logout/logout-all, password reset & email/phone verification, rate limiting, and RBAC guards).
- **Phase 4 (Complete):** Customer Android mobile application (Expo Router, design system, produce catalog, farm details, multi-farm cart, addresses, checkout, order history & tracking).
- **Phase 5 (Complete – COD-Only):** Cash on Delivery (COD) payment flow, modular `PaymentProvider` abstraction (`CodPaymentProvider`) in `PaymentsModule` for future gateway extensibility, administrative COD collection & refund listing, customer COD order cancellation with atomic stock restoration, farmer sub-order fulfilment (`CONFIRMED`, `REJECTED` with reason, `PACKED`, `READY_FOR_PICKUP`), `OrderStatusHistory`, and `PaymentStatusHistory`.

## 5. Payment Architecture (COD-Only & Future Extensibility)

- Active checkout currently supports **Cash on Delivery (`COD`) only**; online payment gateways are disabled and rejected cleanly on order creation.
- `PaymentsModule` uses a modular `PaymentProvider` interface (`CodPaymentProvider`) so a payment provider can be added later without modifying `Order` / `FarmerOrder` persistence or historical database migrations.
- `Refund`, `Payment`, `PaymentStatusHistory`, and `OrderStatusHistory` models are preserved for administrative tracking without generating synthetic gateway transactions.
- Never store raw card numbers, CVVs, or UPI PINs.
