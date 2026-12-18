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
  FarmerOrderStatus,
  PaymentMethod,
  PaymentStatus,
  ProduceCategory,
  ProduceUnit,
  UserRole,
} from '../src/generated/prisma/enums.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Phase 6: Complete Farmer Application & Multi-Role Integration (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  const runSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const farmerAEmail = `farmer6a.${runSuffix}@test.farmora.local`;
  const farmerBEmail = `farmer6b.${runSuffix}@test.farmora.local`;
  const customerEmail = `cust6.${runSuffix}@test.farmora.local`;
  const adminEmail = `admin6.${runSuffix}@test.farmora.local`;
  const password = 'FarmoraPhase6Test123';

  let farmerAToken = '';
  let farmerBToken = '';
  let customerToken = '';
  let adminToken = '';
  let farmerAProfileId = '';
  let customerAddressId = '';
  const uploadedPaths: string[] = [];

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
        fullName: 'Phase6 Admin',
        passwordHash: hash,
        role: UserRole.ADMIN,
      },
    });

    const regA = await request(app.getHttpServer())
      .post('/api/v1/auth/register/farmer')
      .send({
        email: farmerAEmail,
        fullName: 'Ramesh Farmer',
        phone: `+91-98${Date.now().toString().slice(-8)}`,
        password,
        farmName: 'Kaveri Natural Harvest',
        addressLine: '21 Cauvery Bank Road',
        locationName: 'Erode, Tamil Nadu',
        city: 'Erode',
        state: 'Tamil Nadu',
        postalCode: '638001',
        bio: 'Heirloom natural produce',
      })
      .expect(201);
    farmerAToken = regA.body.data.accessToken as string;

    const regB = await request(app.getHttpServer())
      .post('/api/v1/auth/register/farmer')
      .send({
        email: farmerBEmail,
        fullName: 'Kavitha Grower',
        password,
        farmName: 'Nilgiri Terrace Farm',
        locationName: 'Ooty, Tamil Nadu',
        city: 'Ooty',
        state: 'Tamil Nadu',
        postalCode: '643001',
      })
      .expect(201);
    farmerBToken = regB.body.data.accessToken as string;

    const custReg = await request(app.getHttpServer())
      .post('/api/v1/auth/register/customer')
      .send({
        email: customerEmail,
        fullName: 'Ananya Customer',
        password,
      })
      .expect(201);
    customerToken = custReg.body.data.accessToken as string;

    const adminLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/login')
      .send({ email: adminEmail, password })
      .expect(200);
    adminToken = adminLogin.body.data.accessToken as string;

    const addrRes = await request(app.getHttpServer())
      .post('/api/v1/addresses')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        label: 'Home',
        recipientName: 'Ananya Customer',
        phone: '+91-9800000777',
        street: '55 Meadow Lane',
        city: 'Coimbatore',
        state: 'Tamil Nadu',
        postalCode: '641002',
        isDefault: true,
      })
      .expect(201);
    customerAddressId = addrRes.body.data.id as string;
  });

  afterAll(async () => {
    for (const filePath of uploadedPaths) {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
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
          in: [farmerAEmail, farmerBEmail, customerEmail, adminEmail],
        },
      },
    });
    await app.close();
  });

  it('manages farmer profile, admin verification, image upload, product CRUD, atomic stock logs, COD orders, and real analytics', async () => {
    // 1) Farmer profile & self-verification prevention
    const meRes1 = await request(app.getHttpServer())
      .get('/api/v1/farmers/me')
      .set('Authorization', `Bearer ${farmerAToken}`)
      .expect(200);
    farmerAProfileId = meRes1.body.data.id as string;
    expect(meRes1.body.data.isVerified).toBe(false);
    expect(meRes1.body.data.addressLine).toBe('21 Cauvery Bank Road');

    await request(app.getHttpServer())
      .patch('/api/v1/farmers/me')
      .set('Authorization', `Bearer ${farmerAToken}`)
      .send({ isVerified: true })
      .expect(400);

    await request(app.getHttpServer())
      .patch(`/api/v1/admin/farmers/${farmerAProfileId}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    // 2) Image upload (Farmer allowed, Customer blocked, invalid MIME blocked)
    const tinyPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
      'base64',
    );

    await request(app.getHttpServer())
      .post('/api/v1/uploads/images')
      .set('Authorization', `Bearer ${customerToken}`)
      .attach('file', tinyPng, { filename: 'test.png', contentType: 'image/png' })
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/v1/uploads/images')
      .set('Authorization', `Bearer ${farmerAToken}`)
      .attach('file', Buffer.from('plain text'), {
        filename: 'bad.txt',
        contentType: 'text/plain',
      })
      .expect(400);

    const uploadRes = await request(app.getHttpServer())
      .post('/api/v1/uploads/images')
      .set('Authorization', `Bearer ${farmerAToken}`)
      .attach('file', tinyPng, {
        filename: 'tomato.png',
        contentType: 'image/png',
      })
      .expect(201);

    const uploadedUrl = uploadRes.body.data.url as string;
    const uploadedFile = uploadRes.body.data.filename as string;
    uploadedPaths.push(path.resolve(process.cwd(), 'uploads', uploadedFile));

    await request(app.getHttpServer())
      .patch('/api/v1/farmers/me')
      .set('Authorization', `Bearer ${farmerAToken}`)
      .send({
        bio: 'Updated bio with uploaded cover image',
        coverImageUrl: uploadedUrl,
        galleryImageUrls: [uploadedUrl],
      })
      .expect(200);

    // 3) Product creation with subcategory, minOrderQty, discountPercent (10%), lowStockThreshold
    const prodARes = await request(app.getHttpServer())
      .post('/api/v1/produce')
      .set('Authorization', `Bearer ${farmerAToken}`)
      .send({
        name: `Heirloom Tomato ${runSuffix}`,
        description: 'Fresh vine tomatoes',
        category: ProduceCategory.VEGETABLES,
        subcategory: 'Vine Vegetables',
        unit: ProduceUnit.KG,
        priceInr: 50,
        discountPercent: 10, // Effective price = ₹45.00
        availableQty: 12,
        lowStockThreshold: 5,
        minOrderQty: 2,
        isOrganic: true,
        imageUrl: uploadedUrl,
        imageUrls: [uploadedUrl],
      })
      .expect(201);
    const prodA = prodARes.body.data;

    // Out-of-stock item stays visible in customer feed with availableQty = 0
    const outOfStockRes = await request(app.getHttpServer())
      .post('/api/v1/produce')
      .set('Authorization', `Bearer ${farmerAToken}`)
      .send({
        name: `Rare Mango ${runSuffix}`,
        category: ProduceCategory.FRUITS,
        unit: ProduceUnit.KG,
        priceInr: 120,
        availableQty: 0,
      })
      .expect(201);
    const outProd = outOfStockRes.body.data;

    const prodBRes = await request(app.getHttpServer())
      .post('/api/v1/produce')
      .set('Authorization', `Bearer ${farmerBToken}`)
      .send({
        name: `Ooty Carrots ${runSuffix}`,
        category: ProduceCategory.VEGETABLES,
        unit: ProduceUnit.KG,
        priceInr: 60,
        availableQty: 10,
      })
      .expect(201);
    const prodB = prodBRes.body.data;

    // Public catalog includes out-of-stock item for customers
    const publicFeed = await request(app.getHttpServer())
      .get(`/api/v1/produce?search=${encodeURIComponent(runSuffix)}`)
      .expect(200);
    expect(
      publicFeed.body.data.some((item: { id: string }) => item.id === outProd.id),
    ).toBe(true);

    // Atomic stock update + negative stock guard + stock logs + IDOR block
    await request(app.getHttpServer())
      .patch(`/api/v1/produce/${prodA.id}/stock`)
      .set('Authorization', `Bearer ${farmerBToken}`)
      .send({ mode: 'DELTA', quantity: 5, reason: 'Cross-farm IDOR' })
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/v1/produce/${prodA.id}/stock`)
      .set('Authorization', `Bearer ${farmerAToken}`)
      .send({ mode: 'DELTA', quantity: -20, reason: 'Excess deduction' })
      .expect(400);

    await request(app.getHttpServer())
      .patch(`/api/v1/produce/${prodA.id}/stock`)
      .set('Authorization', `Bearer ${farmerAToken}`)
      .send({ mode: 'DELTA', quantity: 3, reason: 'Afternoon harvest added' })
      .expect(200);

    const logsRes = await request(app.getHttpServer())
      .get(`/api/v1/produce/${prodA.id}/stock-logs`)
      .set('Authorization', `Bearer ${farmerAToken}`)
      .expect(200);
    expect(logsRes.body.data.length).toBe(2);

    // 4) Customer adds discounted item to cart & checks out multi-farm COD order
    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ produceItemId: prodA.id, quantity: 1 }) // Below minOrderQty=2
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ produceItemId: prodA.id, quantity: 2 }) // 2 x ₹45 = ₹90
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ produceItemId: prodB.id, quantity: 1 }) // 1 x ₹60 = ₹60
      .expect(201);

    const orderRes = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        addressId: customerAddressId,
        items: [
          { produceItemId: prodA.id, quantity: 2 },
          { produceItemId: prodB.id, quantity: 1 },
        ],
        paymentMethod: PaymentMethod.COD,
      })
      .expect(201);
    const parentOrder = orderRes.body.data;
    expect(Number(parentOrder.subtotalInr)).toBe(150);

    // Farmer A views own sub-order with read-only COD status; blocked from collecting COD
    const farmerOrdersRes = await request(app.getHttpServer())
      .get('/api/v1/orders/farmer-orders')
      .set('Authorization', `Bearer ${farmerAToken}`)
      .expect(200);
    expect(farmerOrdersRes.body.data.length).toBe(1);
    const subOrderA = farmerOrdersRes.body.data[0];
    expect(subOrderA.order.payments[0].method).toBe(PaymentMethod.COD);
    expect(subOrderA.order.payments[0].status).toBe(PaymentStatus.PENDING);

    await request(app.getHttpServer())
      .post(`/api/v1/payments/orders/${parentOrder.id}/cod-collected`)
      .set('Authorization', `Bearer ${farmerAToken}`)
      .send({ notes: 'Farmer cannot collect' })
      .expect(403);

    // Farmer B rejects sub-order B with mandatory reason; Farmer A accepts -> packs -> ready for pickup
    const subOrderB = parentOrder.farmerOrders.find(
      (fo: { farmer: { farmName: string } }) =>
        fo.farmer.farmName === 'Nilgiri Terrace Farm',
    );
    await request(app.getHttpServer())
      .patch(`/api/v1/orders/farmer-orders/${subOrderB.id}/status`)
      .set('Authorization', `Bearer ${farmerBToken}`)
      .send({
        status: FarmerOrderStatus.REJECTED,
        reason: 'Lot damaged by rain',
      })
      .expect(200);

    for (const nextStatus of [
      FarmerOrderStatus.CONFIRMED,
      FarmerOrderStatus.PACKED,
      FarmerOrderStatus.READY_FOR_PICKUP,
    ]) {
      await request(app.getHttpServer())
        .patch(`/api/v1/orders/farmer-orders/${subOrderA.id}/status`)
        .set('Authorization', `Bearer ${farmerAToken}`)
        .send({ status: nextStatus })
        .expect(200);
    }

    // 5) Real Farmer Dashboard & Analytics endpoints
    const dashRes = await request(app.getHttpServer())
      .get('/api/v1/farmers/me/dashboard')
      .set('Authorization', `Bearer ${farmerAToken}`)
      .expect(200);
    expect(dashRes.body.data.farm.isVerified).toBe(true);
    expect(dashRes.body.data.summary.totalProducts).toBe(2);
    expect(dashRes.body.data.summary.outOfStockProducts).toBe(1);
    expect(Number(dashRes.body.data.summary.totalSalesInr)).toBe(90);

    const analyticsRes = await request(app.getHttpServer())
      .get('/api/v1/farmers/me/analytics?period=30d')
      .set('Authorization', `Bearer ${farmerAToken}`)
      .expect(200);
    expect(Number(analyticsRes.body.data.totals.periodSalesInr)).toBe(90);
    expect(analyticsRes.body.data.dailySales.length).toBeGreaterThanOrEqual(1);
    expect(analyticsRes.body.data.weeklySales.length).toBeGreaterThanOrEqual(1);
    expect(analyticsRes.body.data.monthlySales.length).toBeGreaterThanOrEqual(1);
    expect(analyticsRes.body.data.productPerformance[0].produceItemId).toBe(
      prodA.id,
    );

    // 6) Soft-delete out-of-stock product hides it cleanly
    await request(app.getHttpServer())
      .delete(`/api/v1/produce/${outProd.id}`)
      .set('Authorization', `Bearer ${farmerAToken}`)
      .expect(200);

    const publicFeedAfterDelete = await request(app.getHttpServer())
      .get(`/api/v1/produce?search=${encodeURIComponent(runSuffix)}`)
      .expect(200);
    expect(
      publicFeedAfterDelete.body.data.some(
        (item: { id: string }) => item.id === outProd.id,
      ),
    ).toBe(false);
  });
});
