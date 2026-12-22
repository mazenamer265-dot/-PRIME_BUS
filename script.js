// ⚠️ بيانات مشروعك من Supabase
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

// حالة إغلاق الحجز المشتركة بين كل المستخدمين
let bookingClosedState = false;
let bookingClosedUntil = null;
const LOCAL_BOOKING_LOCK_KEY = 'prime_bus_booking_closed_until';

function getLocalTodayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const todayISO = getLocalTodayISO();

const dateLabelEl = document.getElementById('booking-date-label');
if (dateLabelEl) {
    dateLabelEl.textContent = new Date().toLocaleDateString('ar-EG', {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
    });
}
const tripDateEl = document.getElementById('trip-date');
if (tripDateEl) tripDateEl.value = todayISO;

const filterDateEl = document.getElementById('filter-date');
if (filterDateEl) filterDateEl.value = todayISO;

// ==================== التحكم في إيقاف وفتح الحجز (على مستوى كل المستخدمين) ====================
function syncBookingLockFromStorageFallback() {
    const localUntil = Number(localStorage.getItem(LOCAL_BOOKING_LOCK_KEY) || 0);
    if (localUntil && Date.now() < localUntil) {
        bookingClosedState = true;
        bookingClosedUntil = localUntil;
    } else if (localUntil && Date.now() >= localUntil) {
        localStorage.removeItem(LOCAL_BOOKING_LOCK_KEY);
    }
}

async function isBookingClosed() {
    // فحص أحدث حالة من Supabase حتى يطبق الإغلاق/الفتح فوراً على أي مستخدم
    try {
        const { data, error } = await supabaseClient
            .from('system_settings')
            .select('booking_closed, booking_closed_until')
            .eq('id', 1)
            .single();

        if (!error && data) {
            const now = Date.now();
            const until = Number(data.booking_closed_until || 0);

            if (data.booking_closed && (!until || now < until)) {
                bookingClosedState = true;
                bookingClosedUntil = until || null;
                return true;
            }

            // لو انتهت مدة الـ 12 ساعة المحددة، افتح الحجز تلقائياً في قاعدة البيانات
            if (data.booking_closed && until && now >= until) {
                bookingClosedState = false;
                bookingClosedUntil = null;
                await supabaseClient
                    .from('system_settings')
                    .update({ booking_closed: false, booking_closed_until: null })
                    .eq('id', 1);
                return false;
            }

            bookingClosedState = false;
            bookingClosedUntil = null;
            return false;
        }
    } catch (_) {
        // تجاهل خطأ الشبكة والاعتماد على الحالة الحالية أو localStorage
    }

    syncBookingLockFromStorageFallback();
    if (bookingClosedUntil && Date.now() >= Number(bookingClosedUntil)) {
        bookingClosedState = false;
        bookingClosedUntil = null;
        localStorage.removeItem(LOCAL_BOOKING_LOCK_KEY);
    }
    return Boolean(bookingClosedState);
}

function applyBookingLockUI(closed) {
    const isClosed = Boolean(closed);

    // تحديث زر الأدمن ("إيقاف الحجز" / "فتح الحجز")
    const adminBtn = document.getElementById('admin-toggle-voting-btn');
    if (adminBtn) {
        adminBtn.textContent = isClosed ? '✅ فتح الحجز' : '⛔ إيقاف الحجز';
    }

    // تحديث نص الحالة إن وجد
    const statusEl = document.getElementById('booking-status-label') || document.getElementById('voting-status-label');
    if (statusEl) {
        statusEl.textContent = isClosed
            ? 'الحالة: الحجز مغلق حالياً في وجه المستخدمين'
            : 'الحالة: الحجز متاح الآن للمستخدمين';
    }

    const bookingForm = document.getElementById('booking-form');
    const bookingPage = document.getElementById('page-booking');

    // إخفاء / إظهار محتوى فورم الحجز بالكامل
    if (bookingForm) {
        Array.from(bookingForm.children).forEach((child) => {
            if (child.id === 'booking-closed-panel') return;
            child.style.display = isClosed ? 'none' : '';
        });
    }

    // تعطيل أزرار الإرسال كطبقة حماية إضافية
    const submitButtons = document.querySelectorAll(
        '#booking-form button[type="submit"], #submit-booking-btn, .submit-booking-btn'
    );
    submitButtons.forEach((btn) => {
        btn.disabled = isClosed;
    });

    // إظهار أو إخفاء لوحة/رسالة إغلاق الحجز
    let closedPanel = document.getElementById('booking-closed-panel');
    const hostContainer = bookingForm || bookingPage;

    if (isClosed) {
        if (!closedPanel && hostContainer) {
            closedPanel = document.createElement('div');
            closedPanel.id = 'booking-closed-panel';
            closedPanel.style.cssText =
                'background: rgba(127, 29, 29, 0.22); border: 1px solid #ef4444; color: #fecaca; padding: 24px 18px; border-radius: 14px; margin: 14px 0; text-align: center;';
            closedPanel.innerHTML = `
                <div style="font-size: 26px; margin-bottom: 8px;">⛔</div>
                <div style="font-size: 18px; font-weight: bold; margin-bottom: 6px;">الحجز مغلق حالياً</div>
                <div style="font-size: 14px; opacity: 0.9;">تم إيقاف استقبال طلبات الحجز مؤقتاً من إدارة PRIME BUS. يرجى المحاولة لاحقاً.</div>
            `;
            hostContainer.prepend(closedPanel);
        }
    } else if (closedPanel) {
        closedPanel.remove();
    }
}

async function refreshBookingLockState() {
    const closed = await isBookingClosed();
    applyBookingLockUI(closed);
    return closed;
}

async function toggleBookingLock() {
    const currentlyClosed = await isBookingClosed();
    const nextClosed = !currentlyClosed;
    const nextUntil = nextClosed ? Date.now() + (12 * 60 * 60 * 1000) : null;

    try {
        const { error } = await supabaseClient
            .from('system_settings')
            .update({
                booking_closed: nextClosed,
                booking_closed_until: nextUntil
            })
            .eq('id', 1);

        if (error) {
            // احتياط في حالة عدم إضافة الأعمدة بعد في Supabase
            if (nextClosed) {
                localStorage.setItem(LOCAL_BOOKING_LOCK_KEY, String(nextUntil));
            } else {
                localStorage.removeItem(LOCAL_BOOKING_LOCK_KEY);
            }
        } else {
            localStorage.removeItem(LOCAL_BOOKING_LOCK_KEY);
        }
    } catch (_) {
        if (nextClosed) {
            localStorage.setItem(LOCAL_BOOKING_LOCK_KEY, String(nextUntil));
        } else {
            localStorage.removeItem(LOCAL_BOOKING_LOCK_KEY);
        }
    }

    bookingClosedState = nextClosed;
    bookingClosedUntil = nextUntil;
    applyBookingLockUI(nextClosed);

    alert(nextClosed ? '⛔ تم إيقاف الحجز لجميع المستخدمين' : '✅ تم فتح الحجز لجميع المستخدمين');
}

// إبقاء الاسم القديم متاحاً على window للتوافق مع أي استدعاء سابق
window.toggleBookingLock = toggleBookingLock;
window.toggleVoting12Hours = toggleBookingLock;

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

// ==================== الإعدادات (باسورد + واتساب + تيك توك + حالة الحجز) ====================
async function fetchSettings() {
    const { data } = await supabaseClient.from('system_settings').select('*').eq('id', 1).single();
    if (!data) {
        await refreshBookingLockState();
        return;
    }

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

    if (typeof data.booking_closed === 'boolean') {
        const now = Date.now();
        const until = Number(data.booking_closed_until || 0);
        if (data.booking_closed && until && now >= until) {
            bookingClosedState = false;
            bookingClosedUntil = null;
            await supabaseClient
                .from('system_settings')
                .update({ booking_closed: false, booking_closed_until: null })
                .eq('id', 1);
            applyBookingLockUI(false);
        } else {
            bookingClosedState = data.booking_closed;
            bookingClosedUntil = until || null;
            applyBookingLockUI(bookingClosedState);
        }
    } else {
        await refreshBookingLockState();
    }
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
    if (!routeSel) return;
    const prev = routeSel.value;
    routeSel.innerHTML = '<option value="">اختر الخط</option>' +
        routesData.map(r => `<option value="${escapeHtml(r.name)}" data-id="${r.id}">${escapeHtml(r.name)}</option>`).join('');
    if (prev && routesData.some(r => r.name === prev)) routeSel.value = prev;
    onRouteChange();
}

function onRouteChange() {
    const routeSel = document.getElementById('route-select');
    const stopSel = document.getElementById('stop-select');
    if (!routeSel || !stopSel) return;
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

function setSelectSmartValue(selectId, rawValue) {
    const el = document.getElementById(selectId);
    const val = String(rawValue || '').trim();
    if (!el || !val) return;

    const exactOpt = Array.from(el.options).find(opt => opt.value.trim() === val);
    if (exactOpt) {
        el.value = exactOpt.value;
        return;
    }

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

// ==================== إرسال الحجز ====================
async function handleBookingSubmit(e) {
    if (e && typeof e.preventDefault === 'function') {
        e.preventDefault();
    }

    const fb = document.getElementById('booking-feedback');
    const closedNow = await refreshBookingLockState();
    if (closedNow) {
        if (fb) {
            fb.textContent = '⛔ الحجز مغلق حالياً من الإدارة';
            fb.className = 'feedback-msg err';
        }
        alert('⛔ عذراً، الحجز مغلق حالياً ولا يمكن إرسال طلبات جديدة.');
        return;
    }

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
    await refreshBookingLockState();
}

async function syncAdminData() {
    await Promise.all([fetchSettings(), fetchRoutesAndStops(), fetchDropdownOptions(), fetchMembers(), fetchBookings()]);
    await refreshBookingLockState();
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
    a.download = `prime-bus-bookings-${todayISO}.csv`;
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
        if (!el) return;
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
    if (rSel) {
        rSel.innerHTML = routesData.length
            ? routesData.map(r => `<option value="${r.id}">${escapeHtml(r.name)}</option>`).join('')
            : '<option value="">أضف خطاً أولاً</option>';
    }

    const rList = document.getElementById('routes-list');
    if (rList) {
        rList.innerHTML = routesData.length
            ? routesData.map(r => `<div class="record-card"><strong>${escapeHtml(r.name)}</strong><button class="btn-danger btn-xs" onclick="deleteRoute(${r.id})">حذف</button></div>`).join('')
            : '<div class="empty-box">لا توجد خطوط مضافة</div>';
    }

    const sList = document.getElementById('stops-list');
    if (sList) {
        sList.innerHTML = stopsData.length
            ? stopsData.map(s => {
                const rt = routesData.find(r => r.id === s.route_id);
                return `<div class="record-card"><div><strong>${escapeHtml(s.name)}</strong> <span class="tag">${escapeHtml(rt ? rt.name : '')}</span></div><button class="btn-danger btn-xs" onclick="deleteStop(${s.id})">حذف</button></div>`;
            }).join('')
            : '<div class="empty-box">لا توجد محطات مضافة</div>';
    }

    const pList = document.getElementById('prices-list');
    if (pList) {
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

// ربط زر إيقاف/فتح الحجز وتهيئة الحالة عند التحميل
document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('admin-toggle-voting-btn');
    if (btn) {
        btn.removeAttribute('onclick');
        btn.addEventListener('click', toggleBookingLock);
    }
    refreshBookingLockState();
});

// تشغيل أولي
syncPublicData();

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch((err) => console.error('SW error:', err));
    });
}
// ==================== تقرير الطباعة والـ PDF (ورقة مستقلة لكل يوم ولكل محطة) ====================
function getArabicDayName(isoDate) {
    if (!isoDate) return 'غير محدد';
    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString('ar-EG', { weekday: 'long' });
}

function getFilteredBookingsForReport() {
    const dateVal = document.getElementById('filter-date')?.value || '';
    const q = (document.getElementById('filter-search')?.value || '').trim().toLowerCase();

    return bookingsData.filter(b => {
        const matchDate = !dateVal || b.trip_date === dateVal;
        const matchQ = !q ||
            (b.full_name && b.full_name.toLowerCase().includes(q)) ||
            (b.student_code && b.student_code.toLowerCase().includes(q)) ||
            (b.phone && b.phone.toLowerCase().includes(q));
        return matchDate && matchQ;
    });
}

function buildStationReportHTML(rows) {
    // تجميع الحجوزات حسب: التاريخ + الخط + المحطة
    const groups = new Map();

    rows.forEach(b => {
        const dateKey = b.trip_date || 'غير محدد';
        const routeKey = b.route_name || 'غير محدد';
        const stopKey = b.stop_name || 'غير محدد';
        const groupKey = `${dateKey}|||${routeKey}|||${stopKey}`;

        if (!groups.has(groupKey)) {
            groups.set(groupKey, {
                date: dateKey,
                dayName: getArabicDayName(dateKey),
                route: routeKey,
                stop: stopKey,
                items: []
            });
        }
        groups.get(groupKey).items.push(b);
    });

    // ترتيب المجموعات: حسب التاريخ ثم الخط ثم المحطة
    const sortedGroups = Array.from(groups.values()).sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        if (a.route !== b.route) return a.route.localeCompare(b.route, 'ar');
        return a.stop.localeCompare(b.stop, 'ar');
    });

    // بناء صفحة مستقلة لكل مجموعة (يوم + محطة)
    const pagesHTML = sortedGroups.map((group, gIdx) => {
        // ترتيب الأسماء أبجدياً جوه كل محطة
        group.items.sort((a, b) => (a.full_name || '').localeCompare(b.full_name || '', 'ar'));

        const studentsCount = group.items.filter(x => x.member_type === 'طالب').length;
        const facultyCount = group.items.filter(x => x.member_type === 'عضو هيئة التدريس').length;

        const rowsHTML = group.items.map((b, idx) => `
            <tr>
                <td class="num">${idx + 1}</td>
                <td class="name">${escapeHtml(b.full_name || '—')}</td>
                <td>${escapeHtml(b.member_type || '—')}</td>
                <td>${escapeHtml(b.student_code || '—')}</td>
                <td dir="ltr">${escapeHtml(b.phone || '—')}</td>
                <td>${escapeHtml(b.department || '—')}</td>
                <td>${escapeHtml(b.academic_year || '—')}</td>
                <td>${escapeHtml(b.subscription_type || '—')}</td>
            </tr>
        `).join('');

        return `
            <section class="report-page">
                <div class="report-header">
                    <div class="brand">PRIME BUS — كشف ركاب المحطة</div>
                    <div class="meta-line">
                        <strong>اليوم:</strong> ${escapeHtml(group.dayName)}
                        &nbsp;|&nbsp;
                        <strong>التاريخ:</strong> ${escapeHtml(group.date)}
                    </div>
                    <div class="meta-line">
                        <strong>الخط:</strong> ${escapeHtml(group.route)}
                        &nbsp;|&nbsp;
                        <strong>المحطة:</strong> ${escapeHtml(group.stop)}
                    </div>
                    <div class="summary-line">
                        إجمالي الحجوزات: <strong>${group.items.length}</strong>
                        (${studentsCount} طالب • ${facultyCount} هيئة تدريس)
                    </div>
                </div>

                <table>
                    <thead>
                        <tr>
                            <th>م</th>
                            <th>الاسم الرباعي</th>
                            <th>الصفة</th>
                            <th>الكود الجامعي</th>
                            <th>رقم الهاتف</th>
                            <th>الكلية / التخصص</th>
                            <th>السنة</th>
                            <th>نوع الاشتراك</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsHTML}
                    </tbody>
                </table>

                <div class="report-footer">
                    صفحة ${gIdx + 1} من ${sortedGroups.length}
                </div>
            </section>
        `;
    }).join('');

    return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
    <meta charset="UTF-8">
    <title>تقرير حجوزات PRIME BUS</title>
    <style>
        @page {
            size: A4 portrait;
            margin: 12mm;
        }
        * { box-sizing: border-box; }
        body {
            font-family: Arial, Tahoma, sans-serif;
            margin: 0;
            padding: 0;
            color: #0f172a;
            background: #ffffff;
        }
        .report-page {
            page-break-after: always;
            break-after: page;
            padding: 6px 2px;
        }
        .report-page:last-child {
            page-break-after: auto;
            break-after: auto;
        }
        .report-header {
            text-align: center;
            border: 2px solid #0f172a;
            border-radius: 6px;
            padding: 12px 10px;
            margin-bottom: 14px;
            background: #f8fafc;
        }
        .brand {
            font-size: 19px;
            font-weight: bold;
            margin-bottom: 6px;
        }
        .meta-line {
            font-size: 15px;
            margin-top: 4px;
        }
        .summary-line {
            font-size: 13px;
            margin-top: 6px;
            color: #334155;
        }
        table {
            width: 100%;
            border-collapse: collapse;
            font-size: 12px;
        }
        th, td {
            border: 1px solid #334155;
            padding: 7px 6px;
            text-align: center;
            vertical-align: middle;
        }
        th {
            background: #e2e8f0;
            font-weight: bold;
            color: #0f172a;
        }
        tbody tr:nth-child(even) {
            background: #f8fafc;
        }
        td.name {
            text-align: right;
            font-weight: 600;
        }
        td.num {
            width: 34px;
        }
        .report-footer {
            margin-top: 12px;
            text-align: center;
            font-size: 11px;
            color: #64748b;
        }
        .no-print {
            text-align: center;
            padding: 10px;
            background: #0f172a;
            color: #fff;
            margin-bottom: 12px;
        }
        .no-print button {
            padding: 8px 18px;
            font-size: 14px;
            font-weight: bold;
            cursor: pointer;
            border: none;
            border-radius: 6px;
            background: #14b8a6;
            color: #0f172a;
        }
        @media print {
            .no-print { display: none !important; }
        }
    </style>
</head>
<body>
    <div class="no-print">
        <button onclick="window.print()">🖨️ طباعة / حفظ كـ PDF</button>
    </div>
    ${pagesHTML}
</body>
</html>`;
}

function openBookingsReportWindow(autoPrint = true) {
    const rows = getFilteredBookingsForReport();
    if (!rows.length) {
        alert('لا توجد حجوزات للطباعة حسب الفلتر الحالي.');
        return;
    }

    const reportHTML = buildStationReportHTML(rows);
    const win = window.open('', '_blank');
    if (!win) {
        alert('يرجى السماح بالنوافذ المنبثقة (Pop-ups) لفتح التقرير.');
        return;
    }

    win.document.open();
    win.document.write(reportHTML);
    win.document.close();

    if (autoPrint) {
        win.onload = () => {
            setTimeout(() => {
                win.focus();
                win.print();
            }, 300);
        };
    }
}

function printBookingsReport() {
    openBookingsReportWindow(true);
}

function exportBookingsPDF() {
    openBookingsReportWindow(true);
}

window.printBookingsReport = printBookingsReport;
window.exportBookingsPDF = exportBookingsPDF;