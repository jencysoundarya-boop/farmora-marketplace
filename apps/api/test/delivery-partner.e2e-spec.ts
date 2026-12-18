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
  DeliveryStatus,
  FarmerOrderStatus,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PickupStopStatus,
  ProduceCategory,
  ProduceUnit,
  UserRole,
} from '../src/generated/prisma/enums.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Phase 7: Delivery Partner Full Multi-Farm COD Flow & Failure Handling (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  const runSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const phoneSeed = Date.now().toString().slice(-7);
  const customerEmail = `p7cust.${runSuffix}@test.farmora.local`;
  const farmerAEmail = `p7farma.${runSuffix}@test.farmora.local`;
  const farmerBEmail = `p7farmb.${runSuffix}@test.farmora.local`;
  const partnerAEmail = `p7dpa.${runSuffix}@test.farmora.local`;
  const partnerBEmail = `p7dpb.${runSuffix}@test.farmora.local`;
  const adminEmail = `p7admin.${runSuffix}@test.farmora.local`;
  const password = 'FarmoraPhase7Test123';

  let customerToken = '';
  let farmerAToken = '';
  let farmerBToken = '';
  let partnerAToken = '';
  let partnerBToken = '';
  let adminToken = '';
  let customerAddressId = '';
  let prodAId = '';
  let prodBId = '';
  let partnerAId = '';
  const uploadedFiles: string[] = [];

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
        fullName: 'Phase7 Admin',
        passwordHash: hash,
        role: UserRole.ADMIN,
      },
    });

    const farmerA = await prisma.user.create({
      data: {
        email: farmerAEmail,
        phone: `+91-9${phoneSeed}01`,
        fullName: 'Farmer Alpha',
        passwordHash: hash,
        role: UserRole.FARMER,
        farmerProfile: {
          create: {
            farmName: 'Cauvery Organic Acre',
            addressLine: '10 River View',
            locationName: 'Erode, TN',
            city: 'Erode',
            state: 'Tamil Nadu',
            postalCode: '638001',
            isVerified: true,
            produceItems: {
              create: {
                name: 'Country Tomatoes',
                slug: `p7-tomato-${runSuffix}`,
                category: ProduceCategory.VEGETABLES,
                unit: ProduceUnit.KG,
                priceInr: 45,
                availableQty: 30,
              },
            },
          },
        },
      },
      include: { farmerProfile: { include: { produceItems: true } } },
    });

    const farmerB = await prisma.user.create({
      data: {
        email: farmerBEmail,
        phone: `+91-9${phoneSeed}02`,
        fullName: 'Farmer Beta',
        passwordHash: hash,
        role: UserRole.FARMER,
        farmerProfile: {
          create: {
            farmName: 'Nilgiri Spice Farm',
            addressLine: '22 Mist Valley',
            locationName: 'Ooty, TN',
            city: 'Ooty',
            state: 'Tamil Nadu',
            postalCode: '643001',
            isVerified: true,
            produceItems: {
              create: {
                name: 'Fresh Ginger',
                slug: `p7-ginger-${runSuffix}`,
                category: ProduceCategory.HERBS_SPICES,
                unit: ProduceUnit.KG,
                priceInr: 90,
                availableQty: 20,
              },
            },
          },
        },
      },
      include: { farmerProfile: { include: { produceItems: true } } },
    });

    prodAId = farmerA.farmerProfile!.produceItems[0].id;
    prodBId = farmerB.farmerProfile!.produceItems[0].id;

    const custReg = await request(app.getHttpServer())
      .post('/api/v1/auth/register/customer')
      .send({
        email: customerEmail,
        fullName: 'Priya Shopper',
        phone: `+91-9${phoneSeed}03`,
        password,
      })
      .expect(201);
    customerToken = custReg.body.data.accessToken as string;

    const regDpA = await request(app.getHttpServer())
      .post('/api/v1/auth/register/delivery')
      .send({
        email: partnerAEmail,
        fullName: 'Vikram Delivery',
        phone: `+91-9${phoneSeed}04`,
        password,
        vehicleType: 'Electric Cargo Van',
        vehicleNumber: 'TN-37-EV-9911',
        licenseReference: 'TN3720210009911',
        serviceArea: 'Coimbatore Central',
        addressLine: '44 Gandhi Puram',
        city: 'Coimbatore',
        state: 'Tamil Nadu',
        postalCode: '641012',
      })
      .expect(201);
    partnerAToken = regDpA.body.data.accessToken as string;

    const regDpB = await request(app.getHttpServer())
      .post('/api/v1/auth/register/delivery')
      .send({
        email: partnerBEmail,
        fullName: 'Surya Rider',
        password,
        vehicleType: 'Scooter',
        serviceArea: 'Coimbatore South',
      })
      .expect(201);
    partnerBToken = regDpB.body.data.accessToken as string;

    farmerAToken = (
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: farmerAEmail, password })
        .expect(200)
    ).body.data.accessToken as string;

    farmerBToken = (
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: farmerBEmail, password })
        .expect(200)
    ).body.data.accessToken as string;

    adminToken = (
      await request(app.getHttpServer())
        .post('/api/v1/auth/admin/login')
        .send({ email: adminEmail, password })
        .expect(200)
    ).body.data.accessToken as string;

    const addrRes = await request(app.getHttpServer())
      .post('/api/v1/addresses')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        label: 'Home',
        recipientName: 'Priya Shopper',
        phone: '+91-9811100009',
        street: '19 Race Course Rd',
        city: 'Coimbatore',
        state: 'Tamil Nadu',
        postalCode: '641018',
        isDefault: true,
      })
      .expect(201);
    customerAddressId = addrRes.body.data.id as string;
  });

  afterAll(async () => {
    for (const p of uploadedFiles) {
      if (fs.existsSync(p)) fs.unlinkSync(p);
    }
    await prisma.adminAuditLog.deleteMany({
      where: { adminUser: { email: adminEmail } },
    });
    await prisma.payment.deleteMany({
      where: { order: { customer: { email: customerEmail } } },
    });
    await prisma.order.deleteMany({
      where: { customer: { email: customerEmail } },
    });
    await prisma.user.deleteMany({
      where: {
        email: {
          in: [
            customerEmail,
            farmerAEmail,
            farmerBEmail,
            partnerAEmail,
            partnerBEmail,
            adminEmail,
          ],
        },
      },
    });
    await app.close();
  });

  it('executes complete Customer COD -> Farmer Pack/Ready -> Delivery Multi-Farm Pickup -> OTP Delivery -> Admin COD Reconcile flow', async () => {
    // 1) Partner onboarding, document upload, approval & availability enforcement
    const tinyPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
      'base64',
    );
    const upRes = await request(app.getHttpServer())
      .post('/api/v1/uploads/images')
      .set('Authorization', `Bearer ${partnerAToken}`)
      .attach('file', tinyPng, { filename: 'license.png', contentType: 'image/png' })
      .expect(201);
    uploadedFiles.push(
      path.resolve(process.cwd(), 'uploads', upRes.body.data.filename as string),
    );

    const meBefore = await request(app.getHttpServer())
      .patch('/api/v1/deliveries/me')
      .set('Authorization', `Bearer ${partnerAToken}`)
      .send({
        profilePhotoUrl: upRes.body.data.url,
        licenseImageUrl: upRes.body.data.url,
        documentUrls: [upRes.body.data.url],
      })
      .expect(200);
    partnerAId = meBefore.body.data.id as string;
    expect(meBefore.body.data.isVerified).toBe(false);

    // 2) Customer places 2-farm COD order (2 x 45 + 1 x 90 = 180 + 35 delivery = 215 INR)
    const orderRes = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        addressId: customerAddressId,
        items: [
          { produceItemId: prodAId, quantity: 2 },
          { produceItemId: prodBId, quantity: 1 },
        ],
        paymentMethod: PaymentMethod.COD,
        notes: 'Ring bell twice',
      })
      .expect(201);
    const order = orderRes.body.data;
    expect(Number(order.totalInr)).toBe(215);

    // Farmers accept, pack, and mark READY_FOR_PICKUP
    const subA = order.farmerOrders.find(
      (f: { farmer: { farmName: string } }) =>
        f.farmer.farmName === 'Cauvery Organic Acre',
    );
    const subB = order.farmerOrders.find(
      (f: { farmer: { farmName: string } }) =>
        f.farmer.farmName === 'Nilgiri Spice Farm',
    );

    for (const [token, subId] of [
      [farmerAToken, subA.id],
      [farmerBToken, subB.id],
    ]) {
      for (const status of [
        FarmerOrderStatus.CONFIRMED,
        FarmerOrderStatus.PACKED,
        FarmerOrderStatus.READY_FOR_PICKUP,
      ]) {
        await request(app.getHttpServer())
          .patch(`/api/v1/orders/farmer-orders/${subId}/status`)
          .set('Authorization', `Bearer ${token}`)
          .send({ status })
          .expect(200);
      }
    }

    // Unverified partner cannot claim or receive admin assignment
    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/available/${order.id}/claim`)
      .set('Authorization', `Bearer ${partnerAToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/v1/deliveries/assign')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ orderId: order.id, deliveryPartnerId: partnerAId })
      .expect(400);

    // Admin verifies Partner A
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/delivery-partners/${partnerAId}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    // Offline partner cannot receive assignment
    await request(app.getHttpServer())
      .patch('/api/v1/deliveries/me/availability')
      .set('Authorization', `Bearer ${partnerAToken}`)
      .send({ isAvailable: false })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/deliveries/assign')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ orderId: order.id, deliveryPartnerId: partnerAId })
      .expect(400);

    // Toggle Partner A back online
    await request(app.getHttpServer())
      .patch('/api/v1/deliveries/me/availability')
      .set('Authorization', `Bearer ${partnerAToken}`)
      .send({ isAvailable: true })
      .expect(200);

    // 3) Admin assigns order -> Partner B blocked (403) -> Partner A rejects once -> claims order cleanly
    const assignRes = await request(app.getHttpServer())
      .post('/api/v1/deliveries/assign')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        orderId: order.id,
        deliveryPartnerId: partnerAId,
        pickupNotes: 'Handle fresh tomatoes gently',
      })
      .expect(201);
    const initialAssignmentId = assignRes.body.data.id as string;

    await request(app.getHttpServer())
      .get(`/api/v1/deliveries/${initialAssignmentId}`)
      .set('Authorization', `Bearer ${partnerBToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${initialAssignmentId}/reject`)
      .set('Authorization', `Bearer ${partnerAToken}`)
      .send({ reason: 'Checking another stop first' })
      .expect(201);

    // Claim via available orders pool
    const availRes = await request(app.getHttpServer())
      .get('/api/v1/deliveries/available')
      .set('Authorization', `Bearer ${partnerAToken}`)
      .expect(200);
    expect(availRes.body.data.some((o: { id: string }) => o.id === order.id)).toBe(
      true,
    );

    const claimRes = await request(app.getHttpServer())
      .post(`/api/v1/deliveries/available/${order.id}/claim`)
      .set('Authorization', `Bearer ${partnerAToken}`)
      .expect(201);
    const assignment = claimRes.body.data;
    expect(assignment.status).toBe(DeliveryStatus.ACCEPTED);
    expect(assignment.pickupStops.length).toBe(2);

    // 4) Incomplete pickup guard blocks starting customer delivery
    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${assignment.id}/start-delivery`)
      .set('Authorization', `Bearer ${partnerAToken}`)
      .expect(400);

    // Complete Stop 1 & Stop 2
    for (const stop of assignment.pickupStops) {
      await request(app.getHttpServer())
        .patch(`/api/v1/deliveries/${assignment.id}/stops/${stop.id}`)
        .set('Authorization', `Bearer ${partnerAToken}`)
        .send({ status: PickupStopStatus.ARRIVED })
        .expect(200);

      await request(app.getHttpServer())
        .patch(`/api/v1/deliveries/${assignment.id}/stops/${stop.id}`)
        .set('Authorization', `Bearer ${partnerAToken}`)
        .send({ status: PickupStopStatus.PICKED_UP })
        .expect(200);
    }

    // 5) Start customer delivery -> OUT_FOR_DELIVERY & Customer OTP emitted
    const startRes = await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${assignment.id}/start-delivery`)
      .set('Authorization', `Bearer ${partnerAToken}`)
      .expect(201);
    expect(startRes.body.data.status).toBe(DeliveryStatus.OUT_FOR_DELIVERY);
    expect(startRes.body.data.deliveryOtpHash).toBeUndefined();

    const custOrderTrack = await request(app.getHttpServer())
      .get(`/api/v1/orders/${order.id}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    const otp = custOrderTrack.body.data.delivery.customerOtp as string;
    expect(otp).toMatch(/^\d{6}$/);

    // Invalid OTP & mismatched COD amount rejected
    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${assignment.id}/complete`)
      .set('Authorization', `Bearer ${partnerAToken}`)
      .send({ otp: '000000', codCollectedAmountInr: 215 })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${assignment.id}/complete`)
      .set('Authorization', `Bearer ${partnerAToken}`)
      .send({ otp, codCollectedAmountInr: 150 }) // Partners cannot change price
      .expect(400);

    // 6) Valid OTP + exact COD amount completes delivery
    const completeRes = await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${assignment.id}/complete`)
      .set('Authorization', `Bearer ${partnerAToken}`)
      .send({
        otp,
        codCollectedAmountInr: 215,
        proofImageUrl: upRes.body.data.url,
      })
      .expect(201);
    expect(completeRes.body.data.status).toBe(DeliveryStatus.DELIVERED);
    expect(Number(completeRes.body.data.codCollectedAmountInr)).toBe(215);
    expect(Number(completeRes.body.data.deliveryFeeEarnedInr)).toBe(35);

    const deliveredOrder = await prisma.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { payments: true },
    });
    expect(deliveredOrder.status).toBe(OrderStatus.DELIVERED);
    expect(deliveredOrder.payments[0].status).toBe(PaymentStatus.PENDING);

    // 7) Admin reconciles COD -> Payment becomes PAID & Dashboard/History reflect real earnings
    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${assignment.id}/reconcile-cod`)
      .set('Authorization', `Bearer ${partnerAToken}`)
      .send({ notes: 'Partner cannot self-reconcile' })
      .expect(403);

    const reconcileRes = await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${assignment.id}/reconcile-cod`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ notes: 'Cash remitted at Coimbatore hub' })
      .expect(201);
    expect(reconcileRes.body.data.codReconciledAt).toBeTruthy();

    const paidPayment = await prisma.payment.findUniqueOrThrow({
      where: { id: deliveredOrder.payments[0].id },
    });
    expect(paidPayment.status).toBe(PaymentStatus.PAID);

    const dashRes = await request(app.getHttpServer())
      .get('/api/v1/deliveries/me/dashboard')
      .set('Authorization', `Bearer ${partnerAToken}`)
      .expect(200);
    expect(dashRes.body.data.summary.completedCount).toBe(1);
    expect(Number(dashRes.body.data.summary.dailyEarningsInr)).toBe(35);
    expect(Number(dashRes.body.data.summary.pendingCodToRemitInr)).toBe(0);

    const historyRes = await request(app.getHttpServer())
      .get('/api/v1/deliveries/me/history')
      .set('Authorization', `Bearer ${partnerAToken}`)
      .expect(200);
    expect(historyRes.body.data.completedCount).toBe(1);
    expect(Number(historyRes.body.data.totalEarnedInr)).toBe(35);
  });

  it('records delivery failure reason and customer notification cleanly', async () => {
    const orderRes = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        addressId: customerAddressId,
        items: [{ produceItemId: prodAId, quantity: 1 }],
        paymentMethod: PaymentMethod.COD,
      })
      .expect(201);
    const order = orderRes.body.data;

    const assignRes = await request(app.getHttpServer())
      .post('/api/v1/deliveries/assign')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ orderId: order.id, deliveryPartnerId: partnerAId })
      .expect(201);
    const delId = assignRes.body.data.id as string;

    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${delId}/fail`)
      .set('Authorization', `Bearer ${partnerAToken}`)
      .send({ reason: 'Gate locked and phone unanswered' })
      .expect(201);

    const historyRes = await request(app.getHttpServer())
      .get('/api/v1/deliveries/me/history')
      .set('Authorization', `Bearer ${partnerAToken}`)
      .expect(200);
    expect(historyRes.body.data.failedCount).toBe(1);
    expect(historyRes.body.data.failedDeliveries[0].failureReason).toBe(
      'Gate locked and phone unanswered',
    );
  });
});
