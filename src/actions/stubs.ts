// M0 stubs: every action returns "ok". Real handlers arrive in M6.
const ok = async (): Promise<string> => 'ok';

export const actCheckText = ok;
export const actGetPageClaims = ok;
export const actFindEvidence = ok;
export const actListApproved = ok;
export const actClaimsAtRisk = ok;
export const actSendToLegal = ok;
