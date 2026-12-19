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

export async function renderForge(load: () => Promise<React.ComponentType>, resolvers: Record<string, unknown>): Promise<ForgeNode> {
  let doc: ForgeNode | null = null;
  (globalThis as { __bridge?: unknown }).__bridge = {
    callBridge: async (command: string, data: { forgeDoc?: ForgeNode; functionKey?: string }) => {
      if (command === 'reconcile') doc = JSON.parse(JSON.stringify(data.forgeDoc)) as ForgeNode;
      if (command === 'invoke') return resolvers[data.functionKey!];
      return undefined;
    },
  };
  // The reconciler and bridge expect a browser-like global.
  (globalThis as { self?: unknown; window?: unknown }).self = globalThis;
  (globalThis as { window?: unknown }).window = globalThis;
  const Component = await load();
  const { default: ForgeReconciler } = await import('@forge/react');
  // @forge/react carries its own React type definitions, which don't unify with the root ones.
  ForgeReconciler.render(React.createElement(Component) as unknown as Parameters<typeof ForgeReconciler.render>[0]);
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 5));
  if (!doc) throw new Error('nothing was rendered');
  return doc;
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
