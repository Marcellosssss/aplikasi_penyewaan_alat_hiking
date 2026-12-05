const $ = (sel) => document.querySelector(sel);

let items = [];
let rentals = [];

// ---------- Util ----------
const rupiah = (n) => 'Rp' + Number(n).toLocaleString('id-ID');

function esc(value) {
  const div = document.createElement('div');
  div.textContent = value ?? '';
  return div.innerHTML;
}

function formatDate(iso) {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

let messageTimer;
function showMessage(text, type = 'ok') {
  const el = $('#message');
  el.textContent = text;
  el.className = `message ${type}`;
  el.hidden = false;
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => (el.hidden = true), 4000);
}

async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Permintaan gagal.');
  return data;
}

// ---------- Tab ----------
document.querySelectorAll('.tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t === btn));
    $('#tab-items').hidden = btn.dataset.tab !== 'items';
    $('#tab-rentals').hidden = btn.dataset.tab !== 'rentals';
  });
});

// ---------- Alat ----------
async function loadItems() {
  items = await api('/api/items');
  renderItems();
  renderItemOptions();
}

function renderItems() {
  const body = $('#items-body');
  if (items.length === 0) {
    body.innerHTML = '<tr><td colspan="5" class="empty">Belum ada alat. Klik "Tambah alat" untuk memulai.</td></tr>';
    return;
  }
  body.innerHTML = items
    .map((i) => {
      const pct = i.total_stock ? Math.round((i.stock / i.total_stock) * 100) : 0;
      return `<tr>
        <td>${esc(i.name)}</td>
        <td>${esc(i.category)}</td>
        <td>${rupiah(i.price_per_day)}</td>
        <td><div class="stock">
          <div class="stock-bar" aria-hidden="true"><span style="width:${pct}%"></span></div>
          <span class="stock-text">${i.stock} dari ${i.total_stock} tersedia</span>
        </div></td>
        <td class="actions">
          <button class="btn small" data-edit="${i.id}">Ubah</button>
          <button class="btn small danger" data-delete="${i.id}">Hapus</button>
        </td>
      </tr>`;
    })
    .join('');
}

function openItemForm(item) {
  $('#item-id').value = item?.id ?? '';
  $('#item-name').value = item?.name ?? '';
  $('#item-category').value = item?.category ?? '';
  $('#item-price').value = item?.price_per_day ?? '';
  $('#item-stock').value = item?.total_stock ?? '';
  $('#item-form').hidden = false;
  $('#item-name').focus();
}

$('#btn-add-item').addEventListener('click', () => openItemForm(null));
$('#item-cancel').addEventListener('click', () => ($('#item-form').hidden = true));

$('#item-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = $('#item-id').value;
  const body = {
    name: $('#item-name').value,
    category: $('#item-category').value,
    price_per_day: Number($('#item-price').value),
    total_stock: Number($('#item-stock').value),
  };
  try {
    await api(id ? `/api/items/${id}` : '/api/items', { method: id ? 'PUT' : 'POST', body });
    $('#item-form').hidden = true;
    showMessage(id ? 'Alat diperbarui.' : 'Alat ditambahkan.');
    await loadItems();
  } catch (err) {
    showMessage(err.message, 'error');
  }
});

$('#items-body').addEventListener('click', async (e) => {
  const editId = e.target.dataset.edit;
  const delId = e.target.dataset.delete;
  if (editId) openItemForm(items.find((i) => i.id === Number(editId)));
  if (delId && confirm('Hapus alat ini?')) {
    try {
      await api(`/api/items/${delId}`, { method: 'DELETE' });
      showMessage('Alat dihapus.');
      await loadItems();
    } catch (err) {
      showMessage(err.message, 'error');
    }
  }
});

// ---------- Penyewaan ----------
async function loadRentals() {
  rentals = await api('/api/rentals');
  renderRentals();
}

function renderRentals() {
  const body = $('#rentals-body');
  if (rentals.length === 0) {
    body.innerHTML = '<tr><td colspan="6" class="empty">Belum ada penyewaan. Klik "Catat penyewaan" saat ada yang meminjam alat.</td></tr>';
    return;
  }
  body.innerHTML = rentals
    .map(
      (r) => `<tr>
        <td>${esc(r.customer_name)}<br /><small>${esc(r.phone)}</small></td>
        <td>${esc(r.item_name)} &times; ${r.qty}</td>
        <td>${formatDate(r.start_date)} &ndash; ${formatDate(r.end_date)}</td>
        <td>${rupiah(r.total_price)}</td>
        <td><span class="badge ${esc(r.status)}">${r.status === 'dipinjam' ? 'Dipinjam' : 'Dikembalikan'}</span></td>
        <td class="actions">${
          r.status === 'dipinjam' ? `<button class="btn small" data-return="${r.id}">Tandai kembali</button>` : ''
        }</td>
      </tr>`
    )
    .join('');
}

function renderItemOptions() {
  const select = $('#rental-item');
  const current = select.value;
  select.innerHTML = items
    .map(
      (i) =>
        `<option value="${i.id}" ${i.stock === 0 ? 'disabled' : ''}>${esc(i.name)} (${i.stock} tersedia, ${rupiah(i.price_per_day)}/hari)</option>`
    )
    .join('');
  if (current) select.value = current;
}

function updateEstimate() {
  const item = items.find((i) => i.id === Number($('#rental-item').value));
  const qty = Number($('#rental-qty').value);
  const start = $('#rental-start').value;
  const end = $('#rental-end').value;
  const el = $('#rental-estimate');
  if (!item || !qty || !start || !end || end < start) {
    el.textContent = 'Estimasi biaya akan muncul di sini.';
    return;
  }
  const days = Math.max(1, Math.round((new Date(end) - new Date(start)) / 86400000));
  el.textContent = `Estimasi: ${days} hari × ${qty} × ${rupiah(item.price_per_day)} = ${rupiah(days * qty * item.price_per_day)}`;
}

['#rental-item', '#rental-qty', '#rental-start', '#rental-end'].forEach((sel) =>
  $(sel).addEventListener('input', updateEstimate)
);

$('#btn-add-rental').addEventListener('click', () => {
  const today = new Date().toISOString().slice(0, 10);
  $('#rental-form').reset();
  $('#rental-start').value = today;
  $('#rental-end').value = today;
  renderItemOptions();
  updateEstimate();
  $('#rental-form').hidden = false;
  $('#rental-name').focus();
});
$('#rental-cancel').addEventListener('click', () => ($('#rental-form').hidden = true));

$('#rental-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = {
    item_id: Number($('#rental-item').value),
    qty: Number($('#rental-qty').value),
    customer_name: $('#rental-name').value,
    phone: $('#rental-phone').value,
    start_date: $('#rental-start').value,
    end_date: $('#rental-end').value,
  };
  try {
    const result = await api('/api/rentals', { method: 'POST', body });
    $('#rental-form').hidden = true;
    showMessage(`Penyewaan disimpan. Total ${rupiah(result.total_price)}.`);
    await Promise.all([loadItems(), loadRentals()]);
  } catch (err) {
    showMessage(err.message, 'error');
  }
});

$('#rentals-body').addEventListener('click', async (e) => {
  const id = e.target.dataset.return;
  if (!id) return;
  try {
    await api(`/api/rentals/${id}/return`, { method: 'PUT' });
    showMessage('Alat ditandai sudah kembali dan stok bertambah.');
    await Promise.all([loadItems(), loadRentals()]);
  } catch (err) {
    showMessage(err.message, 'error');
  }
});

// ---------- Mulai ----------
Promise.all([loadItems(), loadRentals()]).catch((err) => showMessage(err.message, 'error'));
