import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import type { AuthenticatedUser } from '../auth/types/auth-user.type.js';
import { AdjustProduceStockDto } from '../catalog/dto/adjust-produce-stock.dto.js';
import { UpdateProduceDto } from '../catalog/dto/update-produce.dto.js';
import { wrapResponse } from '../common/api-response.js';
import { DeliveriesService } from '../deliveries/deliveries.service.js';
import { ReconcileCodDto } from '../deliveries/dto/delivery-actions.dto.js';
import { UserRole } from '../generated/prisma/enums.js';
import { EmailProvider } from '../integrations/email.provider.js';
import { MapsProvider } from '../integrations/maps.provider.js';
import { MonitoringService } from '../integrations/monitoring.service.js';
import { ExpoPushProvider } from '../integrations/push.provider.js';
import { SmsProvider } from '../integrations/sms.provider.js';
import { StorageProvider } from '../integrations/storage.provider.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { CancelOrderDto } from '../orders/dto/update-order-status.dto.js';
import { OrdersService } from '../orders/orders.service.js';
import { AdminAnalyticsService } from './admin-analytics.service.js';
import { AdminService } from './admin.service.js';
import {
  AdminCustomersQueryDto,
  AdminDeliveriesQueryDto,
  AdminDeliveryPartnersQueryDto,
  AdminFarmersQueryDto,
  AdminOrdersQueryDto,
  AdminProductsQueryDto,
  AdminRejectVerificationDto,
  AdminReportsQueryDto,
  AdminUpdateAccountStatusDto,
} from './dto/admin.dto.js';

@Roles(UserRole.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly analyticsService: AdminAnalyticsService,
    private readonly ordersService: OrdersService,
    private readonly deliveriesService: DeliveriesService,
    private readonly notificationsService: NotificationsService,
    private readonly monitoringService: MonitoringService,
    private readonly emailProvider: EmailProvider,
    private readonly smsProvider: SmsProvider,
    private readonly pushProvider: ExpoPushProvider,
    private readonly mapsProvider: MapsProvider,
    private readonly storageProvider: StorageProvider,
  ) {}

  @Get('integrations/status')
  async getIntegrationsStatus() {
    const logs = await this.notificationsService.getDeliveryLogsForAdmin(30);
    return wrapResponse({
      providers: {
        email: this.emailProvider.providerName,
        sms: this.smsProvider.providerName,
        push: this.pushProvider.providerName,
        maps: this.mapsProvider.providerName,
        storage: this.storageProvider.providerName,
        realtime: 'sse',
      },
      monitoring: this.monitoringService.getMetricsSnapshot(),
      notificationDeliveryStats: logs.stats,
      recentDeliveryLogs: logs.logs,
    });
  }

  @Post('integrations/retry')
  async retryFailedNotifications() {
    const result = await this.notificationsService.retryFailedDeliveries(50);
    return wrapResponse(result, 'Notification retry pass completed.');
  }

  @Get('dashboard')
  async getDashboard() {
    const overview = await this.analyticsService.getDashboardOverview();
    return wrapResponse(overview);
  }

  @Get('notifications')
  async getNotificationsOverview(@CurrentUser() admin: AuthenticatedUser) {
    const overview = await this.analyticsService.getNotificationsOverview(
      admin.userId,
    );
    return wrapResponse(overview);
  }

  @Get('reports')
  async getReport(@Query() query: AdminReportsQueryDto) {
    const report = await this.analyticsService.getReport(query);
    return wrapResponse(report);
  }

  @Get('cod/overview')
  async getCodOverview() {
    const overview = await this.analyticsService.getCodOverview();
    return wrapResponse(overview);
  }

  @Get('audit-logs')
  async listAuditLogs(
    @Query('limit') limit?: string,
    @Query('action') action?: string,
    @Query('resourceType') resourceType?: string,
  ) {
    const parsedLimit = limit ? Number(limit) : 50;
    const logs = await this.adminService.listAuditLogs(
      Number.isFinite(parsedLimit) ? parsedLimit : 50,
      action,
      resourceType,
    );
    return wrapResponse(logs);
  }

  // ==================== FARMERS ====================

  @Get('farmers')
  async listFarmers(@Query() query: AdminFarmersQueryDto) {
    const data = await this.adminService.listFarmers(query);
    return wrapResponse(data);
  }

  @Get('farmers/:id')
  async getFarmerDetail(@Param('id', ParseUUIDPipe) farmerId: string) {
    const data = await this.adminService.getFarmerDetail(farmerId);
    return wrapResponse(data);
  }

  @Patch('farmers/:id/verify')
  async verifyFarmer(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) farmerId: string,
    @Req() req: Request,
  ) {
    const updated = await this.adminService.verifyFarmer(
      admin.userId,
      farmerId,
      req.ip,
    );
    return wrapResponse(updated, 'Farmer verified.');
  }

  @Patch('farmers/:id/reject')
  async rejectFarmer(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) farmerId: string,
    @Body() dto: AdminRejectVerificationDto,
    @Req() req: Request,
  ) {
    const updated = await this.adminService.rejectFarmer(
      admin.userId,
      farmerId,
      dto.reason,
      req.ip,
    );
    return wrapResponse(updated, 'Farmer registration declined.');
  }

  @Patch('farmers/:id/status')
  async updateFarmerStatus(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) farmerId: string,
    @Body() dto: AdminUpdateAccountStatusDto,
    @Req() req: Request,
  ) {
    const updated = await this.adminService.updateFarmerAccountStatus(
      admin.userId,
      farmerId,
      dto.isActive,
      dto.reason,
      req.ip,
    );
    return wrapResponse(
      updated,
      dto.isActive ? 'Farmer account reactivated.' : 'Farmer account suspended.',
    );
  }

  // ==================== CUSTOMERS ====================

  @Get('customers')
  async listCustomers(@Query() query: AdminCustomersQueryDto) {
    const data = await this.adminService.listCustomers(query);
    return wrapResponse(data);
  }

  @Get('customers/:id')
  async getCustomerDetail(@Param('id', ParseUUIDPipe) customerId: string) {
    const data = await this.adminService.getCustomerDetail(customerId);
    return wrapResponse(data);
  }

  @Patch('customers/:id/status')
  async updateCustomerStatus(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) customerId: string,
    @Body() dto: AdminUpdateAccountStatusDto,
    @Req() req: Request,
  ) {
    const updated = await this.adminService.updateCustomerAccountStatus(
      admin.userId,
      customerId,
      dto.isActive,
      dto.reason,
      req.ip,
    );
    return wrapResponse(
      updated,
      dto.isActive
        ? 'Customer account reactivated.'
        : 'Customer account suspended.',
    );
  }

  // ==================== DELIVERY PARTNERS ====================

  @Get('delivery-partners')
  async listDeliveryPartners(
    @Query() query: AdminDeliveryPartnersQueryDto,
  ) {
    const data = await this.adminService.listDeliveryPartners(query);
    return wrapResponse(data);
  }

  @Get('delivery-partners/:id')
  async getDeliveryPartnerDetail(
    @Param('id', ParseUUIDPipe) partnerId: string,
  ) {
    const data = await this.adminService.getDeliveryPartnerDetail(partnerId);
    return wrapResponse(data);
  }

  @Patch('delivery-partners/:id/verify')
  async verifyDeliveryPartner(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) partnerId: string,
    @Req() req: Request,
  ) {
    const updated = await this.adminService.verifyDeliveryPartner(
      admin.userId,
      partnerId,
      req.ip,
    );
    return wrapResponse(updated, 'Delivery partner verified.');
  }

  @Patch('delivery-partners/:id/reject')
  async rejectDeliveryPartner(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) partnerId: string,
    @Body() dto: AdminRejectVerificationDto,
    @Req() req: Request,
  ) {
    const updated = await this.adminService.rejectDeliveryPartner(
      admin.userId,
      partnerId,
      dto.reason,
      req.ip,
    );
    return wrapResponse(updated, 'Delivery partner verification declined.');
  }

  @Patch('delivery-partners/:id/status')
  async updateDeliveryPartnerStatus(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) partnerId: string,
    @Body() dto: AdminUpdateAccountStatusDto,
    @Req() req: Request,
  ) {
    const updated =
      await this.adminService.updateDeliveryPartnerAccountStatus(
        admin.userId,
        partnerId,
        dto.isActive,
        dto.reason,
        req.ip,
      );
    return wrapResponse(
      updated,
      dto.isActive
        ? 'Delivery partner reactivated.'
        : 'Delivery partner suspended.',
    );
  }

  // ==================== PRODUCTS & INVENTORY ====================

  @Get('products')
  async listProducts(@Query() query: AdminProductsQueryDto) {
    const data = await this.adminService.listProducts(query);
    return wrapResponse(data);
  }

  @Get('inventory/stock-logs')
  async listRecentStockLogs(@Query('limit') limit?: string) {
    const parsedLimit = limit ? Number(limit) : 40;
    const logs = await this.adminService.listRecentStockLogs(
      Number.isFinite(parsedLimit) ? parsedLimit : 40,
    );
    return wrapResponse(logs);
  }

  @Patch('products/:id')
  async updateProduct(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) productId: string,
    @Body() dto: UpdateProduceDto,
    @Req() req: Request,
  ) {
    const updated = await this.adminService.updateProductAsAdmin(
      admin.userId,
      productId,
      dto,
      admin,
      req.ip,
    );
    return wrapResponse(updated, 'Product updated.');
  }

  @Patch('products/:id/stock')
  async adjustStock(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) productId: string,
    @Body() dto: AdjustProduceStockDto,
    @Req() req: Request,
  ) {
    const updated = await this.adminService.adjustProductStockAsAdmin(
      admin.userId,
      productId,
      dto,
      admin,
      req.ip,
    );
    return wrapResponse(updated, 'Stock adjusted.');
  }

  // ==================== ORDERS ====================

  @Get('orders')
  async listOrders(@Query() query: AdminOrdersQueryDto) {
    const data = await this.adminService.listOrders(query);
    return wrapResponse(data);
  }

  @Get('orders/:id')
  async getOrderDetail(
    @Param('id', ParseUUIDPipe) orderId: string,
    @CurrentUser() admin: AuthenticatedUser,
  ) {
    const order = await this.ordersService.getOrderById(orderId, admin);
    return wrapResponse(order);
  }

  @Post('orders/:id/cancel')
  async cancelOrder(
    @Param('id', ParseUUIDPipe) orderId: string,
    @Body() dto: CancelOrderDto,
    @CurrentUser() admin: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const cancelled = await this.adminService.cancelOrderAsAdmin(
      orderId,
      dto,
      admin,
      req.ip,
    );
    return wrapResponse(cancelled, 'Order cancelled by administrator.');
  }

  // ==================== DELIVERIES & COD ====================

  @Get('deliveries')
  async listDeliveries(@Query() query: AdminDeliveriesQueryDto) {
    const data = await this.adminService.listDeliveries(query);
    return wrapResponse(data);
  }

  @Get('deliveries/assignable-partners')
  async listAssignablePartners() {
    const partners = await this.adminService.listAssignablePartners();
    return wrapResponse(partners);
  }

  @Post('deliveries/:id/reconcile-cod')
  async reconcileCod(
    @Param('id', ParseUUIDPipe) assignmentId: string,
    @Body() dto: ReconcileCodDto,
    @CurrentUser() admin: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const updated = await this.deliveriesService.reconcileCod(
      assignmentId,
      admin,
      dto.notes,
      req.ip,
    );
    return wrapResponse(updated, 'COD collection reconciled.');
  }
}
