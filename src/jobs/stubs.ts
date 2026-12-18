import { Queue } from '@forge/events';

// M0 stubs. Real handlers: M1 (checkWorker), M4 (tripwires, reverify, hourly).
export const bylineProps = async (): Promise<{ title: string }> => ({ title: 'Check claims' });
export const onIssueUpdated = async (): Promise<void> => {};
export const onPageUpdated = async (): Promise<void> => {};
export const checkWorker = async (): Promise<void> => {};
export const reverifyWorker = async (): Promise<void> => {};

/** Migrations run on install/upgrade and hourly as a fallback (brief section 8). */
const pushMigrate = async (): Promise<void> => {
  await new Queue({ key: 'migrate' }).push({ body: { reason: 'lifecycle' } });
};
export const onLifecycle = pushMigrate;
export const hourly = pushMigrate;
