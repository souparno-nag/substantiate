import Resolver from '@forge/resolver';
import { defineDiagnostics } from '../diagnostics';

const resolver = new Resolver();
defineDiagnostics(resolver);

export const uiResolver = resolver.getDefinitions();
