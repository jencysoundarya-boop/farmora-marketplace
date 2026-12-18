# FARMORA – From Farm to Home

FARMORA is a full-stack farm-to-home agricultural marketplace connecting customers, local farmers, delivery partners, and marketplace administrators. Payments operate strictly on **Cash on Delivery (COD)** (`ACTIVE_PAYMENT_METHODS=COD`).

## Monorepo Structure

```text
FARMORA/
  apps/
    mobile/       # Expo React Native Android-first app (Customer, Farmer, Delivery Partner)
    api/          # NestJS 12 REST API, PostgreSQL + Prisma 7 ORM, SSE realtime updates
    admin/        # Next.js 16 + Tailwind CSS 4 Administrator web dashboard
  packages/
    shared/       # Brand constants, design tokens, shared formatters
    types/        # Shared domain & RBAC role TypeScript definitions
    validation/   # Shared validation schemas and helpers
  docs/
    architecture.md
    design-system.md
    production-deployment.md
    backup-recovery.md
    security-audit.md
  docker-compose.yml
  render.yaml
  .env.example
  .env.staging.example
  .env.production.example
```

## Technology Stack

- **Mobile (`apps/mobile`)**: React Native, Expo SDK 58, Expo Router, TypeScript, Zustand, TanStack Query, Expo Notifications, Expo Location
- **Backend (`apps/api`)**: Node.js, NestJS 12, TypeScript, REST API, Server-Sent Events (SSE), Argon2id + JWT RBAC, Prisma 7 ORM + PostgreSQL 16
- **Admin Dashboard (`apps/admin`)**: Next.js 16, React, TypeScript, Tailwind CSS 4, Zustand, TanStack Query
- **Database**: PostgreSQL 16 with Prisma 7 migrations and database constraints

## Prerequisites

- **Node.js** (v20+) and **npm**
- **Docker Desktop** (for local PostgreSQL 16 via `docker-compose.yml`)
- **Git**
- **Android Studio / Expo Go** (for Android testing or EAS builds)

## Environment Configuration

Never commit `.env` files or real credentials. Use the provided templates:

- Root / API: copy [.env.example](.env.example) to `apps/api/.env` for local development (see [.env.staging.example](.env.staging.example) and [.env.production.example](.env.production.example) for staging/production deployments)
- Mobile: copy [apps/mobile/.env.example](apps/mobile/.env.example) to `apps/mobile/.env` and set `EXPO_PUBLIC_API_URL` to your local LAN API URL (`http://<LAN-IP>:4000/api/v1`)
- Admin: see [apps/admin/.env.production.example](apps/admin/.env.production.example) for production deployment configuration (`NEXT_PUBLIC_API_URL`)

Required local API keys include PostgreSQL connection (`DATABASE_URL`), JWT/signing secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `AUTH_TOKEN_PEPPER`, `STORAGE_SIGNING_SECRET`), and `ACTIVE_PAYMENT_METHODS=COD`. Set `SEED_DEV_PASSWORD` only in local development when running Prisma seeding.

## Local Development

1. Start PostgreSQL 16:
   ```bash
   docker compose up -d postgres
   ```
2. Install dependencies and build workspace packages:
   ```bash
   npm install
   npm run build:packages
   ```
3. Run Prisma generation and migrations (first-time local setup):
   ```bash
   cd apps/api
   npx prisma generate
   npx prisma migrate deploy
   npm run prisma:seed
   ```
4. Start each service:
   - **Backend API** (`http://localhost:4000/api/v1/health`, docs at `/api/v1/docs`):
     ```bash
     npm run dev:api
     ```
   - **Admin Dashboard** (`http://localhost:3000`):
     ```bash
     npm run dev:admin
     ```
   - **Mobile App** (Expo Metro / Expo Go on port `8081`):
     ```bash
     npm run dev:mobile
     ```

## Verification Commands

- Workspace packages: `npm run build:packages` & `npm run typecheck:packages`
- API checks (`apps/api`): `npm run build`, `npm run lint`, `npm run test`, `npm run test:e2e`
- Admin checks (`apps/admin`): `npx tsc --noEmit`, `npm run lint`, `npm run build`
- Mobile checks (`apps/mobile`): `npx tsc --noEmit`

## Deployment & Security Documentation

- [Architecture Overview](docs/architecture.md)
- [Design System](docs/design-system.md)
- [Production Deployment Guide (Render, Vercel, EAS, S3)](docs/production-deployment.md)
- [Database Backup & Recovery](docs/backup-recovery.md)
- [Security Audit Summary](docs/security-audit.md)
