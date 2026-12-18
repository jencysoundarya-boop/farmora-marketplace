# FARMORA – Security Audit & Controls Summary

## Verified Security Controls
- **Password & Token Security:** Argon2id password hashing (`memoryCost: 65536, timeCost: 3`); HMAC-SHA256 hashed refresh tokens with rotation & reuse-family revocation; refresh tokens revoked on logout, logout-all, password reset, and admin suspension.
- **RBAC & IDOR Prevention:** Server-side `JwtAuthGuard` + `RolesGuard` + explicit resource ownership checks (`OrdersService`, `CatalogService`, `DeliveriesService`, `AddressesService`, `NotificationsService`, `UploadsService`, `OrderStreamGuard`). Admin endpoints enforce `@Roles(UserRole.ADMIN)`.
- **OTP Hardening:** Delivery OTP stored as salted SHA-256 hash (`deliveryOtpHash`), never returned to unauthorized roles or partners, enforces 12-hour expiry, max 5 wrong attempts, and 15-minute lockout. Server logs redact OTP values.
- **Location Privacy:** `DeliveryAssignment` live GPS (`partnerLat`, `partnerLng`) requires explicit `consent: true` while trip is active and is strictly hidden (`null`) once status is `DELIVERED`, `FAILED`, or `CANCELLED`.
- **Upload & Private Document Security:** 5 MB size cap, MIME + magic-byte validation (`JPEG`, `PNG`, `WEBP`, and `PDF` for documents), private KYC files stored outside public static routes (`uploads-private/` or private S3 prefix) and accessible only via time-limited HMAC-SHA256 / S3 SigV4 signed URLs.
- **SQLi / XSS / Headers / Rate Limits:** Parameterized Prisma ORM queries across all endpoints, strict DTO validation (`whitelist: true, forbidNonWhitelisted: true`), Express & Next.js security headers (`nosniff`, `DENY`, `Referrer-Policy`, `HSTS` in prod), `trust proxy`, global & auth endpoint `@Throttle` rate limits.
- **Payment Scope:** COD-only (`ACTIVE_PAYMENT_METHODS=COD`); delivery partners cannot alter `Order.totalInr`; admin-only COD counter reconciliation writes `AdminAuditLog`.
