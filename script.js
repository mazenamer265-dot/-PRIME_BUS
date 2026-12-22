// ⚠️ حط بيانات مشروعك من Supabase هنا (من Project Settings -> API)
const SUPABASE_URL = 'https://njsqjmmztblacikcofrs.supabase.co';
const SUPABASE_KEY = 'sb_publishable_eDza1mYyTSSI_Rf3qztU6Q_gh5ap17S';

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);


let adminPassword = 'Amer1975';
let currentMemberType = 'طالب';
let currentOptionCat = 'subscription';
let selectedDays = new Set();
let routesData = [];
let stopsData = [];
let bookingsData = [];
let membersData = [];
let dropdownOptions = [];

function getLocalTodayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const todayISO = getLocalTodayISO();

document.getElementById('booking-date-label').textContent = new Date().toLocaleDateString('ar-EG', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
});
document.getElementById('trip-date').value = todayISO;
document.getElementById('filter-date').value = todayISO;

// ==================== التنقل بين الصفحات ====================
function navigateTo(pageName) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));

    if (pageName === 'home') {
        document.getElementById('page-home').classList.add('active');
        document.querySelector('.nav-btn[data-page="home"]').classList.add('active');
        fetchSettings();
    } else if (pageName === 'booking') {
        document.getElementById('page-booking').classList.add('active');
        document.querySelector('.nav-btn[data-page="booking"]').classList.add('active');
        syncPublicData();
    } else if (pageName === 'admin-gate') {
        document.getElementById('page-admin-gate').classList.add('active');
        document.querySelector('.nav-btn[data-page="admin"]').classList.add('active');
    } else if (pageName === 'admin') {
        document.getElementById('page-admin').classList.add('active');
        document.querySelector('.nav-btn[data-page="admin"]').classList.add('active');
        syncAdminData();
    }
}

function scrollToServices() {
    document.getElementById('services-section').scrollIntoView({ behavior: 'smooth' });
}

// ==================== بوابة الأدمن ====================
async function openAdminGate() {
    await fetchSettings();
    document.getElementById('admin-pass-input').value = '';
    document.getElementById('gate-error').textContent = '';
    navigateTo('admin-gate');
}

function verifyAdminPass() {
    const pass = document.getElementById('admin-pass-input').value;
    if (pass === adminPassword) {
        sessionStorage.setItem('pioneer_admin_auth', '1');
        navigateTo('admin');
    } else {
        document.getElementById('gate-error').textContent = 'كلمة المرور غير صحيحة';
    }
}

function logoutAdmin() {
    sessionStorage.removeItem('pioneer_admin_auth');
    navigateTo('home');
}

// ==================== الإعدادات (باسورد + واتساب + تيك توك) ====================
async function fetchSettings() {
    const { data } = await supabaseClient.from('system_settings').select('*').eq('id', 1).single();
    if (!data) return;

    if (data.admin_password) adminPassword = data.admin_password;

    const waUrl = data.whatsapp_url || 'https://wa.me/';
    const ttUrl = data.tiktok_url || 'https://www.tiktok.com/';

    const waLink = document.getElementById('home-whatsapp-link');
    const ttLink = document.getElementById('home-tiktok-link');
    if (waLink) waLink.href = waUrl;
    if (ttLink) ttLink.href = ttUrl;

    const setWa = document.getElementById('set-whatsapp');
    const setTt = document.getElementById('set-tiktok');
    if (setWa) setWa.value = data.whatsapp_url || '';
    if (setTt) setTt.value = data.tiktok_url || '';
}

async function saveAdminPassword() {
    const newPass = document.getElementById('set-admin-password').value.trim();
    if (!newPass) {
        alert('يرجى إدخال كلمة المرور الجديدة');
        return;
    }
    const { error } = await supabaseClient.from('system_settings').update({ admin_password: newPass }).eq('id', 1);
    if (error) {
        alert('حدث خطأ أثناء حفظ كلمة المرور');
    } else {
        adminPassword = newPass;
        document.getElementById('set-admin-password').value = '';
        alert('تم تغيير كلمة المرور بنجاح');
    }
}

async function saveSocialLinks() {
    const whatsapp_url = document.getElementById('set-whatsapp').value.trim();
    const tiktok_url = document.getElementById('set-tiktok').value.trim();
    const { error } = await supabaseClient.from('system_settings').update({ whatsapp_url, tiktok_url }).eq('id', 1);
    if (error) {
        alert('حدث خطأ أثناء حفظ الروابط');
    } else {
        fetchSettings();
        alert('تم حفظ روابط الواتساب والتيك توك بنجاح');
    }
}

// ==================== إدارة القوائم المنسدلة ====================
async function fetchDropdownOptions() {
    const { data } = await supabaseClient.from('dropdown_options').select('*').order('id', { ascending: true });
    dropdownOptions = data || [];
    populateBookingDropdowns();
    renderAdminOptionsList();
}

function populateBookingDropdowns() {
    const fill = (selectId, category, placeholder) => {
        const el = document.getElementById(selectId);
        if (!el) return;
        const items = dropdownOptions.filter(o => o.category === category);
        el.innerHTML = `<option value="">${placeholder}</option>` +
            items.map(o => `<option value="${escapeHtml(o.label)}">${escapeHtml(o.label)}</option>`).join('');
    };
    fill('subscription-type', 'subscription', 'اختر نوع الاشتراك');
    fill('academic-year', 'academic_year', 'اختر السنة الدراسية');
    fill('department', 'department', 'اختر الكلية / التخصص');
}

function switchOptionCategory(cat) {
    currentOptionCat = cat;
    document.querySelectorAll('.sub-tab-btn').forEach(b => b.classList.toggle('active', b.dataset.cat === cat));
    renderAdminOptionsList();
}

function renderAdminOptionsList() {
    const el = document.getElementById('options-admin-list');
    if (!el) return;
    const list = dropdownOptions.filter(o => o.category === currentOptionCat);
    if (!list.length) {
        el.innerHTML = '<div class="empty-box">لا توجد خيارات في هذه القائمة حالياً</div>';
        return;
    }
    el.innerHTML = list.map(o => `
        <div class="record-card">
            <strong>${escapeHtml(o.label)}</strong>
            <button class="btn-danger btn-xs" onclick="deleteDropdownOption(${o.id})">حذف</button>
        </div>
    `).join('');
}

async function addDropdownOption() {
    const input = document.getElementById('new-option-label');
    const label = input.value.trim();
    if (!label) return;
    const { error } = await supabaseClient.from('dropdown_options').insert([{ category: currentOptionCat, label }]);
    if (error) {
        alert('حدث خطأ أثناء الإضافة');
    } else {
        input.value = '';
        fetchDropdownOptions();
    }
}

async function deleteDropdownOption(id) {
    await supabaseClient.from('dropdown_options').delete().eq('id', id);
    fetchDropdownOptions();
}

// ==================== الخطوط والمحطات ====================
async function fetchRoutesAndStops() {
    const [rRes, sRes] = await Promise.all([
        supabaseClient.from('routes').select('*').order('id', { ascending: true }),
        supabaseClient.from('stops').select('*').order('id', { ascending: true })
    ]);
    routesData = rRes.data || [];
    stopsData = sRes.data || [];
    populateBookingRouteSelects();
    renderAdminRoutesAndPrices();
}

function populateBookingRouteSelects() {
    const routeSel = document.getElementById('route-select');
    const prev = routeSel.value;
    routeSel.innerHTML = '<option value="">اختر الخط</option>' +
        routesData.map(r => `<option value="${escapeHtml(r.name)}" data-id="${r.id}">${escapeHtml(r.name)}</option>`).join('');
    if (prev && routesData.some(r => r.name === prev)) routeSel.value = prev;
    onRouteChange();
}

function onRouteChange() {
    const routeSel = document.getElementById('route-select');
    const stopSel = document.getElementById('stop-select');
    const opt = routeSel.options[routeSel.selectedIndex];
    const routeId = opt ? Number(opt.getAttribute('data-id')) : null;

    if (!routeId) {
        stopSel.innerHTML = '<option value="">اختر الخط أولاً</option>';
        stopSel.disabled = true;
        return;
    }

    const matching = stopsData.filter(s => s.route_id === routeId);
    if (!matching.length) {
        stopSel.innerHTML = '<option value="">لا توجد محطات لهذا الخط</option>';
        stopSel.disabled = true;
    } else {
        stopSel.innerHTML = '<option value="">اختر محطة الركوب</option>' +
            matching.map(s => `<option value="${escapeHtml(s.name)}">${escapeHtml(s.name)}</option>`).join('');
        stopSel.disabled = false;
    }
}

// ==================== نوع الراكب وأيام الحضور ====================
function setMemberType(type) {
    currentMemberType = type;
    const isFaculty = type === 'عضو هيئة التدريس';
    document.getElementById('seg-student').classList.toggle('active', !isFaculty);
    document.getElementById('seg-faculty').classList.toggle('active', isFaculty);
    document.getElementById('student-only-fields').classList.toggle('hidden', isFaculty);
    document.getElementById('year-field-wrap').classList.toggle('hidden', isFaculty);
}

function toggleDay(btn) {
    const day = btn.getAttribute('data-day');
    if (selectedDays.has(day)) {
        selectedDays.delete(day);
        btn.classList.remove('selected');
    } else {
        selectedDays.add(day);
        btn.classList.add('selected');
    }
}

async function fetchMembers() {
    const { data } = await supabaseClient.from('directory_members').select('*').order('id', { ascending: false });
    membersData = data || [];
    renderDirectoryLists();
}

function populateBookingDropdowns() {
    const fill = (selectId, category, placeholder) => {
        const el = document.getElementById(selectId);
        if (!el) return;
        const currentVal = el.value;
        const items = dropdownOptions.filter(o => o.category === category);
        el.innerHTML = `<option value="">${placeholder}</option>` +
            items.map(o => `<option value="${escapeHtml(o.label)}">${escapeHtml(o.label)}</option>`).join('');
        if (currentVal && Array.from(el.options).some(opt => opt.value === currentVal)) {
            el.value = currentVal;
        }
    };
    fill('subscription-type', 'subscription', 'اختر نوع الاشتراك');
    fill('academic-year', 'academic_year', 'اختر السنة الدراسية');
    fill('department', 'department', 'اختر الكلية / التخصص');
}

function setSelectSmartValue(selectId, rawValue) {
    const el = document.getElementById(selectId);
    const val = String(rawValue || '').trim();
    if (!el || !val) return;

    // 1. مطابقة مباشرة
    const exactOpt = Array.from(el.options).find(opt => opt.value.trim() === val);
    if (exactOpt) {
        el.value = exactOpt.value;
        return;
    }

    // 2. مطابقة مرنة (تجاهل الهمزات والـ ة/ه والمسافات الزائدة)
    const normalizeAr = s => s
        .replace(/[أإآا]/g, 'ا')
        .replace(/ى/g, 'ي')
        .replace(/ة/g, 'ه')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();

    const normVal = normalizeAr(val);
    const fuzzyOpt = Array.from(el.options).find(opt => opt.value && normalizeAr(opt.value) === normVal);
    if (fuzzyOpt) {
        el.value = fuzzyOpt.value;
        return;
    }

    // 3. لو مش موجود في القائمة أضفه كخيار واختاره عشان ما يفضلش فاضي
    const customOpt = document.createElement('option');
    customOpt.value = val;
    customOpt.textContent = val;
    el.appendChild(customOpt);
    el.value = val;
}

function tryAutofill() {
    const code = document.getElementById('student-code').value.trim();
    const name = document.getElementById('full-name').value.trim();
    if (!code && !name) return;

    const match = membersData.find(m =>
        (code && m.student_code && m.student_code.trim() === code) ||
        (name && m.full_name && m.full_name.trim() === name)
    );
    if (!match) return;

    if (match.phone) document.getElementById('phone-number').value = match.phone;
    if (match.department) setSelectSmartValue('department', match.department);
    if (match.academic_year) setSelectSmartValue('academic-year', match.academic_year);
    if (match.student_code && !code) document.getElementById('student-code').value = match.student_code;
    if (match.full_name && !name) document.getElementById('full-name').value = match.full_name;
}

// ==================== إرسال الحجز (بدون صورة دفع) ====================
async function handleBookingSubmit(e) {
    e.preventDefault();
    const fb = document.getElementById('booking-feedback');
    const fullName = document.getElementById('full-name').value.trim();
    const phone = document.getElementById('phone-number').value.trim();
    const routeName = document.getElementById('route-select').value;
    const stopName = document.getElementById('stop-select').value;
    const tripDate = document.getElementById('trip-date').value || todayISO;

    if (!fullName || !phone || !routeName || !stopName) {
        fb.textContent = 'يرجى إكمال الحقول المطلوبة (الاسم، الهاتف، الخط، محطة الركوب)';
        fb.className = 'feedback-msg err';
        return;
    }

    fb.textContent = 'جاري إرسال الحجز...';
    fb.className = 'feedback-msg';

    const payload = {
        member_type: currentMemberType,
        student_code: currentMemberType === 'طالب' ? document.getElementById('student-code').value.trim() : '',
        full_name: fullName,
        phone: phone,
        department: document.getElementById('department').value,
        academic_year: currentMemberType === 'طالب' ? document.getElementById('academic-year').value : '',
        route_name: routeName,
        stop_name: stopName,
        trip_date: tripDate,
        days_selected: Array.from(selectedDays).join('، '),
        subscription_type: document.getElementById('subscription-type').value
    };

    const { error } = await supabaseClient.from('bookings').insert([payload]);
    if (error) {
        console.error(error);
        fb.textContent = 'حدث خطأ أثناء الحفظ، تأكد من إعدادات Supabase';
        fb.className = 'feedback-msg err';
        return;
    }

    document.getElementById('booking-form').reset();
    document.getElementById('trip-date').value = todayISO;
    selectedDays.clear();
    document.querySelectorAll('.day-chip').forEach(c => c.classList.remove('selected'));
    onRouteChange();

    fb.textContent = '✅ تم تأكيد حجزك بنجاح في PRIME Bus';
    fb.className = 'feedback-msg ok';
}

// ==================== لوحة التحكم ====================
async function syncPublicData() {
    await Promise.all([fetchSettings(), fetchRoutesAndStops(), fetchDropdownOptions(), fetchMembers()]);
}

async function syncAdminData() {
    await Promise.all([fetchSettings(), fetchRoutesAndStops(), fetchDropdownOptions(), fetchMembers(), fetchBookings()]);
}

function switchAdminTab(tabName) {
    document.querySelectorAll('.admin-tab').forEach(t => t.classList.toggle('active', t.dataset.atab === tabName));
    document.querySelectorAll('.admin-panel-section').forEach(s => s.classList.remove('active'));
    document.getElementById(`atab-${tabName}`).classList.add('active');
}

async function fetchBookings() {
    const { data } = await supabaseClient.from('bookings').select('*').order('created_at', { ascending: false });
    bookingsData = data || [];
    renderBookings();
}

function renderBookings() {
    const dateVal = document.getElementById('filter-date').value;
    const q = document.getElementById('filter-search').value.trim().toLowerCase();

    const filtered = bookingsData.filter(b => {
        const matchDate = !dateVal || b.trip_date === dateVal;
        const matchQ = !q ||
            (b.full_name && b.full_name.toLowerCase().includes(q)) ||
            (b.student_code && b.student_code.toLowerCase().includes(q)) ||
            (b.phone && b.phone.toLowerCase().includes(q));
        return matchDate && matchQ;
    });

    document.getElementById('st-total').textContent = filtered.length;
    document.getElementById('st-students').textContent = filtered.filter(b => b.member_type === 'طالب').length;
    document.getElementById('st-faculty').textContent = filtered.filter(b => b.member_type === 'عضو هيئة التدريس').length;

    const container = document.getElementById('bookings-list');
    if (!filtered.length) {
        container.innerHTML = '<div class="empty-box">لا توجد حجوزات مطابقة للتاريخ أو البحث</div>';
        return;
    }

    container.innerHTML = filtered.map(b => `
        <div class="record-card">
            <div>
                <div class="record-title">${escapeHtml(b.full_name)} <span class="tag">${escapeHtml(b.member_type)}</span></div>
                <div class="record-sub">
                    <span>📞 ${escapeHtml(b.phone)}</span>
                    ${b.student_code ? `<span>🪪 ${escapeHtml(b.student_code)}</span>` : ''}
                    <span class="tag">🛣️ ${escapeHtml(b.route_name)}</span>
                    <span class="tag">🚏 ${escapeHtml(b.stop_name)}</span>
                    ${b.department ? `<span>🏛️ ${escapeHtml(b.department)}</span>` : ''}
                    ${b.academic_year ? `<span>📚 ${escapeHtml(b.academic_year)}</span>` : ''}
                    ${b.days_selected ? `<span>📅 ${escapeHtml(b.days_selected)}</span>` : ''}
                    ${b.subscription_type ? `<span>🎟️ ${escapeHtml(b.subscription_type)}</span>` : ''}
                </div>
            </div>
            <button class="btn-danger btn-xs" onclick="deleteBooking(${b.id})">حذف</button>
        </div>
    `).join('');
}

async function deleteBooking(id) {
    await supabaseClient.from('bookings').delete().eq('id', id);
    fetchBookings();
}

function exportBookingsCSV() {
    const rows = [['الاسم', 'الصفة', 'الكود', 'الهاتف', 'الكلية', 'السنة', 'الخط', 'المحطة', 'التاريخ', 'الأيام', 'الاشتراك']];
    bookingsData.forEach(b => {
        rows.push([b.full_name, b.member_type, b.student_code || '', b.phone, b.department || '', b.academic_year || '', b.route_name, b.stop_name, b.trip_date, b.days_selected || '', b.subscription_type || '']);
    });
    const csv = '\uFEFF' + rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pioneer-bus-bookings-${todayISO}.csv`;
    a.click();
    URL.revokeObjectURL(url);
}

// سجل الطلاب وأعضاء الهيئة
async function addDirectoryMember(memberType) {
    const isStudent = memberType === 'طالب';
    const full_name = document.getElementById(isStudent ? 'mem-student-name' : 'mem-faculty-name').value.trim();
    const phone = document.getElementById(isStudent ? 'mem-student-phone' : 'mem-faculty-phone').value.trim();
    const department = document.getElementById(isStudent ? 'mem-student-dept' : 'mem-faculty-dept').value.trim();
    const student_code = isStudent ? document.getElementById('mem-student-code').value.trim() : '';
    const academic_year = isStudent ? document.getElementById('mem-student-year').value.trim() : '';

    if (!full_name) { alert('يرجى إدخال الاسم'); return; }

    const { error } = await supabaseClient.from('directory_members').insert([{
        member_type: memberType, full_name, student_code, phone, department, academic_year
    }]);

    if (error) { alert('تعذر إضافة السجل'); return; }

    if (isStudent) {
        ['mem-student-name', 'mem-student-code', 'mem-student-phone', 'mem-student-dept', 'mem-student-year'].forEach(id => document.getElementById(id).value = '');
    } else {
        ['mem-faculty-name', 'mem-faculty-phone', 'mem-faculty-dept'].forEach(id => document.getElementById(id).value = '');
    }
    fetchMembers();
}

async function deleteMember(id) {
    await supabaseClient.from('directory_members').delete().eq('id', id);
    fetchMembers();
}

function renderDirectoryLists() {
    const renderGroup = (type, targetId) => {
        const list = membersData.filter(m => m.member_type === type);
        const el = document.getElementById(targetId);
        if (!list.length) { el.innerHTML = '<div class="empty-box">لا يوجد مسجلون بعد</div>'; return; }
        el.innerHTML = list.map(m => `
            <div class="record-card">
                <div>
                    <div class="record-title">${escapeHtml(m.full_name)}</div>
                    <div class="record-sub">
                        ${m.student_code ? `<span>${escapeHtml(m.student_code)}</span>` : ''}
                        ${m.phone ? `<span>• ${escapeHtml(m.phone)}</span>` : ''}
                        ${m.department ? `<span>• ${escapeHtml(m.department)}</span>` : ''}
                        ${m.academic_year ? `<span>• ${escapeHtml(m.academic_year)}</span>` : ''}
                    </div>
                </div>
                <button class="btn-danger btn-xs" onclick="deleteMember(${m.id})">حذف</button>
            </div>
        `).join('');
    };
    renderGroup('طالب', 'students-dir-list');
    renderGroup('عضو هيئة التدريس', 'faculty-dir-list');
}

// الخطوط والمحطات والأسعار
async function addRoute() {
    const input = document.getElementById('new-route-name');
    const name = input.value.trim();
    if (!name) return;
    const { error } = await supabaseClient.from('routes').insert([{ name, price: 0 }]);
    if (error) alert('الخط موجود بالفعل أو حدث خطأ');
    else { input.value = ''; fetchRoutesAndStops(); }
}

async function deleteRoute(id) {
    if (!confirm('حذف الخط سيحذف محطات الركوب التابعة له، هل أنت متأكد؟')) return;
    await supabaseClient.from('routes').delete().eq('id', id);
    fetchRoutesAndStops();
}

async function addStop() {
    const name = document.getElementById('new-stop-name').value.trim();
    const route_id = Number(document.getElementById('stop-route-select').value);
    if (!route_id || !name) { alert('اختر الخط واكتب اسم المحطة'); return; }
    const { error } = await supabaseClient.from('stops').insert([{ route_id, name }]);
    if (error) alert('تعذر إضافة المحطة');
    else { document.getElementById('new-stop-name').value = ''; fetchRoutesAndStops(); }
}

async function deleteStop(id) {
    await supabaseClient.from('stops').delete().eq('id', id);
    fetchRoutesAndStops();
}

async function updateRoutePrice(id, price) {
    await supabaseClient.from('routes').update({ price: Number(price) || 0 }).eq('id', id);
    fetchRoutesAndStops();
}

function renderAdminRoutesAndPrices() {
    const rSel = document.getElementById('stop-route-select');
    rSel.innerHTML = routesData.length
        ? routesData.map(r => `<option value="${r.id}">${escapeHtml(r.name)}</option>`).join('')
        : '<option value="">أضف خطاً أولاً</option>';

    const rList = document.getElementById('routes-list');
    rList.innerHTML = routesData.length
        ? routesData.map(r => `<div class="record-card"><strong>${escapeHtml(r.name)}</strong><button class="btn-danger btn-xs" onclick="deleteRoute(${r.id})">حذف</button></div>`).join('')
        : '<div class="empty-box">لا توجد خطوط مضافة</div>';

    const sList = document.getElementById('stops-list');
    sList.innerHTML = stopsData.length
        ? stopsData.map(s => {
            const rt = routesData.find(r => r.id === s.route_id);
            return `<div class="record-card"><div><strong>${escapeHtml(s.name)}</strong> <span class="tag">${escapeHtml(rt ? rt.name : '')}</span></div><button class="btn-danger btn-xs" onclick="deleteStop(${s.id})">حذف</button></div>`;
        }).join('')
        : '<div class="empty-box">لا توجد محطات مضافة</div>';

    const pList = document.getElementById('prices-list');
    pList.innerHTML = routesData.length
        ? routesData.map(r => `
            <div class="record-card">
                <strong>${escapeHtml(r.name)}</strong>
                <div>
                    <input type="number" min="0" class="price-row-input" value="${r.price || 0}" onchange="updateRoutePrice(${r.id}, this.value)">
                    <span>جنيه</span>
                </div>
            </div>
        `).join('')
        : '<div class="empty-box">أضف خطوطاً أولاً لتحديد أسعارها</div>';
}

function openPricesModal() {
    const body = document.getElementById('public-prices-body');
    body.innerHTML = routesData.length
        ? routesData.map(r => `<div class="record-card"><strong>${escapeHtml(r.name)}</strong><span class="tag">${r.price || 0} جنيه</span></div>`).join('')
        : '<div class="empty-box">لم يتم تحديد الأسعار بعد</div>';
    document.getElementById('prices-modal').classList.remove('hidden');
}

function closePricesModal() {
    document.getElementById('prices-modal').classList.add('hidden');
}

function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, m => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
}

// تشغيل أولي
syncPublicData();
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => console.error('SW error:', err));
  });
}
function toggleVoting12Hours() {
  const closedUntil = localStorage.getItem('votingClosedUntil');
  const now = Date.now();

  if (closedUntil && Number(closedUntil) > now) {
    // التصويت مغلق حالياً -> افتحه
    localStorage.removeItem('votingClosedUntil');
    alert('تم فتح التصويت والحجز بنجاح ✅');
  } else {
    // التصويت مفتوح -> أغلقه لمدة 12 ساعة
    const twelveHours = 12 * 60 * 60 * 1000;
    localStorage.setItem('votingClosedUntil', String(now + twelveHours));
    alert('تم إيقاف التصويت لمدة 12 ساعة ⛔');
  }

  // لو عندك دالة بتحدث شكل الزر والنص، ناديها هنا، مثلاً:
  // updateVotingUI();
}
function toggleVoting12Hours() {
  const closedUntil = localStorage.getItem('votingClosedUntil');
  const now = Date.now();
  const btn = document.getElementById('admin-toggle-voting-btn');

  if (closedUntil && Number(closedUntil) > now) {
    localStorage.removeItem('votingClosedUntil');
    if (btn) btn.textContent = '⛔ إيقاف الحجز';
    alert('تم فتح الحجز ✅');
  } else {
    const twelveHours = 12 * 60 * 60 * 1000;
    localStorage.setItem('votingClosedUntil', String(now + twelveHours));
    if (btn) btn.textContent = '✅ فتح الحجز';
    alert('تم إيقاف الحجز  ⛔');
  }
}

window.toggleVoting12Hours = toggleVoting12Hours;

document.addEventListener('DOMContentLoaded', () => {
  const btn = document.getElementById('admin-toggle-voting-btn');
  const closedUntil = localStorage.getItem('votingClosedUntil');

  if (btn && closedUntil && Number(closedUntil) > Date.now()) {
    btn.textContent = '✅ فتح الحجز ';
  }

  if (btn) {
    btn.addEventListener('click', toggleVoting12Hours);
  }
});