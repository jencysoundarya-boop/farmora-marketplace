import 'dotenv/config';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import argon2 from 'argon2';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { FARMORA_BRAND } from '@farmora/shared';
import { AppModule } from '../src/app.module.js';
import {
  FarmerOrderStatus,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ProduceCategory,
  ProduceUnit,
  UserRole,
} from '../src/generated/prisma/enums.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Phase 5: COD Checkout, Cancellation & Multi-Farm Order Management (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  const runSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const customerAEmail = `codcust-a.${runSuffix}@test.farmora.local`;
  const customerBEmail = `codcust-b.${runSuffix}@test.farmora.local`;
  const farmerAEmail = `codfarm-a.${runSuffix}@test.farmora.local`;
  const farmerBEmail = `codfarm-b.${runSuffix}@test.farmora.local`;
  const adminEmail = `codadmin.${runSuffix}@test.farmora.local`;
  const password = 'FarmoraCodTest123';

  let customerAToken = '';
  let customerBToken = '';
  let farmerAToken = '';
  let farmerBToken = '';
  let adminToken = '';
  let customerAAddressId = '';
  let prodAId = '';
  let prodBId = '';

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
        fullName: 'COD Admin',
        passwordHash: hash,
        role: UserRole.ADMIN,
      },
    });

    const farmerA = await prisma.user.create({
      data: {
        email: farmerAEmail,
        fullName: 'Farmer Alpha',
        passwordHash: hash,
        role: UserRole.FARMER,
        farmerProfile: {
          create: {
            farmName: 'Kaveri Greens',
            locationName: 'Erode, TN',
            city: 'Erode',
            state: 'Tamil Nadu',
            postalCode: '638001',
            isVerified: true,
            produceItems: {
              create: {
                name: 'Organic Spinach',
                slug: `cod-spinach-${runSuffix}`,
                category: ProduceCategory.LEAFY_GREENS,
                unit: ProduceUnit.BUNCH,
                priceInr: 40,
                availableQty: 20,
                isOrganic: true,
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
        fullName: 'Farmer Beta',
        passwordHash: hash,
        role: UserRole.FARMER,
        farmerProfile: {
          create: {
            farmName: 'Nilgiri Harvest',
            locationName: 'Ooty, TN',
            city: 'Ooty',
            state: 'Tamil Nadu',
            postalCode: '643001',
            isVerified: true,
            produceItems: {
              create: {
                name: 'Mountain Beans',
                slug: `cod-beans-${runSuffix}`,
                category: ProduceCategory.VEGETABLES,
                unit: ProduceUnit.KG,
                priceInr: 70,
                availableQty: 20,
                isOrganic: false,
              },
            },
          },
        },
      },
      include: { farmerProfile: { include: { produceItems: true } } },
    });

    prodAId = farmerA.farmerProfile!.produceItems[0].id;
    prodBId = farmerB.farmerProfile!.produceItems[0].id;

    const custAReg = await request(app.getHttpServer())
      .post('/api/v1/auth/register/customer')
      .send({ email: customerAEmail, fullName: 'Customer Alpha', password })
      .expect(201);
    customerAToken = custAReg.body.data.accessToken as string;

    const custBReg = await request(app.getHttpServer())
      .post('/api/v1/auth/register/customer')
      .send({ email: customerBEmail, fullName: 'Customer Beta', password })
      .expect(201);
    customerBToken = custBReg.body.data.accessToken as string;

    const farmerALogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: farmerAEmail, password })
      .expect(200);
    farmerAToken = farmerALogin.body.data.accessToken as string;

    const farmerBLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: farmerBEmail, password })
      .expect(200);
    farmerBToken = farmerBLogin.body.data.accessToken as string;

    const adminLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/login')
      .send({ email: adminEmail, password })
      .expect(200);
    adminToken = adminLogin.body.data.accessToken as string;

    const addrRes = await request(app.getHttpServer())
      .post('/api/v1/addresses')
      .set('Authorization', `Bearer ${customerAToken}`)
      .send({
        label: 'Home',
        recipientName: 'Customer Alpha',
        phone: '+91-9800000100',
        street: '12 Orchard Lane',
        city: 'Coimbatore',
        state: 'Tamil Nadu',
        postalCode: '641002',
        isDefault: true,
      })
      .expect(201);
    customerAAddressId = addrRes.body.data.id as string;
  });

  afterAll(async () => {
    await prisma.adminAuditLog.deleteMany({
      where: { adminUser: { email: adminEmail } },
    });
    await prisma.payment.deleteMany({
      where: {
        order: { customer: { email: { in: [customerAEmail, customerBEmail] } } },
      },
    });
    await prisma.order.deleteMany({
      where: { customer: { email: { in: [customerAEmail, customerBEmail] } } },
    });
    await prisma.user.deleteMany({
      where: {
        email: {
          in: [
            customerAEmail,
            customerBEmail,
            farmerAEmail,
            farmerBEmail,
            adminEmail,
          ],
        },
      },
    });
    await app.close();
  });

  it('exposes COD and UPI QR payment methods and rejects unsupported online methods', async () => {
    const methodsRes = await request(app.getHttpServer())
      .get('/api/v1/payments/methods')
      .expect(200);
    expect(methodsRes.body.data.map((m: { method: string }) => m.method)).toEqual([
      PaymentMethod.COD,
      PaymentMethod.UPI,
    ]);
    expect(methodsRes.body.data.every((m: { enabled: boolean }) => m.enabled)).toBe(true);

    for (const unsupported of [
      PaymentMethod.CARD,
      PaymentMethod.NET_BANKING,
    ]) {
      await request(app.getHttpServer())
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${customerAToken}`)
        .send({
          addressId: customerAAddressId,
          items: [{ produceItemId: prodAId, quantity: 1 }],
          paymentMethod: unsupported,
        })
        .expect(400);
    }
  });

  it('places multi-farm COD orders with cart clearing, idempotency, farmer fulfilment, and RBAC', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${customerAToken}`)
      .send({ produceItemId: prodAId, quantity: 2 })
      .expect(201);

    const idemKey = `cod-idem-${runSuffix}`;
    const orderPayload = {
      addressId: customerAAddressId,
      items: [
        { produceItemId: prodAId, quantity: 2 }, // 80
        { produceItemId: prodBId, quantity: 1 }, // 70
      ],
      paymentMethod: PaymentMethod.COD,
      idempotencyKey: idemKey,
    };

    const res1 = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerAToken}`)
      .send(orderPayload)
      .expect(201);

    const res2 = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerAToken}`)
      .send(orderPayload)
      .expect(201);

    const order = res1.body.data;
    expect(res2.body.data.id).toBe(order.id);
    expect(order.farmerOrders.length).toBe(2);
    expect(Number(order.subtotalInr)).toBe(150);
    expect(Number(order.deliveryFeeInr)).toBe(35);
    expect(Number(order.totalInr)).toBe(185);
    expect(order.payments[0].method).toBe(PaymentMethod.COD);
    expect(order.payments[0].status).toBe(PaymentStatus.PENDING);

    // Cart cleared after COD checkout & inventory decremented once (20 -> 18, 20 -> 19)
    const cartAfter = await request(app.getHttpServer())
      .get('/api/v1/cart')
      .set('Authorization', `Bearer ${customerAToken}`)
      .expect(200);
    expect(cartAfter.body.data.items.length).toBe(0);

    const prodAAfter = await prisma.produceItem.findUniqueOrThrow({
      where: { id: prodAId },
    });
    expect(Number(prodAAfter.availableQty)).toBe(18);

    // Permissions check: Customer B and Farmer cannot inspect Customer A's payment record or admin refunds
    await request(app.getHttpServer())
      .get(`/api/v1/payments/orders/${order.id}`)
      .set('Authorization', `Bearer ${customerBToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .get(`/api/v1/payments/orders/${order.id}`)
      .set('Authorization', `Bearer ${farmerAToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/payments/refunds')
      .set('Authorization', `Bearer ${customerAToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/payments/refunds')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    // Farmer view excludes customer payment data and isolates sub-orders
    const farmerView = await request(app.getHttpServer())
      .get(`/api/v1/orders/${order.id}`)
      .set('Authorization', `Bearer ${farmerAToken}`)
      .expect(200);
    expect(farmerView.body.data.farmerOrders.length).toBe(1);
    expect(farmerView.body.data.payments).toEqual([]);

    const farmerASub = order.farmerOrders.find(
      (fo: { farmer: { farmName: string } }) =>
        fo.farmer.farmName === 'Kaveri Greens',
    );
    const farmerBSub = order.farmerOrders.find(
      (fo: { farmer: { farmName: string } }) =>
        fo.farmer.farmName === 'Nilgiri Harvest',
    );

    // Farmer B cannot update Farmer A's sub-order
    await request(app.getHttpServer())
      .patch(`/api/v1/orders/farmer-orders/${farmerASub.id}/status`)
      .set('Authorization', `Bearer ${farmerBToken}`)
      .send({ status: FarmerOrderStatus.CONFIRMED })
      .expect(403);

    // Farmer A & Farmer B confirm & pack -> parent Order becomes PACKED
    await request(app.getHttpServer())
      .patch(`/api/v1/orders/farmer-orders/${farmerASub.id}/status`)
      .set('Authorization', `Bearer ${farmerAToken}`)
      .send({ status: FarmerOrderStatus.CONFIRMED })
      .expect(200);
    await request(app.getHttpServer())
      .patch(`/api/v1/orders/farmer-orders/${farmerASub.id}/status`)
      .set('Authorization', `Bearer ${farmerAToken}`)
      .send({ status: FarmerOrderStatus.PACKED })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/orders/farmer-orders/${farmerBSub.id}/status`)
      .set('Authorization', `Bearer ${farmerBToken}`)
      .send({ status: FarmerOrderStatus.CONFIRMED })
      .expect(200);
    await request(app.getHttpServer())
      .patch(`/api/v1/orders/farmer-orders/${farmerBSub.id}/status`)
      .set('Authorization', `Bearer ${farmerBToken}`)
      .send({ status: FarmerOrderStatus.PACKED })
      .expect(200);

    // Admin marks COD payment collected
    const codCollectRes = await request(app.getHttpServer())
      .post(`/api/v1/payments/orders/${order.id}/cod-collected`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ notes: 'Cash received on delivery' })
      .expect(201);
    expect(codCollectRes.body.data.status).toBe(PaymentStatus.PAID);

    const trackRes = await request(app.getHttpServer())
      .get(`/api/v1/orders/${order.id}`)
      .set('Authorization', `Bearer ${customerAToken}`)
      .expect(200);
    expect(trackRes.body.data.status).toBe(OrderStatus.PACKED);
    expect(trackRes.body.data.statusHistory.length).toBeGreaterThanOrEqual(3);
  });

  it('cancels unpaid COD orders cleanly with inventory restoration and handles farmer sub-order rejection', async () => {
    const prodABefore = await prisma.produceItem.findUniqueOrThrow({
      where: { id: prodAId },
    });
    const prodBBefore = await prisma.produceItem.findUniqueOrThrow({
      where: { id: prodBId },
    });

    const createRes = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerAToken}`)
      .send({
        addressId: customerAAddressId,
        items: [
          { produceItemId: prodAId, quantity: 3 },
          { produceItemId: prodBId, quantity: 2 },
        ],
        paymentMethod: PaymentMethod.COD,
      })
      .expect(201);
    const order = createRes.body.data;

    // Farmer B rejects without reason -> 400; with reason -> restores prodB stock cleanly
    const farmerBSub = order.farmerOrders.find(
      (fo: { farmer: { farmName: string } }) =>
        fo.farmer.farmName === 'Nilgiri Harvest',
    );
    await request(app.getHttpServer())
      .patch(`/api/v1/orders/farmer-orders/${farmerBSub.id}/status`)
      .set('Authorization', `Bearer ${farmerBToken}`)
      .send({ status: FarmerOrderStatus.REJECTED })
      .expect(400);

    await request(app.getHttpServer())
      .patch(`/api/v1/orders/farmer-orders/${farmerBSub.id}/status`)
      .set('Authorization', `Bearer ${farmerBToken}`)
      .send({
        status: FarmerOrderStatus.REJECTED,
        reason: 'Rain affected harvest lot',
      })
      .expect(200);

    const prodBAfterReject = await prisma.produceItem.findUniqueOrThrow({
      where: { id: prodBId },
    });
    expect(Number(prodBAfterReject.availableQty)).toBe(
      Number(prodBBefore.availableQty),
    );

    // Customer cancels remaining unpaid COD order -> restores prodA once (does not double-restore prodB), cancels COD payment, creates zero refunds
    await request(app.getHttpServer())
      .post(`/api/v1/orders/${order.id}/cancel`)
      .set('Authorization', `Bearer ${customerAToken}`)
      .send({ reason: 'Changed delivery plan' })
      .expect(201);

    const prodAAfterCancel = await prisma.produceItem.findUniqueOrThrow({
      where: { id: prodAId },
    });
    const prodBAfterCancel = await prisma.produceItem.findUniqueOrThrow({
      where: { id: prodBId },
    });
    expect(Number(prodAAfterCancel.availableQty)).toBe(
      Number(prodABefore.availableQty),
    );
    expect(Number(prodBAfterCancel.availableQty)).toBe(
      Number(prodBBefore.availableQty),
    );

    const orderAfter = await prisma.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { payments: true, refunds: true },
    });
    expect(orderAfter.status).toBe(OrderStatus.CANCELLED);
    expect(orderAfter.payments[0].status).toBe(PaymentStatus.CANCELLED);
    expect(orderAfter.refunds.length).toBe(0);
  });
});
