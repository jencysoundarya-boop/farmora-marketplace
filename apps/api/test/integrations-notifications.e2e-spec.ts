import 'dotenv/config';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import argon2 from 'argon2';
import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { FARMORA_BRAND } from '@farmora/shared';
import { AppModule } from '../src/app.module.js';
import {
  PaymentMethod,
  ProduceCategory,
  ProduceUnit,
  UserRole,
} from '../src/generated/prisma/enums.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Phase 9: Integrations, Push, Preferences, Real-time SSE, Maps, Signed Uploads & OTP Lockout (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  const runSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const phoneSeed = Date.now().toString().slice(-7);
  const adminEmail = `p9admin.${runSuffix}@test.farmora.local`;
  const custAEmail = `p9custa.${runSuffix}@test.farmora.local`;
  const custBEmail = `p9custb.${runSuffix}@test.farmora.local`;
  const farmerEmail = `p9farm.${runSuffix}@test.farmora.local`;
  const partnerEmail = `p9dp.${runSuffix}@test.farmora.local`;
  const password = 'FarmoraPhase9Test123';

  let adminToken = '';
  let custAToken = '';
  let custBToken = '';
  let farmerToken = '';
  let partnerToken = '';

  let custAAddressId = '';
  let productId = '';
  const createdPrivateFiles: string[] = [];

  beforeAll(async () => {
    process.env.AUTH_THROTTLE_LIMIT = '300';
    process.env.GLOBAL_THROTTLE_LIMIT = '1000';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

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

    const hash = await argon2.hash(password, { type: argon2.argon2id });
    await prisma.user.create({
      data: {
        email: adminEmail,
        fullName: 'Phase 9 Admin',
        passwordHash: hash,
        role: UserRole.ADMIN,
      },
    });
    adminToken = (
      await request(app.getHttpServer())
        .post('/api/v1/auth/admin/login')
        .send({ email: adminEmail, password })
        .expect(200)
    ).body.data.accessToken as string;

    custAToken = (
      await request(app.getHttpServer())
        .post('/api/v1/auth/register/customer')
        .send({
          email: custAEmail,
          fullName: 'Meera Buyer',
          phone: `+91-9${phoneSeed}31`,
          password,
        })
        .expect(201)
    ).body.data.accessToken as string;

    custBToken = (
      await request(app.getHttpServer())
        .post('/api/v1/auth/register/customer')
        .send({
          email: custBEmail,
          fullName: 'Other Buyer',
          phone: `+91-9${phoneSeed}32`,
          password,
        })
        .expect(201)
    ).body.data.accessToken as string;

    const farmerUser = await prisma.user.create({
      data: {
        email: farmerEmail,
        phone: `+91-9${phoneSeed}33`,
        fullName: 'Karthik Grower',
        passwordHash: hash,
        role: UserRole.FARMER,
        farmerProfile: {
          create: {
            farmName: 'Kovai Ridge Farm',
            addressLine: '5 Ridge Rd',
            locationName: 'Coimbatore, TN',
            city: 'Coimbatore',
            state: 'Tamil Nadu',
            postalCode: '641001',
            latitude: 11.0168,
            longitude: 76.9558,
            isVerified: true,
            produceItems: {
              create: {
                name: 'Ooty Carrots',
                slug: `p9-carrots-${runSuffix}`,
                category: ProduceCategory.VEGETABLES,
                unit: ProduceUnit.KG,
                priceInr: 65,
                availableQty: 25,
              },
            },
          },
        },
      },
      include: { farmerProfile: { include: { produceItems: true } } },
    });
    productId = farmerUser.farmerProfile!.produceItems[0].id;
    farmerToken = (
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: farmerEmail, password })
        .expect(200)
    ).body.data.accessToken as string;

    const partnerReg = await request(app.getHttpServer())
      .post('/api/v1/auth/register/delivery')
      .send({
        email: partnerEmail,
        fullName: 'Senthil Delivery',
        phone: `+91-9${phoneSeed}34`,
        password,
        vehicleType: 'Cargo Van',
        serviceArea: 'Coimbatore',
      })
      .expect(201);
    partnerToken = partnerReg.body.data.accessToken as string;
    const partnerId = partnerReg.body.data.user.deliveryProfile.id as string;

    await request(app.getHttpServer())
      .patch(`/api/v1/admin/delivery-partners/${partnerId}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    custAAddressId = (
      await request(app.getHttpServer())
        .post('/api/v1/addresses')
        .set('Authorization', `Bearer ${custAToken}`)
        .send({
          label: 'Home',
          recipientName: 'Meera Buyer',
          phone: `+91-9${phoneSeed}31`,
          street: '201 Cross Cut Rd',
          city: 'Coimbatore',
          state: 'Tamil Nadu',
          postalCode: '641012',
          isDefault: true,
        })
        .expect(201)
    ).body.data.id as string;
  });

  afterAll(async () => {
    for (const rel of createdPrivateFiles) {
      const full = path.resolve(process.cwd(), 'uploads-private', rel);
      if (fs.existsSync(full)) fs.unlinkSync(full);
    }
    await prisma.adminAuditLog.deleteMany({
      where: { adminUser: { email: adminEmail } },
    });
    await prisma.payment.deleteMany({
      where: { order: { customer: { email: custAEmail } } },
    });
    await prisma.order.deleteMany({
      where: { customer: { email: custAEmail } },
    });
    await prisma.user.deleteMany({
      where: {
        email: {
          in: [adminEmail, custAEmail, custBEmail, farmerEmail, partnerEmail],
        },
      },
    });
    await app.close();
  });

  it('registers multiple Expo push tokens, respects notification preferences, and exposes monitoring health', async () => {
    // Rejects invalid push token format
    await request(app.getHttpServer())
      .post('/api/v1/notifications/push-tokens')
      .set('Authorization', `Bearer ${custAToken}`)
      .send({ token: 'bad-token' })
      .expect(400);

    // Registers two devices
    await request(app.getHttpServer())
      .post('/api/v1/notifications/push-tokens')
      .set('Authorization', `Bearer ${custAToken}`)
      .send({
        token: `ExponentPushToken[deviceA-${runSuffix}]`,
        platform: 'android',
        deviceName: 'Pixel 8',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/notifications/push-tokens')
      .set('Authorization', `Bearer ${custAToken}`)
      .send({
        token: `ExponentPushToken[deviceB-${runSuffix}]`,
        platform: 'android',
        deviceName: 'OnePlus',
      })
      .expect(201);

    const listRes = await request(app.getHttpServer())
      .get('/api/v1/notifications/push-tokens')
      .set('Authorization', `Bearer ${custAToken}`)
      .expect(200);
    expect(listRes.body.data.length).toBe(2);

    // Preference update disables SMS while keeping Push enabled
    const prefRes = await request(app.getHttpServer())
      .patch('/api/v1/notifications/preferences')
      .set('Authorization', `Bearer ${custAToken}`)
      .send({ pushEnabled: true, smsEnabled: false })
      .expect(200);
    expect(prefRes.body.data.smsEnabled).toBe(false);

    const healthRes = await request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(200);
    expect(healthRes.body.data.integrations.realtime).toBe('sse');
    expect(healthRes.body.data.integrations.payment).toContain('COD');

    const adminIntegrations = await request(app.getHttpServer())
      .get('/api/v1/admin/integrations/status')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(adminIntegrations.body.data.providers.push).toBe('mock');
  });

  it('enforces upload magic-byte security and HMAC signed URL access for private verification documents', async () => {
    // Reject spoofed non-image bytes claiming to be image/jpeg
    await request(app.getHttpServer())
      .post('/api/v1/uploads/images')
      .set('Authorization', `Bearer ${partnerToken}`)
      .attach('file', Buffer.from('not-a-real-jpeg'), {
        filename: 'fake.jpg',
        contentType: 'image/jpeg',
      })
      .expect(400);

    // Upload valid private PNG verification document
    const tinyPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
      'base64',
    );
    const docUpload = await request(app.getHttpServer())
      .post('/api/v1/uploads/documents')
      .set('Authorization', `Bearer ${partnerToken}`)
      .attach('file', tinyPng, {
        filename: 'licence.png',
        contentType: 'image/png',
      })
      .expect(201);

    const assetId = docUpload.body.data.assetId as string;
    const filename = docUpload.body.data.filename as string;
    createdPrivateFiles.push(filename);

    expect(docUpload.body.data.visibility).toBe('PRIVATE');
    expect(docUpload.body.data.signedUrl).toContain(`sig=`);

    // Unauthenticated or wrong signature rejected on private download
    await request(app.getHttpServer())
      .get(`/api/v1/uploads/private/${assetId}`)
      .expect(403);

    await request(app.getHttpServer())
      .get(`/api/v1/uploads/private/${assetId}?expires=9999999999&sig=bad`)
      .expect(403);

    // Another customer cannot request signed URL for partner's private doc
    await request(app.getHttpServer())
      .get(`/api/v1/uploads/assets/${assetId}/signed-url`)
      .set('Authorization', `Bearer ${custBToken}`)
      .expect(403);

    // Owner and Admin can obtain valid signed URL and fetch file bytes
    const signedRes = await request(app.getHttpServer())
      .get(`/api/v1/uploads/assets/${assetId}/signed-url`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const signedUrlObj = new URL(signedRes.body.data.url as string);

    const fetchDocRes = await request(app.getHttpServer())
      .get(`${signedUrlObj.pathname}${signedUrlObj.search}`)
      .expect(200);
    expect(fetchDocRes.headers['content-type']).toContain('image/png');
  });

  it('enforces real-time SSE authorization, route + location consent privacy, and delivery OTP attempt lockouts', async () => {
    // Customer A places COD order
    const orderRes = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${custAToken}`)
      .send({
        addressId: custAAddressId,
        paymentMethod: PaymentMethod.COD,
        items: [{ produceItemId: productId, quantity: 2 }],
      })
      .expect(201);
    const order = orderRes.body.data;
    const farmerOrderId = order.farmerOrders[0].id as string;

    // Customer B cannot subscribe to Customer A's order real-time SSE stream
    await request(app.getHttpServer())
      .get(`/api/v1/realtime/orders/${order.id}/stream`)
      .set('Authorization', `Bearer ${custBToken}`)
      .expect(403);

    // Farmer packs -> ready for pickup -> Partner claims
    for (const status of ['CONFIRMED', 'PACKED', 'READY_FOR_PICKUP']) {
      await request(app.getHttpServer())
        .patch(`/api/v1/orders/farmer-orders/${farmerOrderId}/status`)
        .set('Authorization', `Bearer ${farmerToken}`)
        .send({ status })
        .expect(200);
    }

    const claimRes = await request(app.getHttpServer())
      .post(`/api/v1/deliveries/available/${order.id}/claim`)
      .set('Authorization', `Bearer ${partnerToken}`)
      .expect(201);
    const assignment = claimRes.body.data;
    const stopId = assignment.pickupStops[0].id as string;

    // Updating live location without consent=true fails
    await request(app.getHttpServer())
      .patch(`/api/v1/deliveries/${assignment.id}/location`)
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({ latitude: 11.01, longitude: 76.96, consent: false })
      .expect(400);

    // With consent=true succeeds and is visible while active to Customer A
    await request(app.getHttpServer())
      .patch(`/api/v1/deliveries/${assignment.id}/location`)
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({ latitude: 11.018, longitude: 76.961, consent: true })
      .expect(200);

    const activeRoute = await request(app.getHttpServer())
      .get(`/api/v1/deliveries/${assignment.id}/route`)
      .set('Authorization', `Bearer ${custAToken}`)
      .expect(200);
    expect(activeRoute.body.data.partnerLocation.latitude).toBeCloseTo(11.018, 3);
    expect(activeRoute.body.data.route.directionsUrl).toContain('google.com/maps');

    // Customer B forbidden from Customer A's delivery route
    await request(app.getHttpServer())
      .get(`/api/v1/deliveries/${assignment.id}/route`)
      .set('Authorization', `Bearer ${custBToken}`)
      .expect(403);

    // Complete farm stop pickup -> start customer delivery
    await request(app.getHttpServer())
      .patch(`/api/v1/deliveries/${assignment.id}/stops/${stopId}`)
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({ status: 'PICKED_UP' })
      .expect(200);
    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${assignment.id}/start-delivery`)
      .set('Authorization', `Bearer ${partnerToken}`)
      .expect(201);

    const trackOrder = await request(app.getHttpServer())
      .get(`/api/v1/orders/${order.id}`)
      .set('Authorization', `Bearer ${custAToken}`)
      .expect(200);
    const otp = trackOrder.body.data.delivery.customerOtp as string;
    expect(otp).toMatch(/^\d{6}$/);

    // Exhaust 5 wrong OTP attempts -> locks verification even for valid OTP afterwards
    for (let i = 0; i < 5; i += 1) {
      await request(app.getHttpServer())
        .post(`/api/v1/deliveries/${assignment.id}/complete`)
        .set('Authorization', `Bearer ${partnerToken}`)
        .send({ otp: '000000', codCollectedAmountInr: Number(order.totalInr) })
        .expect(400);
    }

    const lockedRes = await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${assignment.id}/complete`)
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({ otp, codCollectedAmountInr: Number(order.totalInr) })
      .expect(400);
    expect(lockedRes.body.message).toContain('locked');

    // Unlock cleanly in DB for test completion verification, then complete delivery
    await prisma.deliveryAssignment.update({
      where: { id: assignment.id },
      data: { deliveryOtpLockedUntil: null, deliveryOtpAttempts: 0 },
    });

    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${assignment.id}/complete`)
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({ otp, codCollectedAmountInr: Number(order.totalInr) })
      .expect(201);

    // Privacy invariant: once DELIVERED, live partnerLocation MUST be null
    const completedRoute = await request(app.getHttpServer())
      .get(`/api/v1/deliveries/${assignment.id}/route`)
      .set('Authorization', `Bearer ${custAToken}`)
      .expect(200);
    expect(completedRoute.body.data.partnerLocation).toBeNull();
  });
});
