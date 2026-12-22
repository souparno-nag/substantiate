import React from 'react';

/**
 * Renders a UI Kit component with the real @forge/react reconciler and returns the last document it posted to
 * the bridge, which is exactly what Atlassian's renderer receives. `resolvers` answers `invoke` calls.
 */
export interface ForgeNode {
  type: string;
  props?: Record<string, unknown>;
  children?: ForgeNode[];
}

// @forge/bridge takes hold of the bridge when it is first imported, so there is one stand-in for the whole file
// and each render points it at its own answers and document.
let current: { resolvers: Record<string, unknown>; doc: ForgeNode | null; live: ForgeNode | null; invoked: string[]; context: Record<string, unknown> } = { resolvers: {}, doc: null, live: null, invoked: [], context: {} };

/** The resolvers the last render has called, in order. */
export const invoked = (): string[] => [...current.invoked];
/** The document the last render or event produced. */
export const lastDoc = (): ForgeNode => current.doc!;

function installBridge(): void {
  const g = globalThis as { __bridge?: unknown; self?: unknown; window?: unknown };
  // The reconciler and bridge expect a browser-like global.
  g.self = globalThis;
  g.window = globalThis;
  g.__bridge ??= {
    callBridge: async (command: string, data: { forgeDoc?: ForgeNode; functionKey?: string }) => {
      if (command === 'reconcile') {
        current.live = data.forgeDoc!; // keeps the event handlers, so a test can use them
        current.doc = JSON.parse(JSON.stringify(data.forgeDoc)) as ForgeNode;
      }
      if (command === 'getContext') return { environmentType: 'DEVELOPMENT', ...current.context };
      if (command === 'invoke') {
        current.invoked.push(data.functionKey!);
        const r = current.resolvers[data.functionKey!];
        // A function answers each call afresh (a status that changes between polls).
        return typeof r === 'function' ? (r as (payload: unknown) => unknown)((data as { payload?: unknown }).payload) : r;
      }
      return undefined;
    },
  };
}

const settle = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 5));
};

/** Calls a handler on the first element of this type, as a click or tab change would, then waits for the result. */
export async function fire(type: string, handler: string, ...args: unknown[]): Promise<void> {
  let found: ((...a: unknown[]) => unknown) | null = null;
  walk(current.live, (n) => {
    if (!found && n.type === type && typeof n.props?.[handler] === 'function') found = n.props[handler] as (...a: unknown[]) => unknown;
  });
  if (!found) throw new Error(`no ${type} with ${handler}`);
  (found as (...a: unknown[]) => unknown)(...args);
  await settle();
}

export async function renderForge(load: () => Promise<React.ComponentType>, resolvers: Record<string, unknown>, context: Record<string, unknown> = {}): Promise<ForgeNode> {
  installBridge();
  current = { resolvers, doc: null, live: null, invoked: [], context };
  const Component = await load();
  const { default: ForgeReconciler } = await import('@forge/react');
  // @forge/react carries its own React type definitions, which don't unify with the root ones.
  ForgeReconciler.render(React.createElement(Component) as unknown as Parameters<typeof ForgeReconciler.render>[0]);
  await settle();
  if (!current.doc) throw new Error('nothing was rendered');
  return current.doc;
}

export function walk(node: unknown, visit: (n: ForgeNode) => void): void {
  if (Array.isArray(node)) return node.forEach((n) => walk(n, visit));
  if (!node || typeof node !== 'object') return;
  const n = node as ForgeNode;
  if (typeof n.type === 'string') visit(n);
  Object.values(node).forEach((v) => walk(v, visit));
}

/** Every text node in the document, including those inside props such as DynamicTable rows. */
export function texts(doc: ForgeNode): string[] {
  const out: string[] = [];
  walk(doc, (n) => {
    if (n.type === 'String') out.push(String(n.props?.text ?? ''));
  });
  return out;
}
