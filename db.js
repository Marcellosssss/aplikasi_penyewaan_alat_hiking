const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');

const dataDir = path.join(__dirname, 'data');
fs.mkdirSync(dataDir, { recursive: true });

const db = new DatabaseSync(path.join(dataDir, 'rental.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

// SQLite bawaan Node tidak punya db.transaction(), jadi dibuat sendiri.
// Jika terjadi error di dalam fungsi, semua perubahan dibatalkan (ROLLBACK).
function transaction(fn) {
  return (...args) => {
    db.exec('BEGIN');
    try {
      const result = fn(...args);
      db.exec('COMMIT');
      return result;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  };
}

db.exec(`
  CREATE TABLE IF NOT EXISTS items (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    name          TEXT    NOT NULL,
    category      TEXT    NOT NULL,
    price_per_day INTEGER NOT NULL CHECK (price_per_day >= 0),
    stock         INTEGER NOT NULL CHECK (stock >= 0),
    total_stock   INTEGER NOT NULL CHECK (total_stock >= 0)
  );

  CREATE TABLE IF NOT EXISTS rentals (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id       INTEGER NOT NULL REFERENCES items(id),
    customer_name TEXT    NOT NULL,
    phone         TEXT    NOT NULL,
    qty           INTEGER NOT NULL CHECK (qty > 0),
    start_date    TEXT    NOT NULL,
    end_date      TEXT    NOT NULL,
    total_price   INTEGER NOT NULL,
    status        TEXT    NOT NULL DEFAULT 'dipinjam',
    returned_at   TEXT,
    created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
  );
`);

// Data contoh saat database masih kosong
const { count } = db.prepare('SELECT COUNT(*) AS count FROM items').get();
if (count === 0) {
  const insert = db.prepare(
    'INSERT INTO items (name, category, price_per_day, stock, total_stock) VALUES (?, ?, ?, ?, ?)'
  );
  const seed = [
    ['Tenda Dome 2 Orang', 'Tenda', 40000, 5, 5],
    ['Carrier 60L', 'Tas', 30000, 8, 8],
    ['Sleeping Bag', 'Perlengkapan Tidur', 15000, 10, 10],
    ['Kompor Portable', 'Memasak', 10000, 6, 6],
    ['Headlamp', 'Penerangan', 8000, 12, 12],
  ];
  transaction(() => seed.forEach((row) => insert.run(...row)))();
}

module.exports = { db, transaction };
