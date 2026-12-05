const express = require('express');
const path = require('path');
const { db, transaction } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const isPositiveInt = (v) => Number.isInteger(v) && v > 0;
const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const text = (v) => (typeof v === 'string' ? v.trim() : '');

// ---------- ALAT ----------
app.get('/api/items', (req, res) => {
  res.json(db.prepare('SELECT * FROM items ORDER BY name').all());
});

app.post('/api/items', (req, res) => {
  const name = text(req.body.name);
  const category = text(req.body.category);
  const price = Number(req.body.price_per_day);
  const stock = Number(req.body.total_stock);
  if (!name || !category) throw new HttpError(400, 'Nama dan kategori wajib diisi.');
  if (!Number.isInteger(price) || price < 0) throw new HttpError(400, 'Harga sewa harus berupa angka 0 atau lebih.');
  if (!isPositiveInt(stock)) throw new HttpError(400, 'Jumlah stok harus lebih dari 0.');

  const info = db
    .prepare('INSERT INTO items (name, category, price_per_day, stock, total_stock) VALUES (?, ?, ?, ?, ?)')
    .run(name, category, price, stock, stock);
  res.status(201).json({ id: info.lastInsertRowid });
});

app.put('/api/items/:id', (req, res) => {
  const id = Number(req.params.id);
  const item = db.prepare('SELECT * FROM items WHERE id = ?').get(id);
  if (!item) throw new HttpError(404, 'Alat tidak ditemukan.');

  const name = text(req.body.name);
  const category = text(req.body.category);
  const price = Number(req.body.price_per_day);
  const total = Number(req.body.total_stock);
  if (!name || !category) throw new HttpError(400, 'Nama dan kategori wajib diisi.');
  if (!Number.isInteger(price) || price < 0) throw new HttpError(400, 'Harga sewa tidak valid.');

  const rented = item.total_stock - item.stock;
  if (!Number.isInteger(total) || total < rented) {
    throw new HttpError(400, `Total stok tidak boleh kurang dari jumlah yang sedang disewa (${rented}).`);
  }

  db.prepare('UPDATE items SET name = ?, category = ?, price_per_day = ?, total_stock = ?, stock = ? WHERE id = ?').run(
    name, category, price, total, total - rented, id
  );
  res.json({ ok: true });
});

app.delete('/api/items/:id', (req, res) => {
  const id = Number(req.params.id);
  const used = db.prepare('SELECT COUNT(*) AS n FROM rentals WHERE item_id = ?').get(id).n;
  if (used > 0) throw new HttpError(409, 'Alat ini punya riwayat penyewaan, jadi tidak bisa dihapus.');
  const info = db.prepare('DELETE FROM items WHERE id = ?').run(id);
  if (info.changes === 0) throw new HttpError(404, 'Alat tidak ditemukan.');
  res.json({ ok: true });
});

// ---------- PENYEWAAN ----------
app.get('/api/rentals', (req, res) => {
  const rows = db
    .prepare(
      `SELECT r.*, i.name AS item_name
       FROM rentals r JOIN items i ON i.id = r.item_id
       ORDER BY (r.status = 'dipinjam') DESC, r.id DESC`
    )
    .all();
  res.json(rows);
});

const createRental = transaction((data) => {
  const item = db.prepare('SELECT * FROM items WHERE id = ?').get(data.item_id);
  if (!item) throw new HttpError(404, 'Alat tidak ditemukan.');
  if (item.stock < data.qty) throw new HttpError(400, `Stok tidak cukup. Tersedia: ${item.stock}.`);

  const days = Math.max(1, Math.round((new Date(data.end_date) - new Date(data.start_date)) / 86400000));
  const total = days * item.price_per_day * data.qty;

  db.prepare('UPDATE items SET stock = stock - ? WHERE id = ?').run(data.qty, item.id);
  const info = db
    .prepare(
      `INSERT INTO rentals (item_id, customer_name, phone, qty, start_date, end_date, total_price)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(item.id, data.customer_name, data.phone, data.qty, data.start_date, data.end_date, total);
  return { id: info.lastInsertRowid, total_price: total, days };
});

app.post('/api/rentals', (req, res) => {
  const data = {
    item_id: Number(req.body.item_id),
    customer_name: text(req.body.customer_name),
    phone: text(req.body.phone),
    qty: Number(req.body.qty),
    start_date: req.body.start_date,
    end_date: req.body.end_date,
  };
  if (!isPositiveInt(data.item_id)) throw new HttpError(400, 'Pilih alat yang disewa.');
  if (!data.customer_name || !data.phone) throw new HttpError(400, 'Nama dan nomor HP penyewa wajib diisi.');
  if (!isPositiveInt(data.qty)) throw new HttpError(400, 'Jumlah harus lebih dari 0.');
  if (!isDate(data.start_date) || !isDate(data.end_date)) throw new HttpError(400, 'Tanggal tidak valid.');
  if (data.end_date < data.start_date) throw new HttpError(400, 'Tanggal kembali tidak boleh sebelum tanggal sewa.');

  res.status(201).json(createRental(data));
});

const returnRental = transaction((id) => {
  const rental = db.prepare('SELECT * FROM rentals WHERE id = ?').get(id);
  if (!rental) throw new HttpError(404, 'Data penyewaan tidak ditemukan.');
  if (rental.status === 'dikembalikan') throw new HttpError(409, 'Alat sudah dikembalikan.');

  db.prepare('UPDATE items SET stock = stock + ? WHERE id = ?').run(rental.qty, rental.item_id);
  db.prepare("UPDATE rentals SET status = 'dikembalikan', returned_at = datetime('now') WHERE id = ?").run(id);
});

app.put('/api/rentals/:id/return', (req, res) => {
  returnRental(Number(req.params.id));
  res.json({ ok: true });
});

// ---------- ERROR HANDLER ----------
app.use((err, req, res, next) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  console.error(err);
  res.status(500).json({ error: 'Terjadi kesalahan di server.' });
});

app.listen(PORT, () => console.log(`Aplikasi berjalan di http://localhost:${PORT}`));
