import cron, { ScheduledTask } from 'node-cron';
import { config } from '../config';
import { SyncResult, syncRemotiveJobs } from '../connectors/remotive';

let running = false;
let task: ScheduledTask | null = null;

/** Run one sync. Returns null if a sync is already in progress, so runs never overlap. */
export async function runSync(query: string, fetchFn: typeof fetch = fetch): Promise<SyncResult | null> {
  if (running) return null;
  running = true;
  try {
    const result = await syncRemotiveJobs(query, fetchFn);
    if (process.env.NODE_ENV !== 'test') console.log(`[connector] remotive: ${JSON.stringify(result)}`);
    return result;
  } finally {
    running = false;
  }
}

export function startScheduler(): void {
  if (!config.connector.enabled) {
    console.log('[connector] disabled (set CONNECTOR_ENABLED=true to turn on)');
    return;
  }
  if (!cron.validate(config.connector.cron)) {
    throw new Error(`Invalid CONNECTOR_CRON: ${config.connector.cron}`);
  }
  task = cron.schedule(config.connector.cron, () => {
    runSync(config.connector.query).catch((err) => console.error('[connector] sync failed:', err.message));
  });
  console.log(`[connector] scheduled "${config.connector.cron}" for "${config.connector.query}"`);
}

export function stopScheduler(): void {
  task?.stop();
  task = null;
}
