// Saved audits: one SQLite file plus a folder of screenshots per audit, both under DATA_DIR.
import { randomBytes } from 'node:crypto';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';

export const ID_RE = /^[0-9a-f]{24}$/;

export function openStore(dir) {
  mkdirSync(join(dir, 'shots'), { recursive: true });
  const db = new Database(join(dir, 'audits.sqlite'));
  db.pragma('journal_mode = WAL');
  db.pragma('secure_delete = ON');
  db.exec(`CREATE TABLE IF NOT EXISTS audits (
    id TEXT PRIMARY KEY, input TEXT NOT NULL, created INTEGER NOT NULL, visitor TEXT,
    status TEXT NOT NULL, error TEXT, result TEXT,
    proposal TEXT, proposal_status TEXT, proposal_error TEXT
  ); CREATE INDEX IF NOT EXISTS audits_created ON audits (created);`);
  // Work that was running when the app stopped will never finish.
  db.exec("UPDATE audits SET status = 'failed', error = 'The app restarted during this audit. Run it again.' WHERE status IN ('queued', 'running')");
  db.exec("UPDATE audits SET proposal_status = NULL, proposal_error = 'The app restarted while writing. Try again.' WHERE proposal_status = 'running'");
  const read = (r) => r && { id: r.id, input: r.input, created: r.created, visitor: r.visitor, status: r.status, error: r.error, result: r.result ? JSON.parse(r.result) : null, proposal: r.proposal ? JSON.parse(r.proposal) : null, proposalStatus: r.proposal_status, proposalError: r.proposal_error };
  const sets = { status: 'status', error: 'error', result: 'result', proposal: 'proposal', proposalStatus: 'proposal_status', proposalError: 'proposal_error' };
  const store = {
    shotsDir: (id) => join(dir, 'shots', id),
    create({ input, visitor = null, now = Date.now() }) {
      const id = randomBytes(12).toString('hex');
      db.prepare("INSERT INTO audits (id, input, created, visitor, status) VALUES (?, ?, ?, ?, 'queued')").run(id, input, now, visitor);
      return id;
    },
    get: (id) => (ID_RE.test(id) ? read(db.prepare('SELECT * FROM audits WHERE id = ?').get(id)) : undefined),
    list: (limit = 200) => db.prepare('SELECT * FROM audits ORDER BY created DESC LIMIT ?').all(limit).map(read),
    count: () => db.prepare('SELECT count(*) AS n FROM audits').get().n,
    update(id, fields) {
      const keys = Object.keys(fields);
      db.prepare(`UPDATE audits SET ${keys.map((k) => `${sets[k]} = ?`).join(', ')} WHERE id = ?`).run(...keys.map((k) => (fields[k] !== null && typeof fields[k] === 'object' ? JSON.stringify(fields[k]) : fields[k])), id);
    },
    remove(id) {
      if (!ID_RE.test(id)) return;
      db.prepare('DELETE FROM audits WHERE id = ?').run(id);
      rmSync(store.shotsDir(id), { recursive: true, force: true });
    },
    /** Delete finished audits older than maxAgeMs, and the oldest ones above maxRows. */
    sweep({ maxAgeMs, maxRows = Infinity, now = Date.now() }) {
      const old = db.prepare("SELECT id FROM audits WHERE created <= ? AND status NOT IN ('queued', 'running')").all(now - maxAgeMs);
      const extra = Number.isFinite(maxRows) ? db.prepare("SELECT id FROM audits WHERE status NOT IN ('queued', 'running') ORDER BY created DESC LIMIT -1 OFFSET ?").all(maxRows) : [];
      const ids = new Set([...old, ...extra].map((r) => r.id));
      for (const id of ids) store.remove(id);
      return ids.size;
    },
    close: () => db.close(),
  };
  return store;
}
