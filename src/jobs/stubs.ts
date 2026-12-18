import { Queue } from '@forge/events';

// Stubs. checkWorker and bylineProps are real (M2). Real handlers for tripwires, reverify and hourly: M4.
export const onIssueUpdated = async (): Promise<void> => {};
export const onPageUpdated = async (): Promise<void> => {};
export const reverifyWorker = async (): Promise<void> => {};

/** Migrations run on install/upgrade and hourly as a fallback (brief section 8). */
const pushMigrate = async (): Promise<void> => {
  await new Queue({ key: 'migrate' }).push({ body: { reason: 'lifecycle' } });
};
export const onLifecycle = pushMigrate;
export const hourly = pushMigrate;
