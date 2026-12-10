import "dotenv/config"
import { prisma } from "../lib/server/prisma"
import { hashPassword } from "../lib/server/crypto"

async function main() {
  const [studentHash, adminHash] = await Promise.all([
    hashPassword("Student123!"),
    hashPassword("Admin123!"),
  ])

  await prisma.user.upsert({
    where: { email: "student@vittimul.com" },
    update: { phone: "+8801700000001" },
    create: {
      email: "student@vittimul.com",
      phone: "+8801700000001",
      name: "Demo Aspirant",
      passwordHash: studentHash,
      role: "STUDENT",
      isActive: true,
      emailVerified: true,
    },
  })

  await prisma.user.upsert({
    where: { email: "admin@vittimul.com" },
    update: { phone: "+8801700000002" },
    create: {
      email: "admin@vittimul.com",
      phone: "+8801700000002",
      name: "System Administrator",
      passwordHash: adminHash,
      role: "ADMIN",
      isActive: true,
      emailVerified: true,
    },
  })

  console.log("Seeded default MySQL accounts: student@vittimul.com & admin@vittimul.com")
}

main()
  .catch((error) => {
    console.error("Failed to seed database:", error)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
