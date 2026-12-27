import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';

export async function openDatabase({filename, env = process.env} = {}) {
  if (filename !== undefined) {
    const db = new DatabaseSync(filename);
    db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;');
    return {
      close: () => db.close(),
      async withConnection(fn) {
        return fn({
          rows: async (sql, params) => db.prepare(sql).all(...params),
          run: async (sql, params) => db.prepare(sql).run(...params),
          begin: async () => db.exec('BEGIN IMMEDIATE'),
          commit: async () => db.exec('COMMIT'),
          rollback: async () => db.exec('ROLLBACK'),
        });
      },
    };
  }
  for (const key of ['DB_USER', 'DB_PASSWORD', 'DB_NAME']) {
    if (!env[key]) throw new Error('Variable de base de datos requerida: ' + key);
  }
  const {default: mysql} = await import('mysql2/promise');
  const pool = mysql.createPool({
    host: env.DB_HOST || '127.0.0.1', port: Number(env.DB_PORT || 3306),
    user: env.DB_USER, password: env.DB_PASSWORD, database: env.DB_NAME,
    charset: 'utf8mb4', connectionLimit: 8, multipleStatements: false,
  });
  return {
    close: () => pool.end(),
    async withConnection(fn) {
      const db = await pool.getConnection();
      try {
        return await fn({
          rows: async (sql, params) => (await db.execute(sql, params))[0],
          run: async (sql, params) => (await db.execute(sql, params))[0],
          begin: async () => db.beginTransaction(),
          commit: async () => db.commit(),
          rollback: async () => db.rollback(),
        });
      } finally {
        db.release();
      }
    },
  };
}

const connect = (raw) => ({
  rows: (sql, ...params) => raw.rows(sql, params),
  one: async (sql, ...params) => (await raw.rows(sql, params))[0],
  run: (sql, ...params) => raw.run(sql, params),
});

export function repository(database, mysql) {
  let pending = Promise.resolve();
  return {
    read(fn) {
      const execute = () => database.withConnection((raw) => fn(connect(raw)));
      if (mysql) return execute();
      const current = pending.then(execute);
      pending = current.catch(() => {});
      return current;
    },
    write(fn) {
      const execute = () => database.withConnection(async (raw) => {
        await raw.begin();
        try {
          const tx = connect(raw);
          if (mysql) await tx.one('SELECT id FROM app_lock WHERE id = 1 FOR UPDATE');
          const result = await fn(tx);
          await raw.commit();
          return result;
        } catch (error) {
          await raw.rollback();
          throw error;
        }
      });
      if (mysql) return execute();
      const current = pending.then(execute);
      pending = current.catch(() => {});
      return current;
    },
  };
}

export async function migrate(database, mysql) {
  const sql = await readFile(new URL('../db/001.sql', import.meta.url), 'utf8');
  await database.withConnection(async (db) => {
    for (let statement of sql.split(';').map(s => s.trim()).filter(Boolean)) {
      if (mysql && statement.startsWith('CREATE INDEX')) {
        const [, index, table, columns] = /CREATE INDEX IF NOT EXISTS (\w+) ON (\w+)\(([^)]+)\)/.exec(statement);
        const existing = await db.rows('SELECT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?', [table,index]);
        if (existing.length) continue;
        statement = 'CREATE INDEX ' + index + ' ON ' + table + '(' + columns + ')';
      }
      if (mysql && statement.startsWith('CREATE TABLE')) statement += ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4';
      await db.run(statement, []);
    }
    const insert = mysql ? 'INSERT IGNORE' : 'INSERT OR IGNORE';
    await db.run(insert + ' INTO app_lock(id) VALUES (1)', []);
  });
}
