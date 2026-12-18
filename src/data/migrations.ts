// Migrations v001-v007, verbatim from docs/PROJECT_BRIEF.md section 8. One statement each.
export const MIGRATIONS: ReadonlyArray<{ name: string; statement: string }> = [
  {
    name: 'v001',
    statement: `CREATE TABLE IF NOT EXISTS evidence (
  id VARCHAR(36) PRIMARY KEY,
  kind VARCHAR(16) NOT NULL,
  claim_type VARCHAR(16) NOT NULL,
  title VARCHAR(255) NOT NULL,
  subject VARCHAR(255) NULL,
  standard VARCHAR(40) NULL,
  value_num DOUBLE NULL,
  value_unit VARCHAR(40) NULL,
  value_text TEXT NULL,
  version_tested VARCHAR(40) NULL,
  as_of DATE NULL,
  valid_until DATE NULL,
  flags VARCHAR(255) NULL,
  source_url VARCHAR(1024) NULL,
  confluence_page_id VARCHAR(40) NULL,
  owner_account_id VARCHAR(128) NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL
)`,
  },
  {
    name: 'v002',
    statement: `CREATE TABLE IF NOT EXISTS checks (
  id VARCHAR(36) PRIMARY KEY,
  content_id VARCHAR(40) NOT NULL,
  content_kind VARCHAR(8) NOT NULL,
  content_version INT NULL,
  flat_json LONGTEXT NULL,
  status VARCHAR(12) NOT NULL,
  mode VARCHAR(8) NULL,
  error TEXT NULL,
  requested_by VARCHAR(128) NULL,
  owner_ids VARCHAR(512) NULL,
  model VARCHAR(40) NULL,
  tokens_in INT NULL,
  tokens_out INT NULL,
  started_at DATETIME NOT NULL,
  finished_at DATETIME NULL,
  INDEX idx_checks_content (content_id, started_at)
)`,
  },
  {
    name: 'v003',
    statement: `CREATE TABLE IF NOT EXISTS claims (
  id VARCHAR(36) PRIMARY KEY,
  content_id VARCHAR(40) NOT NULL,
  content_version INT NULL,
  check_id VARCHAR(36) NOT NULL,
  claim_hash VARCHAR(64) NOT NULL,
  sentence TEXT NOT NULL,
  claim_text VARCHAR(500) NOT NULL,
  anchor_text VARCHAR(500) NULL,
  match_index INT NULL,
  match_count INT NULL,
  claim_type VARCHAR(16) NOT NULL,
  subject VARCHAR(255) NULL,
  facts_json TEXT NULL,
  verdict VARCHAR(16) NOT NULL,
  reason TEXT NOT NULL,
  evidence_json TEXT NULL,
  rewrite VARCHAR(500) NULL,
  library_id VARCHAR(36) NULL,
  inline_comment_id VARCHAR(40) NULL,
  state VARCHAR(16) NOT NULL,
  legal_issue_key VARCHAR(40) NULL,
  checked_at DATETIME NOT NULL,
  verdict_changed_at DATETIME NULL,
  INDEX idx_claims_content (content_id),
  INDEX idx_claims_hash (content_id, claim_hash),
  INDEX idx_claims_legal (legal_issue_key)
)`,
  },
  {
    name: 'v004',
    statement: `CREATE TABLE IF NOT EXISTS bindings (
  claim_id VARCHAR(36) NOT NULL,
  ref_kind VARCHAR(16) NOT NULL,
  ref_id VARCHAR(64) NOT NULL,
  source VARCHAR(8) NOT NULL,
  PRIMARY KEY (claim_id, ref_kind, ref_id),
  INDEX idx_bindings_ref (ref_kind, ref_id)
)`,
  },
  {
    name: 'v005',
    statement: `CREATE TABLE IF NOT EXISTS library (
  id VARCHAR(36) PRIMARY KEY,
  canonical_text VARCHAR(500) NOT NULL,
  claim_type VARCHAR(16) NOT NULL,
  subject VARCHAR(255) NULL,
  bindings_json TEXT NOT NULL,
  status VARCHAR(12) NOT NULL,
  approved_by VARCHAR(128) NULL,
  approved_at DATETIME NULL,
  legal_issue_key VARCHAR(40) NULL,
  notes TEXT NULL
)`,
  },
  {
    name: 'v006',
    statement: `CREATE TABLE IF NOT EXISTS events (
  id VARCHAR(36) PRIMARY KEY,
  at DATETIME NOT NULL,
  kind VARCHAR(32) NOT NULL,
  claim_id VARCHAR(36) NULL,
  content_id VARCHAR(40) NULL,
  detail_json TEXT NULL,
  actor VARCHAR(128) NULL,
  INDEX idx_events_at (at)
)`,
  },
  {
    name: 'v007',
    statement: `CREATE TABLE IF NOT EXISTS settings (
  k VARCHAR(64) PRIMARY KEY,
  v TEXT NOT NULL
)`,
  },
];
