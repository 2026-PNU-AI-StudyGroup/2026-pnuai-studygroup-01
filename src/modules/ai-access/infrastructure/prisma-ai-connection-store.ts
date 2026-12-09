import type { AiConnectionStore } from "@/modules/ai-access/application/ai-connections";
import { prisma } from "@/shared/infrastructure/database/prisma";

export class PrismaAiConnectionStore implements AiConnectionStore {
  async list(userId: string) {
    const consents = await prisma.oauthConsent.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: { clientId: true, createdAt: true, client: { select: { name: true } } },
    });
    return consents.map((consent) => ({ clientId: consent.clientId, clientName: consent.client.name, connectedAt: consent.createdAt }));
  }

  async disconnect(userId: string, clientId: string) {
    const [consents] = await prisma.$transaction([
      prisma.oauthConsent.deleteMany({ where: { userId, clientId } }),
      prisma.oauthAccessToken.deleteMany({ where: { userId, clientId } }),
      prisma.oauthRefreshToken.deleteMany({ where: { userId, clientId } }),
    ]);
    return consents.count > 0;
  }

  async isConnected(userId: string, clientId: string) {
    return (await prisma.oauthConsent.count({ where: { userId, clientId } })) > 0;
  }
}
