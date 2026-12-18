import 'dotenv/config';
import argon2 from 'argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  ProduceCategory,
  ProduceUnit,
  UserRole,
} from '../src/generated/prisma/enums.js';
import { PrismaClient } from '../src/generated/prisma/client.js';

const connectionString =
  process.env.DATABASE_URL ??
  'postgresql://postgres:postgres@localhost:5432/farmora?schema=public';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

/**
 * Development-only seed password.
 * Override via SEED_DEV_PASSWORD in local .env and replace accounts/secrets
 * before any staging or production deployment.
 */
const DEV_SEED_PASSWORD =
  process.env.SEED_DEV_PASSWORD ?? 'FarmoraDev!2026';

async function hashArgon2id(plainText: string): Promise<string> {
  return argon2.hash(plainText, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });
}

async function main() {
  const passwordHash = await hashArgon2id(DEV_SEED_PASSWORD);
  const now = new Date();

  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@farmora.local' },
    update: {
      passwordHash,
      emailVerifiedAt: now,
    },
    create: {
      email: 'admin@farmora.local',
      fullName: 'FARMORA Operations Admin',
      passwordHash,
      role: UserRole.ADMIN,
      emailVerifiedAt: now,
    },
  });

  const farmerUser = await prisma.user.upsert({
    where: { email: 'greenvalley@farmora.local' },
    update: {
      passwordHash,
      emailVerifiedAt: now,
    },
    create: {
      email: 'greenvalley@farmora.local',
      phone: '+91-9800000001',
      fullName: 'Ramesh Gowda',
      passwordHash,
      role: UserRole.FARMER,
      emailVerifiedAt: now,
      phoneVerifiedAt: now,
    },
  });

  const farmerProfile = await prisma.farmerProfile.upsert({
    where: { userId: farmerUser.id },
    update: {
      farmName: 'Green Valley Natural Farm',
      locationName: 'Pollachi, Tamil Nadu',
      city: 'Pollachi',
      state: 'Tamil Nadu',
      postalCode: '642001',
      latitude: 10.6588,
      longitude: 77.0087,
      isVerified: true,
    },
    create: {
      userId: farmerUser.id,
      farmName: 'Green Valley Natural Farm',
      locationName: 'Pollachi, Tamil Nadu',
      city: 'Pollachi',
      state: 'Tamil Nadu',
      postalCode: '642001',
      latitude: 10.6588,
      longitude: 77.0087,
      bio: 'Chemical-free vegetables, greens, and seasonal fruits harvested daily.',
      isVerified: true,
    },
  });

  const customerUser = await prisma.user.upsert({
    where: { email: 'ananya@farmora.local' },
    update: {
      passwordHash,
      emailVerifiedAt: now,
    },
    create: {
      email: 'ananya@farmora.local',
      phone: '+91-9800000002',
      fullName: 'Ananya Krishnan',
      passwordHash,
      role: UserRole.CUSTOMER,
      emailVerifiedAt: now,
      phoneVerifiedAt: now,
    },
  });

  const existingDefaultAddress = await prisma.address.findFirst({
    where: {
      userId: customerUser.id,
      isDefault: true,
      isArchived: false,
    },
  });

  if (!existingDefaultAddress) {
    await prisma.address.create({
      data: {
        userId: customerUser.id,
        label: 'Home',
        recipientName: customerUser.fullName,
        phone: customerUser.phone,
        street: '42 Garden View Road',
        city: 'Coimbatore',
        state: 'Tamil Nadu',
        postalCode: '641001',
        isDefault: true,
      },
    });
  }

  const deliveryUser = await prisma.user.upsert({
    where: { email: 'karthik.delivery@farmora.local' },
    update: {
      passwordHash,
      emailVerifiedAt: now,
    },
    create: {
      email: 'karthik.delivery@farmora.local',
      phone: '+91-9800000003',
      fullName: 'Karthik M',
      passwordHash,
      role: UserRole.DELIVERY_PARTNER,
      emailVerifiedAt: now,
      phoneVerifiedAt: now,
    },
  });

  await prisma.deliveryPartnerProfile.upsert({
    where: { userId: deliveryUser.id },
    update: {
      vehicleType: 'Electric Cargo Scooter',
      serviceArea: 'Coimbatore Central',
      isAvailable: true,
      isVerified: true,
    },
    create: {
      userId: deliveryUser.id,
      vehicleType: 'Electric Cargo Scooter',
      serviceArea: 'Coimbatore Central',
      isAvailable: true,
      isVerified: true,
    },
  });

  const produceSeed = [
    {
      slug: 'organic-country-tomatoes',
      name: 'Organic Country Tomatoes',
      description: 'Sun-ripened heirloom tomatoes picked fresh this morning.',
      category: ProduceCategory.VEGETABLES,
      unit: ProduceUnit.KG,
      priceInr: 48,
      availableQty: 80,
      isOrganic: true,
    },
    {
      slug: 'fresh-palak-spinach',
      name: 'Fresh Palak Spinach',
      description: 'Tender leafy spinach bunches washed with farm spring water.',
      category: ProduceCategory.LEAFY_GREENS,
      unit: ProduceUnit.BUNCH,
      priceInr: 30,
      availableQty: 120,
      isOrganic: true,
    },
    {
      slug: 'alphonso-mangoes',
      name: 'Alphonso Mangoes',
      description: 'Naturally ripened orchard mangoes with rich aroma.',
      category: ProduceCategory.FRUITS,
      unit: ProduceUnit.KG,
      priceInr: 180,
      availableQty: 45,
      isOrganic: false,
    },
    {
      slug: 'a2-desi-cow-ghee',
      name: 'A2 Desi Cow Ghee',
      description: 'Traditional bilona-churned farm ghee in glass jar.',
      category: ProduceCategory.DAIRY_EGGS,
      unit: ProduceUnit.LITER,
      priceInr: 950,
      availableQty: 18,
      isOrganic: true,
    },
  ];

  for (const item of produceSeed) {
    await prisma.produceItem.upsert({
      where: { slug: item.slug },
      update: {
        priceInr: item.priceInr,
        availableQty: item.availableQty,
        isAvailable: true,
      },
      create: {
        farmerId: farmerProfile.id,
        ...item,
      },
    });
  }

  console.log('Seeded FARMORA database (Argon2id):', {
    adminId: adminUser.id,
    farmerId: farmerUser.id,
    customerId: customerUser.id,
    deliveryId: deliveryUser.id,
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
