// ==============================================================================
// SUBDOMAIN-SAFE ORIGIN DETECTION (keralatimetable.in & *.keralatimetable.in)
// ==============================================================================
const IS_KT_SUBDOMAIN = window.location.hostname !== 'keralatimetable.in'
    && window.location.hostname.endsWith('.keralatimetable.in');
const MAIN_ORIGIN = IS_KT_SUBDOMAIN ? 'https://keralatimetable.in' : '';
const ACCOUNT_ORIGIN = 'https://account.keralatimetable.in';

// ==============================================================================
// 0. VELOX / FLOW CORE ENGINE (Memory, Cache, Preloader, Scheduler, Capsule, Haptics, Account & Theme Sync)
// ==============================================================================
window.KTUFlow = (function() {
    const PROFILE_KEY = 'ktu_flow_profile_v2';
    const RECENT_KEY = 'ktu_flow_recent_v2';
    const CATALOG_CACHE_KEY = 'ktu_flow_catalog_cache_v2';
    const DISMISSED_ALERTS_KEY = 'kt_dismissed_alerts_v1';
    const SESSION_COOKIE_NAME = 'keralatimetable_session_v1';
    const THEME_COOKIE_NAME = 'kt_theme_v1';
    const RETURN_STORAGE_KEY = 'keralatimetable_pending_return_v1';
    const FIREBASE_NOTICES_URL = 'https://keralatimetable-5e155-default-rtdb.asia-southeast1.firebasedatabase.app/ktu_notices.json';

    const FALLBACK_ALERT_TTL_MS = 24 * 60 * 60 * 1000; // 24-hour fallback
    const LOADING_FAILSAFE_MS = 12000;                 // 12s safety auto-hide for stuck loading
    const THEME_COLOR_LIGHT = '#eef2ff';
    const THEME_COLOR_DARK = '#060913';

    const HAPTIC_PATTERNS = {
        soft:    4,
        tap:     7,
        select:  10,
        success: [10, 28, 16],
        error:   [16, 40, 16]
    };

    let memoryCatalog = null;
    let prefetchedUrls = new Set();
    let capsuleHideTimeout = null;
    let capsuleExpandTimeout = null;
    let capsuleCollapseTimeout = null;
    let loadingFailsafeTimeout = null;
    let alertCycleTimeout = null;
    let currentCapsuleState = 'idle';
    let activeAlerts = [];
    let activeAlertIdx = 0;
    let bottomDockActive = false;

    function escHtml(str = '') {
        return String(str).replace(/[&<>"']/g, m => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[m]));
    }

    function getNoticeTimestamp(n) {
        if (!n) return 0;
        const raw = n.updatedAt || n.createdAt || n.date;
        if (!raw) return 0;
        if (typeof raw === 'number') return raw;
        const parsed = new Date(raw).getTime();
        return Number.isFinite(parsed) ? parsed : 0;
    }

    function getDismissedAlertsMap() {
        try {
            const raw = JSON.parse(localStorage.getItem(DISMISSED_ALERTS_KEY) || '{}');
            const now = Date.now();
            const cleaned = {};
            let dirty = false;
            for (const [id, exp] of Object.entries(raw)) {
                if (typeof exp === 'number' && exp > now) {
                    cleaned[id] = exp;
                } else {
                    dirty = true;
                }
            }
            if (dirty) localStorage.setItem(DISMISSED_ALERTS_KEY, JSON.stringify(cleaned));
            return cleaned;
        } catch (_) {
            return {};
        }
    }

    function markAlertsDismissed(alertsList = []) {
        try {
            const map = getDismissedAlertsMap();
            const defaultExp = Date.now() + 30 * 24 * 60 * 60 * 1000;
            alertsList.forEach(a => {
                if (!a || !a.id) return;
                map[a.id] = Math.max(Number(a.expiresAt) || 0, defaultExp);
            });
            localStorage.setItem(DISMISSED_ALERTS_KEY, JSON.stringify(map));
        } catch (_) {}
    }

    // Validate return URLs strictly to keralatimetable.in or *.keralatimetable.in
    function isSafeReturnUrl(rawUrl) {
        if (!rawUrl || typeof rawUrl !== 'string') return false;
        try {
            const parsed = new URL(rawUrl, window.location.origin);
            if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
            const host = parsed.hostname.toLowerCase();
            return host === 'keralatimetable.in'
                || host.endsWith('.keralatimetable.in')
                || host === 'localhost'
                || host === '127.0.0.1';
        } catch (_) {
            return false;
        }
    }

    function getCookieDomainAttr() {
        const host = window.location.hostname.toLowerCase();
        if (host === 'keralatimetable.in' || host.endsWith('.keralatimetable.in')) {
            return '; domain=.keralatimetable.in';
        }
        return '';
    }

    function readCookie(name) {
        try {
            const pairs = document.cookie ? document.cookie.split('; ') : [];
            const prefix = `${name}=`;
            for (let i = 0; i < pairs.length; i++) {
                if (pairs[i].startsWith(prefix)) {
                    return decodeURIComponent(pairs[i].slice(prefix.length));
                }
            }
        } catch (_) {}
        return null;
    }

    function writeSharedCookie(name, value, maxAgeSeconds) {
        try {
            const encoded = encodeURIComponent(value);
            const secureAttr = window.location.protocol === 'https:' ? '; Secure' : '';
            document.cookie = `${name}=${encoded}; path=/${getCookieDomainAttr()}; max-age=${maxAgeSeconds}; SameSite=Lax${secureAttr}`;
        } catch (_) {}
    }

    // Sync Chrome toolbar & Android PWA status bar colour with active site theme
    function syncBrowserThemeColor(isDark) {
        if (!document.head) return;
        let meta = document.querySelector('meta[name="theme-color"]');
        if (!meta) {
            meta = document.createElement('meta');
            meta.name = 'theme-color';
            document.head.appendChild(meta);
        }
        meta.setAttribute('content', isDark ? THEME_COLOR_DARK : THEME_COLOR_LIGHT);
    }

    function bindCapsuleGestures(capsule) {
        if (!capsule || capsule.dataset.gesturesBound === '1') return;
        capsule.dataset.gesturesBound = '1';

        let startX = 0;
        let startY = 0;

        capsule.addEventListener('touchstart', (e) => {
            if (!e.changedTouches?.[0]) return;
            startX = e.changedTouches[0].clientX;
            startY = e.changedTouches[0].clientY;
        }, { passive: true });

        capsule.addEventListener('touchend', (e) => {
            if (!e.changedTouches?.[0]) return;
            const dx = e.changedTouches[0].clientX - startX;
            const dy = e.changedTouches[0].clientY - startY;

            // Swipe UP -> dismiss capsule immediately
            if (dy < -24 && Math.abs(dy) > Math.abs(dx)) {
                engine.haptic('soft');
                if (currentCapsuleState === 'alert' && activeAlerts.length) {
                    if (capsule.classList.contains('capsule-card-open')) {
                        markAlertsDismissed(activeAlerts);
                        activeAlerts = [];
                    } else {
                        const curr = activeAlerts[activeAlertIdx];
                        if (curr) markAlertsDismissed([curr]);
                        activeAlerts.splice(activeAlertIdx, 1);
                        if (activeAlerts.length > 0) {
                            activeAlertIdx = activeAlertIdx % activeAlerts.length;
                            engine.showAlertQueue(activeAlerts, activeAlertIdx);
                            return;
                        }
                    }
                }
                engine.capsule('hide');
                return;
            }

            // Swipe LEFT/RIGHT -> cycle between multiple alerts in pill mode
            if (!capsule.classList.contains('capsule-card-open')
                && currentCapsuleState === 'alert'
                && activeAlerts.length > 1
                && Math.abs(dx) > 36
                && Math.abs(dx) > Math.abs(dy)) {
                engine.haptic('tap');
                activeAlertIdx = dx < 0
                    ? (activeAlertIdx + 1) % activeAlerts.length
                    : (activeAlertIdx - 1 + activeAlerts.length) % activeAlerts.length;
                engine.showAlertQueue(activeAlerts, activeAlertIdx);
            }
        }, { passive: true });
    }

    function ensureCapsuleMounted() {
        let capsule = document.getElementById('coloros-live-capsule');
        if (!capsule && document.body) {
            capsule = document.createElement('div');
            capsule.id = 'coloros-live-capsule';
            document.body.appendChild(capsule);
        }
        if (capsule) {
            capsule.setAttribute('role', 'status');
            capsule.setAttribute('aria-live', 'polite');
        }
        if (capsule && !capsule.querySelector('#capsule-card-body')) {
            capsule.innerHTML = `
                <div id="capsule-inner" class="h-[40px] px-3.5 flex items-center justify-center gap-2 whitespace-nowrap text-xs sm:text-[13px] font-extrabold text-white overflow-hidden">
                    <span id="capsule-icon" class="flex items-center justify-center shrink-0 z-10"></span>
                    <div id="capsule-text-viewport" class="hidden overflow-hidden flex-1 flex items-center min-w-0">
                        <span id="capsule-text" class="tracking-tight text-white inline-flex items-center whitespace-nowrap"></span>
                    </div>
                    <div id="capsule-actions" class="hidden items-center gap-1.5 shrink-0 pl-1.5 z-10">
                        <a id="capsule-open-btn" href="${MAIN_ORIGIN}/updates.html" class="px-2.5 py-1 rounded-full bg-indigo-500 hover:bg-indigo-400 active:scale-95 text-[10px] font-black text-white flex items-center gap-1 shadow-sm transition-colors">
                            <span>Open</span>
                            <i class="fas fa-arrow-up-right-from-square text-[8px]"></i>
                        </a>
                        <button type="button" id="capsule-close-btn" aria-label="Dismiss alert" class="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 text-white/85 hover:text-white flex items-center justify-center text-[11px] transition-colors cursor-pointer">
                            <i class="fas fa-times"></i>
                        </button>
                    </div>
                </div>
                <div id="capsule-card-body" class="hidden px-3.5 pb-3.5 pt-2.5 text-left"></div>
            `;
        }
        bindCapsuleGestures(capsule);
        return capsule;
    }

    function getDotStageIcon(state) {
        if (state === 'alert' || state === 'error') {
            return '<span class="w-3 h-3 rounded-full bg-rose-500 shadow-[0_0_10px_#f43f5e] animate-pulse"></span>';
        }
        if (state === 'success') {
            return '<span class="w-3 h-3 rounded-full bg-emerald-400 shadow-[0_0_10px_#34d399]"></span>';
        }
        if (state === 'amber') {
            return '<span class="w-3 h-3 rounded-full bg-amber-400 shadow-[0_0_10px_#fbbf24]"></span>';
        }
        return '<span class="w-3 h-3 rounded-full bg-sky-400 shadow-[0_0_10px_#38bdf8] animate-pulse"></span>';
    }

    function getExpandedStageIcon(state, alertMeta = null) {
        if (state === 'loading') {
            return '<i class="fas fa-circle-notch fa-spin text-sky-400 text-xs"></i>';
        }
        if (state === 'success') {
            return '<i class="fas fa-check-circle text-emerald-400 text-xs"></i>';
        }
        if (state === 'error') {
            return '<i class="fas fa-exclamation-circle text-rose-400 text-xs"></i>';
        }
        if (state === 'amber') {
            return '<span class="w-2.5 h-2.5 rounded-full bg-amber-400"></span>';
        }
        if (state === 'alert') {
            const countBadge = (alertMeta && alertMeta.total > 1)
                ? `<span class="ml-1 px-1.5 py-0.5 rounded-full bg-black/30 text-[9px] font-black text-white/95">${alertMeta.index + 1}/${alertMeta.total}</span>`
                : '';
            const label = alertMeta?.priority === 'urgent' ? 'URGENT' : 'ALERT';
            return `<span class="px-2 py-0.5 rounded-full bg-rose-500 text-[9px] font-black uppercase tracking-wider text-white inline-flex items-center gap-1 shadow-sm"><span class="w-1.5 h-1.5 rounded-full bg-white animate-ping"></span>${label}${countBadge}</span>`;
        }
        return '<span class="w-2.5 h-2.5 rounded-full bg-sky-400 animate-pulse"></span>';
    }

    function computeResponsiveCapsuleMaxWidth(isAlert) {
        const vw = window.innerWidth || 390;
        if (vw < 640) {
            return Math.max(260, Math.min(vw - 16, 440));
        }
        if (vw < 1024) {
            return Math.min(vw - 32, 540);
        }
        return isAlert ? Math.min(vw - 48, 640) : Math.min(vw - 48, 560);
    }

    function expandAlertStackCard(capsule, alerts) {
        const inner = capsule.querySelector('#capsule-inner');
        const cardBody = capsule.querySelector('#capsule-card-body');
        if (!inner || !cardBody) return;

        clearTimeout(capsuleHideTimeout);
        clearTimeout(alertCycleTimeout);

        const list = (alerts && alerts.length)
            ? alerts.slice(0, 4)
            : [];
        if (!list.length) return;

        const isMulti = list.length > 1;
        const rowsHTML = list.map((a) => {
            const isUrgent = a.priority === 'urgent';
            const dotCls = isUrgent ? 'bg-rose-500 shadow-[0_0_8px_#f43f5e]' : 'bg-indigo-400';
            const url = `${MAIN_ORIGIN}/updates.html?id=${encodeURIComponent(a.id)}`;
            return `
                <div class="flex items-start justify-between gap-2.5 p-2.5 rounded-2xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 transition-colors">
                    <a href="${escHtml(url)}" class="flex items-start gap-2.5 min-w-0 flex-1 group">
                        <span class="w-2 h-2 rounded-full ${dotCls} mt-1.5 shrink-0"></span>
                        <div class="min-w-0">
                            <p class="text-xs sm:text-[13px] font-bold text-white leading-snug break-words">${escHtml(a.title)}</p>
                            <span class="inline-flex items-center gap-1 text-[10px] font-extrabold text-indigo-300 group-hover:text-indigo-200 mt-1">
                                <span>Open Update</span>
                                <i class="fas fa-arrow-up-right-from-square text-[8px]"></i>
                            </span>
                        </div>
                    </a>
                    <button type="button" data-dismiss-alert-id="${escHtml(a.id)}" aria-label="Dismiss this alert"
                            class="js-capsule-dismiss-one w-7 h-7 rounded-full bg-white/10 hover:bg-rose-500/80 text-white/75 hover:text-white flex items-center justify-center text-[11px] shrink-0 transition-colors cursor-pointer">
                        <i class="fas fa-times"></i>
                    </button>
                </div>`;
        }).join('');

        cardBody.innerHTML = `
            <div class="flex items-center justify-between gap-2 mb-2.5">
                <div class="flex items-center gap-2">
                    <span class="px-2 py-0.5 rounded-full bg-rose-500 text-[9px] font-black uppercase tracking-wider text-white inline-flex items-center gap-1">
                        <span class="w-1.5 h-1.5 rounded-full bg-white animate-ping"></span>
                        ${isMulti ? `${list.length} Active KTU Alerts` : 'KTU Update Alert'}
                    </span>
                </div>
                <div class="flex items-center gap-1.5">
                    ${isMulti ? `<button type="button" id="capsule-dismiss-all" class="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[10px] font-extrabold text-white/90 transition-colors cursor-pointer">Dismiss All</button>` : ''}
                    <button type="button" id="capsule-card-close" aria-label="Close alerts" class="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 text-white/85 hover:text-white flex items-center justify-center text-[11px] transition-colors cursor-pointer">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
            </div>
            <div class="space-y-2 max-h-[55vh] overflow-y-auto pr-0.5">
                ${rowsHTML}
            </div>
        `;

        inner.classList.add('hidden');
        cardBody.classList.remove('hidden');
        capsule.classList.add('capsule-paused', 'capsule-card-open');

        const vw = window.innerWidth || 390;
        const cardWidth = vw < 640 ? Math.min(vw - 20, 440) : Math.min(vw - 48, 540);
        capsule.style.willChange = 'width, height, transform';
        capsule.style.width = `${cardWidth}px`;
        capsule.style.height = 'auto';
        const measuredH = cardBody.scrollHeight + 4;
        capsule.style.height = '40px';
        void capsule.offsetWidth;
        capsule.style.height = `${measuredH}px`;

        cardBody.querySelector('#capsule-card-close')?.addEventListener('click', (e) => {
            e.stopPropagation();
            engine.haptic('soft');
            if (!isMulti && list[0]) {
                markAlertsDismissed([list[0]]);
                activeAlerts = [];
            }
            engine.capsule('hide');
        });

        cardBody.querySelector('#capsule-dismiss-all')?.addEventListener('click', (e) => {
            e.stopPropagation();
            engine.haptic('soft');
            markAlertsDismissed(activeAlerts);
            activeAlerts = [];
            engine.capsule('hide');
        });

        cardBody.querySelectorAll('.js-capsule-dismiss-one').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                engine.haptic('soft');
                const id = btn.getAttribute('data-dismiss-alert-id');
                const target = activeAlerts.find(a => a.id === id);
                if (target) markAlertsDismissed([target]);
                activeAlerts = activeAlerts.filter(a => a.id !== id);
                if (!activeAlerts.length) {
                    engine.capsule('hide');
                } else {
                    activeAlertIdx = activeAlertIdx % activeAlerts.length;
                    expandAlertStackCard(capsule, activeAlerts);
                }
            });
        });

        capsuleHideTimeout = setTimeout(() => {
            engine.capsule('hide');
        }, 20000);
    }

    const engine = {
        ensureCapsuleMounted,
        syncBrowserThemeColor,

        // ======================================================================
        // UNIVERSAL HAPTIC FEEDBACK HELPER
        // ======================================================================
        haptic(type = 'tap') {
            try {
                if (!navigator.vibrate) return;
                const pattern = HAPTIC_PATTERNS[type]
                    ?? (typeof type === 'number' || Array.isArray(type) ? type : HAPTIC_PATTERNS.tap);
                navigator.vibrate(pattern);
            } catch (_) {}
        },

        // ======================================================================
        // UNIVERSAL CROSS-SUBDOMAIN THEME SYNC (keralatimetable.in <-> *.keralatimetable.in)
        // ======================================================================
        getTheme() {
            const cookieTheme = readCookie(THEME_COOKIE_NAME);
            if (cookieTheme === 'dark' || cookieTheme === 'light') {
                return cookieTheme;
            }
            const localTheme = localStorage.getItem('kt_theme');
            if (localTheme === 'dark' || localTheme === 'light') {
                writeSharedCookie(THEME_COOKIE_NAME, localTheme, 60 * 60 * 24 * 365);
                return localTheme;
            }
            return 'light';
        },

        setTheme(theme) {
            const nextTheme = theme === 'dark' ? 'dark' : 'light';
            const isDark = nextTheme === 'dark';
            const root = document.documentElement;
            root.classList.toggle('dark', isDark);
            root.style.backgroundColor = isDark ? THEME_COLOR_DARK : '';
            root.style.colorScheme = isDark ? 'dark' : 'light';
            syncBrowserThemeColor(isDark);
            try { localStorage.setItem('kt_theme', nextTheme); } catch (_) {}
            writeSharedCookie(THEME_COOKIE_NAME, nextTheme, 60 * 60 * 24 * 365);
            window.dispatchEvent(new CustomEvent('ktu:theme-changed', { detail: nextTheme }));
            return nextTheme;
        },

        syncThemeFromShared() {
            const sharedTheme = this.getTheme();
            const isDark = sharedTheme === 'dark';
            const root = document.documentElement;
            const isCurrentlyDark = root.classList.contains('dark');
            root.style.backgroundColor = isDark ? THEME_COLOR_DARK : '';
            root.style.colorScheme = isDark ? 'dark' : 'light';
            syncBrowserThemeColor(isDark);
            if (isDark !== isCurrentlyDark) {
                root.classList.toggle('dark', isDark);
                try { localStorage.setItem('kt_theme', sharedTheme); } catch (_) {}
                window.dispatchEvent(new CustomEvent('ktu:theme-changed', { detail: sharedTheme }));
            }
            return sharedTheme;
        },

        // ======================================================================
        // UNIVERSAL CROSS-SUBDOMAIN ACCOUNT SESSION & RETURN REDIRECT HELPERS
        // ======================================================================
        getAccountSession() {
            try {
                const raw = readCookie(SESSION_COOKIE_NAME);
                if (raw) {
                    const parsed = JSON.parse(raw);
                    if (parsed && (parsed.username || parsed.uid || parsed.displayName)) {
                        return parsed;
                    }
                }
            } catch (_) {}
            return null;
        },

        setAccountSession(profile = {}) {
            if (!profile || (!profile.uid && !profile.username)) return;
            try {
                const payload = {
                    uid: String(profile.uid || '').slice(0, 64),
                    username: String(profile.username || '').replace(/^@/, '').slice(0, 32),
                    displayName: String(profile.displayName || '').slice(0, 60),
                    branch: String(profile.branch || '').slice(0, 24),
                    sem: String(profile.sem || '').slice(0, 12),
                    updatedAt: Date.now()
                };
                writeSharedCookie(SESSION_COOKIE_NAME, JSON.stringify(payload), 60 * 60 * 24 * 30);
                window.dispatchEvent(new CustomEvent('ktu:account-session-changed', { detail: payload }));
            } catch (_) {}
        },

        clearAccountSession() {
            try {
                const secureAttr = window.location.protocol === 'https:' ? '; Secure' : '';
                document.cookie = `${SESSION_COOKIE_NAME}=; path=/${getCookieDomainAttr()}; max-age=0; SameSite=Lax${secureAttr}`;
                document.cookie = `${SESSION_COOKIE_NAME}=; path=/; max-age=0; SameSite=Lax${secureAttr}`;
                window.dispatchEvent(new CustomEvent('ktu:account-session-changed', { detail: null }));
            } catch (_) {}
        },

        getAccountLoginUrl({ returnTo = window.location.href, from = '' } = {}) {
            const safeTarget = isSafeReturnUrl(returnTo) ? returnTo : window.location.href;
            const url = new URL(ACCOUNT_ORIGIN + '/');
            url.searchParams.set('returnTo', safeTarget);
            if (from) url.searchParams.set('from', String(from).slice(0, 40));
            return url.toString();
        },

        capturePendingReturn() {
            try {
                const params = new URLSearchParams(window.location.search);
                const returnTo = params.get('returnTo');
                const from = params.get('from') || '';
                if (returnTo && isSafeReturnUrl(returnTo)) {
                    const data = { returnTo, from: from.slice(0, 40), savedAt: Date.now() };
                    sessionStorage.setItem(RETURN_STORAGE_KEY, JSON.stringify(data));
                    return data;
                }
            } catch (_) {}
            return this.getPendingReturn();
        },

        getPendingReturn() {
            try {
                const raw = sessionStorage.getItem(RETURN_STORAGE_KEY);
                if (!raw) return null;
                const data = JSON.parse(raw);
                if (!data?.returnTo || !isSafeReturnUrl(data.returnTo)) return null;
                if (Date.now() - (data.savedAt || 0) > 30 * 60 * 1000) {
                    sessionStorage.removeItem(RETURN_STORAGE_KEY);
                    return null;
                }
                return data;
            } catch (_) {
                return null;
            }
        },

        clearPendingReturn() {
            try { sessionStorage.removeItem(RETURN_STORAGE_KEY); } catch (_) {}
        },

        getProfile() {
            try {
                return JSON.parse(localStorage.getItem(PROFILE_KEY)) || { scheme: '', branch: '', sem: '' };
            } catch (e) {
                return { scheme: '', branch: '', sem: '' };
            }
        },
        setProfile(updates) {
            try {
                const current = this.getProfile();
                const next = { ...current, ...updates };
                localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
                window.dispatchEvent(new CustomEvent('ktu:profile-updated', { detail: next }));
                return next;
            } catch (e) {}
        },

        getRecent() {
            try {
                return JSON.parse(localStorage.getItem(RECENT_KEY)) || [];
            } catch (e) {
                return [];
            }
        },
        addRecent(code) {
            if (!code) return;
            try {
                const clean = code.trim().toUpperCase();
                const list = [clean, ...this.getRecent().filter(item => item !== clean)].slice(0, 6);
                localStorage.setItem(RECENT_KEY, JSON.stringify(list));
                return list;
            } catch (e) {}
        },

        async getCatalog(url = '/ktu_subjects_no_lab.json') {
            if (memoryCatalog) return memoryCatalog;
            try {
                const cached = sessionStorage.getItem(CATALOG_CACHE_KEY);
                if (cached) {
                    memoryCatalog = JSON.parse(cached);
                    return memoryCatalog;
                }
            } catch (e) {}

            const response = await fetch(url);
            if (!response.ok) throw new Error('Catalog fetch failed');
            memoryCatalog = await response.json();
            try {
                sessionStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(memoryCatalog));
            } catch (e) {}
            return memoryCatalog;
        },

        initPreloader() {
            const prefetchPage = (href) => {
                if (!href || !href.startsWith('/') || prefetchedUrls.has(href) || href === window.location.pathname) return;
                prefetchedUrls.add(href);
                const link = document.createElement('link');
                link.rel = 'prefetch';
                link.href = href;
                document.head.appendChild(link);
            };

            document.addEventListener('mouseover', (e) => {
                const a = e.target.closest('a');
                if (a && a.getAttribute('href')) prefetchPage(a.getAttribute('href'));
            }, { passive: true });

            document.addEventListener('touchstart', (e) => {
                const a = e.target.closest('a');
                if (a && a.getAttribute('href')) prefetchPage(a.getAttribute('href'));
            }, { passive: true });

            const warmUp = () => { if (!IS_KT_SUBDOMAIN) this.getCatalog().catch(() => {}); };
            if ('requestIdleCallback' in window) {
                requestIdleCallback(warmUp, { timeout: 2500 });
            } else {
                setTimeout(warmUp, 1500);
            }
        },

        isPaused: false,
        isInputFocused: false,
        initScheduler() {
            document.addEventListener('visibilitychange', () => {
                this.isPaused = document.hidden;
                document.documentElement.classList.toggle('ktu-tab-paused', document.hidden);
                if (!document.hidden) {
                    this.syncThemeFromShared();
                }
            });
            window.addEventListener('focus', () => this.syncThemeFromShared());
            window.addEventListener('pageshow', () => this.syncThemeFromShared());

            document.addEventListener('focusin', (e) => {
                if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) {
                    this.isInputFocused = true;
                }
            });
            document.addEventListener('focusout', () => {
                this.isInputFocused = false;
            });
        },

        setBottomDockActive(isActive) {
            bottomDockActive = isActive;
            const waPopup = document.getElementById('ktu-wa-popup');
            if (waPopup) {
                waPopup.style.bottom = isActive ? '5.5rem' : '1.25rem';
            }
            const pushPopup = document.getElementById('ktu-push-popup');
            if (pushPopup) {
                pushPopup.style.bottom = isActive ? '5.5rem' : '1.25rem';
            }
            document.querySelectorAll('.kt-xp-toast').forEach(el => {
                el.classList.toggle('kt-xp-lifted', Boolean(isActive));
            });
            if (isActive && window.KTULiquidGlass && typeof window.KTULiquidGlass.refreshDocks === 'function') {
                window.KTULiquidGlass.refreshDocks();
            }
        },

        showAlertQueue(alerts, startIdx = 0) {
            if (!Array.isArray(alerts) || !alerts.length) return;
            activeAlerts = alerts;
            activeAlertIdx = Math.max(0, Math.min(startIdx, alerts.length - 1));
            const curr = activeAlerts[activeAlertIdx];
            const redirectUrl = `${MAIN_ORIGIN}/updates.html?id=${encodeURIComponent(curr.id)}`;

            this.capsule('alert', curr.title, redirectUrl, {
                index: activeAlertIdx,
                total: activeAlerts.length,
                priority: curr.priority || 'normal'
            });

            clearTimeout(alertCycleTimeout);
            if (activeAlerts.length > 1) {
                alertCycleTimeout = setTimeout(() => {
                    const capsule = document.getElementById('coloros-live-capsule');
                    if (currentCapsuleState !== 'alert' || !activeAlerts.length) return;
                    if (capsule?.classList.contains('capsule-paused') || capsule?.classList.contains('capsule-card-open')) return;
                    this.showAlertQueue(activeAlerts, (activeAlertIdx + 1) % activeAlerts.length);
                }, 7000);
            }
        },

        capsule(state = 'idle', message = '', actionUrl = null, alertMeta = null) {
            const capsule = ensureCapsuleMounted();
            if (!capsule) return;

            const inner = capsule.querySelector('#capsule-inner');
            const iconEl = capsule.querySelector('#capsule-icon');
            const viewportEl = capsule.querySelector('#capsule-text-viewport');
            const textEl = capsule.querySelector('#capsule-text');
            const actionsEl = capsule.querySelector('#capsule-actions');
            const openBtn = capsule.querySelector('#capsule-open-btn');
            const closeBtn = capsule.querySelector('#capsule-close-btn');
            const cardBody = capsule.querySelector('#capsule-card-body');
            if (!inner || !iconEl || !textEl || !viewportEl) return;

            clearTimeout(capsuleHideTimeout);
            clearTimeout(capsuleExpandTimeout);
            clearTimeout(capsuleCollapseTimeout);
            clearTimeout(loadingFailsafeTimeout);
            if (state !== 'alert') {
                clearTimeout(alertCycleTimeout);
            }

            if (state === 'hide' || state === 'idle') {
                const lastState = capsule.getAttribute('data-last-state') || 'alert';
                currentCapsuleState = 'idle';
                capsule.classList.remove('capsule-expanded', 'capsule-paused', 'capsule-card-open');
                inner.classList.remove('capsule-shimmer-bg', 'hidden');
                if (cardBody) {
                    cardBody.classList.add('hidden');
                    cardBody.innerHTML = '';
                }
                textEl.classList.remove('capsule-marquee-active');
                viewportEl.classList.remove('capsule-viewport-mask');
                viewportEl.classList.add('hidden');
                if (actionsEl) {
                    actionsEl.classList.add('hidden');
                    actionsEl.classList.remove('flex');
                }
                iconEl.innerHTML = getDotStageIcon(lastState);
                capsule.style.pointerEvents = 'none';
                capsule.style.height = '40px';
                capsule.style.width = '40px';

                capsuleCollapseTimeout = setTimeout(() => {
                    capsule.classList.remove('capsule-dot');
                    capsule.style.willChange = 'auto';
                }, 560);
                return;
            }

            currentCapsuleState = state;
            capsule.setAttribute('data-last-state', state);
            capsule.classList.remove('capsule-paused', 'capsule-card-open');
            inner.classList.remove('hidden');
            if (cardBody) {
                cardBody.classList.add('hidden');
                cardBody.innerHTML = '';
            }
            if (actionsEl) {
                actionsEl.classList.add('hidden');
                actionsEl.classList.remove('flex');
            }
            capsule.style.willChange = 'transform, width, height';
            capsule.style.height = '40px';
            capsule.onpointerdown = null;
            capsule.onclick = null;

            if (state === 'loading') {
                inner.classList.add('capsule-shimmer-bg');
                loadingFailsafeTimeout = setTimeout(() => {
                    if (currentCapsuleState === 'loading') this.capsule('hide');
                }, LOADING_FAILSAFE_MS);
            } else {
                inner.classList.remove('capsule-shimmer-bg');
            }

            const isAlreadyOpen = capsule.classList.contains('capsule-expanded');

            textEl.classList.remove('capsule-marquee-active');
            textEl.style.removeProperty('--marquee-duration');
            viewportEl.classList.remove('capsule-viewport-mask');

            const prevWidth = capsule.style.width;
            iconEl.innerHTML = getExpandedStageIcon(state, alertMeta);
            textEl.textContent = message;
            viewportEl.classList.remove('hidden');
            capsule.style.width = 'auto';

            const maxCapsuleWidth = computeResponsiveCapsuleMaxWidth(state === 'alert');
            const singleCopyWidth = textEl.scrollWidth;
            const naturalWidth = Math.max(capsule.scrollWidth + 18, 165);
            const targetWidth = Math.min(naturalWidth, maxCapsuleWidth);

            const iconWidth = iconEl.offsetWidth || 64;
            const availableTextViewport = targetWidth - iconWidth - 36;
            const overflowPx = singleCopyWidth - availableTextViewport;
            const shouldMarquee = overflowPx > 6;

            let holdDuration = state === 'alert'
                ? (activeAlerts.length > 1 ? 26000 : 20000)
                : 2800;

            if (shouldMarquee) {
                textEl.innerHTML = '';
                const copy1 = document.createElement('span');
                copy1.className = 'pr-10';
                copy1.textContent = `${message}   •   `;
                const copy2 = document.createElement('span');
                copy2.className = 'pr-10';
                copy2.setAttribute('aria-hidden', 'true');
                copy2.textContent = `${message}   •   `;
                textEl.appendChild(copy1);
                textEl.appendChild(copy2);

                const oneLoopPx = Math.max(singleCopyWidth + 48, 200);
                const loopSeconds = Math.max(5.5, Math.min(oneLoopPx / 54, 14.0));
                textEl.style.setProperty('--marquee-duration', `${loopSeconds.toFixed(2)}s`);
            }

            const targetRedirectUrl = actionUrl || (state === 'alert' ? `${MAIN_ORIGIN}/updates.html` : null);
            if (targetRedirectUrl) {
                capsule.style.pointerEvents = 'auto';
                capsule.style.cursor = 'pointer';
                if (openBtn) openBtn.href = targetRedirectUrl;

                if (closeBtn) {
                    closeBtn.onclick = (e) => {
                        e.stopPropagation();
                        this.haptic('soft');
                        if (state === 'alert' && activeAlerts[activeAlertIdx]) {
                            markAlertsDismissed([activeAlerts[activeAlertIdx]]);
                        }
                        this.capsule('hide');
                    };
                }

                capsule.onclick = (e) => {
                    if (e.target.closest('#capsule-open-btn')
                        || e.target.closest('#capsule-close-btn')
                        || e.target.closest('#capsule-card-body')) return;
                    this.haptic('tap');

                    if (state === 'alert') {
                        const stack = activeAlerts.length
                            ? activeAlerts
                            : [{ id: 'single', title: message, priority: alertMeta?.priority || 'normal' }];
                        expandAlertStackCard(capsule, stack);
                        return;
                    }

                    if (!capsule.classList.contains('capsule-paused')) {
                        clearTimeout(capsuleHideTimeout);
                        capsule.classList.add('capsule-paused');

                        if (actionsEl) {
                            actionsEl.classList.remove('hidden');
                            actionsEl.classList.add('flex');
                        }

                        const pausedMaxWidth = computeResponsiveCapsuleMaxWidth(true);
                        const newWidth = Math.min(targetWidth + 96, pausedMaxWidth);
                        capsule.style.width = `${newWidth}px`;

                        capsuleHideTimeout = setTimeout(() => {
                            this.capsule('hide');
                        }, 15000);
                    } else {
                        window.location.href = targetRedirectUrl;
                    }
                };
            } else {
                capsule.style.pointerEvents = 'none';
                capsule.style.cursor = 'default';
            }

            if (!isAlreadyOpen) {
                capsule.style.width = '40px';
                viewportEl.classList.add('hidden');
                iconEl.innerHTML = getDotStageIcon(state);
                void capsule.offsetWidth;
                capsule.classList.add('capsule-dot');

                capsuleExpandTimeout = setTimeout(() => {
                    iconEl.innerHTML = getExpandedStageIcon(state, alertMeta);
                    viewportEl.classList.remove('hidden');
                    if (shouldMarquee) {
                        viewportEl.classList.add('capsule-viewport-mask');
                    }
                    void capsule.offsetWidth;
                    capsule.style.width = `${targetWidth}px`;
                    capsule.classList.add('capsule-expanded');
                    if (shouldMarquee) {
                        textEl.classList.add('capsule-marquee-active');
                    }
                }, 420);
            } else {
                iconEl.innerHTML = getExpandedStageIcon(state, alertMeta);
                viewportEl.classList.remove('hidden');
                if (shouldMarquee) {
                    viewportEl.classList.add('capsule-viewport-mask');
                }
                capsule.style.width = prevWidth;
                void capsule.offsetWidth;
                capsule.style.width = `${targetWidth}px`;
                if (shouldMarquee) {
                    textEl.classList.add('capsule-marquee-active');
                }
            }

            if (state !== 'loading') {
                capsuleHideTimeout = setTimeout(() => {
                    this.capsule('hide');
                }, holdDuration);
            }
        },

        toast(message, type = 'info', actionUrl = null) {
            const stateMap = {
                error: 'error',
                amber: 'amber',
                alert: 'alert',
                info: 'info',
                success: 'success'
            };
            this.capsule(stateMap[type] || 'info', message, actionUrl);
        },

        initNoticeWatcher() {
            if (this._noticeWatcherStarted) return;
            this._noticeWatcherStarted = true;

            // Skip notice capsule when already viewing updates.html
            if (window.location.pathname.toLowerCase().includes('updates.html')) return;

            const showLatestNoticeAlert = async () => {
                // Priority guard: never interrupt typing or active loading/success/error capsules
                if (this.isInputFocused || ['loading', 'success', 'error'].includes(currentCapsuleState)) {
                    setTimeout(showLatestNoticeAlert, 4000);
                    return;
                }

                try {
                    const res = await fetch(FIREBASE_NOTICES_URL, { cache: 'no-store' });
                    let notices = [];

                    if (res.ok) {
                        const data = await res.json();
                        if (data && typeof data === 'object') {
                            notices = Object.keys(data).map(id => ({ id, ...data[id] }));
                        }
                    }

                    if (notices.length === 0 && Array.isArray(window.KTU_NOTICES) && window.KTU_NOTICES.length > 0) {
                        notices = window.KTU_NOTICES.map((n, i) => ({ id: `local-${i}`, ...n }));
                    }

                    if (notices.length === 0) return;

                    const now = Date.now();
                    const dismissed = getDismissedAlertsMap();

                    const liveAlerts = notices
                        .filter(n => {
                            if (!n || !n.title || n.showInCapsule === false) return false;
                            if (dismissed[n.id]) return false;

                            const ts = getNoticeTimestamp(n);
                            let expiresAt = 0;

                            if (Number(n.capsuleExpiresAt) > 0) {
                                expiresAt = Number(n.capsuleExpiresAt);
                            } else if (Number(n.capsuleDays) > 0 && ts > 0) {
                                expiresAt = ts + Number(n.capsuleDays) * 24 * 60 * 60 * 1000;
                            } else if (ts > 0) {
                                // 24-hour fallback when no explicit duration is set
                                expiresAt = ts + FALLBACK_ALERT_TTL_MS;
                            }

                            if (!expiresAt || now >= expiresAt) return false;
                            n.expiresAt = expiresAt;
                            return true;
                        })
                        .sort((a, b) => {
                            const pDiff = (b.priority === 'urgent' ? 1 : 0) - (a.priority === 'urgent' ? 1 : 0);
                            if (pDiff !== 0) return pDiff;
                            return getNoticeTimestamp(b) - getNoticeTimestamp(a);
                        })
                        .slice(0, 4);

                    if (!liveAlerts.length) return;
                    this.showAlertQueue(liveAlerts, 0);
                } catch (e) {}
            };

            setTimeout(showLatestNoticeAlert, 9000);
        }
    };

    engine.initPreloader();
    engine.initScheduler();
    return engine;
})();

window.triggerCapsule = function(state, message, actionUrl = null) {
    window.KTUFlow.capsule(state, message, actionUrl);
};
window.showToast = function(message, type = 'info') {
    window.KTUFlow.toast(message, type);
};

// ==============================================================================
// 0B. GLOBAL CHROME WEB APP (PWA) INSTALL ENGINE
//     - Auto-injects manifest.json on main domain
//     - Captures beforeinstallprompt for the drawer Install App button
// ==============================================================================
window.KTUPWA = (function() {
    let deferredPrompt = null;

    function isStandalone() {
        return window.matchMedia?.('(display-mode: standalone)')?.matches
            || window.navigator.standalone === true;
    }

    if (!IS_KT_SUBDOMAIN && document.head) {
        if (!document.querySelector('link[rel="manifest"]')) {
            const manifestLink = document.createElement('link');
            manifestLink.rel = 'manifest';
            manifestLink.href = '/manifest.json';
            document.head.appendChild(manifestLink);
        }
    }

    function syncInstallButtons() {
        const canInstall = Boolean(deferredPrompt) && !isStandalone() && !IS_KT_SUBDOMAIN;
        document.querySelectorAll('.ktu-install-app-btn').forEach(btn => {
            if (canInstall) {
                btn.classList.remove('hidden');
                if (btn.dataset.displayType === 'flex') {
                    btn.classList.add('flex');
                }
            } else {
                btn.classList.add('hidden');
                btn.classList.remove('flex');
            }
        });
    }

    async function triggerInstall() {
        if (!deferredPrompt) return false;
        const promptEvent = deferredPrompt;
        deferredPrompt = null;
        syncInstallButtons();

        try {
            promptEvent.prompt();
            const choice = await promptEvent.userChoice;
            if (choice?.outcome === 'accepted') {
                window.KTUFlow?.haptic?.('success');
                window.KTUFlow?.capsule?.('success', 'Installing Kerala Timetable App...');
                return true;
            }
        } catch (err) {
            console.error('PWA install prompt error:', err);
        }
        return false;
    }

    window.addEventListener('beforeinstallprompt', (e) => {
        if (IS_KT_SUBDOMAIN || isStandalone()) return;
        e.preventDefault();
        deferredPrompt = e;
        syncInstallButtons();
    });

    window.addEventListener('appinstalled', () => {
        deferredPrompt = null;
        syncInstallButtons();
        window.KTUFlow?.haptic?.('success');
        window.KTUFlow?.capsule?.('success', 'Kerala Timetable App Installed!');
    });

    return {
        isStandalone,
        canInstall: () => Boolean(deferredPrompt) && !isStandalone() && !IS_KT_SUBDOMAIN,
        syncInstallButtons,
        triggerInstall
    };
})();

// ==============================================================================
// 1. OPENBLAST OPTICAL LIQUID GLASS ENGINE (120FPS OPTIMIZED)
//    - Half-scale smooth normal map (75% less CPU/GPU work, zero visual loss)
//    - Debounced ResizeObserver + Dimension-Equality Short-Circuit
// ==============================================================================
window.KTULiquidGlass = (function() {
    const SVG_NS = 'http://www.w3.org/2000/svg';
    let svgRoot = null;
    const filterCache = new Map();
    const observedElements = new WeakMap();
    const dockUpdaters = new Set();
    let filterCounter = 0;

    function isChromiumEngine() {
        if (navigator.userAgentData?.brands?.some(b => b.brand === 'Chromium' || b.brand === 'Google Chrome' || b.brand === 'Microsoft Edge')) {
            return true;
        }
        const ua = navigator.userAgent || '';
        return /Chrome|CriOS|Edg|OPR|Brave/i.test(ua) && !/Firefox|FxiOS/i.test(ua);
    }

    function generateNormalMapBytes(e, t, n, r) {
        const i = new Uint8ClampedArray(e * t * 4);
        const a = e / 2;
        const o = t / 2;
        const s = Math.max(0, Math.min(n, a, o));
        const c = Math.max(1, Math.min(r, a, o));

        for (let y = 0; y < t; y++) {
            const lDy = y + 0.5 - o;
            const absDy = Math.abs(lDy);
            const signDy = lDy < 0 ? -1 : (lDy > 0 ? 1 : 0);
            const d = absDy - (o - s);

            for (let x = 0; x < e; x++) {
                const rDx = x + 0.5 - a;
                const u = Math.abs(rDx) - (a - s);
                let f, p = 0, m = 0;

                if (u > 0 && d > 0) {
                    const dist = Math.hypot(u, d);
                    f = s - dist;
                    p = (u / dist) * (rDx < 0 ? -1 : 1);
                    m = (d / dist) * signDy;
                } else if (u > d) {
                    f = s - u;
                    p = rDx < 0 ? -1 : (rDx > 0 ? 1 : 0);
                } else {
                    f = s - d;
                    m = signDy;
                }

                const h = f >= c ? 0 : (f <= 0 ? 1 : 1 - f / c);
                const g = h === 0 ? 0 : (1 - Math.sqrt(1 - h * h));
                const idx = (y * e + x) * 4;
                i[idx]     = (128 - p * g * 127 + 0.5) | 0;
                i[idx + 1] = (128 - m * g * 127 + 0.5) | 0;
                i[idx + 2] = 128;
                i[idx + 3] = 255;
            }
        }
        return i;
    }

    function ensureSvgRoot() {
        if (svgRoot?.isConnected) return svgRoot;
        svgRoot = document.createElementNS(SVG_NS, 'svg');
        svgRoot.setAttribute('width', '0');
        svgRoot.setAttribute('height', '0');
        svgRoot.setAttribute('aria-hidden', 'true');
        svgRoot.style.cssText = 'position:absolute;pointer-events:none;width:0;height:0;z-index:-9999;';
        document.body.append(svgRoot);
        return svgRoot;
    }

    function createNormalMapDataURL(w, h, r, bevel) {
        const scale = (w * h > 16000) ? 0.5 : 1;
        const cw = Math.max(8, Math.round(w * scale));
        const ch = Math.max(8, Math.round(h * scale));
        const cr = r * scale;
        const cb = Math.max(1, bevel * scale);

        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) return '';
        ctx.putImageData(new ImageData(generateNormalMapBytes(cw, ch, cr, cb), cw, ch), 0, 0);
        return canvas.toDataURL('image/png');
    }

    function createSvgNode(tag, attrs) {
        const el = document.createElementNS(SVG_NS, tag);
        for (const [k, v] of Object.entries(attrs)) {
            el.setAttribute(k, String(v));
        }
        return el;
    }

    function acquireLiquidFilter(w, h, radius, bevel, depth) {
        const key = `${w}x${h}r${radius}b${bevel}d${depth}`;
        const existing = filterCache.get(key);
        if (existing) {
            existing.users++;
            return key;
        }

        const id = `ot-liquid-${filterCounter++}`;
        const box = { x: 0, y: 0, width: w, height: h };
        const filterNode = createSvgNode('filter', {
            id,
            ...box,
            filterUnits: 'userSpaceOnUse',
            primitiveUnits: 'userSpaceOnUse',
            'color-interpolation-filters': 'sRGB'
        });

        const feImg = createSvgNode('feImage', {
            ...box,
            result: 'map',
            preserveAspectRatio: 'none'
        });
        feImg.setAttribute('href', createNormalMapDataURL(w, h, radius, bevel));
        filterNode.append(feImg);

        filterNode.append(
            createSvgNode('feDisplacementMap', {
                in: 'SourceGraphic',
                in2: 'map',
                scale: depth * 2,
                xChannelSelector: 'R',
                yChannelSelector: 'G'
            })
        );

        ensureSvgRoot().append(filterNode);
        filterCache.set(key, { id, node: filterNode, users: 1 });
        return key;
    }

    function releaseLiquidFilter(key) {
        const entry = filterCache.get(key);
        if (!entry) return;
        if (--entry.users <= 0) {
            entry.node.remove();
            filterCache.delete(key);
        }
    }

    function attachLiquidPill(el, bevel = 22, depth = 22) {
        if (!el || observedElements.has(el)) return;
        el.classList.add('glass-pill');

        if (!isChromiumEngine()) return;

        let activeKey = null;
        let lastW = 0, lastH = 0, lastR = -1;
        let debounceTimer = null;

        const updateLens = () => {
            const w = Math.round(el.offsetWidth);
            const h = Math.round(el.offsetHeight);
            if (!w || !h || w > 1400 || h > 260) return;

            const rawRadius = Number.parseFloat(getComputedStyle(el).borderTopLeftRadius) || 22;
            const r = Math.round(Math.min(rawRadius, w / 2, h / 2));

            if (w === lastW && h === lastH && r === lastR) return;
            lastW = w; lastH = h; lastR = r;

            const nextKey = acquireLiquidFilter(w, h, r, bevel, depth);
            if (activeKey && activeKey !== nextKey) releaseLiquidFilter(activeKey);
            activeKey = nextKey;

            const filterEntry = filterCache.get(nextKey);
            if (filterEntry) {
                el.style.setProperty('--liquid-filter', `url(#${filterEntry.id})`);
                el.dataset.liquid = '';
            }
        };

        const scheduleUpdate = () => {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => requestAnimationFrame(updateLens), 90);
        };

        requestAnimationFrame(updateLens);
        const ro = new ResizeObserver(scheduleUpdate);
        ro.observe(el);

        if (el.id === 'floating-merge-dock' || el.id === 'floating-points-dock') {
            dockUpdaters.add(updateLens);
            const mo = new MutationObserver(() => {
                if (el.classList.contains('dock-active')) {
                    requestAnimationFrame(updateLens);
                }
            });
            mo.observe(el, { attributes: true, attributeFilter: ['class'] });
        }

        observedElements.set(el, { ro, getKey: () => activeKey });
    }

    function refreshDocks() {
        dockUpdaters.forEach(fn => requestAnimationFrame(fn));
    }

    function scanAndAttachAllPills() {
        if (!document.body) return;

        const runScan = () => {
            const dockSelectors = [
                '#floating-merge-dock',
                '#floating-points-dock',
                '#search-wrapper > div',
                '#ktu-wa-popup',
                '#ktu-push-popup'
            ];
            dockSelectors.forEach(sel => {
                document.querySelectorAll(sel).forEach(el => attachLiquidPill(el, 18, 20));
            });

            document.querySelectorAll('header.kt-frosted-header').forEach(el => attachLiquidPill(el, 18, 20));

            const pillSelectors = [
                '#search-card > div.grid.grid-cols-2',
                '#scheme-filters',
                '#group-detail-view > div.inner-glass.sticky'
            ];
            pillSelectors.forEach(sel => {
                document.querySelectorAll(sel).forEach(el => attachLiquidPill(el, 16, 18));
            });
        };

        requestAnimationFrame(runScan);
    }

    return {
        attachLiquidPill,
        scanAndAttachAllPills,
        refreshDocks
    };
})();

// ==============================================================================
// 2. OPENBLAST LIQUID GLASS CSS + 120FPS SMOOTH RENDERING & DARK MODE ENGINE
// ==============================================================================
(function initTheme() {
    if (window.tailwind && window.tailwind.config?.darkMode !== 'class') {
        window.tailwind.config = { darkMode: 'class' };
    }

    const savedTheme = window.KTUFlow ? window.KTUFlow.getTheme() : (localStorage.getItem('kt_theme') || 'light');
    const isDark = savedTheme === 'dark';
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);
    root.style.backgroundColor = isDark ? '#060913' : '';
    root.style.colorScheme = isDark ? 'dark' : 'light';
    if (window.KTUFlow && typeof window.KTUFlow.syncBrowserThemeColor === 'function') {
        window.KTUFlow.syncBrowserThemeColor(isDark);
    }

    function mountDarkStyles() {
        let style = document.getElementById('kt-dark-theme-styles');
        if (!style) {
            style = document.createElement('style');
            style.id = 'kt-dark-theme-styles';
        }
        style.innerHTML = `
            /* ==================================================================
               0. OPENBLAST .glass-pill[data-liquid] + COMPOSITOR CONTAINMENT
               ================================================================== */
            :root {
                --glassMaterialBackground: rgba(248, 250, 252, 0.62);
                --glassMaterialShadowColor: rgba(15, 23, 42, 0.10);
                --glassMaterialInnerStroke: #fff;
                --glassMaterialInnerStrokeAlpha: 0.5;
            }
            html.dark {
                --glassMaterialBackground: rgba(24, 30, 46, 0.68);
                --glassMaterialShadowColor: rgba(0, 0, 0, 0.55);
                --glassMaterialInnerStroke: #fff;
                --glassMaterialInnerStrokeAlpha: 0.24;
            }

            body, body.bg-mesh, .bg-mesh {
                background-attachment: scroll !important;
            }

            .ambient-orb, .ambient-orb-1, .ambient-orb-2, .orb-pulse {
                transform: translateZ(0);
                backface-visibility: hidden;
            }

            .result-glass,
            .hybrid-card,
            .timetable-card,
            .notice-card,
            .branch-card,
            .event-card,
            .doubt-card {
                content-visibility: auto;
                contain-intrinsic-size: auto 150px;
            }

            .glass-pill {
                isolation: isolate;
                position: relative;
                contain: layout style;
            }
            #floating-merge-dock.glass-pill,
            #floating-points-dock.glass-pill,
            #ktu-wa-popup.glass-pill,
            #ktu-push-popup.glass-pill,
            .kt-xp-toast.glass-pill {
                position: fixed !important;
            }
            #group-detail-view > div.inner-glass.sticky.glass-pill {
                position: sticky !important;
            }

            .glass-pill::before,
            .glass-pill::after {
                content: "";
                border-radius: inherit;
                pointer-events: none;
                position: absolute;
                inset: 0;
            }

            .glass-pill::before {
                z-index: -1;
                background-color: var(--glassMaterialBackground);
                -webkit-backdrop-filter: saturate(1.85) blur(18px);
                backdrop-filter: saturate(1.85) blur(18px);
                box-shadow: 0 12px 36px var(--glassMaterialShadowColor);
                background-image: linear-gradient(180deg, rgba(255, 255, 255, 0.32) 0%, rgba(255, 255, 255, 0) 55%);
            }
            .glass-pill::after {
                z-index: 2;
                box-shadow:
                    inset 1.5px 1.5px 0 -0.5px #fffffff2,
                    inset -1.5px -1.5px 0 -0.5px #fff9,
                    inset 0 0 0 0.5px #00000014,
                    inset 0 0 14px #fff3;
            }
            html.dark .glass-pill::after {
                box-shadow:
                    inset 1.5px 1.5px 0 -0.5px #fff9,
                    inset -1.5px -1.5px 0 -0.5px #ffffff4d,
                    inset 0 0 14px #ffffff12;
            }

            .glass-pill[data-liquid] {
                background: transparent !important;
                backdrop-filter: none !important;
                -webkit-backdrop-filter: none !important;
                border-color: transparent !important;
            }
            .glass-pill[data-liquid]::before {
                z-index: -1;
                -webkit-backdrop-filter: var(--liquid-filter) blur(5px) saturate(1.8) brightness(1.04) !important;
                backdrop-filter: var(--liquid-filter) blur(5px) saturate(1.8) brightness(1.04) !important;
                background-color: rgba(255, 255, 255, 0.36) !important;
                background-image: linear-gradient(180deg, rgba(255, 255, 255, 0.28) 0%, rgba(255, 255, 255, 0) 48%) !important;
                box-shadow: 0 12px 36px var(--glassMaterialShadowColor) !important;
            }
            html.dark .glass-pill[data-liquid]::before {
                background-color: rgba(15, 23, 42, 0.48) !important;
                background-image: linear-gradient(180deg, rgba(255, 255, 255, 0.08) 0%, rgba(255, 255, 255, 0) 48%) !important;
            }
            .glass-pill[data-liquid]::after {
                content: "";
                border-radius: inherit;
                pointer-events: none;
                opacity: 1;
                position: absolute;
                inset: 0;
                z-index: 2;
                box-shadow:
                    inset 1.5px 1.5px 0 -0.5px #fffffff2,
                    inset -1.5px -1.5px 0 -0.5px #fff9,
                    inset 0 0 0 0.5px #00000014,
                    inset 0 0 14px #fff3 !important;
            }
            html.dark .glass-pill[data-liquid]::after {
                box-shadow:
                    inset 1.5px 1.5px 0 -0.5px #fff9,
                    inset -1.5px -1.5px 0 -0.5px #ffffff4d,
                    inset 0 0 14px #ffffff12 !important;
            }

            #floating-merge-dock,
            #floating-points-dock,
            #floating-merge-dock.glass-pill[data-liquid],
            #floating-points-dock.glass-pill[data-liquid] {
                will-change: auto !important;
                isolation: auto !important;
                border-radius: 22px !important;
                border: none !important;
                background-color: rgba(255, 255, 255, 0.36) !important;
                background-image: linear-gradient(180deg, rgba(255, 255, 255, 0.28) 0%, rgba(255, 255, 255, 0) 48%) !important;
                -webkit-backdrop-filter: var(--liquid-filter, ) blur(5px) saturate(1.8) brightness(1.04) !important;
                backdrop-filter: var(--liquid-filter, ) blur(5px) saturate(1.8) brightness(1.04) !important;
                box-shadow:
                    inset 1.5px 1.5px 0 -0.5px #fffffff2,
                    inset -1.5px -1.5px 0 -0.5px #fff9,
                    inset 0 0 0 0.5px #00000014,
                    inset 0 0 14px #fff3,
                    0 14px 40px rgba(15, 23, 42, 0.16) !important;
            }
            #floating-merge-dock::before,
            #floating-points-dock::before,
            #floating-merge-dock.glass-pill[data-liquid]::before,
            #floating-points-dock.glass-pill[data-liquid]::before {
                display: none !important;
            }
            html.dark #floating-merge-dock,
            html.dark #floating-points-dock,
            html.dark #floating-merge-dock.glass-pill[data-liquid],
            html.dark #floating-points-dock.glass-pill[data-liquid] {
                background-color: rgba(15, 23, 42, 0.48) !important;
                background-image: linear-gradient(180deg, rgba(255, 255, 255, 0.08) 0%, rgba(255, 255, 255, 0) 48%) !important;
                box-shadow:
                    inset 1.5px 1.5px 0 -0.5px #fff9,
                    inset -1.5px -1.5px 0 -0.5px #ffffff4d,
                    inset 0 0 14px #ffffff12,
                    0 20px 44px rgba(0, 0, 0, 0.65) !important;
            }

            /* ==================================================================
               1. SLEEK SINGLE-LINE ROUNDED RECTANGULAR LIQUID GLASS TOP HEADER
               ================================================================== */
            #navigation-container {
                position: sticky !important;
                top: 0 !important;
                z-index: 50 !important;
                width: 100%;
                padding: 6px 8px 0 8px !important;
                background: transparent !important;
                contain: layout style;
            }
            @media (min-width: 640px) {
                #navigation-container {
                    padding: 8px 16px 0 16px !important;
                }
            }

            header.kt-frosted-header {
                max-width: 72rem !important;
                margin-left: auto !important;
                margin-right: auto !important;
                border-radius: 18px !important;
                border: none !important;
                transform: translateZ(0);
            }
            @media (min-width: 640px) {
                header.kt-frosted-header {
                    border-radius: 22px !important;
                }
            }

            /* Full-Screen Slide-Out Drawer (Mobile & Desktop — Mounted on document.body) */
            #mobile-menu {
                position: fixed !important;
                top: 0 !important;
                bottom: 0 !important;
                left: 0 !important;
                height: 100vh !important;
                height: 100dvh !important;
                max-height: 100dvh !important;
                background: rgba(255, 255, 255, 0.84) !important;
                backdrop-filter: saturate(180%) blur(24px) !important;
                -webkit-backdrop-filter: saturate(180%) blur(24px) !important;
                border-right: 1px solid rgba(255, 255, 255, 0.85) !important;
                box-shadow:
                    inset -1.5px 0 0 -0.5px #fffffff2,
                    20px 0 50px rgba(15, 23, 42, 0.18) !important;
            }
            #menu-overlay {
                position: fixed !important;
                inset: 0 !important;
                width: 100vw !important;
                height: 100vh !important;
                height: 100dvh !important;
            }
            #mobile-menu .drawer-header {
                background: rgba(255, 255, 255, 0.45) !important;
                border-bottom: 1px solid rgba(15, 23, 42, 0.07) !important;
            }
            #mobile-menu .nav-section-label { color: #475569 !important; letter-spacing: 0.08em; }
            #mobile-menu a.drawer-link-inactive { color: #0f172a !important; }
            #mobile-menu a.drawer-link-inactive:hover { background: rgba(255, 255, 255, 0.65) !important; color: #4338ca !important; }
            #mobile-menu a.drawer-link-active {
                background: rgba(255, 255, 255, 0.92) !important;
                color: #4338ca !important;
                border: 1px solid rgba(99, 102, 241, 0.25) !important;
                box-shadow: 0 4px 14px -2px rgba(79, 70, 229, 0.12) !important;
            }
            #mobile-menu .drawer-icon-box {
                background: rgba(255, 255, 255, 0.82);
                border: 1px solid rgba(15, 23, 42, 0.08);
                color: #334155;
            }
            #mobile-menu a.drawer-link-active .drawer-icon-box {
                background: #4f46e5;
                border-color: #4f46e5;
                color: #ffffff;
            }

            /* ==================== FLUID DRAWER ANIMATIONS (ZERO IDLE VRAM) ==================== */
            #mobile-menu .drawer-brand-wrap {
                opacity: 0;
                transform: translate3d(-12px, 0, 0);
                transition:
                    opacity 0.34s cubic-bezier(0.22, 1, 0.36, 1) 0.04s,
                    transform 0.44s cubic-bezier(0.22, 1.15, 0.36, 1) 0.04s;
            }
            #mobile-menu.drawer-is-open .drawer-brand-wrap {
                opacity: 1;
                transform: translate3d(0, 0, 0);
            }

            #mobile-menu .drawer-anim-item {
                opacity: 0;
                transform: translate3d(-16px, 5px, 0) scale(0.97);
                transition:
                    opacity 0.2s ease,
                    transform 0.22s ease,
                    background-color 0.2s ease,
                    color 0.2s ease;
            }
            #mobile-menu.drawer-is-open .drawer-anim-item {
                opacity: 1;
                transform: translate3d(0, 0, 0) scale(1);
                transition:
                    opacity 0.36s cubic-bezier(0.22, 1, 0.36, 1) calc(var(--stagger, 0) * 18ms + 45ms),
                    transform 0.44s cubic-bezier(0.22, 1.15, 0.36, 1) calc(var(--stagger, 0) * 18ms + 45ms),
                    background-color 0.2s ease,
                    color 0.2s ease;
            }

            #mobile-menu a.drawer-anim-item .drawer-icon-box,
            #mobile-menu button.drawer-anim-item .drawer-icon-box {
                transform: scale(0.8) rotate(-6deg);
                opacity: 0;
                transition: transform 0.2s ease, opacity 0.18s ease;
            }
            #mobile-menu.drawer-is-open a.drawer-anim-item .drawer-icon-box,
            #mobile-menu.drawer-is-open button.drawer-anim-item .drawer-icon-box {
                transform: scale(1) rotate(0deg);
                opacity: 1;
                transition:
                    transform 0.46s cubic-bezier(0.22, 1.3, 0.36, 1) calc(var(--stagger, 0) * 18ms + 58ms),
                    opacity 0.30s ease calc(var(--stagger, 0) * 18ms + 58ms);
            }

            #mobile-menu a.drawer-anim-item .drawer-item-text,
            #mobile-menu button.drawer-anim-item .drawer-item-text {
                display: inline-block;
                opacity: 0;
                transform: translate3d(-10px, 0, 0);
                transition: transform 0.2s ease, opacity 0.18s ease;
            }
            #mobile-menu.drawer-is-open a.drawer-anim-item .drawer-item-text,
            #mobile-menu.drawer-is-open button.drawer-anim-item .drawer-item-text {
                opacity: 1;
                transform: translate3d(0, 0, 0);
                transition:
                    transform 0.46s cubic-bezier(0.19, 1, 0.22, 1) calc(var(--stagger, 0) * 18ms + 70ms),
                    opacity 0.34s cubic-bezier(0.19, 1, 0.22, 1) calc(var(--stagger, 0) * 18ms + 70ms);
            }

            #mobile-menu.drawer-is-open a.drawer-anim-item:hover .drawer-item-text,
            #mobile-menu.drawer-is-open a.drawer-anim-item:active .drawer-item-text,
            #mobile-menu.drawer-is-open button.drawer-anim-item:hover .drawer-item-text,
            #mobile-menu.drawer-is-open button.drawer-anim-item:active .drawer-item-text {
                transform: translate3d(4px, 0, 0);
                transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
            }
            #mobile-menu.drawer-is-open a.drawer-anim-item:hover .drawer-icon-box,
            #mobile-menu.drawer-is-open button.drawer-anim-item:hover .drawer-icon-box {
                transform: scale(1.08);
                transition: transform 0.2s cubic-bezier(0.22, 1.25, 0.36, 1);
            }

            @media (prefers-reduced-motion: reduce) {
                #mobile-menu .drawer-brand-wrap,
                #mobile-menu .drawer-anim-item,
                #mobile-menu a.drawer-anim-item .drawer-icon-box,
                #mobile-menu a.drawer-anim-item .drawer-item-text,
                #mobile-menu button.drawer-anim-item .drawer-icon-box,
                #mobile-menu button.drawer-anim-item .drawer-item-text {
                    transition: none !important;
                    transform: none !important;
                    opacity: 1 !important;
                }
            }

            /* ==================== COLOROS LIVE CAPSULE + TAP-TO-EXPAND STACK CARD ==================== */
            #coloros-live-capsule,
            #ktu-live-capsule {
                position: fixed;
                top: calc(env(safe-area-inset-top, 0px) + 4.75rem);
                left: 50%;
                z-index: 65;
                height: 40px;
                width: 40px;
                max-width: calc(100vw - 1rem);
                border-radius: 20px;
                transform: translate3d(-50%, -6px, 0) scale(0);
                opacity: 0;
                pointer-events: none;
                overflow: hidden;
                background: rgba(16, 18, 26, 0.90) !important;
                backdrop-filter: blur(18px) saturate(185%) !important;
                -webkit-backdrop-filter: blur(18px) saturate(185%) !important;
                border: 1px solid rgba(255, 255, 255, 0.18) !important;
                color: #ffffff !important;
                box-shadow:
                    inset 1.5px 1.5px 0 -0.5px #fff9,
                    inset -1.5px -1.5px 0 -0.5px #ffffff4d,
                    0 18px 40px -8px rgba(0, 0, 0, 0.55) !important;
                transition:
                    width 0.56s cubic-bezier(0.16, 1.12, 0.3, 1),
                    height 0.42s cubic-bezier(0.22, 1.12, 0.36, 1),
                    border-radius 0.38s ease,
                    transform 0.44s cubic-bezier(0.22, 1.35, 0.36, 1),
                    opacity 0.28s ease;
            }
            #coloros-live-capsule.capsule-dot,
            #ktu-live-capsule.capsule-dot {
                transform: translate3d(-50%, 0, 0) scale(1);
                opacity: 1;
            }
            #coloros-live-capsule.capsule-card-open {
                border-radius: 22px;
            }
            #capsule-text { opacity: 0; transition: opacity 0.26s ease 0.12s; }
            #coloros-live-capsule.capsule-expanded #capsule-text,
            #ktu-live-capsule.capsule-expanded #capsule-text { opacity: 1; }

            .capsule-viewport-mask {
                -webkit-mask-image: linear-gradient(to right, transparent 0%, black 4%, black 95%, transparent 100%);
                mask-image: linear-gradient(to right, transparent 0%, black 4%, black 95%, transparent 100%);
            }

            @keyframes capsuleNewsTickerLeft {
                0% { transform: translate3d(0, 0, 0); }
                100% { transform: translate3d(-50%, 0, 0); }
            }
            #coloros-live-capsule.capsule-expanded #capsule-text.capsule-marquee-active {
                animation: capsuleNewsTickerLeft var(--marquee-duration, 8s) linear 0.45s infinite;
            }
            #coloros-live-capsule.capsule-paused #capsule-text.capsule-marquee-active {
                animation-play-state: paused !important;
            }

            @keyframes capsule-shimmer {
                0% { background-position: -200% 0; }
                100% { background-position: 200% 0; }
            }
            .capsule-shimmer-bg {
                background-image: linear-gradient(90deg, transparent 0%, rgba(96, 165, 250, 0.22) 50%, transparent 100%);
                background-size: 200% 100%;
                animation: capsule-shimmer 1.8s cubic-bezier(0.4, 0, 0.6, 1) infinite;
            }

            html.ktu-tab-paused *,
            html.ktu-tab-paused *::before,
            html.ktu-tab-paused *::after {
                animation-play-state: paused !important;
            }

            /* ==================================================================
               A. LIGHT MODE: OPENBLAST SPECULAR RIM ON CARDS (GPU-FRIENDLY 12px)
               ================================================================== */
            html:not(.dark) .real-glass,
            html:not(.dark) .glass-panel {
                background-color: rgba(255, 255, 255, 0.62) !important;
                background-image: linear-gradient(180deg, rgba(255, 255, 255, 0.35) 0%, rgba(255, 255, 255, 0) 50%) !important;
                -webkit-backdrop-filter: saturate(180%) blur(14px) !important;
                backdrop-filter: saturate(180%) blur(14px) !important;
                border: none !important;
                box-shadow:
                    inset 1.5px 1.5px 0 -0.5px #fffffff2,
                    inset -1.5px -1.5px 0 -0.5px #fff9,
                    inset 0 0 0 0.5px #00000014,
                    inset 0 0 14px #fff3,
                    0 14px 44px var(--glassMaterialShadowColor) !important;
            }

            html:not(.dark) .result-glass,
            html:not(.dark) .hybrid-card,
            html:not(.dark) .branch-card {
                background-color: rgba(255, 255, 255, 0.68) !important;
                background-image: linear-gradient(180deg, rgba(255, 255, 255, 0.38) 0%, rgba(255, 255, 255, 0) 55%) !important;
                -webkit-backdrop-filter: saturate(175%) blur(12px) !important;
                backdrop-filter: saturate(175%) blur(12px) !important;
                border: none !important;
                box-shadow:
                    inset 1.5px 1.5px 0 -0.5px #fffffff2,
                    inset -1.5px -1.5px 0 -0.5px #fff9,
                    inset 0 0 0 0.5px #00000014,
                    inset 0 0 14px #fff3,
                    0 10px 28px -6px rgba(15, 23, 42, 0.08) !important;
                transition:
                    transform 0.28s cubic-bezier(0.22, 1, 0.36, 1),
                    background-color 0.2s ease !important;
            }

            @media (hover: hover) {
                html:not(.dark) .result-glass:hover,
                html:not(.dark) .hybrid-card:hover,
                html:not(.dark) .branch-card:hover,
                html:not(.dark) .glass-panel-hover:hover {
                    transform: translate3d(0, -4px, 0) scale(1.012) !important;
                    background-color: rgba(255, 255, 255, 0.88) !important;
                    box-shadow:
                        inset 1.5px 1.5px 0 -0.5px #ffffff,
                        inset -1.5px -1.5px 0 -0.5px #fff,
                        inset 0 0 0 1px rgba(79, 70, 229, 0.35),
                        0 18px 36px -8px rgba(79, 70, 229, 0.14) !important;
                }
            }

            .result-glass:active,
            .hybrid-card:active,
            .branch-card:active,
            .group-select-card:active {
                transform: scale(0.97) !important;
                transition-duration: 80ms !important;
            }

            html:not(.dark) .inner-glass {
                background-color: rgba(255, 255, 255, 0.56) !important;
                border: none !important;
                box-shadow:
                    inset 1.5px 1.5px 0 -0.5px #fffffff2,
                    inset -1.5px -1.5px 0 -0.5px #fff9,
                    inset 0 0 0 0.5px #00000014,
                    inset 0 0 14px #fff3 !important;
            }

            /* ==================================================================
               B. 120FPS DARK MODE ENGINE (OpenBlast Dark Specular Rim + Zero Lag)
               ================================================================== */
            html.dark,
            html.dark body,
            html.dark body.bg-mesh,
            html.dark .bg-mesh {
                background-color: #060913 !important;
                background-image:
                    radial-gradient(at 0% 0%, rgba(59, 130, 246, 0.14) 0px, transparent 48%),
                    radial-gradient(at 100% 0%, rgba(16, 185, 129, 0.09) 0px, transparent 48%),
                    radial-gradient(at 50% 100%, rgba(99, 102, 241, 0.10) 0px, transparent 55%) !important;
                background-attachment: scroll !important;
                color: #f1f5f9 !important;
            }

            html.dark #mouse-orb-1,
            html.dark #mouse-orb-2,
            html.dark .ambient-orb,
            html.dark .ambient-orb-1,
            html.dark .ambient-orb-2,
            html.dark .ambient-orb-delayed,
            html.dark .orb-pulse {
                mix-blend-mode: normal !important;
                filter: none !important;
                -webkit-filter: none !important;
                animation: none !important;
                background: radial-gradient(circle, rgba(79, 70, 229, 0.10) 0%, transparent 65%) !important;
                opacity: 0.3 !important;
            }

            html.dark .text-transparent {
                color: transparent !important;
                -webkit-text-fill-color: transparent !important;
            }

            html.dark .text-slate-900:not(.text-transparent) { color: #ffffff !important; }
            html.dark .text-slate-800:not(.text-transparent) { color: #f1f5f9 !important; }
            html.dark .text-slate-700:not(.text-transparent) { color: #e2e8f0 !important; }
            html.dark .text-slate-600:not(.text-transparent) { color: #cbd5e1 !important; }
            html.dark .text-slate-500:not(.text-transparent) { color: #94a3b8 !important; }
            html.dark .text-slate-400:not(.text-transparent) { color: #94a3b8 !important; }

            html.dark .real-glass,
            html.dark .glass-panel {
                background: linear-gradient(145deg, rgba(22, 28, 46, 0.88) 0%, rgba(12, 16, 28, 0.92) 100%) !important;
                backdrop-filter: none !important;
                -webkit-backdrop-filter: none !important;
                border: none !important;
                box-shadow:
                    inset 1.5px 1.5px 0 -0.5px #ffffff40,
                    inset -1.5px -1.5px 0 -0.5px #ffffff1f,
                    inset 0 0 14px #ffffff0a,
                    0 16px 40px -8px rgba(0, 0, 0, 0.65) !important;
            }

            html.dark .result-glass,
            html.dark .hybrid-card,
            html.dark .timetable-card,
            html.dark .notice-card,
            html.dark .branch-card {
                background: linear-gradient(145deg, rgba(24, 32, 52, 0.88) 0%, rgba(13, 19, 34, 0.94) 100%) !important;
                backdrop-filter: none !important;
                -webkit-backdrop-filter: none !important;
                border: none !important;
                box-shadow:
                    inset 1.5px 1.5px 0 -0.5px #ffffff38,
                    inset -1.5px -1.5px 0 -0.5px #ffffff1a,
                    inset 0 0 14px #ffffff08,
                    0 10px 26px -6px rgba(0, 0, 0, 0.55) !important;
            }
            @media (hover: hover) {
                html.dark .result-glass:hover,
                html.dark .hybrid-card:hover,
                html.dark .timetable-card:hover,
                html.dark .notice-card:hover,
                html.dark .branch-card:hover,
                html.dark .glass-panel-hover:hover {
                    background: linear-gradient(145deg, rgba(30, 40, 66, 0.94) 0%, rgba(17, 25, 44, 0.98) 100%) !important;
                    box-shadow:
                        inset 1.5px 1.5px 0 -0.5px #ffffff66,
                        inset -1.5px -1.5px 0 -0.5px #6366f166,
                        0 16px 32px -6px rgba(0, 0, 0, 0.72) !important;
                }
            }

            html.dark .timetable-card > div.pointer-events-none {
                color: #ffffff !important;
                opacity: 0.04 !important;
            }
            html.dark .timetable-card div[class*="bg-amber-50"] {
                background: rgba(245, 158, 11, 0.10) !important;
                border-top: 1px solid rgba(251, 191, 36, 0.22) !important;
            }
            html.dark .timetable-card .countdown-target {
                color: #fbbf24 !important;
            }

            html.dark .inner-glass {
                background: rgba(15, 22, 38, 0.82) !important;
                backdrop-filter: none !important;
                -webkit-backdrop-filter: none !important;
                border: none !important;
                box-shadow:
                    inset 1.5px 1.5px 0 -0.5px #ffffff2e,
                    inset -1.5px -1.5px 0 -0.5px #ffffff14 !important;
            }
            html.dark .glass-input,
            html.dark select.custom-select,
            html.dark #filter-panel select {
                background-color: rgba(9, 14, 26, 0.92) !important;
                backdrop-filter: none !important;
                -webkit-backdrop-filter: none !important;
                border: 1.5px solid rgba(255, 255, 255, 0.14) !important;
                color: #f8fafc !important;
            }
            html.dark .glass-input:focus {
                background-color: rgba(15, 23, 42, 0.98) !important;
                border-color: #6366f1 !important;
                box-shadow: 0 0 0 4px rgba(99, 102, 241, 0.2) !important;
            }
            html.dark .glass-input:disabled {
                background-color: rgba(15, 23, 42, 0.4) !important;
                color: #475569 !important;
                border-color: rgba(255, 255, 255, 0.05) !important;
            }
            html.dark select option {
                background-color: #0f172a !important;
                color: #f8fafc !important;
            }

            html.dark div[class*="bg-slate-200"] {
                background-color: rgba(8, 12, 22, 0.85) !important;
                border-color: rgba(255, 255, 255, 0.11) !important;
            }
            html.dark div[class*="bg-slate-200"] > button.bg-white {
                background: linear-gradient(135deg, rgba(37, 99, 235, 0.34), rgba(79, 70, 229, 0.34)) !important;
                color: #93c5fd !important;
                border: 1px solid rgba(96, 165, 250, 0.45) !important;
                box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.2), 0 4px 12px rgba(0, 0, 0, 0.35) !important;
            }
            html.dark div[class*="bg-slate-200"] > button:not(.bg-white) {
                color: #94a3b8 !important;
            }
            html.dark div[class*="bg-slate-200"] > button:not(.bg-white):hover {
                color: #f1f5f9 !important;
                background-color: rgba(255, 255, 255, 0.06) !important;
            }

            html.dark a[class*="bg-white"],
            html.dark button[class*="bg-white"],
            html.dark .result-glass button.bg-white,
            html.dark .inner-glass button.bg-white,
            html.dark #btn-prev,
            html.dark #btn-next,
            html.dark #chevron-trigger,
            html.dark button[class*="bg-slate-100"],
            html.dark span[class*="bg-slate-100"],
            html.dark div[class*="bg-slate-100"] {
                background-color: rgba(24, 34, 53, 0.88) !important;
                border-color: rgba(255, 255, 255, 0.16) !important;
                color: #f1f5f9 !important;
            }
            html.dark a[class*="bg-white"]:hover,
            html.dark button[class*="bg-white"]:hover,
            html.dark .result-glass button.bg-white:hover,
            html.dark #chevron-trigger:hover {
                background-color: #4f46e5 !important;
                border-color: #6366f1 !important;
                color: #ffffff !important;
            }
            html.dark span[class*="bg-white/"],
            html.dark div[class*="bg-white/"] {
                background-color: rgba(15, 23, 42, 0.82) !important;
                border-color: rgba(255, 255, 255, 0.14) !important;
                color: #e2e8f0 !important;
            }

            html.dark [class*="bg-indigo-50"],
            html.dark [class*="bg-indigo-100"] {
                background-color: rgba(79, 70, 229, 0.22) !important;
                border-color: rgba(99, 102, 241, 0.42) !important;
                color: #c7d2fe !important;
            }
            html.dark #new-timetable-banner > div {
                background: linear-gradient(135deg, rgba(23, 31, 56, 0.96) 0%, rgba(14, 20, 38, 0.98) 100%) !important;
                border-color: rgba(99, 102, 241, 0.45) !important;
            }
            html.dark [class*="bg-blue-50"],
            html.dark [class*="bg-blue-100"] {
                background-color: rgba(37, 99, 235, 0.22) !important;
                border-color: rgba(59, 130, 246, 0.42) !important;
                color: #bae6fd !important;
            }
            html.dark [class*="bg-emerald-50"],
            html.dark [class*="bg-emerald-100"] {
                background-color: rgba(16, 185, 129, 0.20) !important;
                border-color: rgba(52, 211, 153, 0.42) !important;
                color: #6ee7b7 !important;
            }
            html.dark [class*="bg-amber-50"],
            html.dark [class*="bg-amber-100"],
            html.dark [class*="bg-orange-100"] {
                background-color: rgba(245, 158, 11, 0.20) !important;
                border-color: rgba(251, 191, 36, 0.42) !important;
                color: #fde68a !important;
            }
            html.dark [class*="bg-purple-50"] {
                background-color: rgba(147, 51, 234, 0.22) !important;
                border-color: rgba(168, 85, 247, 0.42) !important;
                color: #e9d5ff !important;
            }
            html.dark [class*="bg-red-50"],
            html.dark [class*="bg-rose-50"],
            html.dark [class*="bg-rose-100"] {
                background-color: rgba(225, 29, 72, 0.22) !important;
                border-color: rgba(244, 63, 94, 0.42) !important;
                color: #fecdd3 !important;
            }

            html.dark .glass-folder {
                background: linear-gradient(135deg, rgba(30, 41, 59, 0.9) 0%, rgba(15, 23, 42, 0.75) 100%) !important;
                border-color: rgba(255, 255, 255, 0.16) !important;
            }
            html.dark .glass-folder div[class*="bg-white"] {
                background: rgba(15, 23, 42, 0.9) !important;
                border-color: rgba(255, 255, 255, 0.15) !important;
            }

            html.dark .hybrid-card .bg-white {
                background-color: rgba(255, 255, 255, 0.07) !important;
                border-color: rgba(255, 255, 255, 0.12) !important;
                color: #cbd5e1 !important;
            }
            html.dark .hybrid-card:hover .bg-white {
                background-color: #4f46e5 !important;
                border-color: #6366f1 !important;
                color: #ffffff !important;
            }

            html.dark footer {
                background-color: rgba(6, 9, 19, 0.90) !important;
                border-top-color: rgba(255, 255, 255, 0.08) !important;
            }
            html.dark #notice-modal-content,
            html.dark #editorModal > div {
                background: rgba(15, 23, 42, 0.96) !important;
                border: 1px solid rgba(255, 255, 255, 0.15) !important;
            }

            html.dark #mobile-menu {
                background: linear-gradient(165deg, rgba(15, 23, 42, 0.90) 0%, rgba(7, 11, 20, 0.94) 100%) !important;
                backdrop-filter: blur(22px) saturate(180%) !important;
                -webkit-backdrop-filter: blur(22px) saturate(180%) !important;
                border-right: 1px solid rgba(255, 255, 255, 0.16) !important;
            }
            html.dark #mobile-menu .drawer-header {
                background: rgba(7, 11, 20, 0.55) !important;
                border-bottom: 1px solid rgba(255, 255, 255, 0.08) !important;
            }
            html.dark #mobile-menu .nav-section-label { color: #94a3b8 !important; }
            html.dark #mobile-menu a.drawer-link-inactive { color: #f1f5f9 !important; text-shadow: none; }
            html.dark #mobile-menu a.drawer-link-inactive:hover { background: rgba(255, 255, 255, 0.08) !important; color: #ffffff !important; }
            html.dark #mobile-menu a.drawer-link-active {
                background: rgba(79, 70, 229, 0.28) !important;
                color: #a5b4fc !important;
                border: 1px solid rgba(99, 102, 241, 0.45) !important;
            }
            html.dark #mobile-menu .drawer-icon-box {
                background: rgba(255, 255, 255, 0.08);
                border-color: rgba(255, 255, 255, 0.12);
                color: #cbd5e1;
            }
            html.dark #mobile-menu a.drawer-link-active .drawer-icon-box {
                background: #4f46e5;
                border-color: #6366f1;
                color: #ffffff;
            }
            html.dark .theme-toggle-btn,
            html.dark header a[aria-label="Notifications"],
            html.dark header a[aria-label="My Account"]:not(.bg-indigo-600) {
                background-color: rgba(255, 255, 255, 0.08) !important;
                border-color: rgba(255, 255, 255, 0.14) !important;
                color: #f1f5f9 !important;
            }
            html.dark .theme-toggle-btn:hover,
            html.dark header a[aria-label="Notifications"]:hover,
            html.dark header a[aria-label="My Account"]:not(.bg-indigo-600):hover {
                background-color: rgba(255, 255, 255, 0.16) !important;
            }
        `;
        document.head.appendChild(style);
    }

    mountDarkStyles();
})();

// ==============================================================================
// 3. GOOGLE ANALYTICS 4 (GA4) LIVE TRACKING
// ==============================================================================
(function() {
    if (window._ga4Initialized) return;
    window._ga4Initialized = true;

    const gaScript = document.createElement('script');
    gaScript.async = true;
    gaScript.src = 'https://www.googletagmanager.com/gtag/js?id=G-TK5MBC372D';
    document.head.appendChild(gaScript);

    window.dataLayer = window.dataLayer || [];
    function gtag(){ dataLayer.push(arguments); }
    gtag('js', new Date());
    gtag('config', 'G-TK5MBC372D');
})();

// ==============================================================================
// 4. RESPONSIVE NAVIGATION LOADER (Mobile + Desktop Slide-Out Drawer)
// ==============================================================================
function loadNavigation(activePage, basePath = '', isBlog = false) {
    const container = document.getElementById('navigation-container');
    if (!container) return;

    if (window.KTUFlow && typeof window.KTUFlow.ensureCapsuleMounted === 'function') {
        window.KTUFlow.ensureCapsuleMounted();
    }

    container.classList.remove('relative');
    container.classList.add('sticky', 'top-0', 'z-50', 'w-full');

    const LIGHT_LOGO_SRC = `${MAIN_ORIGIN}/k.png`;
    const DARK_LOGO_SRC  = `${MAIN_ORIGIN}/assets/k-logo-darktheme.png`;

    const preloadDarkLogo = new Image();
    preloadDarkLogo.src = DARK_LOGO_SRC;

    const initialLogoSrc = document.documentElement.classList.contains('dark')
        ? DARK_LOGO_SRC
        : LIGHT_LOGO_SRC;

    const logoExtension = isBlog ? ' <span class="text-slate-400 font-medium ml-1">| Blog</span>' : '';

    const navItemClass = (key) => activePage === key
        ? 'drawer-link-active font-extrabold'
        : 'drawer-link-inactive font-bold border border-transparent';

    document.getElementById('mobile-menu')?.remove();
    document.getElementById('menu-overlay')?.remove();

    const drawerAndOverlayHTML = `
        <div id="mobile-menu" aria-hidden="true" style="visibility: hidden;"
             class="fixed inset-y-0 left-0 w-72 sm:w-80 transform -translate-x-full z-[80] flex flex-col">

            <div class="drawer-header px-5 py-4 flex justify-between items-center shrink-0">
                <div class="drawer-brand-wrap flex items-center gap-2">
                    <img src="${initialLogoSrc}" alt="Kerala Timetable Logo" class="kt-brand-logo w-6 h-6 object-contain shrink-0" width="24" height="24" />
                    <span class="text-base font-extrabold text-slate-900 tracking-tight leading-none whitespace-nowrap">Kerala <span class="text-indigo-600">Timetable</span></span>
                </div>
                <button id="close-menu-btn" aria-label="Close menu" class="w-8 h-8 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-rose-500 transition-colors rounded-full bg-white/70 dark:bg-white/10 shadow-sm active:scale-95 focus:outline-none cursor-pointer">
                    <i class="fas fa-times text-base"></i>
                </button>
            </div>

            <nav class="flex-grow py-3 px-3 flex flex-col gap-1 overflow-y-auto overflow-x-hidden [scrollbar-width:thin]">
                <p style="--stagger: 0;" class="drawer-anim-item nav-section-label px-3 pt-0.5 pb-1 text-[10px] font-extrabold uppercase">Academics</p>

                <a href="${MAIN_ORIGIN}/index.html" style="--stagger: 1;" class="drawer-anim-item flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm active:scale-[0.98] ${navItemClass('home')}">
                    <span class="drawer-icon-box w-7 h-7 rounded-lg flex items-center justify-center shrink-0"><i class="fas fa-home text-[11px]"></i></span>
                    <span class="drawer-item-text">Home</span>
                </a>

                <a href="${MAIN_ORIGIN}/timetable.html" style="--stagger: 2;" class="drawer-anim-item flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm active:scale-[0.98] ${navItemClass('timetable')}">
                    <span class="drawer-icon-box w-7 h-7 rounded-lg flex items-center justify-center shrink-0"><i class="fas fa-calendar-day text-[11px]"></i></span>
                    <span class="drawer-item-text">Timetables</span>
                </a>

                <a href="${MAIN_ORIGIN}/notes/" style="--stagger: 3;" class="drawer-anim-item flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm active:scale-[0.98] ${navItemClass('notes')}">
                    <span class="drawer-icon-box w-7 h-7 rounded-lg flex items-center justify-center shrink-0"><i class="fas fa-book-open text-[11px]"></i></span>
                    <span class="drawer-item-text">Study Notes</span>
                </a>

                <a href="${MAIN_ORIGIN}/pyq.html" style="--stagger: 4;" class="drawer-anim-item flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm active:scale-[0.98] ${navItemClass('pyq')}">
                    <span class="drawer-icon-box w-7 h-7 rounded-lg flex items-center justify-center shrink-0"><i class="fas fa-file-alt text-[11px]"></i></span>
                    <span class="drawer-item-text">Previous Papers</span>
                </a>

                <a href="${MAIN_ORIGIN}/syllabus/" style="--stagger: 5;" class="drawer-anim-item flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm active:scale-[0.98] ${navItemClass('syllabus')}">
                    <span class="drawer-icon-box w-7 h-7 rounded-lg flex items-center justify-center shrink-0"><i class="fas fa-list-alt text-[11px]"></i></span>
                    <span class="drawer-item-text">Syllabus</span>
                </a>

                <a href="${MAIN_ORIGIN}/calendar.html" style="--stagger: 6;" class="drawer-anim-item flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm active:scale-[0.98] ${navItemClass('calendar')}">
                    <span class="drawer-icon-box w-7 h-7 rounded-lg flex items-center justify-center shrink-0"><i class="fas fa-calendar-alt text-[11px]"></i></span>
                    <span class="drawer-item-text">Academic Calendar</span>
                </a>

                <a href="${MAIN_ORIGIN}/activitypoints.html" style="--stagger: 7;" class="drawer-anim-item flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm active:scale-[0.98] ${navItemClass('activity')}">
                    <span class="drawer-icon-box w-7 h-7 rounded-lg flex items-center justify-center shrink-0"><i class="fas fa-award text-[11px]"></i></span>
                    <span class="drawer-item-text">Activity Points</span>
                </a>

                <p style="--stagger: 8;" class="drawer-anim-item nav-section-label px-3 pt-3 pb-1 text-[10px] font-extrabold uppercase">Community &amp; Updates</p>

                <a href="${ACCOUNT_ORIGIN}" style="--stagger: 9;" class="drawer-anim-item flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm active:scale-[0.98] ${navItemClass('account')}">
                    <span class="drawer-icon-box w-7 h-7 rounded-lg flex items-center justify-center shrink-0"><i class="fas fa-user-circle text-[11px]"></i></span>
                    <span class="drawer-item-text">My Account</span>
                </a>

                <a href="${MAIN_ORIGIN}/leaderboard.html" style="--stagger: 10;" class="drawer-anim-item flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm active:scale-[0.98] ${navItemClass('leaderboard')}">
                    <span class="drawer-icon-box w-7 h-7 rounded-lg flex items-center justify-center shrink-0"><i class="fas fa-trophy text-[11px]"></i></span>
                    <span class="drawer-item-text">Leaderboard</span>
                </a>

                <a href="${MAIN_ORIGIN}/events/" style="--stagger: 11;" class="drawer-anim-item flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm active:scale-[0.98] ${navItemClass('events')}">
                    <span class="drawer-icon-box w-7 h-7 rounded-lg flex items-center justify-center shrink-0"><i class="fas fa-calendar-check text-[11px]"></i></span>
                    <span class="drawer-item-text">Events &amp; Quizzes</span>
                </a>

                <a href="${MAIN_ORIGIN}/doubts/" style="--stagger: 12;" class="drawer-anim-item flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm active:scale-[0.98] ${navItemClass('qa')}">
                    <span class="drawer-icon-box w-7 h-7 rounded-lg flex items-center justify-center shrink-0"><i class="fas fa-comments text-[11px]"></i></span>
                    <span class="drawer-item-text">Q&amp;A Hub</span>
                </a>

                <a href="${MAIN_ORIGIN}/updates.html" style="--stagger: 13;" class="drawer-anim-item flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm active:scale-[0.98] ${navItemClass('updates')}">
                    <span class="drawer-icon-box w-7 h-7 rounded-lg flex items-center justify-center shrink-0"><i class="fas fa-bullhorn text-[11px]"></i></span>
                    <span class="drawer-item-text">KTU Updates</span>
                </a>

                <a href="${MAIN_ORIGIN}/blog/index.html" style="--stagger: 14;" class="drawer-anim-item flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm active:scale-[0.98] ${navItemClass('blog')}">
                    <span class="drawer-icon-box w-7 h-7 rounded-lg flex items-center justify-center shrink-0"><i class="fas fa-feather-alt text-[11px]"></i></span>
                    <span class="drawer-item-text">Blog</span>
                </a>

                <a href="${MAIN_ORIGIN}/status.html" style="--stagger: 15;" class="drawer-anim-item flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm active:scale-[0.98] ${navItemClass('status')}">
                    <span class="drawer-icon-box w-7 h-7 rounded-lg flex items-center justify-center shrink-0"><i class="fas fa-server text-[11px]"></i></span>
                    <span class="drawer-item-text">Server Status</span>
                </a>

                <a href="${MAIN_ORIGIN}/contact-us.html" style="--stagger: 16;" class="drawer-anim-item flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm active:scale-[0.98] ${navItemClass('contact')}">
                    <span class="drawer-icon-box w-7 h-7 rounded-lg flex items-center justify-center shrink-0"><i class="fas fa-envelope text-[11px]"></i></span>
                    <span class="drawer-item-text">Contact Us</span>
                </a>

                <a href="${MAIN_ORIGIN}/about.html" style="--stagger: 17;" class="drawer-anim-item flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm active:scale-[0.98] ${navItemClass('about')}">
                    <span class="drawer-icon-box w-7 h-7 rounded-lg flex items-center justify-center shrink-0"><i class="fas fa-info-circle text-[11px]"></i></span>
                    <span class="drawer-item-text">About</span>
                </a>

                <!-- Chrome Web App (PWA) Install Button (Drawer only, auto-shows when installable) -->
                <button type="button" data-display-type="flex" style="--stagger: 18;"
                        class="ktu-install-app-btn hidden drawer-anim-item mt-1.5 w-full items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-extrabold text-indigo-700 dark:text-indigo-300 bg-indigo-50/90 dark:bg-indigo-500/20 border border-indigo-200/80 dark:border-indigo-400/35 active:scale-[0.98] text-left cursor-pointer">
                    <span class="drawer-icon-box w-7 h-7 rounded-lg flex items-center justify-center shrink-0 !bg-indigo-600 !border-indigo-600 !text-white"><i class="fas fa-download text-[11px]"></i></span>
                    <span class="drawer-item-text">Install App</span>
                </button>
            </nav>
        </div>

        <div id="menu-overlay" style="visibility: hidden;" class="fixed inset-0 bg-slate-900/35 backdrop-blur-[2px] z-[75] opacity-0 pointer-events-none"></div>
    `;

    document.body.insertAdjacentHTML('beforeend', drawerAndOverlayHTML);

    const headerHTML = `
        <header class="kt-frosted-header glass-pill w-full z-40">
            <div class="max-w-6xl mx-auto px-3.5 sm:px-6 py-2.5 sm:py-3.5 flex justify-between items-center gap-2">
                <div class="flex items-center gap-2 sm:gap-3 min-w-0">
                    <button id="open-menu-btn" aria-label="Open menu" class="p-1.5 -ml-1 text-slate-600 hover:text-indigo-600 hover:bg-white/60 dark:hover:bg-white/10 rounded-lg transition-colors active:scale-95 focus:outline-none shrink-0 cursor-pointer">
                        <i class="fas fa-bars text-lg sm:text-xl"></i>
                    </button>
                    <a href="${MAIN_ORIGIN}/index.html" class="flex items-center gap-2 hover:opacity-80 transition-opacity min-w-0">
                        <img src="${initialLogoSrc}" alt="Kerala Timetable Logo" class="kt-brand-logo w-6 h-6 sm:w-7 sm:h-7 object-contain shrink-0" width="28" height="28" />
                        <h1 class="text-[18px] sm:text-2xl font-extrabold tracking-tight text-slate-900 leading-none whitespace-nowrap truncate">Kerala <span class="text-indigo-600">Timetable</span>${logoExtension}</h1>
                    </a>
                </div>

                <!-- Desktop Navigation -->
                <div class="hidden lg:flex gap-1.5 items-center shrink-0">
                    <a href="${MAIN_ORIGIN}/notes/" class="text-sm px-3 py-2 rounded-full flex items-center gap-1.5 transition-colors active:scale-95 ${activePage === 'notes' ? 'font-bold text-indigo-700 bg-indigo-50/85 border border-indigo-100 shadow-sm' : 'font-bold text-slate-600 hover:text-indigo-600 hover:bg-white/60 dark:hover:bg-white/10'}">
                        <i class="fas fa-book-open text-[10px]"></i> Notes
                    </a>

                    <a href="${MAIN_ORIGIN}/pyq.html" class="text-sm px-3 py-2 rounded-full flex items-center gap-1.5 transition-colors active:scale-95 ${activePage === 'pyq' ? 'font-bold text-indigo-700 bg-indigo-50/85 border border-indigo-100 shadow-sm' : 'font-bold text-slate-600 hover:text-indigo-600 hover:bg-white/60 dark:hover:bg-white/10'}">
                        <i class="fas fa-file-alt text-[10px]"></i> PYQs
                    </a>

                    <a href="${MAIN_ORIGIN}/leaderboard.html" class="text-sm px-3 py-2 rounded-full flex items-center gap-1.5 transition-colors active:scale-95 ${activePage === 'leaderboard' ? 'font-bold text-indigo-700 bg-indigo-50/85 border border-indigo-100 shadow-sm' : 'font-bold text-slate-600 hover:text-indigo-600 hover:bg-white/60 dark:hover:bg-white/10'}">
                        <i class="fas fa-trophy text-[10px]"></i> Ranks
                    </a>

                    <a href="${MAIN_ORIGIN}/events/" class="text-sm px-3 py-2 rounded-full flex items-center gap-1.5 transition-colors active:scale-95 ${activePage === 'events' ? 'font-bold text-indigo-700 bg-indigo-50/85 border border-indigo-100 shadow-sm' : 'font-bold text-slate-600 hover:text-indigo-600 hover:bg-white/60 dark:hover:bg-white/10'}">
                        <i class="fas fa-calendar-check text-[10px]"></i> Events
                    </a>

                    <a href="${MAIN_ORIGIN}/doubts/" class="text-sm px-3 py-2 rounded-full flex items-center gap-1.5 transition-colors active:scale-95 ${activePage === 'qa' ? 'font-bold text-indigo-700 bg-indigo-50/85 border border-indigo-100 shadow-sm' : 'font-bold text-slate-600 hover:text-indigo-600 hover:bg-white/60 dark:hover:bg-white/10'}">
                        <i class="fas fa-comments text-[10px]"></i> Q&amp;A
                    </a>

                    <div class="w-px h-5 bg-slate-200 dark:bg-white/10 mx-1"></div>

                    <a href="${MAIN_ORIGIN}/updates.html" class="text-sm px-3.5 py-2 rounded-full flex items-center gap-2 transition-colors active:scale-95 ${activePage === 'updates' ? 'font-bold text-white bg-indigo-600 shadow-md' : 'font-bold text-slate-600 bg-white/70 dark:bg-white/10 hover:bg-indigo-600 hover:text-white'}">
                        <i class="fas fa-bullhorn text-[10px]"></i> KTU Updates
                    </a>

                    <a href="${ACCOUNT_ORIGIN}" aria-label="My Account" class="w-9 h-9 rounded-full flex items-center justify-center transition-colors active:scale-95 border ${activePage === 'account' ? 'bg-indigo-600 text-white border-indigo-600 shadow-md' : 'bg-slate-100/85 text-slate-600 hover:bg-indigo-600 hover:text-white border-slate-200'}">
                        <i class="fas fa-user text-[12px]"></i>
                    </a>

                    <button class="theme-toggle-btn w-9 h-9 rounded-full flex items-center justify-center bg-slate-100/85 text-slate-600 hover:bg-slate-200 border border-slate-200 transition-colors active:scale-95 shadow-inner focus:outline-none cursor-pointer" aria-label="Toggle Theme">
                        <i class="fas fa-moon text-[13px]"></i>
                    </button>
                </div>

                <!-- Mobile Top Bar Actions: Theme + Account -->
                <div class="lg:hidden flex items-center gap-1.5 shrink-0">
                    <button class="theme-toggle-btn w-9 h-9 flex items-center justify-center bg-slate-100/85 text-slate-600 rounded-full border border-slate-200 shadow-sm transition-colors active:scale-95 focus:outline-none" aria-label="Toggle Theme">
                        <i class="fas fa-moon text-[13px]"></i>
                    </button>
                    <a href="${ACCOUNT_ORIGIN}" aria-label="My Account" class="w-9 h-9 flex items-center justify-center rounded-full border shadow-sm transition-colors active:scale-95 ${activePage === 'account' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-100/85 text-slate-600 border-slate-200'}">
                       <i class="fas fa-user text-[13px]"></i>
                    </a>
                </div>
            </div>
        </header>
    `;

    container.innerHTML = headerHTML;

    if (window.KTULiquidGlass) {
        window.KTULiquidGlass.scanAndAttachAllPills();
    }

    const themeBtns = document.querySelectorAll('.theme-toggle-btn');

    function updateThemeIconsAndLogo() {
        const isDark = document.documentElement.classList.contains('dark');
        themeBtns.forEach(btn => {
            btn.innerHTML = isDark
                ? '<i class="fas fa-sun text-[13px] text-amber-400"></i>'
                : '<i class="fas fa-moon text-[13px] text-slate-600"></i>';
        });

        const targetLogo = isDark ? DARK_LOGO_SRC : LIGHT_LOGO_SRC;
        document.querySelectorAll('.kt-brand-logo').forEach(img => {
            if (img.getAttribute('src') !== targetLogo) {
                img.setAttribute('src', targetLogo);
            }
        });
    }

    updateThemeIconsAndLogo();
    window.addEventListener('ktu:theme-changed', updateThemeIconsAndLogo);

    themeBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            window.KTUFlow.haptic('select');
            const nextTheme = document.documentElement.classList.contains('dark') ? 'light' : 'dark';
            window.KTUFlow.setTheme(nextTheme);
            const isDark = nextTheme === 'dark';
            window.KTUFlow.capsule(isDark ? 'success' : 'amber', isDark ? 'Dark Theme enabled' : 'Light Theme enabled');
        });
    });

    const openBtn = document.getElementById('open-menu-btn');
    const closeBtn = document.getElementById('close-menu-btn');
    const menu = document.getElementById('mobile-menu');
    const overlay = document.getElementById('menu-overlay');

    let menuTransitionTimeout = null;

    function setMenuState(isOpen) {
        if (!menu || !overlay) return;
        clearTimeout(menuTransitionTimeout);

        if (isOpen) {
            window.KTUFlow.haptic('tap');
            menu.style.visibility = 'visible';
            overlay.style.visibility = 'visible';
            menu.style.willChange = 'transform';
            overlay.style.willChange = 'opacity';

            menu.style.transition = 'transform 0.34s cubic-bezier(0.22, 1, 0.36, 1)';
            overlay.classList.add('transition-opacity', 'duration-300');

            void menu.offsetWidth;

            menu.classList.remove('-translate-x-full');
            menu.classList.add('drawer-is-open');
            menu.setAttribute('aria-hidden', 'false');
            overlay.classList.remove('opacity-0', 'pointer-events-none');
            overlay.classList.add('opacity-100', 'pointer-events-auto');
            document.body.style.overflow = 'hidden';
        } else {
            window.KTUFlow.haptic('soft');
            menu.classList.remove('drawer-is-open');
            menu.classList.add('-translate-x-full');
            menu.setAttribute('aria-hidden', 'true');
            overlay.classList.remove('opacity-100', 'pointer-events-auto');
            overlay.classList.add('opacity-0', 'pointer-events-none');
            document.body.style.overflow = '';

            menuTransitionTimeout = setTimeout(() => {
                if (menu.getAttribute('aria-hidden') === 'true') {
                    menu.style.visibility = 'hidden';
                    overlay.style.visibility = 'hidden';
                    menu.style.willChange = 'auto';
                    overlay.style.willChange = 'auto';
                }
            }, 340);
        }
    }

    // Wire PWA Install button inside the drawer and sync visibility
    document.querySelectorAll('.ktu-install-app-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            window.KTUFlow.haptic('select');
            if (btn.closest('#mobile-menu')) setMenuState(false);
            window.KTUPWA?.triggerInstall();
        });
    });
    window.KTUPWA?.syncInstallButtons();

    if (!menu || !overlay) return;

    openBtn?.addEventListener('click', () => setMenuState(true));
    closeBtn?.addEventListener('click', () => setMenuState(false));
    overlay.addEventListener('click', () => setMenuState(false));

    let touchStartX = 0;
    menu.addEventListener('touchstart', (e) => {
        touchStartX = e.changedTouches[0].screenX;
    }, { passive: true });
    menu.addEventListener('touchend', (e) => {
        const touchEndX = e.changedTouches[0].screenX;
        if (touchStartX - touchEndX > 50) {
            setMenuState(false);
        }
    }, { passive: true });

    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !menu.classList.contains('-translate-x-full')) {
            setMenuState(false);
        }
    });
}

// ==============================================================================
// 5. GLOBAL AD INJECTOR STRICTLY FOR NOTE PAGES
// ==============================================================================
function injectGlobalAd() {
    if (document.getElementById('global-note-ad')) return;

    const isNotePage = window.location.pathname.toLowerCase().includes('notes');
    const firstModule = document.querySelector('.module-card');

    if (!isNotePage || !firstModule || !firstModule.parentElement) return;

    const adImageUrl = '/images/Ad.png';
    const adLink = 'https://forms.gle/VT8NGk9vi7gT7tgT7';

    const testImage = new Image();
    testImage.src = adImageUrl;

    const renderAd = () => {
        const moduleGridContainer = firstModule.parentElement;
        const adHTML = `
            <a id="global-note-ad" href="${adLink}" target="_blank" rel="noopener noreferrer" class="fade-in-ad block w-full md:max-w-xl lg:max-w-2xl mx-auto mb-10 rounded-2xl overflow-hidden shadow-sm hover:shadow-lg transition-transform duration-300 transform hover:-translate-y-1 group border border-slate-100 bg-slate-50">
                <img src="${adImageUrl}" alt="Vortex Tournament Registration" width="1881" height="836" loading="lazy" decoding="async" class="w-full h-auto group-hover:scale-105 transition-transform duration-500 ease-out">
            </a>
            <style>
                @keyframes fadeInAd {
                    from { opacity: 0; transform: translateY(12px); }
                    to { opacity: 1; transform: translateY(0); }
                }
                .fade-in-ad {
                    animation: fadeInAd 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards;
                }
            </style>
        `;
        moduleGridContainer.insertAdjacentHTML('beforebegin', adHTML);
    };

    if ('decode' in testImage) {
        testImage.decode().then(renderAd).catch(() => {});
    } else {
        testImage.onload = renderAd;
    }
}

// ==============================================================================
// 6. AUTHENTIC LIQUID GLASS WHATSAPP CHANNEL PROMPT + CHAINED PUSH ALERTS POPUP
// ==============================================================================
function initWhatsAppPopup() {
    if (IS_KT_SUBDOMAIN) return;

    const STORAGE_KEY = 'ktu_wa_popup_cooldown_until';
    const CANCEL_DAYS = 1;
    const FOLLOW_DAYS = 20;
    const CHANNEL_URL = 'https://whatsapp.com/channel/0029Vb7zhxw5vKABedfmht0D';

    const cooldownUntil = localStorage.getItem(STORAGE_KEY);
    if (cooldownUntil && Date.now() < parseInt(cooldownUntil, 10)) {
        initPushNotificationPopup(4500);
        return;
    }

    setTimeout(() => {
        if (document.getElementById('ktu-wa-popup')) return;

        const popupHTML = `
            <div id="ktu-wa-popup" class="fixed bottom-5 left-1/2 -translate-x-1/2 sm:left-auto sm:right-6 sm:translate-x-0 z-[100] w-[calc(100%-2rem)] max-w-[430px] p-5 sm:p-6 rounded-[2rem] text-white shadow-2xl transition-all duration-500 ease-out transform translate-y-12 opacity-0 overflow-hidden"
                 style="
                    background: rgba(18, 24, 38, 0.88);
                    backdrop-filter: blur(18px) saturate(180%);
                    -webkit-backdrop-filter: blur(18px) saturate(180%);
                    border: 1px solid rgba(255, 255, 255, 0.16);
                    box-shadow: inset 1.5px 1.5px 0 -0.5px #fff9, inset -1.5px -1.5px 0 -0.5px #ffffff4d, 0 24px 48px -12px rgba(0, 0, 0, 0.65);
                 ">
                <div class="relative z-10 flex flex-col gap-3.5 sm:gap-4">
                    <div class="flex items-start justify-between gap-3">
                        <div class="flex items-center gap-3.5">
                            <div class="w-12 h-12 rounded-2xl bg-[#0f2c25] border border-emerald-400/60 flex items-center justify-center text-emerald-400 text-2xl shadow-inner shrink-0">
                                <i class="fab fa-whatsapp"></i>
                            </div>
                            <div>
                                <h3 class="font-extrabold text-white text-base sm:text-lg tracking-tight leading-snug">Follow WhatsApp Channel</h3>
                            </div>
                        </div>

                        <button id="ktu-wa-close-btn" aria-label="Close" class="text-slate-400 hover:text-white transition-colors p-1 rounded-full hover:bg-white/10 focus:outline-none shrink-0">
                            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>
                            </svg>
                        </button>
                    </div>

                    <p class="text-slate-300 text-xs sm:text-sm font-medium leading-relaxed pl-0.5">
                        Follow our channel for latest <strong class="text-sky-300 font-bold">KTU Updates</strong>, alerts &amp; verified <strong class="text-emerald-300 font-bold">Study Notes</strong>.
                    </p>

                    <div class="grid grid-cols-2 gap-3 pt-1">
                        <button id="ktu-wa-later-btn" class="w-full py-3 px-4 rounded-full bg-white/10 hover:bg-white/15 text-slate-200 font-bold text-xs sm:text-sm transition-colors border border-white/10 active:scale-95 text-center">
                            Maybe Later
                        </button>
                        <a id="ktu-wa-follow-btn" href="${CHANNEL_URL}" target="_blank" rel="noopener noreferrer" class="w-full py-3 px-4 rounded-full bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-xs sm:text-sm transition-colors shadow-lg shadow-emerald-500/30 flex items-center justify-center gap-2 active:scale-95 text-center">
                            <span>Follow Channel</span>
                            <i class="fas fa-arrow-right text-xs"></i>
                        </a>
                    </div>
                </div>
            </div>
        `;

        document.body.insertAdjacentHTML('beforeend', popupHTML);

        const popup = document.getElementById('ktu-wa-popup');
        const closeBtn = document.getElementById('ktu-wa-close-btn');
        const laterBtn = document.getElementById('ktu-wa-later-btn');
        const followBtn = document.getElementById('ktu-wa-follow-btn');

        requestAnimationFrame(() => {
            popup.classList.remove('translate-y-12', 'opacity-0');
        });

        function dismissPopup(days, waitForTabReturn = false) {
            const expireDate = Date.now() + days * 24 * 60 * 60 * 1000;
            localStorage.setItem(STORAGE_KEY, expireDate.toString());

            popup.classList.add('translate-y-12', 'opacity-0');
            setTimeout(() => {
                popup.remove();

                if (waitForTabReturn && document.hidden) {
                    const onReturn = () => {
                        if (!document.hidden) {
                            document.removeEventListener('visibilitychange', onReturn);
                            initPushNotificationPopup(700);
                        }
                    };
                    document.addEventListener('visibilitychange', onReturn);
                } else {
                    initPushNotificationPopup(900);
                }
            }, 350);
        }

        closeBtn?.addEventListener('click', () => { window.KTUFlow.haptic('soft'); dismissPopup(CANCEL_DAYS, false); });
        laterBtn?.addEventListener('click', () => { window.KTUFlow.haptic('soft'); dismissPopup(CANCEL_DAYS, false); });
        followBtn?.addEventListener('click', () => { window.KTUFlow.haptic('select'); dismissPopup(FOLLOW_DAYS, true); });
    }, 3500);
}

// ==============================================================================
// 6B. SITE-WIDE 2-STEP LIQUID GLASS PUSH NOTIFICATION POPUP (FCM)
// ==============================================================================
function initPushNotificationPopup(delayMs = 900) {
    if (IS_KT_SUBDOMAIN) return;
    if (document.getElementById('push-notification-banner')) return;
    if (!('Notification' in window) || !('serviceWorker' in navigator)) return;
    if (Notification.permission !== 'default') return;

    const PUSH_COOLDOWN_KEY = 'ktu_push_popup_cooldown_until';
    const DISMISS_DAYS = 3;

    if (localStorage.getItem('ktu_push_subscribed') === '1') return;
    const cooldownUntil = localStorage.getItem(PUSH_COOLDOWN_KEY);
    if (cooldownUntil && Date.now() < parseInt(cooldownUntil, 10)) return;

    setTimeout(() => {
        if (document.getElementById('ktu-push-popup') || document.getElementById('ktu-wa-popup')) return;
        if (Notification.permission !== 'default') return;

        if (!document.getElementById('ktu-push-popup-styles')) {
            const animStyle = document.createElement('style');
            animStyle.id = 'ktu-push-popup-styles';
            animStyle.textContent = `
                @keyframes ktuBellRing {
                    0%, 100% { transform: rotate(0deg); }
                    12% { transform: rotate(16deg); }
                    24% { transform: rotate(-14deg); }
                    36% { transform: rotate(10deg); }
                    48% { transform: rotate(-8deg); }
                    60% { transform: rotate(4deg); }
                    72% { transform: rotate(0deg); }
                }
                .ktu-bell-ring {
                    animation: ktuBellRing 2.6s ease-in-out 0.5s infinite;
                    transform-origin: top center;
                }
                #ktu-push-popup {
                    transition:
                        transform 0.52s cubic-bezier(0.22, 1.25, 0.36, 1),
                        opacity 0.38s ease,
                        bottom 0.3s ease;
                }
                #ktu-push-popup.push-popup-hidden {
                    transform: translate3d(-50%, 36px, 0) scale(0.94);
                    opacity: 0;
                    pointer-events: none;
                }
                @media (min-width: 640px) {
                    #ktu-push-popup.push-popup-hidden {
                        transform: translate3d(0, 36px, 0) scale(0.94);
                    }
                }
            `;
            document.head.appendChild(animStyle);
        }

        const hasActiveDock = Boolean(
            document.querySelector('#floating-merge-dock.dock-active, #floating-points-dock.dock-active')
        );

        const pushPopupHTML = `
            <div id="ktu-push-popup" class="push-popup-hidden fixed left-1/2 -translate-x-1/2 sm:left-auto sm:right-6 sm:translate-x-0 z-[101] w-[calc(100%-2rem)] max-w-[430px] p-5 sm:p-6 rounded-[2rem] text-white shadow-2xl overflow-hidden"
                 style="
                    bottom: ${hasActiveDock ? '5.5rem' : '1.25rem'};
                    background: rgba(18, 22, 40, 0.90);
                    backdrop-filter: blur(18px) saturate(185%);
                    -webkit-backdrop-filter: blur(18px) saturate(185%);
                    border: 1px solid rgba(129, 140, 248, 0.28);
                    box-shadow: inset 1.5px 1.5px 0 -0.5px #fff9, inset -1.5px -1.5px 0 -0.5px #ffffff4d, 0 24px 48px -12px rgba(0, 0, 0, 0.65);
                 ">
                <div class="relative z-10 flex flex-col gap-3.5 sm:gap-4">
                    <div class="flex items-start justify-between gap-3">
                        <div class="flex items-center gap-3.5">
                            <div id="ktu-push-icon-box" class="relative w-12 h-12 rounded-2xl bg-indigo-500/20 border border-indigo-400/50 flex items-center justify-center text-indigo-300 text-xl shadow-inner shrink-0 transition-colors duration-300">
                                <i id="ktu-push-icon" class="fas fa-bell ktu-bell-ring"></i>
                                <span id="ktu-push-dot" class="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-rose-500 border-2 border-[#121628] animate-pulse"></span>
                            </div>
                            <div>
                                <h3 id="ktu-push-title" class="font-extrabold text-white text-base sm:text-lg tracking-tight leading-snug">Instant KTU Alerts</h3>
                                <span class="text-[10px] font-bold uppercase tracking-wider text-indigo-300/90">Mobile Push Notifications</span>
                            </div>
                        </div>

                        <button id="ktu-push-close-btn" aria-label="Close" class="text-slate-400 hover:text-white transition-colors p-1 rounded-full hover:bg-white/10 focus:outline-none shrink-0">
                            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>
                            </svg>
                        </button>
                    </div>

                    <p id="ktu-push-desc" class="text-slate-300 text-xs sm:text-sm font-medium leading-relaxed pl-0.5">
                        Get instant alerts on your phone the second a new <strong class="text-indigo-300 font-bold">Exam Timetable</strong> or <strong class="text-emerald-300 font-bold">KTU Circular</strong> drops.
                    </p>

                    <div id="ktu-push-actions" class="grid grid-cols-2 gap-3 pt-1">
                        <button type="button" id="ktu-push-later-btn" class="w-full py-3 px-4 rounded-full bg-white/10 hover:bg-white/15 text-slate-200 font-bold text-xs sm:text-sm transition-colors border border-white/10 active:scale-95 text-center">
                            Not Now
                        </button>
                        <button type="button" id="ktu-push-allow-btn" class="w-full py-3 px-4 rounded-full bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-xs sm:text-sm transition-all shadow-lg shadow-indigo-500/35 flex items-center justify-center gap-2 active:scale-95 text-center">
                            <i class="fas fa-bell text-xs"></i>
                            <span>Turn On</span>
                        </button>
                    </div>
                </div>
            </div>
        `;

        document.body.insertAdjacentHTML('beforeend', pushPopupHTML);

        const popup = document.getElementById('ktu-push-popup');
        const closeBtn = document.getElementById('ktu-push-close-btn');
        const laterBtn = document.getElementById('ktu-push-later-btn');
        const allowBtn = document.getElementById('ktu-push-allow-btn');

        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                popup.classList.remove('push-popup-hidden');
            });
        });

        function dismissPushPopup(days = DISMISS_DAYS) {
            if (days > 0) {
                const expireDate = Date.now() + days * 24 * 60 * 60 * 1000;
                localStorage.setItem(PUSH_COOLDOWN_KEY, expireDate.toString());
            }
            popup.classList.add('push-popup-hidden');
            setTimeout(() => popup.remove(), 420);
        }

        closeBtn?.addEventListener('click', () => { window.KTUFlow.haptic('soft'); dismissPushPopup(DISMISS_DAYS); });
        laterBtn?.addEventListener('click', () => { window.KTUFlow.haptic('soft'); dismissPushPopup(DISMISS_DAYS); });

        allowBtn?.addEventListener('click', async () => {
            window.KTUFlow.haptic('select');
            allowBtn.disabled = true;
            allowBtn.innerHTML = `<i class="fas fa-circle-notch fa-spin text-xs"></i><span>Enabling...</span>`;

            try {
                const permission = await Notification.requestPermission();
                if (permission !== 'granted') {
                    dismissPushPopup(DISMISS_DAYS);
                    return;
                }

                const [
                    { initializeApp, getApps },
                    { getDatabase, ref, set },
                    { getMessaging, getToken, isSupported }
                ] = await Promise.all([
                    import('https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js'),
                    import('https://www.gstatic.com/firebasejs/10.12.0/firebase-database.js'),
                    import('https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging.js')
                ]);

                const supported = await isSupported().catch(() => false);
                if (!supported) throw new Error('FCM unsupported in this browser');

                const pushFirebaseConfig = {
                    apiKey: "AIzaSyCQQdEQPqHebt9QCDzWIvZdRUk0g-2dCLs",
                    authDomain: "kerala-timetable-db.firebaseapp.com",
                    databaseURL: "https://kerala-timetable-db-default-rtdb.asia-southeast1.firebasedatabase.app",
                    projectId: "kerala-timetable-db",
                    storageBucket: "kerala-timetable-db.firebasestorage.app",
                    messagingSenderId: "527439836518",
                    appId: "1:527439836518:web:af7725a5bf07d6a4f584a7"
                };
                const VAPID_KEY = "BCXy6JKM4MiYTvrHVYo5eJ1aj2vBwYUtDybZ6HUL_n0VpQhF8bHEY6XlrFidLLJBLyQ_FtJ6LyFGTYfr6WAwLZU";

                const existingApp = getApps().find(a => a.name === 'globalPushApp');
                const pushApp = existingApp || initializeApp(pushFirebaseConfig, 'globalPushApp');
                const pushDb = getDatabase(pushApp);
                const messaging = getMessaging(pushApp);

                const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js', { scope: '/' });
                await navigator.serviceWorker.ready;

                const token = await getToken(messaging, {
                    vapidKey: VAPID_KEY,
                    serviceWorkerRegistration: registration
                });
                if (!token) throw new Error('Could not generate FCM token');

                const session = window.KTUFlow?.getAccountSession?.() || null;
                const profile = window.KTUFlow?.getProfile?.() || {};
                const cleanUser = session?.username
                    ? session.username.trim().replace(/^@/, '').toLowerCase()
                    : '';

                await set(ref(pushDb, `subscribers/${token}`), {
                    joinedAt: Date.now(),
                    sem: session?.sem || profile.sem || '',
                    branch: session?.branch || profile.branch || '',
                    username: cleanUser,
                    source: window.location.pathname || '/',
                    ua: navigator.userAgent.slice(0, 100)
                });

                localStorage.setItem('ktu_push_subscribed', '1');
                localStorage.setItem('push_prompted', 'subscribed');

                const iconBox = document.getElementById('ktu-push-icon-box');
                const iconEl = document.getElementById('ktu-push-icon');
                const dotEl = document.getElementById('ktu-push-dot');
                const titleEl = document.getElementById('ktu-push-title');
                const descEl = document.getElementById('ktu-push-desc');
                const actionsEl = document.getElementById('ktu-push-actions');

                if (dotEl) dotEl.remove();
                if (iconBox) iconBox.className = 'w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center text-emerald-400 text-2xl shadow-inner shrink-0 transition-colors duration-300';
                if (iconEl) iconEl.className = 'fas fa-check-circle';
                if (titleEl) titleEl.textContent = "You're All Set!";
                if (descEl) descEl.textContent = "You'll receive instant alerts whenever new KTU timetables or circulars drop.";
                if (actionsEl) actionsEl.style.display = 'none';

                window.KTUFlow?.haptic?.('success');
                window.KTUFlow?.capsule?.('success', 'KTU Notice Alerts Enabled!');
                setTimeout(() => dismissPushPopup(0), 1800);
            } catch (err) {
                console.error('Global push subscribe error:', err);
                window.KTUFlow?.capsule?.('amber', 'Could not enable alerts right now');
                dismissPushPopup(DISMISS_DAYS);
            }
        });
    }, delayMs);
}

// ==============================================================================
// 6C. CROSS-SUBDOMAIN AUTO DAILY CHECK-IN (+5 XP) + DEFERRED APPROVED-NOTES TOAST
// ==============================================================================
function initAutoDailyCheckIn() {
    if (window._ktAutoCheckInStarted) return;
    window._ktAutoCheckInStarted = true;

    const session = window.KTUFlow?.getAccountSession?.();
    const uid = String(session?.uid || '').trim();
    const username = String(session?.username || '').trim().replace(/^@/, '').toLowerCase();
    if (!uid || !username) return; // Guests exit immediately (0 KB loaded)

    const todayIST = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const cookieName = `kt_xp_checkin_${username}`;
    const alreadyClaimedDaily = document.cookie
        .split('; ')
        .some(row => row === `${cookieName}=${todayIST}`);

    setTimeout(async () => {
        try {
            const { runAutoDailyCheckIn, showXPNotification } = await import('https://keralatimetable.in/kt-xp.js');

            let playedDailyToast = false;

            if (!alreadyClaimedDaily) {
                const res = await runAutoDailyCheckIn(null, null, { uid, username });
                if (res?.ok && !res?.skipped) playedDailyToast = true;
            }

            try {
                const [
                    { initializeApp, getApps, getApp },
                    { getAuth, onAuthStateChanged },
                    { getDatabase, ref, get, remove }
                ] = await Promise.all([
                    import('https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js'),
                    import('https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js'),
                    import('https://www.gstatic.com/firebasejs/10.12.0/firebase-database.js')
                ]);

                const firebaseConfig = {
                    apiKey: "AIzaSyCQQdEQPqHebt9QCDzWIvZdRUk0g-2dCLs",
                    authDomain: "auth.keralatimetable.in",
                    databaseURL: "https://kerala-timetable-db-default-rtdb.asia-southeast1.firebasedatabase.app",
                    projectId: "kerala-timetable-db",
                    storageBucket: "kerala-timetable-db.firebasestorage.app",
                    messagingSenderId: "527439836518",
                    appId: "1:527439836518:web:af7725a5bf07d6a4f584a7"
                };

                const app = getApps().find(a => a.name === 'kt-xp-app')
                    || (getApps().length ? getApp() : initializeApp(firebaseConfig, 'kt-xp-app'));

                const auth = getAuth(app);
                const db = getDatabase(app);

                const unsub = onAuthStateChanged(auth, async (user) => {
                    unsub();
                    if (!user) return;

                    try {
                        const pendingRef = ref(db, `users/${user.uid}/pendingXP`);
                        const pendingSnap = await get(pendingRef);
                        if (pendingSnap.exists()) {
                            const items = Object.values(pendingSnap.val() || {});
                            const totalXP = items.reduce((sum, it) => sum + (Number(it.xp) || 0), 0);
                            const latest = items[items.length - 1] || {};
                            await remove(pendingRef);

                            if (totalXP > 0) {
                                const delay = playedDailyToast ? 4200 : 300;
                                setTimeout(() => {
                                    showXPNotification(
                                        totalXP,
                                        items.length > 1 ? `${items.length} Rewards Approved!` : (latest.label || 'Notes Approved!'),
                                        latest.subtext || `@${username} · Live rank updated`
                                    );
                                }, delay);
                            }
                        }
                    } catch (_) {}
                });
            } catch (_) {}
        } catch (err) {
            console.warn('Auto XP check skipped:', err);
        }
    }, 1300);
}

// ==============================================================================
// 6D. UNIVERSAL TAILWIND SELF-HEAL WATCHDOG (Safe — Never Loads Duplicate Play CDN)
// ==============================================================================
function ensureTailwindActive() {
    if (window._ktTailwindChecked || !document.head) return;
    window._ktTailwindChecked = true;

    const hasTailwindStyles = () => {
        const styles = document.head.querySelectorAll('style');
        for (let i = 0; i < styles.length; i++) {
            const css = styles[i].textContent || '';
            if (css.includes('--tw-border-spacing-x') || css.includes('--tw-translate-x')) {
                return true;
            }
        }
        return false;
    };

    const loadCdnFallbackOnce = () => {
        if (window.tailwind || document.getElementById('kt-tailwind-cdn-fallback')) return;
        const s = document.createElement('script');
        s.id = 'kt-tailwind-cdn-fallback';
        s.src = 'https://cdn.tailwindcss.com';
        s.onload = () => {
            if (window.tailwind) window.tailwind.config = { darkMode: 'class' };
        };
        document.head.appendChild(s);
    };

    if (!window.tailwind) {
        loadCdnFallbackOnce();
        return;
    }

    setTimeout(() => {
        if (hasTailwindStyles()) return;
        try {
            window.tailwind.config = { ...(window.tailwind.config || {}), darkMode: 'class' };
        } catch (_) {}
    }, 1200);

    window.addEventListener('pageshow', (e) => {
        if (e.persisted && window.tailwind && !hasTailwindStyles()) {
            try {
                window.tailwind.config = { ...(window.tailwind.config || {}), darkMode: 'class' };
            } catch (_) {}
        }
    });
}

// ==============================================================================
// 6E. VELOX ENGINE — GLOBAL VOLUMETRIC FLUID BACKGROUND (PURE WEBGL, ZERO DEPS)
// ==============================================================================
function initVeloxFluidBackground() {
    if (window._ktVeloxBgMounted || !document.body) return;
    if (document.getElementById('fluid-bg-canvas') || document.getElementById('three-bg-canvas')) return;
    if (document.body.hasAttribute('data-no-velox-bg') || document.documentElement.hasAttribute('data-no-velox-bg')) return;
    window._ktVeloxBgMounted = true;

    const canvas = document.createElement('canvas');
    canvas.id = 'kt-velox-fluid-bg';
    canvas.setAttribute('aria-hidden', 'true');

    const gl = canvas.getContext('webgl', {
        antialias: false,
        alpha: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: false,
        powerPreference: 'high-performance'
    });
    if (!gl) return;

    if (!document.getElementById('kt-velox-fluid-styles')) {
        const st = document.createElement('style');
        st.id = 'kt-velox-fluid-styles';
        st.textContent = `
            #kt-velox-fluid-bg {
                position: fixed !important;
                top: 0;
                left: 0;
                width: 100%;
                height: 100vh;
                height: 100lvh;
                z-index: -1 !important;
                pointer-events: none !important;
                display: block;
                transform: translateZ(0);
                backface-visibility: hidden;
                -webkit-backface-visibility: hidden;
                opacity: 0;
                transition: opacity 0.55s ease;
            }
            #kt-velox-fluid-bg.is-ready { opacity: 1; }

            html.kt-velox-bg-active { background-color: #f5f8ff !important; }
            html.dark.kt-velox-bg-active { background-color: #060913 !important; }

            html.kt-velox-bg-active body,
            html.kt-velox-bg-active body.bg-mesh,
            html.dark.kt-velox-bg-active body,
            html.dark.kt-velox-bg-active body.bg-mesh {
                background-color: transparent !important;
                background-image: none !important;
            }

            html.kt-velox-bg-active #mouse-orb-1,
            html.kt-velox-bg-active #mouse-orb-2,
            html.kt-velox-bg-active .ambient-orb,
            html.kt-velox-bg-active .ambient-orb-1,
            html.kt-velox-bg-active .ambient-orb-2,
            html.kt-velox-bg-active .ambient-orb-delayed {
                display: none !important;
            }

            html.dark.kt-velox-bg-active .real-glass,
            html.dark.kt-velox-bg-active .glass-panel {
                background: linear-gradient(145deg, rgba(16, 23, 42, 0.72) 0%, rgba(9, 13, 26, 0.82) 100%) !important;
            }
        `;
        document.head.appendChild(st);
    }

    const vertSrc = `
        attribute vec2 aPos;
        varying vec2 vUv;
        void main() {
            vUv = aPos * 0.5 + 0.5;
            gl_Position = vec4(aPos, 0.0, 1.0);
        }
    `;

    const fragSrc = `
        #ifdef GL_FRAGMENT_PRECISION_HIGH
            precision highp float;
        #else
            precision mediump float;
        #endif

        varying vec2 vUv;
        uniform float uTime;
        uniform float uDarkMix;
        uniform float uScroll;
        uniform vec2 uRes;

        float hash21(vec2 p) {
            p = fract(p * vec2(123.34, 456.21));
            p += dot(p, p + 45.32);
            return fract(p.x * p.y);
        }

        float vnoise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
            return mix(
                mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
                mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
                u.y
            );
        }

        const mat2 ROT = mat2(0.80, -0.60, 0.60, 0.80);
        float fbm3(vec2 p) {
            float v = 0.0;
            float a = 0.54;
            for (int i = 0; i < 3; i++) {
                v += a * vnoise(p);
                p = ROT * p * 2.04 + vec2(13.1, 21.7);
                a *= 0.48;
            }
            return v;
        }

        void main() {
            float aspect = uRes.x / max(uRes.y, 1.0);
            vec2 c = vUv - 0.5;
            vec2 p = aspect < 1.0 ? vec2(c.x, c.y / aspect) : vec2(c.x * aspect, c.y);

            float t = uTime * 0.22;
            vec2 sp = (p + vec2(0.0, -uScroll * 0.42)) * 1.65;

            vec2 q = vec2(
                fbm3(sp + vec2(0.0, -t * 0.65)),
                fbm3(sp + vec2(4.2, 1.8 + t * 0.50))
            );
            vec2 r = vec2(
                fbm3(sp + 2.35 * q + vec2(1.7, 9.2) + vec2(t * 0.42, -t * 0.30)),
                fbm3(sp + 2.35 * q + vec2(8.3, 2.8) + vec2(-t * 0.32, -t * 0.46))
            );

            float f = fbm3(sp + 1.95 * r);
            float fLight = fbm3(sp + 1.95 * r + vec2(-0.18, 0.18));
            float lit = clamp((f - fLight) * 2.6 + 0.52, 0.0, 1.0);

            float diagSweep = exp(-pow((p.x * 0.60 + p.y * 0.52 - sin(t * 0.5) * 0.12) / 0.84, 2.0));
            float body = smoothstep(0.32, 0.86, f * (0.60 + 0.48 * diagSweep));
            float wisp = smoothstep(0.20, 0.78, length(q - 0.5) * 1.45 + f * 0.40);

            vec3 lBase = vec3(0.961, 0.973, 1.000);
            vec3 lSky  = vec3(0.76,  0.89,  1.00);
            vec3 lBlue = vec3(0.26,  0.48,  0.98);
            vec3 lIndi = vec3(0.38,  0.40,  0.96);
            vec3 lSilk = mix(lBlue, lIndi, clamp(wisp, 0.0, 1.0));
            lSilk = mix(lSilk, vec3(0.96, 0.98, 1.0), pow(lit, 2.0) * 0.52);

            vec3 lCol = mix(lBase, lSky, clamp(wisp * 0.42, 0.0, 0.44));
            lCol = mix(lCol, lSilk, clamp(body * 0.52, 0.0, 0.62));

            vec3 dBase = vec3(0.024, 0.035, 0.075);
            vec3 dNavy = vec3(0.06,  0.14,  0.40);
            vec3 dSaph = vec3(0.14,  0.34,  0.90);
            vec3 dCyan = vec3(0.16,  0.74,  0.98);

            vec3 dSilk = mix(dNavy, dSaph, smoothstep(0.15, 0.85, body));
            dSilk += dCyan * pow(lit, 2.2) * 0.42 * body;

            vec3 dCol = mix(dBase, dNavy, clamp(wisp * 0.36, 0.0, 0.38));
            dCol = mix(dCol, dSilk, clamp(body * 0.82, 0.0, 0.88));

            vec3 col = mix(lCol, dCol, uDarkMix);

            float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
            col += (ign - 0.5) / 255.0;

            gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
        }
    `;

    function compile(type, src) {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
            gl.deleteShader(sh);
            return null;
        }
        return sh;
    }

    const vs = compile(gl.VERTEX_SHADER, vertSrc);
    const fs = compile(gl.FRAGMENT_SHADER, fragSrc);
    if (!vs || !fs) return;

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uTime    = gl.getUniformLocation(prog, 'uTime');
    const uDarkMix = gl.getUniformLocation(prog, 'uDarkMix');
    const uScroll  = gl.getUniformLocation(prog, 'uScroll');
    const uRes     = gl.getUniformLocation(prog, 'uRes');

    document.body.prepend(canvas);
    document.documentElement.classList.add('kt-velox-bg-active');

    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.innerWidth < 768;
    const renderScale = isMobile
        ? Math.min(window.devicePixelRatio || 1, 0.65)
        : Math.min(window.devicePixelRatio || 1, 1.0);

    const state = {
        darkMix: document.documentElement.classList.contains('dark') ? 1 : 0,
        targetDarkMix: document.documentElement.classList.contains('dark') ? 1 : 0,
        scrollRatio: 0,
        smoothScroll: 0,
        isHidden: document.hidden
    };

    let lastW = 0, lastH = 0;
    function sizeCanvas(force = false) {
        const w = window.innerWidth;
        const h = isMobile
            ? Math.max(window.innerHeight, window.screen ? window.screen.height : window.innerHeight)
            : window.innerHeight;
        if (!force && Math.abs(w - lastW) <= 2 && Math.abs(h - lastH) < 150) return;

        lastW = w;
        lastH = h;
        canvas.width = Math.max(1, Math.round(w * renderScale));
        canvas.height = Math.max(1, Math.round(h * renderScale));
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(uRes, w, h);
    }

    sizeCanvas(true);

    let resizeTimer = null;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => sizeCanvas(false), 180);
    }, { passive: true });
    window.addEventListener('orientationchange', () => setTimeout(() => sizeCanvas(true), 240));
    window.addEventListener('scroll', () => {
        const maxS = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        state.scrollRatio = Math.min(1, Math.max(0, (window.scrollY || 0) / maxS));
    }, { passive: true });
    document.addEventListener('visibilitychange', () => { state.isHidden = document.hidden; });

    new MutationObserver(() => {
        state.targetDarkMix = document.documentElement.classList.contains('dark') ? 1 : 0;
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    let lastMs = performance.now();
    let simTime = 0;

    function animate(now) {
        requestAnimationFrame(animate);
        if (state.isHidden) return;

        const dt = Math.min(Math.max((now - lastMs) / 1000, 0.001), 0.05);
        lastMs = now;
        if (!prefersReduced) simTime += dt;

        state.darkMix += (state.targetDarkMix - state.darkMix) * Math.min(1, dt * 6.0);
        state.smoothScroll += (state.scrollRatio - state.smoothScroll) * Math.min(1, dt * 3.5);

        gl.uniform1f(uTime, simTime);
        gl.uniform1f(uDarkMix, state.darkMix);
        gl.uniform1f(uScroll, state.smoothScroll);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    requestAnimationFrame(() => {
        canvas.classList.add('is-ready');
        requestAnimationFrame(animate);
    });
}

// ==============================================================================
// 7. SAFE AUTO-INIT
// ==============================================================================
function runInitializers() {
    ensureTailwindActive();
    initVeloxFluidBackground();
    if (window.KTUFlow && typeof window.KTUFlow.ensureCapsuleMounted === 'function') {
        window.KTUFlow.ensureCapsuleMounted();
    }
    if (window.KTULiquidGlass && typeof window.KTULiquidGlass.scanAndAttachAllPills === 'function') {
        window.KTULiquidGlass.scanAndAttachAllPills();
    }
    if (window.KTUFlow && typeof window.KTUFlow.initNoticeWatcher === 'function') {
        window.KTUFlow.initNoticeWatcher();
    }
    if (window.KTUPWA && typeof window.KTUPWA.syncInstallButtons === 'function') {
        window.KTUPWA.syncInstallButtons();
    }
    injectGlobalAd();
    initWhatsAppPopup();
    initAutoDailyCheckIn();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', runInitializers);
} else {
    runInitializers();
}
