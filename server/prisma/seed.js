/**
 * SocialPilot AI — Local Development Seed Script
 *
 * Clearly marks sample records as MOCK so fake data is never confused with
 * real social platform API responses.
 *
 * Run with: npm run prisma:seed
 */

import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding SocialPilot AI development database...");

  const passwordHash = await bcrypt.hash("DemoPass123!", 12);

  // 1. Demo User (idempotent via upsert)
  const user = await prisma.user.upsert({
    where: { email: "demo@socialpilot.dev" },
    update: {},
    create: {
      email: "demo@socialpilot.dev",
      fullName: "Demo Founder",
      passwordHash,
      isActive: true,
    },
  });

  // 2. Demo Workspace + OWNER membership
  const workspace = await prisma.workspace.upsert({
    where: { slug: "socialpilot-demo" },
    update: {},
    create: {
      name: "SocialPilot Demo",
      slug: "socialpilot-demo",
      description: "Seeded workspace for local development and testing.",
      createdById: user.id,
      members: {
        create: {
          userId: user.id,
          role: "OWNER",
        },
      },
    },
  });

  // 3. Demo Brand
  const brand = await prisma.brand.upsert({
    where: {
      workspaceId_name: {
        workspaceId: workspace.id,
        name: "Acme AI Labs",
      },
    },
    update: {},
    create: {
      workspaceId: workspace.id,
      name: "Acme AI Labs",
      description: "Developer tools and AI automation platform.",
      targetAudience: "Indie hackers, SaaS founders, and engineering teams",
      defaultTone: "Confident, helpful, concise",
      websiteUrl: "https://example.com",
    },
  });

  // 4. Mock Connected Social Account (placeholder encrypted token for local dev only)
  const socialAccount = await prisma.socialAccount.upsert({
    where: {
      workspaceId_platform_externalAccountId: {
        workspaceId: workspace.id,
        platform: "LINKEDIN",
        externalAccountId: "mock-linkedin-001",
      },
    },
    update: {},
    create: {
      workspaceId: workspace.id,
      platform: "LINKEDIN",
      accountHandle: "acme-ai-labs",
      displayName: "Acme AI Labs (Mock)",
      externalAccountId: "mock-linkedin-001",
      status: "ACTIVE",
      accessTokenEncrypted: "MOCK_ENCRYPTED_TOKEN_DO_NOT_USE_IN_PROD",
      scopes: ["w_member_social"],
      isMock: true,
    },
  });

  // 5. Sample Draft Post + Version + Approval History (created once if none exist)
  const existingPostCount = await prisma.contentPost.count({
    where: { workspaceId: workspace.id },
  });

  if (existingPostCount === 0) {
    const post = await prisma.contentPost.create({
      data: {
        workspaceId: workspace.id,
        brandId: brand.id,
        createdById: user.id,
        platform: "LINKEDIN",
        status: "PENDING_APPROVAL",
        topic: "Launching our autonomous social media workflow",
        objective: "Product awareness",
        tone: "Professional & energetic",
        targetAudience: "SaaS founders and marketers",
        keywords: ["AI automation", "SaaS", "social media"],
        caption:
          "Shipping consistent social content shouldn't eat 10 hours a week. Meet our new human-in-the-loop workflow: AI drafts, you approve, BullMQ publishes right on schedule.",
        hashtags: ["#AIAutomation", "#SaaS", "#BuildInPublic"],
        callToAction: "Comment 'WORKFLOW' if you want early access!",
        alternativeCaptions: [
          "What if your social queue ran like CI/CD? Draft -> Review -> Approve -> Ship.",
        ],
        currentVersion: 1,
        versions: {
          create: {
            versionNumber: 1,
            caption:
              "Shipping consistent social content shouldn't eat 10 hours a week. Meet our new human-in-the-loop workflow: AI drafts, you approve, BullMQ publishes right on schedule.",
            hashtags: ["#AIAutomation", "#SaaS", "#BuildInPublic"],
            callToAction: "Comment 'WORKFLOW' if you want early access!",
            source: "AI",
            createdById: user.id,
          },
        },
        approvalHistory: {
          create: {
            actorId: user.id,
            action: "SUBMITTED",
            feedback: "Seeded sample awaiting human approval.",
          },
        },
      },
    });

    console.log(`Created sample post: ${post.id} (linked to mock account ${socialAccount.id})`);
  }

  console.log("Seed complete. Demo login: demo@socialpilot.dev / DemoPass123!");
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
