import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { UserRole } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { UpdateMyProfileDto } from './dto/update-my-profile.dto.js';

const SAFE_USER_SELECT = {
  id: true,
  email: true,
  phone: true,
  fullName: true,
  role: true,
  isActive: true,
  lastLoginAt: true,
  emailVerifiedAt: true,
  phoneVerifiedAt: true,
  createdAt: true,
  updatedAt: true,
  farmerProfile: true,
  deliveryProfile: {
    select: {
      id: true,
      vehicleType: true,
      serviceArea: true,
      isAvailable: true,
      isVerified: true,
      createdAt: true,
      updatedAt: true,
    },
  },
} as const;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async listUsers(role?: UserRole) {
    return this.prisma.user.findMany({
      where: role ? { role } : undefined,
      select: SAFE_USER_SELECT,
      orderBy: { createdAt: 'desc' },
    });
  }

  async getUserById(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        ...SAFE_USER_SELECT,
        addresses: {
          where: { isArchived: false },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!user) {
      throw new NotFoundException(`User ${id} not found.`);
    }
    return user;
  }

  async updateOwnProfile(userId: string, dto: UpdateMyProfileDto) {
    const normalizedPhone = dto.phone?.trim();
    if (normalizedPhone) {
      const conflict = await this.prisma.user.findFirst({
        where: { phone: normalizedPhone, id: { not: userId } },
        select: { id: true },
      });
      if (conflict) {
        throw new ConflictException('Phone number is already in use.');
      }
    }

    return this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() } : {}),
        ...(normalizedPhone !== undefined ? { phone: normalizedPhone } : {}),
      },
      select: {
        ...SAFE_USER_SELECT,
        addresses: {
          where: { isArchived: false },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
  }
}
