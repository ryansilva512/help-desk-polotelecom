import { setTimeout as wait } from "node:timers/promises";
import { pool } from "@/db";
import { getServerEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import { runSlaBatch } from "@/workers/sla-worker";

let stopping = false;
process.on("SIGTERM", () => {
  stopping = true;
});
process.on("SIGINT", () => {
  stopping = true;
});

async function main() {
  const env = getServerEnv();
  logger.info({ batchSize: env.WORKER_BATCH_SIZE }, "worker_started");

  while (!stopping) {
    try {
      const processed = await runSlaBatch();
      if (processed === 0) await wait(env.WORKER_POLL_INTERVAL_MS);
    } catch (error) {
      logger.error({ error }, "worker_loop_failed");
      await wait(env.WORKER_POLL_INTERVAL_MS);
    }
  }

  await pool.end();
  logger.info("worker_stopped");
}

void main().catch((error) => {
  logger.fatal({ error }, "worker_fatal_error");
  process.exitCode = 1;
});
