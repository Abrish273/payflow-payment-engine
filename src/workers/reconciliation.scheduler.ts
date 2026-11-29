import { prisma } from "../infrastructure/database/prisma";
import { reconciliationQueue } from "../infrastructure/queue/reconciliation.queue";
import { logger } from "../config/logger";

export function startReconciliationScheduler() {
  const discoveryInterval = setInterval(() => {
    const windowId = Math.floor(Date.now() / 60_000);
    void reconciliationQueue
      .add(
        "discover-cases",
        {},
        { jobId: `reconciliation-discovery-${windowId}` },
      )
      .catch((error) => {
        logger.error({ error }, "Failed to enqueue reconciliation discovery");
      });
  }, 60_000);

  const dueCasesInterval = setInterval(() => {
    void (async () => {
      try {
        const cases = await prisma.reconciliationCase.findMany({
          where: {
            status: { in: ["OPEN", "PROCESSING"] },
            nextCheckAt: { lte: new Date() },
          },
          select: { id: true },
          take: 100,
        });

        const windowId = Math.floor(Date.now() / 30_000);
        for (const item of cases) {
          await reconciliationQueue.add(
            "reconcile-case",
            { caseId: item.id },
            { jobId: `reconcile-${item.id}-${windowId}` },
          );
        }
      } catch (error) {
        logger.error({ error }, "Failed to enqueue due reconciliation cases");
      }
    })();
  }, 30_000);

  return () => {
    clearInterval(discoveryInterval);
    clearInterval(dueCasesInterval);
  };
}
