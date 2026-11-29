import { DurableObject } from 'cloudflare:workers';

// The books, in one Durable Object so every charge is counted exactly once: each account, its free allowance
// and what it spent, and the monthly cap across everyone. Money is kept in micro-dollars (whole numbers).
// `plan` is 'free' for now; a paid membership can later set 'member' (no allowance limit, still under the cap).
const MICRO = 1e6;
const month = (t = Date.now()) => new Date(t).toISOString().slice(0, 7);

export class Ledger extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT, created INTEGER, seen INTEGER,
      allowance INTEGER, used INTEGER NOT NULL DEFAULT 0, disabled INTEGER NOT NULL DEFAULT 0, note TEXT,
      plan TEXT NOT NULL DEFAULT 'free')`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS usage (month TEXT, day TEXT, user TEXT, kind TEXT, model TEXT,
      cost INTEGER, count INTEGER, PRIMARY KEY (day, user, kind, model))`);
    this.sql.exec('CREATE TABLE IF NOT EXISTS search_holds (token TEXT PRIMARY KEY, user TEXT, cost INTEGER, expires INTEGER)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS settings (name TEXT PRIMARY KEY, value TEXT)');
  }

  setting(name, fallback) {
    const row = this.sql.exec('SELECT value FROM settings WHERE name = ?', name).toArray()[0];
    return row ? row.value : fallback;
  }
  limits() {
    return {
      userLimit: Number(this.setting('userLimit', this.env.DEFAULT_USER_LIMIT || '1')),
      monthlyCap: Number(this.setting('monthlyCap', this.env.DEFAULT_MONTHLY_CAP || '50')),
      tier: this.setting('tier', 'low') === 'normal' ? 'normal' : 'low',
    };
  }
  monthSpent() {
    return (this.sql.exec('SELECT COALESCE(SUM(cost), 0) AS c FROM usage WHERE month = ?', month()).toArray()[0].c) / MICRO;
  }
  row(id) { return this.sql.exec('SELECT * FROM users WHERE id = ?', id).toArray()[0] || null; }

  /** Signs someone in (first time: with the current default free allowance). */
  signIn(id, email) {
    const now = Date.now();
    if (this.row(id)) this.sql.exec('UPDATE users SET seen = ?, email = CASE WHEN ? != \'\' THEN ? ELSE email END WHERE id = ?', now, email, email, id);
    else this.sql.exec('INSERT INTO users (id, email, created, seen, allowance) VALUES (?, ?, ?, ?, NULL)', id, email, now, now);
    return this.status(id);
  }

  /** What the App shows, and whether this account may make an AI call now. */
  status(id) {
    const u = this.row(id);
    const { userLimit, monthlyCap, tier } = this.limits();
    if (!u) return { ok: false, reason: 'signed-out' };
    const member = u.plan === 'member';
    const allowance = u.allowance == null ? userLimit : u.allowance / MICRO;
    const used = u.used / MICRO, spent = this.monthSpent();
    const reason = u.disabled ? 'disabled' : !member && used >= allowance ? 'used-up' : spent >= monthlyCap ? 'paused' : null;
    return { ok: !reason, reason, tier, plan: member ? 'member' : 'free', used, allowance, remaining: member ? null : Math.max(0, allowance - used) };
  }

  /** Adds a call's cost to the account and to today's tally. Returns the status after it. */
  charge(id, kind, model, dollars) {
    const cost = Math.max(0, Math.round(dollars * MICRO));
    if (!this.row(id)) return this.status(id);
    const day = new Date().toISOString().slice(0, 10);
    this.sql.exec('UPDATE users SET used = used + ?, seen = ? WHERE id = ?', cost, Date.now(), id);
    this.sql.exec(`INSERT INTO usage (month, day, user, kind, model, cost, count) VALUES (?, ?, ?, ?, ?, ?, 1)
      ON CONFLICT (day, user, kind, model) DO UPDATE SET cost = cost + excluded.cost, count = count + 1`,
    month(), day, id, kind, String(model || ''), cost);
    return this.status(id);
  }

  // Both methods run synchronously inside the ledger. Concurrent searches share the same available credit.
  reserveSearch(id) {
    const now = Date.now();
    this.sql.exec('DELETE FROM search_holds WHERE expires <= ?', now);
    const status = this.status(id);
    if (!status.ok) return { reason: status.reason };
    const cost = Math.round(Number(this.env.PLACES_COST || '0.035') * MICRO);
    if (!Number.isSafeInteger(cost) || cost <= 0) throw new Error('Invalid PLACES_COST');
    const [held] = this.sql.exec('SELECT COALESCE(SUM(cost),0) AS total, COALESCE(SUM(CASE WHEN user = ? THEN cost END),0) AS personal FROM search_holds', id).toArray();
    if (status.remaining !== null && cost + held.personal > Math.round(status.remaining * MICRO)) return { reason: 'used-up' };
    if (cost + held.total > Math.round((this.limits().monthlyCap - this.monthSpent()) * MICRO)) return { reason: 'paused' };
    const token = crypto.randomUUID();
    this.sql.exec('INSERT INTO search_holds VALUES (?, ?, ?, ?)', token, id, cost, now + 120000);
    return { token };
  }

  finishSearch(token, success) {
    const [hold] = this.sql.exec('SELECT user, cost FROM search_holds WHERE token = ?', token).toArray();
    if (!hold) return;
    if (success) this.charge(hold.user, 'places', 'google-places', hold.cost / MICRO);
    this.sql.exec('DELETE FROM search_holds WHERE token = ?', token);
  }

  // ---------- 后台 ----------
  overview() {
    const { userLimit, monthlyCap, tier } = this.limits();
    const users = this.sql.exec('SELECT * FROM users ORDER BY seen DESC').toArray().map(u => ({
      id: u.id, email: u.email || '', name: '', avatar: '', created: u.created, seen: u.seen, note: u.note || '', disabled: Boolean(u.disabled),
      used: u.used / MICRO, allowance: u.allowance == null ? null : u.allowance / MICRO, plan: u.plan || 'free',
    }));
    const byKind = this.sql.exec('SELECT kind, model, SUM(cost) AS cost, SUM(count) AS count FROM usage WHERE month = ? GROUP BY kind, model ORDER BY cost DESC', month())
      .toArray().map(r => ({ kind: r.kind, model: r.model, cost: r.cost / MICRO, count: r.count }));
    const days = this.sql.exec('SELECT day, SUM(cost) AS cost FROM usage WHERE month = ? GROUP BY day ORDER BY day', month())
      .toArray().map(r => ({ day: r.day, cost: r.cost / MICRO }));
    return { month: month(), userLimit, monthlyCap, tier, monthSpent: this.monthSpent(), users, byKind, days };
  }
  setLimits({ userLimit, monthlyCap, tier }) {
    if (tier === 'low' || tier === 'normal') this.sql.exec('INSERT INTO settings (name, value) VALUES (\'tier\', ?) ON CONFLICT (name) DO UPDATE SET value = excluded.value', tier);
    for (const [name, v] of [['userLimit', userLimit], ['monthlyCap', monthlyCap]]) {
      if (v === undefined) continue;
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0 || n > 100000) throw new Error('金额不对');
      this.sql.exec('INSERT INTO settings (name, value) VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET value = excluded.value', name, String(n));
    }
    return this.overview();
  }
  setUser(id, { allowance, disabled, note, resetUsed, plan }) {
    if (!this.row(id)) throw new Error('没有这个用户');
    if (allowance !== undefined) {
      const n = allowance === null ? null : Number(allowance);
      if (n !== null && (!Number.isFinite(n) || n < 0 || n > 100000)) throw new Error('金额不对');
      this.sql.exec('UPDATE users SET allowance = ? WHERE id = ?', n === null ? null : Math.round(n * MICRO), id);
    }
    if (disabled !== undefined) this.sql.exec('UPDATE users SET disabled = ? WHERE id = ?', disabled ? 1 : 0, id);
    if (note !== undefined) this.sql.exec('UPDATE users SET note = ? WHERE id = ?', String(note).slice(0, 200), id);
    if (plan === 'free' || plan === 'member') this.sql.exec('UPDATE users SET plan = ? WHERE id = ?', plan, id);
    if (resetUsed) this.sql.exec('UPDATE users SET used = 0 WHERE id = ?', id);
    return this.overview();
  }
}
