process.env.AUTH_THROTTLE_LIMIT = '200';
process.env.GLOBAL_THROTTLE_LIMIT = '500';

import 'dotenv/config';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import argon2 from 'argon2';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { FARMORA_BRAND } from '@farmora/shared';
import { AppModule } from '../src/app.module.js';
import {
  AuthNotificationService,
  type AuthTokenDispatchPayload,
} from '../src/auth/auth-notification.service.js';
import { ProduceCategory, ProduceUnit, UserRole } from '../src/generated/prisma/enums.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Authentication & RBAC Security (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let jwtService: JwtService;
  const runSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const createdEmails: string[] = [];
  const issuedTokens: {
    passwordReset?: AuthTokenDispatchPayload;
    emailVerify?: AuthTokenDispatchPayload;
    phoneVerify?: AuthTokenDispatchPayload;
  } = {};

  const customerEmail = `customer.${runSuffix}@test.farmora.local`;
  const farmerEmail = `farmer.${runSuffix}@test.farmora.local`;
  const farmer2Email = `farmer2.${runSuffix}@test.farmora.local`;
  const deliveryEmail = `delivery.${runSuffix}@test.farmora.local`;
  const adminEmail = `admin.${runSuffix}@test.farmora.local`;
  const strongPassword = 'FarmoraTest123';

  beforeAll(async () => {
    process.env.AUTH_THROTTLE_LIMIT = '200';
    process.env.GLOBAL_THROTTLE_LIMIT = '500';
    const notificationSpy: AuthNotificationService = {
      sendPasswordReset: async (payload) => {
        issuedTokens.passwordReset = payload;
      },
      sendEmailVerification: async (payload) => {
        issuedTokens.emailVerify = payload;
      },
      sendPhoneVerification: async (payload) => {
        issuedTokens.phoneVerify = payload;
      },
    } as unknown as AuthNotificationService;

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(AuthNotificationService)
      .useValue(notificationSpy)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix(FARMORA_BRAND.apiPrefix);
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    prisma = moduleRef.get(PrismaService);
    jwtService = moduleRef.get(JwtService);

    const adminHash = await argon2.hash(strongPassword, {
      type: argon2.argon2id,
    });
    await prisma.user.create({
      data: {
        email: adminEmail,
        fullName: 'E2E Admin',
        passwordHash: adminHash,
        role: UserRole.ADMIN,
        emailVerifiedAt: new Date(),
      },
    });
    createdEmails.push(adminEmail);
  });

  afterAll(async () => {
    await prisma.adminAuditLog.deleteMany({
      where: { adminUser: { email: { in: createdEmails } } },
    });
    await prisma.user.deleteMany({
      where: { email: { in: createdEmails } },
    });
    await app.close();
  });

  it('registers Customer, Farmer, Delivery Partner without exposing passwordHash or allowing ADMIN escalation', async () => {
    // Reject privilege escalation attempt
    await request(app.getHttpServer())
      .post('/api/v1/auth/register/customer')
      .send({
        email: customerEmail,
        fullName: 'Test Customer',
        password: strongPassword,
        role: 'ADMIN',
      })
      .expect(400);

    // Customer registration
    createdEmails.push(customerEmail);
    const custRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register/customer')
      .send({
        email: customerEmail,
        fullName: 'Test Customer',
        password: strongPassword,
      })
      .expect(201);

    expect(custRes.body.data.user.role).toBe(UserRole.CUSTOMER);
    expect(custRes.body.data.accessToken).toBeDefined();
    expect(custRes.body.data.refreshToken).toBeDefined();
    expect(JSON.stringify(custRes.body)).not.toContain('passwordHash');

    // Duplicate email rejected
    await request(app.getHttpServer())
      .post('/api/v1/auth/register/customer')
      .send({
        email: customerEmail.toUpperCase(),
        fullName: 'Duplicate Customer',
        password: strongPassword,
      })
      .expect(409);

    // Farmer registration
    createdEmails.push(farmerEmail);
    const farmerRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register/farmer')
      .send({
        email: farmerEmail,
        fullName: 'Test Farmer',
        password: strongPassword,
        farmName: 'Sunrise Organic Farm',
        locationName: 'Erode, Tamil Nadu',
        city: 'Erode',
        state: 'Tamil Nadu',
        postalCode: '638001',
      })
      .expect(201);

    expect(farmerRes.body.data.user.role).toBe(UserRole.FARMER);
    expect(farmerRes.body.data.user.farmerProfile.isVerified).toBe(false);

    // Delivery Partner registration
    createdEmails.push(deliveryEmail);
    const deliveryRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register/delivery')
      .send({
        email: deliveryEmail,
        fullName: 'Test Rider',
        password: strongPassword,
        vehicleType: 'Scooter',
        serviceArea: 'Coimbatore South',
      })
      .expect(201);

    expect(deliveryRes.body.data.user.role).toBe(UserRole.DELIVERY_PARTNER);
  });

  it('enforces login role separation, invalid password handling, and admin audit logging', async () => {
    // Invalid password -> 401
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: customerEmail, password: 'WrongPassword1' })
      .expect(401);

    // Admin blocked from standard mobile login -> 403
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: adminEmail, password: strongPassword })
      .expect(403);

    // Customer blocked from admin login -> 403
    await request(app.getHttpServer())
      .post('/api/v1/auth/admin/login')
      .send({ email: customerEmail, password: strongPassword })
      .expect(403);

    // Admin login succeeds -> 200 and records AdminAuditLog
    const adminLoginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/login')
      .send({ email: adminEmail, password: strongPassword })
      .expect(200);

    const adminToken = adminLoginRes.body.data.accessToken as string;
    const auditRes = await request(app.getHttpServer())
      .get('/api/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(
      auditRes.body.data.some(
        (entry: { action: string }) => entry.action === 'ADMIN_LOGIN_SUCCESS',
      ),
    ).toBe(true);
  });

  it('rejects unauthenticated and expired access tokens', async () => {
    await request(app.getHttpServer()).get('/api/v1/users/me').expect(401);

    const expiredAccess = jwtService.sign(
      {
        sub: '00000000-0000-0000-0000-000000000001',
        email: customerEmail,
        role: UserRole.CUSTOMER,
        type: 'access',
      },
      {
        secret: process.env.JWT_ACCESS_SECRET,
        expiresIn: -30,
      },
    );

    await request(app.getHttpServer())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${expiredAccess}`)
      .expect(401);
  });

  it('rotates refresh tokens and revokes entire token family upon reuse detection', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: customerEmail, password: strongPassword })
      .expect(200);

    const token1 = loginRes.body.data.refreshToken as string;

    const refreshRes = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: token1 })
      .expect(200);

    const token2 = refreshRes.body.data.refreshToken as string;
    expect(token2).not.toBe(token1);

    // Replay already-rotated token1 -> 401 and revokes token2 family
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: token1 })
      .expect(401);

    // Subsequent refresh with token2 also fails because family was revoked
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: token2 })
      .expect(401);
  });

  it('supports logout and logout-all-devices revocation', async () => {
    const sessionA = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: customerEmail, password: strongPassword })
      .expect(200);
    const sessionB = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: customerEmail, password: strongPassword })
      .expect(200);

    // Single logout revokes sessionA only
    await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${sessionA.body.data.accessToken}`)
      .send({ refreshToken: sessionA.body.data.refreshToken })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: sessionA.body.data.refreshToken })
      .expect(401);

    // sessionB still valid until logout-all
    const sessionB2 = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: sessionB.body.data.refreshToken })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/auth/logout-all')
      .set('Authorization', `Bearer ${sessionB2.body.data.accessToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: sessionB2.body.data.refreshToken })
      .expect(401);
  });

  it('completes forgot-password, reset-password, and email/phone verification flows', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: customerEmail, password: strongPassword })
      .expect(200);
    const accessToken = loginRes.body.data.accessToken as string;
    const refreshBeforeReset = loginRes.body.data.refreshToken as string;

    // Email verification
    await request(app.getHttpServer())
      .post('/api/v1/auth/verify/email/request')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(issuedTokens.emailVerify?.token).toMatch(/^\d{6}$/);

    await request(app.getHttpServer())
      .post('/api/v1/auth/verify/email/confirm')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ token: issuedTokens.emailVerify?.token })
      .expect(200);

    // Phone verification
    await request(app.getHttpServer())
      .post('/api/v1/auth/verify/phone/request')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ phone: `+91-98${Date.now().toString().slice(-8)}` })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/auth/verify/phone/confirm')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ token: issuedTokens.phoneVerify?.token })
      .expect(200);

    const meRes = await request(app.getHttpServer())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(meRes.body.data.emailVerifiedAt).toBeTruthy();
    expect(meRes.body.data.phoneVerifiedAt).toBeTruthy();

    // Forgot & reset password
    await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .send({ email: customerEmail })
      .expect(200);

    expect(issuedTokens.passwordReset?.token).toBeDefined();

    const updatedPassword = 'UpdatedFarmora456';
    await request(app.getHttpServer())
      .post('/api/v1/auth/reset-password')
      .send({
        token: issuedTokens.passwordReset?.token,
        newPassword: updatedPassword,
      })
      .expect(200);

    // Existing refresh token revoked on password reset
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: refreshBeforeReset })
      .expect(401);

    // Old password rejected, new password works
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: customerEmail, password: strongPassword })
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: customerEmail, password: updatedPassword })
      .expect(200);
  });

  it('enforces RBAC, ownership checks, and rejects profile role escalation', async () => {
    createdEmails.push(farmer2Email);
    const farmer2Res = await request(app.getHttpServer())
      .post('/api/v1/auth/register/farmer')
      .send({
        email: farmer2Email,
        fullName: 'Second Farmer',
        password: strongPassword,
        farmName: 'Second Farm',
        locationName: 'Salem, Tamil Nadu',
        city: 'Salem',
        state: 'Tamil Nadu',
        postalCode: '636001',
      })
      .expect(201);

    const farmer1Login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: farmerEmail, password: strongPassword })
      .expect(200);
    const customerLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: customerEmail, password: 'UpdatedFarmora456' })
      .expect(200);
    const deliveryLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: deliveryEmail, password: strongPassword })
      .expect(200);

    const custToken = customerLogin.body.data.accessToken as string;
    const farmer1Token = farmer1Login.body.data.accessToken as string;
    const deliveryToken = deliveryLogin.body.data.accessToken as string;
    const farmer2ProfileId = farmer2Res.body.data.user.farmerProfile.id as string;

    // Customer cannot list all users (Admin only) -> 403
    await request(app.getHttpServer())
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${custToken}`)
      .expect(403);

    // Customer cannot escalate role via PATCH /users/me -> 400 (forbidNonWhitelisted)
    await request(app.getHttpServer())
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${custToken}`)
      .send({ role: 'ADMIN' })
      .expect(400);

    // Customer cannot create produce -> 403
    await request(app.getHttpServer())
      .post('/api/v1/produce')
      .set('Authorization', `Bearer ${custToken}`)
      .send({
        name: 'Unauthorized Produce',
        category: ProduceCategory.VEGETABLES,
        unit: ProduceUnit.KG,
        priceInr: 40,
        availableQty: 10,
      })
      .expect(403);

    // Farmer1 cannot create produce for Farmer2 -> 403
    await request(app.getHttpServer())
      .post('/api/v1/produce')
      .set('Authorization', `Bearer ${farmer1Token}`)
      .send({
        farmerId: farmer2ProfileId,
        name: 'Cross-Farm Produce',
        category: ProduceCategory.VEGETABLES,
        unit: ProduceUnit.KG,
        priceInr: 40,
        availableQty: 10,
      })
      .expect(403);

    // Delivery partner cannot assign deliveries -> 403
    await request(app.getHttpServer())
      .post('/api/v1/deliveries/assign')
      .set('Authorization', `Bearer ${deliveryToken}`)
      .send({
        orderId: '00000000-0000-0000-0000-000000000001',
        deliveryPartnerId: '00000000-0000-0000-0000-000000000002',
      })
      .expect(403);
  });
});
