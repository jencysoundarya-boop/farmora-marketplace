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
import { wrapResponse } from '../common/api-response.js';
import { UserRole, type DeliveryStatus } from '../generated/prisma/enums.js';
import { DeliveriesService } from './deliveries.service.js';
import { AssignDeliveryDto } from './dto/assign-delivery.dto.js';
import {
  CompleteDeliveryDto,
  FailDeliveryDto,
  ReconcileCodDto,
  RejectDeliveryAssignmentDto,
  UpdateDeliveryAvailabilityDto,
  UpdateDeliveryLocationDto,
  UpdatePickupStopDto,
} from './dto/delivery-actions.dto.js';
import { UpdateDeliveryPartnerProfileDto } from './dto/update-delivery-partner-profile.dto.js';
import { UpdateDeliveryStatusDto } from './dto/update-delivery-status.dto.js';

@Controller('deliveries')
export class DeliveriesController {
  constructor(private readonly deliveriesService: DeliveriesService) {}

  @Roles(UserRole.DELIVERY_PARTNER)
  @Get('me')
  async getMyProfile(@CurrentUser() user: AuthenticatedUser) {
    const profile = await this.deliveriesService.getMyProfile(user.userId);
    return wrapResponse(profile);
  }

  @Roles(UserRole.DELIVERY_PARTNER)
  @Patch('me')
  async updateMyProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateDeliveryPartnerProfileDto,
  ) {
    const updated = await this.deliveriesService.updateMyProfile(
      user.userId,
      dto,
    );
    return wrapResponse(updated, 'Delivery partner profile updated.');
  }

  @Roles(UserRole.DELIVERY_PARTNER)
  @Patch('me/availability')
  async setAvailability(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateDeliveryAvailabilityDto,
  ) {
    const updated = await this.deliveriesService.setAvailability(
      user.userId,
      dto.isAvailable,
    );
    return wrapResponse(updated, 'Availability updated.');
  }

  @Roles(UserRole.DELIVERY_PARTNER)
  @Get('me/dashboard')
  async getDashboard(@CurrentUser() user: AuthenticatedUser) {
    const dashboard = await this.deliveriesService.getDashboard(user.userId);
    return wrapResponse(dashboard);
  }

  @Roles(UserRole.DELIVERY_PARTNER)
  @Get('me/history')
  async getHistory(@CurrentUser() user: AuthenticatedUser) {
    const history = await this.deliveriesService.getHistoryAndEarnings(
      user.userId,
    );
    return wrapResponse(history);
  }

  @Roles(UserRole.DELIVERY_PARTNER)
  @Get('available')
  async listAvailableOrders(@CurrentUser() user: AuthenticatedUser) {
    const orders = await this.deliveriesService.listAvailableOrders(user.userId);
    return wrapResponse(orders);
  }

  @Roles(UserRole.DELIVERY_PARTNER)
  @Post('available/:orderId/claim')
  async claimOrder(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const claimed = await this.deliveriesService.claimOrder(orderId, user);
    return wrapResponse(claimed, 'Delivery assignment claimed.');
  }

  @Roles(UserRole.DELIVERY_PARTNER, UserRole.ADMIN)
  @Get()
  async listDeliveries(
    @CurrentUser() user: AuthenticatedUser,
    @Query('deliveryPartnerId') deliveryPartnerId?: string,
    @Query('status') status?: DeliveryStatus,
  ) {
    const deliveries = await this.deliveriesService.listDeliveries(
      user,
      deliveryPartnerId,
      status,
    );
    return wrapResponse(deliveries);
  }

  @Roles(UserRole.DELIVERY_PARTNER, UserRole.CUSTOMER, UserRole.ADMIN)
  @Get(':id/route')
  async getDeliveryRoute(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const route = await this.deliveriesService.getDeliveryRoute(id, user);
    return wrapResponse(route);
  }

  @Roles(UserRole.DELIVERY_PARTNER)
  @Patch(':id/location')
  async updateDeliveryLocation(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDeliveryLocationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const updated = await this.deliveriesService.updatePartnerLocation(
      id,
      dto,
      user,
    );
    return wrapResponse(updated, 'Delivery location updated.');
  }

  @Roles(UserRole.DELIVERY_PARTNER, UserRole.ADMIN)
  @Get(':id')
  async getDeliveryDetail(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const detail = await this.deliveriesService.getDeliveryDetail(id, user);
    return wrapResponse(detail);
  }

  @Roles(UserRole.ADMIN)
  @Post('assign')
  async assignDelivery(@Body() dto: AssignDeliveryDto) {
    const assignment = await this.deliveriesService.assignDelivery(dto);
    return wrapResponse(assignment, 'Delivery partner assigned.');
  }

  @Roles(UserRole.DELIVERY_PARTNER)
  @Post(':id/accept')
  async acceptAssignment(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const updated = await this.deliveriesService.acceptAssignment(id, user);
    return wrapResponse(updated, 'Delivery assignment accepted.');
  }

  @Roles(UserRole.DELIVERY_PARTNER)
  @Post(':id/reject')
  async rejectAssignment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectDeliveryAssignmentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const result = await this.deliveriesService.rejectAssignment(
      id,
      dto.reason,
      user,
    );
    return wrapResponse(result, 'Delivery assignment rejected.');
  }

  @Roles(UserRole.DELIVERY_PARTNER, UserRole.ADMIN)
  @Patch(':id/stops/:stopId')
  async updatePickupStop(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('stopId', ParseUUIDPipe) stopId: string,
    @Body() dto: UpdatePickupStopDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const updatedStop = await this.deliveriesService.updatePickupStop(
      id,
      stopId,
      dto,
      user,
    );
    return wrapResponse(updatedStop, 'Farm pickup stop updated.');
  }

  @Roles(UserRole.DELIVERY_PARTNER, UserRole.ADMIN)
  @Post(':id/start-delivery')
  async startDelivery(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const updated = await this.deliveriesService.completePickupAndStartDelivery(
      id,
      user,
    );
    return wrapResponse(
      updated,
      'Pickups completed. Order is now out for delivery.',
    );
  }

  @Roles(UserRole.DELIVERY_PARTNER, UserRole.ADMIN)
  @Post(':id/complete')
  async completeDelivery(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CompleteDeliveryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const updated = await this.deliveriesService.completeDelivery(
      id,
      dto,
      user,
    );
    return wrapResponse(updated, 'Order delivered successfully.');
  }

  @Roles(UserRole.DELIVERY_PARTNER, UserRole.ADMIN)
  @Post(':id/fail')
  async failDelivery(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: FailDeliveryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const updated = await this.deliveriesService.failDelivery(
      id,
      dto.reason,
      user,
    );
    return wrapResponse(updated, 'Delivery marked as failed.');
  }

  @Roles(UserRole.ADMIN)
  @Post(':id/reconcile-cod')
  async reconcileCod(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReconcileCodDto,
    @CurrentUser() admin: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const updated = await this.deliveriesService.reconcileCod(
      id,
      admin,
      dto.notes,
      req.ip,
    );
    return wrapResponse(updated, 'COD collection reconciled.');
  }

  @Roles(UserRole.DELIVERY_PARTNER, UserRole.ADMIN)
  @Patch(':id/status')
  async updateDeliveryStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDeliveryStatusDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const updated = await this.deliveriesService.updateDeliveryStatus(
      id,
      dto.status,
      user,
      {
        reason: dto.reason,
        otp: dto.otp,
        codCollectedAmountInr: dto.codCollectedAmountInr,
        proofImageUrl: dto.proofImageUrl,
      },
    );
    return wrapResponse(updated, 'Delivery status updated.');
  }
}
