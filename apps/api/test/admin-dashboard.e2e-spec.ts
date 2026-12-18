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

describe('Phase 8: Admin Web Dashboard API & RBAC Integration (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  const runSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const phoneSeed = Date.now().toString().slice(-7);
  const adminEmail = `p8admin.${runSuffix}@test.farmora.local`;
  const customerEmail = `p8cust.${runSuffix}@test.farmora.local`;
  const farmerEmail = `p8farmer.${runSuffix}@test.farmora.local`;
  const partnerEmail = `p8partner.${runSuffix}@test.farmora.local`;
  const password = 'FarmoraPhase8Test123';

  let adminToken = '';
  let customerToken = '';
  let farmerToken = '';
  let partnerToken = '';

  let customerId = '';
  let farmerProfileId = '';
  let partnerProfileId = '';
  let productId = '';
  let customerAddressId = '';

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
        fullName: 'Phase 8 Operations Admin',
        passwordHash: hash,
        role: UserRole.ADMIN,
        isActive: true,
      },
    });

    const adminLoginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/login')
      .send({ email: adminEmail, password })
      .expect(200);
    adminToken = adminLoginRes.body.data.accessToken as string;

    const custReg = await request(app.getHttpServer())
      .post('/api/v1/auth/register/customer')
      .send({
        email: customerEmail,
        fullName: 'Ananya Customer',
        phone: `+91-9${phoneSeed}11`,
        password,
      })
      .expect(201);
    customerToken = custReg.body.data.accessToken as string;
    customerId = custReg.body.data.user.id as string;

    const farmerReg = await request(app.getHttpServer())
      .post('/api/v1/auth/register/farmer')
      .send({
        email: farmerEmail,
        fullName: 'Selvam Grower',
        phone: `+91-9${phoneSeed}12`,
        password,
        farmName: 'Kaveri Organic Terrace',
        addressLine: '88 Canal Bank Rd',
        locationName: 'Thanjavur, TN',
        city: 'Thanjavur',
        state: 'Tamil Nadu',
        postalCode: '613001',
      })
      .expect(201);
    farmerToken = farmerReg.body.data.accessToken as string;
    farmerProfileId = farmerReg.body.data.user.farmerProfile.id as string;

    const partnerReg = await request(app.getHttpServer())
      .post('/api/v1/auth/register/delivery')
      .send({
        email: partnerEmail,
        fullName: 'Arjun Courier',
        phone: `+91-9${phoneSeed}13`,
        password,
        vehicleType: 'Cargo EV',
        vehicleNumber: 'TN-49-EV-1008',
        licenseReference: 'TN4920220001008',
        serviceArea: 'Thanjavur Urban',
      })
      .expect(201);
    partnerToken = partnerReg.body.data.accessToken as string;
    partnerProfileId = partnerReg.body.data.user.deliveryProfile.id as string;

    const addrRes = await request(app.getHttpServer())
      .post('/api/v1/addresses')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        label: 'Home',
        recipientName: 'Ananya Customer',
        phone: `+91-9${phoneSeed}11`,
        street: '14 Temple Road',
        city: 'Thanjavur',
        state: 'Tamil Nadu',
        postalCode: '613001',
        isDefault: true,
      })
      .expect(201);
    customerAddressId = addrRes.body.data.id as string;
  });

  afterAll(async () => {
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
          in: [adminEmail, customerEmail, farmerEmail, partnerEmail],
        },
      },
    });
    await app.close();
  });

  it('enforces strict ADMIN-only access across all Phase 8 admin endpoints', async () => {
    await request(app.getHttpServer()).get('/api/v1/admin/dashboard').expect(401);

    for (const nonAdminToken of [customerToken, farmerToken, partnerToken]) {
      await request(app.getHttpServer())
        .get('/api/v1/admin/dashboard')
        .set('Authorization', `Bearer ${nonAdminToken}`)
        .expect(403);
      await request(app.getHttpServer())
        .get('/api/v1/admin/farmers')
        .set('Authorization', `Bearer ${nonAdminToken}`)
        .expect(403);
      await request(app.getHttpServer())
        .get('/api/v1/admin/customers')
        .set('Authorization', `Bearer ${nonAdminToken}`)
        .expect(403);
      await request(app.getHttpServer())
        .get('/api/v1/admin/cod/overview')
        .set('Authorization', `Bearer ${nonAdminToken}`)
        .expect(403);
      await request(app.getHttpServer())
        .get('/api/v1/admin/reports?type=sales')
        .set('Authorization', `Bearer ${nonAdminToken}`)
        .expect(403);
    }
  });

  it('supports full admin marketplace management, approvals, COD flow, notifications, reports, and audit logs', async () => {
    // 1) Registration alerts emitted to admin notifications
    const initNotifRes = await request(app.getHttpServer())
      .get('/api/v1/admin/notifications')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(initNotifRes.body.data.summary.pendingFarmers).toBeGreaterThanOrEqual(1);
    expect(
      initNotifRes.body.data.summary.pendingDeliveryPartners,
    ).toBeGreaterThanOrEqual(1);
    expect(
      initNotifRes.body.data.items.some(
        (n: { eventType: string }) =>
          n.eventType === 'ADMIN_FARMER_APPROVAL_PENDING',
      ),
    ).toBe(true);

    // 2) Farmer reject -> re-verify flow
    const rejectFarmerRes = await request(app.getHttpServer())
      .patch(`/api/v1/admin/farmers/${farmerProfileId}/reject`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Please add farm photo' })
      .expect(200);
    expect(rejectFarmerRes.body.data.isVerified).toBe(false);
    expect(rejectFarmerRes.body.data.verificationRejectionReason).toBe(
      'Please add farm photo',
    );

    const verifyFarmerRes = await request(app.getHttpServer())
      .patch(`/api/v1/admin/farmers/${farmerProfileId}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(verifyFarmerRes.body.data.isVerified).toBe(true);

    const farmerListRes = await request(app.getHttpServer())
      .get('/api/v1/admin/farmers?search=Kaveri')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(
      farmerListRes.body.data.items.some(
        (f: { id: string }) => f.id === farmerProfileId,
      ),
    ).toBe(true);

    // 3) Delivery Partner reject -> verify flow
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/delivery-partners/${partnerProfileId}/reject`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Blur licence upload' })
      .expect(200);

    const verifyPartnerRes = await request(app.getHttpServer())
      .patch(`/api/v1/admin/delivery-partners/${partnerProfileId}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(verifyPartnerRes.body.data.isVerified).toBe(true);

    // Rejected partner was marked offline; after admin approval, partner toggles online
    await request(app.getHttpServer())
      .patch('/api/v1/deliveries/me/availability')
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({ isAvailable: true })
      .expect(200);

    // 4) Verified farmer lists product -> Admin inspects, edits discount/stock & sees stock logs
    const createProdRes = await request(app.getHttpServer())
      .post('/api/v1/produce')
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({
        name: 'Thanjavur Red Bananas',
        category: ProduceCategory.FRUITS,
        subcategory: 'Bananas',
        unit: ProduceUnit.KG,
        priceInr: 70,
        availableQty: 12,
        lowStockThreshold: 8,
      })
      .expect(201);
    productId = createProdRes.body.data.id as string;

    const prodUpdateRes = await request(app.getHttpServer())
      .patch(`/api/v1/admin/products/${productId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ discountPercent: 10, isAvailable: true })
      .expect(200);
    expect(Number(prodUpdateRes.body.data.discountPercent)).toBe(10);

    await request(app.getHttpServer())
      .patch(`/api/v1/admin/products/${productId}/stock`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        mode: 'SET',
        quantity: 10,
        reason: 'Admin initial QA count verified',
      })
      .expect(200);

    const adminProdsRes = await request(app.getHttpServer())
      .get('/api/v1/admin/products?search=Red%20Bananas')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(adminProdsRes.body.data.items.length).toBeGreaterThanOrEqual(1);

    const stockLogsRes = await request(app.getHttpServer())
      .get('/api/v1/admin/inventory/stock-logs')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(
      stockLogsRes.body.data.some(
        (l: { produceItemId: string }) => l.produceItemId === productId,
      ),
    ).toBe(true);

    // 5) Customer places COD order (triggers low-stock alert since 10 - 3 = 7 <= 8 threshold)
    const orderRes = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        addressId: customerAddressId,
        paymentMethod: PaymentMethod.COD,
        items: [{ produceItemId: productId, quantity: 3 }],
      })
      .expect(201);
    const order = orderRes.body.data;
    const farmerOrderId = order.farmerOrders[0].id as string;

    // 6) Complete farmer -> delivery OTP -> COD collection -> admin reconciliation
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
    expect(assignment.deliveryOtpHash).toBeUndefined();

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

    // Admin delivery list and order detail NEVER expose OTP hash or customerOtp
    const adminDeliveriesRes = await request(app.getHttpServer())
      .get('/api/v1/admin/deliveries')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const adminDelivery = adminDeliveriesRes.body.data.items.find(
      (d: { id: string }) => d.id === assignment.id,
    );
    expect(adminDelivery).toBeDefined();
    expect(adminDelivery.deliveryOtpHash).toBeUndefined();

    const adminOrderDetail = await request(app.getHttpServer())
      .get(`/api/v1/admin/orders/${order.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(adminOrderDetail.body.data.delivery.deliveryOtpHash).toBeUndefined();
    expect(adminOrderDetail.body.data.delivery.customerOtp).toBeUndefined();

    // Customer fetches OTP -> delivery partner completes COD delivery -> admin reconciles
    const custOrderRes = await request(app.getHttpServer())
      .get(`/api/v1/orders/${order.id}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    const otp = custOrderRes.body.data.delivery.customerOtp as string;

    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${assignment.id}/complete`)
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({ otp, codCollectedAmountInr: Number(order.totalInr) })
      .expect(201);

    const codBeforeRes = await request(app.getHttpServer())
      .get('/api/v1/admin/cod/overview')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(
      codBeforeRes.body.data.pendingReconciliations.some(
        (d: { id: string }) => d.id === assignment.id,
      ),
    ).toBe(true);

    const reconcileRes = await request(app.getHttpServer())
      .post(`/api/v1/admin/deliveries/${assignment.id}/reconcile-cod`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ notes: 'Evening COD counter verified' })
      .expect(201);
    expect(reconcileRes.body.data.status).toBe(DeliveryStatus.DELIVERED);
    expect(reconcileRes.body.data.codReconciledAt).toBeTruthy();

    const paidCheck = await request(app.getHttpServer())
      .get(`/api/v1/admin/orders/${order.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(paidCheck.body.data.status).toBe(OrderStatus.DELIVERED);
    expect(paidCheck.body.data.payments[0].status).toBe(PaymentStatus.PAID);

    // 7) Dashboard real metrics & charts + 7 report types
    const dashRes = await request(app.getHttpServer())
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(dashRes.body.data.metrics.totalOrders).toBeGreaterThanOrEqual(1);
    expect(dashRes.body.data.metrics.codReconciledInr).toBeGreaterThan(0);
    expect(Array.isArray(dashRes.body.data.charts.dailySales)).toBe(true);
    expect(Array.isArray(dashRes.body.data.charts.farmerPerformance)).toBe(true);

    for (const type of [
      'sales',
      'orders',
      'farmers',
      'customers',
      'inventory',
      'deliveries',
      'cod',
    ]) {
      const reportRes = await request(app.getHttpServer())
        .get(`/api/v1/admin/reports?type=${type}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(reportRes.body.data.type).toBe(type);
      expect(Array.isArray(reportRes.body.data.rows)).toBe(true);
    }

    // 8) Customer suspend & reactivate revokes refresh tokens & updates status
    const custDetail = await request(app.getHttpServer())
      .get(`/api/v1/admin/customers/${customerId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(custDetail.body.data.email).toBe(customerEmail);
    expect(custDetail.body.data.passwordHash).toBeUndefined();

    const suspendCustRes = await request(app.getHttpServer())
      .patch(`/api/v1/admin/customers/${customerId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false, reason: 'QA suspension test' })
      .expect(200);
    expect(suspendCustRes.body.data.isActive).toBe(false);

    const reactivateCustRes = await request(app.getHttpServer())
      .patch(`/api/v1/admin/customers/${customerId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: true, reason: 'QA reactivation' })
      .expect(200);
    expect(reactivateCustRes.body.data.isActive).toBe(true);

    // 9) Audit log records all sensitive operations
    const auditLogsRes = await request(app.getHttpServer())
      .get('/api/v1/admin/audit-logs?limit=50')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const actions = auditLogsRes.body.data.map(
      (a: { action: string }) => a.action,
    );
    expect(actions).toContain('FARMER_VERIFIED');
    expect(actions).toContain('DELIVERY_PARTNER_VERIFIED');
    expect(actions).toContain('PRODUCT_UPDATED_BY_ADMIN');
    expect(actions).toContain('COD_RECONCILED');
    expect(actions).toContain('CUSTOMER_SUSPENDED');
    expect(actions).toContain('CUSTOMER_REACTIVATED');
  });
});
