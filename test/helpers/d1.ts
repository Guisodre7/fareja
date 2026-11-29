/**
 * Shim de D1 para testes, usando o SQLite embutido no Node (node:sqlite).
 * Executa as MESMAS migrations SQL do projeto. Usado apenas nos testes.
 */
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

class Stmt {
  constructor(private db: DatabaseSync, public sql: string, public args: unknown[] = []) {}
  bind(...args: unknown[]) {
    for (const a of args) if (a === undefined) throw new Error(`D1_TYPE_ERROR: undefined bind in: ${this.sql.slice(0, 80)}`);
    return new Stmt(this.db, this.sql, args);
  }
  private conv() {
    return this.args.map((a) => (typeof a === 'boolean' ? (a ? 1 : 0) : a)) as any[];
  }
  async first<T = any>(col?: string): Promise<T | null> {
    const row = this.db.prepare(this.sql).get(...this.conv()) as any;
    if (!row) return null;
    return (col ? row[col] : { ...row }) as T;
  }
  async all<T = any>() {
    const rows = this.db.prepare(this.sql).all(...this.conv()) as any[];
    return { results: rows.map((r) => ({ ...r })) as T[], success: true, meta: {} };
  }
  async run() {
    const r = this.db.prepare(this.sql).run(...this.conv());
    return { success: true, results: [], meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
  }
  execSync() {
    const isRead = /^\s*(SELECT|WITH)/i.test(this.sql);
    if (isRead) return { results: (this.db.prepare(this.sql).all(...this.conv()) as any[]).map((r) => ({ ...r })), success: true, meta: {} };
    const r = this.db.prepare(this.sql).run(...this.conv());
    return { results: [], success: true, meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
  }
}

export function createTestD1(): D1Database & { raw: DatabaseSync } {
  const db = new DatabaseSync(':memory:');
  const dir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'migrations');
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) db.exec(readFileSync(join(dir, f), 'utf8'));
  const api = {
    raw: db,
    prepare: (sql: string) => new Stmt(db, sql),
    async batch(stmts: Stmt[]) {
      db.exec('BEGIN');
      try {
        const out = stmts.map((s) => s.execSync());
        db.exec('COMMIT');
        return out;
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
    async exec(sql: string) {
      db.exec(sql);
      return { count: 0, duration: 0 };
    },
  };
  return api as any;
}
