import Resolver from '@forge/resolver';
import { defineDiagnostics } from '../diagnostics';
import { defineLedger } from './ledger';

const resolver = new Resolver();
defineDiagnostics(resolver);
defineLedger(resolver);

export const uiResolver = resolver.getDefinitions();
