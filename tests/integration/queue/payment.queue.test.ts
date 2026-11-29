import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Queue, QueueEvents, Worker } from "bullmq";
import IORedis from "ioredis";

describe("Payment queue integration", () => {
  let connection: IORedis;
  let queue: Queue;
  let queueEvents: QueueEvents;
  let worker: Worker;
  const queueName = "payflow-it-queue";

  beforeAll(async () => {
    connection = new IORedis("redis://localhost:6380", {
      maxRetriesPerRequest: null,
    });

    queue = new Queue(queueName, { connection });
    queueEvents = new QueueEvents(queueName, { connection });

    worker = new Worker(
      queueName,
      async (job) => {
        return {
          receivedPaymentId: job.data.paymentId,
        };
      },
      { connection },
    );

    await queueEvents.waitUntilReady();
  });

  afterAll(async () => {
    await worker.close();
    await queueEvents.close();
    await queue.obliterate({ force: true });
    await queue.close();
    await connection.quit();
  });

  it("enqueues and processes a payment job", async () => {
    const job = await queue.add(
      "process-payment",
      { paymentId: "it_payment_queue_001" },
      { jobId: "it_payment_queue_001" },
    );

    const result = await job.waitUntilFinished(queueEvents);
    expect(result.receivedPaymentId).toBe("it_payment_queue_001");
  });
});
