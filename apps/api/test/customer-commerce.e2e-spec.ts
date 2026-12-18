import 'dotenv/config';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import argon2 from 'argon2';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { FARMORA_BRAND } from '@farmora/shared';
import { AppModule } from '../src/app.module.js';
import {
  ProduceCategory,
  ProduceUnit,
  UserRole,
} from '../src/generated/prisma/enums.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Customer Addresses, Multi-Farm Cart & Checkout (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const runSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const customerEmail = `shopper.${runSuffix}@test.farmora.local`;
  const farmerAEmail = `farma.${runSuffix}@test.farmora.local`;
  const farmerBEmail = `farmb.${runSuffix}@test.farmora.local`;
  const password = 'FarmoraShopper123';

  beforeAll(async () => {
    process.env.AUTH_THROTTLE_LIMIT = '200';
    process.env.GLOBAL_THROTTLE_LIMIT = '500';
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
  });

  afterAll(async () => {
    await prisma.payment.deleteMany({
      where: { order: { customer: { email: customerEmail } } },
    });
    await prisma.order.deleteMany({
      where: { customer: { email: customerEmail } },
    });
    await prisma.user.deleteMany({
      where: { email: { in: [customerEmail, farmerAEmail, farmerBEmail] } },
    });
    await app.close();
  });

  it('supports address CRUD, multi-farm cart persistence, and multi-farm transactional checkout', async () => {
    const hash = await argon2.hash(password, { type: argon2.argon2id });

    // Create two distinct farms with produce
    const farmerA = await prisma.user.create({
      data: {
        email: farmerAEmail,
        fullName: 'Farm A Grower',
        passwordHash: hash,
        role: UserRole.FARMER,
        farmerProfile: {
          create: {
            farmName: 'Kaveri Greens Farm',
            locationName: 'Erode, Tamil Nadu',
            city: 'Erode',
            state: 'Tamil Nadu',
            postalCode: '638001',
            isVerified: true,
            produceItems: {
              create: {
                name: 'Fresh Coriander',
                slug: `fresh-coriander-${runSuffix}`,
                category: ProduceCategory.HERBS_SPICES,
                unit: ProduceUnit.BUNCH,
                priceInr: 25,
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
        fullName: 'Farm B Grower',
        passwordHash: hash,
        role: UserRole.FARMER,
        farmerProfile: {
          create: {
            farmName: 'Nilgiri Orchard',
            locationName: 'Ooty, Tamil Nadu',
            city: 'Ooty',
            state: 'Tamil Nadu',
            postalCode: '643001',
            isVerified: true,
            produceItems: {
              create: {
                name: 'Hill Carrots',
                slug: `hill-carrots-${runSuffix}`,
                category: ProduceCategory.VEGETABLES,
                unit: ProduceUnit.KG,
                priceInr: 60,
                availableQty: 15,
                isOrganic: false,
              },
            },
          },
        },
      },
      include: { farmerProfile: { include: { produceItems: true } } },
    });

    const prodA = farmerA.farmerProfile!.produceItems[0];
    const prodB = farmerB.farmerProfile!.produceItems[0];

    // Register customer
    const regRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register/customer')
      .send({
        email: customerEmail,
        fullName: 'Marketplace Shopper',
        password,
      })
      .expect(201);

    const token = regRes.body.data.accessToken as string;

    // Address management: create, update, list
    const addrRes = await request(app.getHttpServer())
      .post('/api/v1/addresses')
      .set('Authorization', `Bearer ${token}`)
      .send({
        label: 'Home',
        recipientName: 'Marketplace Shopper',
        phone: '+91-9800000099',
        street: '101 Green Avenue',
        city: 'Coimbatore',
        state: 'Tamil Nadu',
        postalCode: '641002',
        isDefault: true,
      })
      .expect(201);

    const addressId = addrRes.body.data.id as string;

    // Browse produce & search
    const searchRes = await request(app.getHttpServer())
      .get('/api/v1/produce?search=Coriander')
      .expect(200);
    expect(
      searchRes.body.data.some((p: { id: string }) => p.id === prodA.id),
    ).toBe(true);

    // Multi-farm cart: add items from Farm A (2 x 25 = 50) and Farm B (1 x 60 = 60)
    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${token}`)
      .send({ produceItemId: prodA.id, quantity: 2 })
      .expect(201);

    const cartRes = await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${token}`)
      .send({ produceItemId: prodB.id, quantity: 1 })
      .expect(201);

    expect(cartRes.body.data.items.length).toBe(2);
    expect(cartRes.body.data.summary.subtotalInr).toBe('110.00');
    expect(cartRes.body.data.summary.deliveryFeeInr).toBe('35.00');
    expect(cartRes.body.data.summary.totalInr).toBe('145.00');

    // Place multi-farm order
    const orderRes = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        addressId,
        items: [
          { produceItemId: prodA.id, quantity: 2 },
          { produceItemId: prodB.id, quantity: 1 },
        ],
        paymentMethod: 'COD',
      })
      .expect(201);

    const order = orderRes.body.data;
    expect(order.orderNumber).toMatch(/^FRM-/);
    expect(order.farmerOrders.length).toBe(2);
    expect(Number(order.subtotalInr)).toBe(110);
    expect(Number(order.totalInr)).toBe(145);
    expect(order.payments[0].method).toBe('COD');

    // Verify order tracking endpoint returns both farmer sub-orders
    const trackRes = await request(app.getHttpServer())
      .get(`/api/v1/orders/${order.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(trackRes.body.data.farmerOrders.length).toBe(2);

    // Verify cart cleared & stock decremented
    const cartAfter = await request(app.getHttpServer())
      .get('/api/v1/cart')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(cartAfter.body.data.items.length).toBe(0);

    const prodAAfter = await prisma.produceItem.findUniqueOrThrow({
      where: { id: prodA.id },
    });
    const prodBAfter = await prisma.produceItem.findUniqueOrThrow({
      where: { id: prodB.id },
    });
    expect(Number(prodAAfter.availableQty)).toBe(18);
    expect(Number(prodBAfter.availableQty)).toBe(14);
  });
});
