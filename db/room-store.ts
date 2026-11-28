export function roomStore(db: D1Database) {
  return {
    async read(code: string) {
      const row = await db.prepare("SELECT state, version, updated FROM arena_rooms WHERE code = ?")
        .bind(code).first<{ state: string; version: number; updated: number }>();
      return row && { room: JSON.parse(row.state), version: row.version, updated: row.updated };
    },
    async create(room: { code: string }, now: number) {
      const result = await db.prepare("INSERT OR IGNORE INTO arena_rooms (code, state, version, updated) VALUES (?, ?, 1, ?)")
        .bind(room.code, JSON.stringify(room), now).run();
      return result.meta.changes === 1;
    },
    async update(room: { code: string }, version: number, now: number) {
      const result = await db.prepare("UPDATE arena_rooms SET state = ?, version = version + 1, updated = ? WHERE code = ? AND version = ?")
        .bind(JSON.stringify(room), now, room.code, version).run();
      return result.meta.changes === 1;
    },
    async expire(cutoff: number) {
      await db.prepare("DELETE FROM arena_rooms WHERE updated < ?").bind(cutoff).run();
    },
  };
}

