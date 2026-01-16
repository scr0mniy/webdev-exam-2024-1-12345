const API_URL = "https://edu.std-900.ist.mospolytech.ru/exam-2024-1/api";
const API_KEY = "107be99b-aad2-4eee-826e-0d53e1dc8ae7";


function showNotification(message, type = 'info') {
    const container = document.getElementById('notifications');
    const note = document.createElement('div');
    note.className = `notification notify-${type}`;
    note.textContent = message;
    container.appendChild(note);
    setTimeout(() => note.remove(), 5000);
}

function formatDate(dateStr) {
    const d = new Date(dateStr);
    return d.toLocaleDateString('ru-RU');
}

function formatPrice(price) {
    return new Intl.NumberFormat('ru-RU').format(price) + ' ₽';
}

function getCart() {
    return JSON.parse(localStorage.getItem('cart_ids')) || [];
}

function addToCart(id) {
    const cart = getCart();
    if (!cart.includes(id)) {
        cart.push(id);
        localStorage.setItem('cart_ids', JSON.stringify(cart));
        showNotification('Товар добавлен в корзину', 'success');
    } else {
        showNotification('Товар уже в корзине', 'info');
    }
}

function removeFromCart(id) {
    let cart = getCart();
    cart = cart.filter(itemId => itemId !== id);
    localStorage.setItem('cart_ids', JSON.stringify(cart));
    showNotification('Товар удален из корзины', 'success');
    if (document.body.dataset.page === 'cart') loadCart();
}


async function loadCatalog() {
    let allGoods = []; 
 
    try {
        const response = await fetch(`${API_URL}/goods?api_key=${API_KEY}&per_page=50`); // берем побольше
        if(!response.ok) throw new Error("Ошибка загрузки");
        allGoods = await response.json();
        
        setupFilters(allGoods);
        renderCatalog(allGoods);
    } catch (e) {
        showNotification('Не удалось загрузить каталог', 'error');
        console.error(e);
    }

    document.getElementById('apply-filters').addEventListener('click', () => applyFilters(allGoods));
    document.getElementById('sort-order').addEventListener('change', () => applyFilters(allGoods));
    document.getElementById('search-btn').addEventListener('click', () => {
        const query = document.getElementById('search-input').value;

        fetch(`${API_URL}/goods?api_key=${API_KEY}&query=${query}`)
            .then(res => res.json())
            .then(data => {
                allGoods = data; 
                renderCatalog(allGoods);
            });
    });
}

function setupFilters(goods) {
    const categories = [...new Set(goods.map(g => g.main_category))];
    const container = document.getElementById('category-filters');
    container.innerHTML = categories.map(cat => 
        `<label><input type="checkbox" value="${cat}" class="cat-filter"> ${cat}</label>`
    ).join('');
}

function applyFilters(goods) {
    let filtered = [...goods];
    
    const checkedCats = Array.from(document.querySelectorAll('.cat-filter:checked')).map(cb => cb.value);
    if (checkedCats.length > 0) {
        filtered = filtered.filter(g => checkedCats.includes(g.main_category));
    }

    const min = document.getElementById('price-min').value;
    const max = document.getElementById('price-max').value;
    if (min) filtered = filtered.filter(g => (g.discount_price || g.actual_price) >= min);
    if (max) filtered = filtered.filter(g => (g.discount_price || g.actual_price) <= max);

    if (document.getElementById('discount-only').checked) {
        filtered = filtered.filter(g => g.discount_price !== null);
    }
    const sortMode = document.getElementById('sort-order').value;
    filtered.sort((a, b) => {
        const priceA = a.discount_price || a.actual_price;
        const priceB = b.discount_price || b.actual_price;
        if (sortMode === 'price_asc') return priceA - priceB;
        if (sortMode === 'price_desc') return priceB - priceA;
        if (sortMode === 'rating_asc') return a.rating - b.rating;
        if (sortMode === 'rating_desc') return b.rating - a.rating;
        return 0;
    });

    renderCatalog(filtered);
}

function renderCatalog(goods) {
    const grid = document.getElementById('goods-grid');
    grid.innerHTML = '';
    
    goods.forEach(item => {
        const priceHtml = item.discount_price 
            ? `<span class="old-price">${formatPrice(item.actual_price)}</span> <span class="discount-price">${formatPrice(item.discount_price)}</span>`
            : `<span>${formatPrice(item.actual_price)}</span>`;

        const card = document.createElement('div');
        card.className = 'card';
        card.innerHTML = `
            <img src="${item.image_url}" alt="${item.name}">
            <h4>${item.name}</h4>
            <div class="rating">★ ${item.rating}</div>
            <div class="price-block">${priceHtml}</div>
            <button class="btn" onclick="addToCart(${item.id})">Добавить</button>
        `;
        grid.appendChild(card);
    });
}


let cartGoodsData = [];

async function loadCart() {
    const ids = getCart();
    const grid = document.getElementById('cart-grid');
    const formSection = document.querySelector('.order-form-section');
    
    if (ids.length === 0) {
        grid.innerHTML = '<p>Корзина пуста. Перейдите в каталог, чтобы добавить товары.</p>';
        formSection.style.display = 'none';
        return;
    }
    
    formSection.style.display = 'block';
    grid.innerHTML = 'Загрузка...';


    try {
        const promises = ids.map(id => fetch(`${API_URL}/goods/${id}?api_key=${API_KEY}`).then(r => r.json()));
        cartGoodsData = await Promise.all(promises);
        renderCartGrid(cartGoodsData);
        calculateTotal();
    } catch (e) {
        console.error(e);
        grid.innerHTML = 'Ошибка загрузки товаров';
    }
}

function renderCartGrid(goods) {
    const grid = document.getElementById('cart-grid');
    grid.innerHTML = '';
    goods.forEach(item => {
        const price = item.discount_price || item.actual_price;
        const card = document.createElement('div');
        card.className = 'card';
        card.innerHTML = `
            <img src="${item.image_url}" alt="${item.name}">
            <h4>${item.name}</h4>
            <div class="rating">★ ${item.rating}</div>
            <div class="price-block">${formatPrice(price)}</div>
            <button class="btn btn-secondary" onclick="removeFromCart(${item.id})">Удалить</button>
        `;
        grid.appendChild(card);
    });
}

function calculateDeliveryCost() {
    const dateStr = document.getElementById('delivery-date').value;
    const interval = document.getElementById('delivery-interval').value;
    
    if (!dateStr) return 200;

    const date = new Date(dateStr);
    const day = date.getDay(); 
    const isWeekend = (day === 0 || day === 6);
    
    let cost = 200; 

    if (isWeekend) {
        cost += 300;
    } else if (interval === '18:00-22:00') {
        cost += 200;
    }
    
    return cost;
}

function calculateTotal() {
    const delivery = calculateDeliveryCost();
    const goodsTotal = cartGoodsData.reduce((sum, item) => sum + (item.discount_price || item.actual_price), 0);
    const total = goodsTotal + delivery;

    document.getElementById('delivery-price').textContent = delivery;
    document.getElementById('total-price').textContent = total;
}

async function submitOrder(e) {
    e.preventDefault();
    const formData = new FormData(e.target);

    const rawDate = formData.get('delivery_date'); 
    const [y, m, d] = rawDate.split('-');
    const formattedDate = `${d}.${m}.${y}`;

    const data = {
        full_name: formData.get('full_name'),
        email: formData.get('email'),
        phone: formData.get('phone'),
        subscribe: formData.get('subscribe') ? 1 : 0,
        delivery_address: formData.get('delivery_address'),
        delivery_date: formattedDate,
        delivery_interval: formData.get('delivery_interval'),
        comment: formData.get('comment'),
        good_ids: getCart(),
        student_id: 0 
    };

    try {
        const response = await fetch(`${API_URL}/orders?api_key=${API_KEY}`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(data)
        });
        
        if (response.ok) {
            showNotification('Заказ успешно оформлен', 'success');
            localStorage.removeItem('cart_ids');
            setTimeout(() => window.location.href = 'index.html', 1000);
        } else {
            const err = await response.json();
            showNotification('Ошибка: ' + (err.error || 'Неизвестная'), 'error');
        }
    } catch (e) {
        showNotification('Ошибка сети', 'error');
    }
}


let ordersData = [];

async function loadOrders() {
    try {
        const response = await fetch(`${API_URL}/orders?api_key=${API_KEY}`);
        ordersData = await response.json();
        renderOrdersTable(ordersData);
    } catch (e) {
        showNotification('Не удалось загрузить заказы', 'error');
    }
}

function renderOrdersTable(orders) {
    const tbody = document.getElementById('orders-tbody');
    tbody.innerHTML = '';
    
    orders.forEach((order, index) => {

        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${index + 1}</td>
            <td>${order.created_at ? formatDate(order.created_at) : '-'}</td>
            <td>${order.good_ids.join(', ')}</td> 
            <td>Unknown ₽</td> <td>${order.delivery_date} <br> ${order.delivery_interval}</td>
            <td class="table-actions">
                <span onclick="viewOrder(${order.id})">👁️</span>
                <span onclick="openEditModal(${order.id})">✏️</span>
                <span onclick="openDeleteModal(${order.id})">🗑️</span>
            </td>
        `;
        tbody.appendChild(row);
    });
}

const modalOverlay = document.getElementById('modal-overlay');

function closeModal() {
    document.querySelectorAll('.modal').forEach(m => m.classList.add('hidden'));
    modalOverlay.classList.add('hidden');
}

if (modalOverlay) {
    modalOverlay.addEventListener('click', closeModal);
    document.querySelectorAll('.close-modal, .close-modal-btn').forEach(btn => {
        btn.addEventListener('click', closeModal);
    });
}

async function viewOrder(id) {
    const order = ordersData.find(o => o.id === id);
    if(!order) return;

    const content = document.getElementById('view-order-content');
    content.innerHTML = `
        <p><b>Дата оформления:</b> ${formatDate(order.created_at)}</p>
        <p><b>Имя:</b> ${order.full_name}</p>
        <p><b>Телефон:</b> ${order.phone}</p>
        <p><b>Email:</b> ${order.email}</p>
        <p><b>Адрес доставки:</b> ${order.delivery_address}</p>
        <p><b>Дата доставки:</b> ${order.delivery_date}</p>
        <p><b>Время доставки:</b> ${order.delivery_interval}</p>
        <p><b>Состав заказа (ID):</b> ${order.good_ids.join(', ')}</p>
        <p><b>Комментарий:</b> ${order.comment || '-'}</p>
    `;
    document.getElementById('modal-view').classList.remove('hidden');
    modalOverlay.classList.remove('hidden');
}

let currentOrderId = null;

function openEditModal(id) {
    currentOrderId = id;
    const order = ordersData.find(o => o.id === id);
    const form = document.getElementById('edit-order-form');
    
    form.full_name.value = order.full_name;
    form.email.value = order.email;
    form.phone.value = order.phone;
    form.delivery_address.value = order.delivery_address;
    
    const [d, m, y] = order.delivery_date.split('.');
    form.delivery_date.value = `${y}-${m}-${d}`;
    
    form.delivery_interval.value = order.delivery_interval;
    form.comment.value = order.comment || '';

    document.getElementById('modal-edit').classList.remove('hidden');
    modalOverlay.classList.remove('hidden');
}

async function saveOrder() {
    const form = document.getElementById('edit-order-form');
    const rawDate = form.delivery_date.value;
    const [y, m, d] = rawDate.split('-');
    const formattedDate = `${d}.${m}.${y}`;

    const data = {
        full_name: form.full_name.value,
        email: form.email.value,
        phone: form.phone.value,
        delivery_address: form.delivery_address.value,
        delivery_date: formattedDate,
        delivery_interval: form.delivery_interval.value,
        comment: form.comment.value
    };

    try {
        const res = await fetch(`${API_URL}/orders/${currentOrderId}?api_key=${API_KEY}`, {
            method: 'PUT',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(data)
        });
        if (res.ok) {
            showNotification('Заказ обновлен', 'success');
            closeModal();
            loadOrders();
        } else {
            showNotification('Ошибка обновления', 'error');
        }
    } catch (e) {
        showNotification('Ошибка сети', 'error');
    }
}

function openDeleteModal(id) {
    currentOrderId = id;
    document.getElementById('modal-delete').classList.remove('hidden');
    modalOverlay.classList.remove('hidden');
}

async function deleteOrder() {
    try {
        const res = await fetch(`${API_URL}/orders/${currentOrderId}?api_key=${API_KEY}`, {
            method: 'DELETE'
        });
        if (res.ok) {
            showNotification('Заказ удален', 'success');
            closeModal();
            loadOrders();
        } else {
            showNotification('Ошибка удаления', 'error');
        }
    } catch (e) {
        showNotification('Ошибка сети', 'error');
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const page = document.body.dataset.page;
    
    if (page === 'catalog') {
        loadCatalog();
    } else if (page === 'cart') {
        loadCart();
        const form = document.getElementById('order-form');
        form.addEventListener('change', calculateTotal);
        form.addEventListener('submit', submitOrder);
    } else if (page === 'lk') {
        loadOrders();
        document.getElementById('save-order-btn').addEventListener('click', saveOrder);
        document.getElementById('confirm-delete-btn').addEventListener('click', deleteOrder);
    }
});