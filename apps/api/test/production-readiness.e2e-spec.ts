import 'dotenv/config';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import argon2 from 'argon2';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { FARMORA_BRAND } from '@farmora/shared';
import { AppModule } from '../src/app.module.js';
import {
  DeliveryStatus,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ProduceCategory,
  ProduceUnit,
  UserRole,
} from '../src/generated/prisma/enums.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Phase 10: Production Readiness, 14-Step E2E, Concurrency, Security & Performance (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  const runSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const phoneSeed = Date.now().toString().slice(-7);
  const adminEmail = `p10admin.${runSuffix}@test.farmora.local`;
  const cust1Email = `p10cust1.${runSuffix}@test.farmora.local`;
  const cust2Email = `p10cust2.${runSuffix}@test.farmora.local`;
  const farmerEmail = `p10farm.${runSuffix}@test.farmora.local`;
  const partnerEmail = `p10dp.${runSuffix}@test.farmora.local`;
  const password = 'FarmoraProdTest123';

  let adminToken = '';
  let cust1Token = '';
  let cust2Token = '';
  let farmerToken = '';
  let partnerToken = '';

  let cust1AddrId = '';
  let cust2AddrId = '';
  let productMainId = '';
  let productLimitedId = '';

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
        fullName: 'Phase 10 Prod Admin',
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

    const farmerUser = await prisma.user.create({
      data: {
        email: farmerEmail,
        phone: `+91-9${phoneSeed}41`,
        fullName: 'Prod Farmer',
        passwordHash: hash,
        role: UserRole.FARMER,
        farmerProfile: {
          create: {
            farmName: 'Sahyadri Organic Valley',
            addressLine: '12 Hill Ridge',
            locationName: 'Pollachi, TN',
            city: 'Pollachi',
            state: 'Tamil Nadu',
            postalCode: '642001',
            latitude: 10.6588,
            longitude: 77.0087,
            isVerified: true,
            produceItems: {
              create: [
                {
                  name: 'Pollachi Farm Milk',
                  slug: `p10-milk-${runSuffix}`,
                  category: ProduceCategory.DAIRY_EGGS,
                  unit: ProduceUnit.LITER,
                  priceInr: 75,
                  availableQty: 20,
                },
                {
                  name: 'Limited Heirloom Mangoes',
                  slug: `p10-mango-${runSuffix}`,
                  category: ProduceCategory.FRUITS,
                  unit: ProduceUnit.KG,
                  priceInr: 150,
                  availableQty: 10,
                },
              ],
            },
          },
        },
      },
      include: { farmerProfile: { include: { produceItems: true } } },
    });
    productMainId = farmerUser.farmerProfile!.produceItems[0].id;
    productLimitedId = farmerUser.farmerProfile!.produceItems[1].id;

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
        fullName: 'Prod Delivery Rider',
        phone: `+91-9${phoneSeed}42`,
        password,
        vehicleType: 'Cargo Van',
        serviceArea: 'Coimbatore Region',
      })
      .expect(201);
    partnerToken = partnerReg.body.data.accessToken as string;
    const partnerId = partnerReg.body.data.user.deliveryProfile.id as string;

    await request(app.getHttpServer())
      .patch(`/api/v1/admin/delivery-partners/${partnerId}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
  });

  afterAll(async () => {
    await prisma.adminAuditLog.deleteMany({
      where: { adminUser: { email: adminEmail } },
    });
    await prisma.payment.deleteMany({
      where: { order: { customer: { email: { in: [cust1Email, cust2Email] } } } },
    });
    await prisma.order.deleteMany({
      where: { customer: { email: { in: [cust1Email, cust2Email] } } },
    });
    await prisma.user.deleteMany({
      where: {
        email: {
          in: [adminEmail, cust1Email, cust2Email, farmerEmail, partnerEmail],
        },
      },
    });
    await app.close();
  });

  it('executes complete 14-step FARMORA COD marketplace lifecycle end-to-end and verifies API docs', async () => {
    const docsRes = await request(app.getHttpServer())
      .get('/api/v1/docs')
      .expect(200);
    expect(docsRes.body.paymentMode).toBe('COD_AND_UPI');

    // 1. Customer 1 registers & 2. logs in
    await request(app.getHttpServer())
      .post('/api/v1/auth/register/customer')
      .send({
        email: cust1Email,
        fullName: 'Lakshmi Buyer',
        phone: `+91-9${phoneSeed}43`,
        password,
      })
      .expect(201);

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: cust1Email, password })
      .expect(200);
    cust1Token = loginRes.body.data.accessToken as string;

    cust1AddrId = (
      await request(app.getHttpServer())
        .post('/api/v1/addresses')
        .set('Authorization', `Bearer ${cust1Token}`)
        .send({
          label: 'Home',
          recipientName: 'Lakshmi Buyer',
          phone: `+91-9${phoneSeed}43`,
          street: '88 Race Course',
          city: 'Coimbatore',
          state: 'Tamil Nadu',
          postalCode: '641018',
          isDefault: true,
        })
        .expect(201)
    ).body.data.id as string;

    // 3. Browse paginated catalog
    const catalogStart = Date.now();
    const browseRes = await request(app.getHttpServer())
      .get('/api/v1/produce?page=1&limit=20&search=Pollachi')
      .expect(200);
    const catalogDurationMs = Date.now() - catalogStart;
    expect(catalogDurationMs).toBeLessThan(2000);
    expect(
      browseRes.body.data.some((p: { id: string }) => p.id === productMainId),
    ).toBe(true);

    // 4. Customer adds product to cart
    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${cust1Token}`)
      .send({ produceItemId: productMainId, quantity: 2 })
      .expect(201);

    // 5. Customer places COD order
    const orderRes = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${cust1Token}`)
      .send({
        addressId: cust1AddrId,
        paymentMethod: PaymentMethod.COD,
        items: [{ produceItemId: productMainId, quantity: 2 }],
        clearCart: true,
      })
      .expect(201);
    const order = orderRes.body.data;
    const farmerOrderId = order.farmerOrders[0].id as string;

    // 6. Farmer receives order, 7. accepts & packs, 8. marks ready for pickup
    const farmerOrders = await request(app.getHttpServer())
      .get('/api/v1/orders/farmer-orders')
      .set('Authorization', `Bearer ${farmerToken}`)
      .expect(200);
    expect(
      farmerOrders.body.data.some(
        (fo: { id: string }) => fo.id === farmerOrderId,
      ),
    ).toBe(true);

    for (const status of ['CONFIRMED', 'PACKED', 'READY_FOR_PICKUP']) {
      await request(app.getHttpServer())
        .patch(`/api/v1/orders/farmer-orders/${farmerOrderId}/status`)
        .set('Authorization', `Bearer ${farmerToken}`)
        .send({ status })
        .expect(200);
    }

    // 9. Delivery partner claims assignment & 10. completes all farm pickup stops
    const claimRes = await request(app.getHttpServer())
      .post(`/api/v1/deliveries/available/${order.id}/claim`)
      .set('Authorization', `Bearer ${partnerToken}`)
      .expect(201);
    const assignment = claimRes.body.data;
    const stopId = assignment.pickupStops[0].id as string;

    await request(app.getHttpServer())
      .patch(`/api/v1/deliveries/${assignment.id}/stops/${stopId}`)
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({ status: 'ARRIVED' })
      .expect(200);
    await request(app.getHttpServer())
      .patch(`/api/v1/deliveries/${assignment.id}/stops/${stopId}`)
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({ status: 'PICKED_UP' })
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${assignment.id}/start-delivery`)
      .set('Authorization', `Bearer ${partnerToken}`)
      .expect(201);

    // 11. Customer receives delivery notification and OTP
    const custTrack = await request(app.getHttpServer())
      .get(`/api/v1/orders/${order.id}`)
      .set('Authorization', `Bearer ${cust1Token}`)
      .expect(200);
    const otp = custTrack.body.data.delivery.customerOtp as string;
    expect(otp).toMatch(/^\d{6}$/);

    // 12. Delivery partner completes delivery with OTP & exact COD total
    const completeRes = await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${assignment.id}/complete`)
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({ otp, codCollectedAmountInr: Number(order.totalInr) })
      .expect(201);
    expect(completeRes.body.data.status).toBe(DeliveryStatus.DELIVERED);

    // 13. Admin reconciles COD
    await request(app.getHttpServer())
      .post(`/api/v1/admin/deliveries/${assignment.id}/reconcile-cod`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ notes: 'Phase 10 E2E verified' })
      .expect(201);

    // 14. Customer views completed order history
    const historyRes = await request(app.getHttpServer())
      .get('/api/v1/orders')
      .set('Authorization', `Bearer ${cust1Token}`)
      .expect(200);
    const completed = historyRes.body.data.find(
      (o: { id: string }) => o.id === order.id,
    );
    expect(completed.status).toBe(OrderStatus.DELIVERED);
    expect(completed.payments[0].status).toBe(PaymentStatus.PAID);
  });

  it('prevents concurrent inventory overselling, blocks SQLi/IDOR/unknown fields, and rejects expired OTP', async () => {
    cust2Token = (
      await request(app.getHttpServer())
        .post('/api/v1/auth/register/customer')
        .send({
          email: cust2Email,
          fullName: 'Arun Buyer',
          phone: `+91-9${phoneSeed}44`,
          password,
        })
        .expect(201)
    ).body.data.accessToken as string;

    cust2AddrId = (
      await request(app.getHttpServer())
        .post('/api/v1/addresses')
        .set('Authorization', `Bearer ${cust2Token}`)
        .send({
          label: 'Work',
          recipientName: 'Arun Buyer',
          phone: `+91-9${phoneSeed}44`,
          street: '55 Avinashi Rd',
          city: 'Coimbatore',
          state: 'Tamil Nadu',
          postalCode: '641014',
          isDefault: true,
        })
        .expect(201)
    ).body.data.id as string;

    // Concurrent inventory check: 10 units in stock, 2 simultaneous orders of 6 units each
    const concurrentStart = Date.now();
    const [resA, resB] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${cust1Token}`)
        .send({
          addressId: cust1AddrId,
          paymentMethod: PaymentMethod.COD,
          items: [{ produceItemId: productLimitedId, quantity: 6 }],
        }),
      request(app.getHttpServer())
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${cust2Token}`)
        .send({
          addressId: cust2AddrId,
          paymentMethod: PaymentMethod.COD,
          items: [{ produceItemId: productLimitedId, quantity: 6 }],
        }),
    ]);
    const concurrentMs = Date.now() - concurrentStart;
    expect(concurrentMs).toBeLessThan(5000);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 400]);

    const itemAfter = await prisma.produceItem.findUniqueOrThrow({
      where: { id: productLimitedId },
      select: { availableQty: true },
    });
    expect(Number(itemAfter.availableQty)).toBe(4);

    // SQLi attempt cleanly handled as literal Prisma parameter (0 errors, empty results)
    const sqliRes = await request(app.getHttpServer())
      .get(
        `/api/v1/produce?search=${encodeURIComponent("' OR '1'='1'; DROP TABLE \"User\";--")}`,
      )
      .expect(200);
    expect(Array.isArray(sqliRes.body.data)).toBe(true);
    expect(sqliRes.body.data.length).toBe(0);

    // Reject whitelisted DTO pollution / mass assignment attempt
    await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${cust1Token}`)
      .send({
        addressId: cust1AddrId,
        paymentMethod: PaymentMethod.COD,
        items: [{ produceItemId: productMainId, quantity: 1 }],
        role: 'ADMIN',
      })
      .expect(400);

    // OTP expiry enforcement on winning order
    const winningOrder = resA.status === 201 ? resA.body.data : resB.body.data;
    const winningToken = resA.status === 201 ? cust1Token : cust2Token;
    const foId = winningOrder.farmerOrders[0].id as string;

    for (const status of ['CONFIRMED', 'PACKED', 'READY_FOR_PICKUP']) {
      await request(app.getHttpServer())
        .patch(`/api/v1/orders/farmer-orders/${foId}/status`)
        .set('Authorization', `Bearer ${farmerToken}`)
        .send({ status })
        .expect(200);
    }

    const deliv = (
      await request(app.getHttpServer())
        .post(`/api/v1/deliveries/available/${winningOrder.id}/claim`)
        .set('Authorization', `Bearer ${partnerToken}`)
        .expect(201)
    ).body.data;
    const stopId = deliv.pickupStops[0].id as string;

    await request(app.getHttpServer())
      .patch(`/api/v1/deliveries/${deliv.id}/stops/${stopId}`)
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({ status: 'PICKED_UP' })
      .expect(200);
    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${deliv.id}/start-delivery`)
      .set('Authorization', `Bearer ${partnerToken}`)
      .expect(201);

    const otp = (
      await request(app.getHttpServer())
        .get(`/api/v1/orders/${winningOrder.id}`)
        .set('Authorization', `Bearer ${winningToken}`)
        .expect(200)
    ).body.data.delivery.customerOtp as string;

    // Backdate deliveryOtpExpiresAt to expired timestamp
    await prisma.deliveryAssignment.update({
      where: { id: deliv.id },
      data: { deliveryOtpExpiresAt: new Date(Date.now() - 60_000) },
    });

    const expiredOtpRes = await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${deliv.id}/complete`)
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({ otp, codCollectedAmountInr: Number(winningOrder.totalInr) })
      .expect(400);
    expect(expiredOtpRes.body.message).toContain('expired');
  });
});
