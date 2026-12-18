import Resolver from '@forge/resolver';
import { defineDiagnostics } from '../diagnostics';
import { defineByline } from './byline';
import { defineLedger } from './ledger';

const resolver = new Resolver();
defineDiagnostics(resolver);
defineLedger(resolver);
defineByline(resolver);

export const uiResolver = resolver.getDefinitions();
