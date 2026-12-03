// Body Scent : ใช้ร่วมกันทุกหน้า

const ORDER_URL = 'https://script.google.com/macros/s/AKfycbxptPBXkHKOfSOnn-HW-FieuBsdDYWr9u6AxanMjnVhDDR4LAvwVGazBcFBX3_yshbO/exec';
const ORDERS_CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQvQL3ZyXVbCl_ceV6NNGSOMiizl9tyk_WuCNt12ZZg-e33OdWM7rKtXpORFL_7XINrzFOA17y11vNZ/pub?gid=0&single=true&output=csv';

const MOODS = [
  { key: 'all', label: 'ทั้งหมด' },
  { key: 'fresh', label: 'Fresh' },
  { key: 'sweet', label: 'Sweet' },
  { key: 'confident', label: 'Confident' },
  { key: 'romance', label: 'Romance' }
];

document.addEventListener('DOMContentLoaded', () => {
  initProductPage();
  initOrderPage();
  initAdminPage();
});

function createElement(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

/* ---------- product.html ---------- */
function initProductPage() {
  const filterBar = document.getElementById('filter-bar');
  const productList = document.getElementById('product-list');
  if (!filterBar || !productList) return;

  // ให้ใช้สไตล์จาก style.css
  filterBar.classList.add('filters');
  productList.classList.add('product-grid');

  const param = (new URLSearchParams(window.location.search).get('mood') || '').toLowerCase();
  let currentMood = MOODS.some(m => m.key === param) ? param : 'all';
  let products = null;

  function render() {
    filterBar.querySelectorAll('button').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.mood === currentMood);
    });
    if (!products) return;

    const list = currentMood === 'all'
      ? products
      : products.filter(p => p.mood === currentMood);

    productList.replaceChildren(...list.map(createProductCard));
    if (list.length === 0) {
      productList.appendChild(createElement('p', '', 'ยังไม่มีสินค้าในหมวดนี้'));
    }
  }

  MOODS.forEach(mood => {
    const btn = createElement('button', 'filter-btn', mood.label);
    btn.type = 'button';
    btn.dataset.mood = mood.key;
    btn.addEventListener('click', () => {
      currentMood = mood.key;
      render();
    });
    filterBar.appendChild(btn);
  });
  render();

  fetch('products.json')
    .then(response => {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    })
    .then(data => {
      products = data;
      render();
    })
    .catch(error => {
      console.error(error);
      productList.textContent = 'โหลดสินค้าไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';
    });
}

function createProductCard(product) {
  const card = createElement('article', 'product-card mood-' + product.mood);

  const img = createElement('img');
  img.src = product.image;
  img.alt = product.name;
  img.loading = 'lazy';

  const fullName = [product.name, product.size].filter(Boolean).join(' ');

  const link = createElement('a', 'btn', 'สั่งซื้อ');
  link.href = 'order.html?item=' + encodeURIComponent(fullName) +
    '&price=' + encodeURIComponent(product.price);

  card.append(
    img,
    createElement('h3', '', product.name),
    createElement('div', 'product-meta', product.size || (product.type === 'rollon' ? 'โรลออน' : '')),
    createElement('div', 'price', product.price + ' บาท'),
    link
  );
  return card;
}

/* ---------- order.html ---------- */
function initOrderPage() {
  const form = document.getElementById('orderForm');
  if (!form) return;

  const field = id => document.getElementById(id);

  // เติมชื่อสินค้าและราคาจาก URL
  const params = new URLSearchParams(window.location.search);
  const item = params.get('item');
  const price = params.get('price');
  if (item !== null) field('items').value = item;
  if (price !== null) field('total').value = price;

  // กันข้อความถูก Sheet ตีความเป็นสูตร
  const safeText = value => /^[=+\-@]/.test(value) ? "'" + value : value;

  form.addEventListener('submit', event => {
    event.preventDefault();

    const contact = field('contact').value.trim();
    const payload = {
      customerName: safeText(field('customerName').value.trim()),
      contact: contact ? "'" + contact : '', // ' ช่วยรักษาเลข 0 หน้าเบอร์โทร
      items: safeText(field('items').value.trim()),
      total: field('total').value.trim(),
      note: safeText(field('note').value.trim())
    };

    fetch(ORDER_URL, {
      method: 'POST',
      body: JSON.stringify(payload)
    })
    .then(() => { window.location.href = 'thankyou.html'; })
    .catch(error => {
      console.error(error);
      alert('เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง');
    });
  });
}

/* ---------- admin.html ---------- */
function parseCSV(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  text = text.replace(/^\uFEFF/, '');

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"') inQuotes = false;
      else cell += char;
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += char;
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function initAdminPage() {
  const tbody = document.querySelector('#ordersTable tbody');
  if (!tbody) return;

  function showMessage(message) {
    const tr = createElement('tr');
    const td = createElement('td', '', message);
    td.colSpan = 6;
    tr.appendChild(td);
    tbody.replaceChildren(tr);
  }

  showMessage('กำลังโหลดข้อมูล...');

  fetch(ORDERS_CSV_URL, { cache: 'no-store' })
    .then(response => {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.text();
    })
    .then(text => {
      // เก็บเฉพาะแถวที่คอลัมน์แรกมีตัวเลข (ตัดหัวตารางและแถวว่าง)
      // แถวใหม่ถูกเพิ่มต่อท้าย Sheet จึงกลับลำดับเพื่อให้ล่าสุดขึ้นก่อน
      const orders = parseCSV(text)
        .filter(row => /\d/.test(row[0] || ''))
        .reverse();

      if (orders.length === 0) {
        showMessage('ยังไม่มีคำสั่งซื้อ');
        return;
      }

      tbody.replaceChildren(...orders.map(row => {
        const tr = createElement('tr');
        for (let i = 0; i < 6; i++) {
          tr.appendChild(createElement('td', '', row[i] || ''));
        }
        return tr;
      }));
    })
    .catch(error => {
      console.error(error);
      showMessage('โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    });
}
