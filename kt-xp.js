// kt-xp.js — Registered-Only XP Engine + XP Activity History + Streak Sync + OpenBlast Liquid Glass Toast + Cross-Subdomain Auto Daily Check-In
import { ref, update, push, increment, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-database.js";

const DAILY_CHECKIN_API_URL = "https://keralatimetable-api-proxy.keralatimetable.workers.dev/api/xp/daily-checkin";
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function getISTShiftedDate(daysOffset = 0) {
    return new Date(Date.now() + IST_OFFSET_MS + (daysOffset * 86400000));
}

export function getTodayISTKey(daysOffset = 0) {
    const d = getISTShiftedDate(daysOffset);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${day}`; // "YYYY-MM-DD"
}

export function getCurrentMonthKey(date = getISTShiftedDate()) {
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function getCurrentWeekKey(date = getISTShiftedDate()) {
    const d = new Date(Date.UTC(date.getUTCFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
    return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export const XP_REWARDS = {
    DAILY_CHECKIN: 5,
    PYQ_COMPLETE: 5,
    POLL_VOTE: 10,
    QUIZ_PARTICIPATE: 15,
    REFERRAL_SIGNUP: 15,
    DOUBT_ANSWER: 15,
    QUIZ_HIGH_SCORE: 25,
    STREAK_7_DAY: 25,
    STREAK_30_DAY: 50,
    NOTES_UPLOAD_APPROVED: 50
};

// =========================================================================
// CROSS-SUBDOMAIN COOKIE HELPERS (Prevents double XP & shares streak)
// =========================================================================
function getCookie(name) {
    const match = document.cookie.match(new RegExp("(?:^|; )" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "=([^;]*)"));
    return match ? decodeURIComponent(match[1]) : "";
}

function setCrossDomainCookie(name, value, maxAgeSeconds = 172800) {
    const isKT = location.hostname === "keralatimetable.in" || location.hostname.endsWith(".keralatimetable.in");
    const domainPart = isKT ? "; domain=.keralatimetable.in" : "";
    const securePart = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${name}=${encodeURIComponent(value)}; path=/${domainPart}; max-age=${maxAgeSeconds}; SameSite=Lax${securePart}`;
}

export function getCachedStreak(username = "") {
    const session = window.KTUFlow?.getAccountSession?.() || null;
    const handle = String(username || session?.username || "").trim().replace(/^@/, "").toLowerCase();
    if (!handle) return 0;
    let localVal = 0;
    try { localVal = Number(localStorage.getItem(`kt_xp_streak_${handle}`)) || 0; } catch (_) {}
    const cookieVal = Number(getCookie(`kt_xp_streak_${handle}`)) || 0;
    const best = Math.max(cookieVal, localVal);
    return best > 0 ? best : 0;
}

export function setCachedStreak(username, count) {
    const handle = String(username || "").trim().replace(/^@/, "").toLowerCase();
    const n = Math.max(0, Math.floor(Number(count) || 0));
    if (!handle || !n) return;
    setCrossDomainCookie(`kt_xp_streak_${handle}`, String(n), 259200);
    try { localStorage.setItem(`kt_xp_streak_${handle}`, String(n)); } catch (_) {}
    window.KTUStreak = n;
    window.dispatchEvent(new CustomEvent("ktu:streak-updated", { detail: { username: handle, streak: n } }));
}

export function computeStreakFromHistory(items = []) {
    const dateSet = new Set();
    for (const it of items) {
        const match = String(it?.detail || "").match(/\b(20\d{2}-\d{2}-\d{2})\b/);
        if (match) {
            dateSet.add(match[1]);
        } else if (it?.createdAt) {
            const d = new Date(Number(it.createdAt) + IST_OFFSET_MS);
            dateSet.add(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`);
        }
    }

    const sorted = [...dateSet].sort();
    if (!sorted.length) return { count: 0, best: 0, freezeUsedMonth: "" };

    const dayDiff = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
    let run = 1, best = 1, freezeUsedMonth = "";

    for (let i = 1; i < sorted.length; i++) {
        const diff = dayDiff(sorted[i - 1], sorted[i]);
        const currMonth = sorted[i].slice(0, 7);
        if (diff === 1) {
            run += 1;
        } else if (diff === 2 && freezeUsedMonth !== currMonth) {
            run += 1;
            freezeUsedMonth = currMonth;
        } else {
            run = 1;
        }
        if (run > best) best = run;
    }

    const today = getTodayISTKey(0);
    const gapToToday = dayDiff(sorted[sorted.length - 1], today);
    const curMonth = getCurrentMonthKey();
    const count = (gapToToday <= 1 || (gapToToday === 2 && freezeUsedMonth !== curMonth)) ? run : 0;

    return { count, best, freezeUsedMonth };
}

function triggerHaptic(type = "success") {
    try {
        if (typeof window.KTUFlow?.haptic === "function") {
            window.KTUFlow.haptic(type);
            return;
        }
        const patterns = { soft: 4, tap: 7, select: 10, success: [10, 28, 16] };
        navigator.vibrate?.(patterns[type] ?? 10);
    } catch (_) {}
}

// =========================================================================
// BOTTOM-DOCKED TRUE OPENBLAST LIQUID GLASS XP TOAST
// =========================================================================
let xpStylesInjected = false;

function injectXPStyles() {
    if (xpStylesInjected || document.getElementById("kt-xp-toast-styles")) return;
    xpStylesInjected = true;

    const style = document.createElement("style");
    style.id = "kt-xp-toast-styles";
    style.textContent = `
        @keyframes ktXpBottomIn {
            0%   { opacity: 0; transform: translateY(30px) scale(0.88); }
            60%  { opacity: 1; transform: translateY(-5px) scale(1.02); }
            100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes ktXpBottomOut {
            0%   { opacity: 1; transform: translateY(0) scale(1); }
            100% { opacity: 0; transform: translateY(24px) scale(0.92); }
        }
        @keyframes ktXpShimmer {
            0%   { transform: translateX(-140%) skewX(-20deg); }
            100% { transform: translateX(260%) skewX(-20deg); }
        }
        @keyframes ktXpBadgePop {
            0%   { transform: scale(0.6) rotate(-14deg); }
            60%  { transform: scale(1.18) rotate(6deg); }
            100% { transform: scale(1) rotate(0deg); }
        }
        @keyframes ktXpSpark {
            0%   { opacity: 1; transform: translate(0, 0) scale(1); }
            100% { opacity: 0; transform: translate(var(--tx), var(--ty)) scale(0.2); }
        }

        .kt-xp-toast,
        .kt-xp-toast.glass-pill {
            position: fixed !important;
            bottom: calc(20px + env(safe-area-inset-bottom, 0px));
            left: 0;
            right: 0;
            margin-inline: auto;
            width: max-content;
            max-width: calc(100vw - 28px);
            z-index: 9999;
            will-change: auto !important;
            isolation: auto !important;
            contain: none !important;
            display: flex;
            align-items: center;
            gap: 12px;
            padding: 10px 18px 10px 11px;
            border-radius: 9999px !important;
            border: none !important;
            font-family: 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif;
            overflow: visible;
            cursor: pointer;
            user-select: none;
            background-color: rgba(248, 250, 252, 0.56) !important;
            background-image: linear-gradient(180deg, rgba(255, 255, 255, 0.34) 0%, rgba(255, 255, 255, 0) 52%) !important;
            -webkit-backdrop-filter: blur(22px) saturate(1.9) !important;
            backdrop-filter: blur(22px) saturate(1.9) !important;
            box-shadow:
                inset 1.5px 1.5px 0 -0.5px #fffffff2,
                inset -1.5px -1.5px 0 -0.5px #fff9,
                inset 0 0 0 0.5px #00000014,
                inset 0 0 14px #fff3,
                0 16px 42px rgba(15, 23, 42, 0.16) !important;
            animation: ktXpBottomIn 0.48s cubic-bezier(0.22, 1, 0.36, 1);
        }

        .kt-xp-toast[data-liquid],
        .kt-xp-toast.glass-pill[data-liquid] {
            background-color: rgba(255, 255, 255, 0.36) !important;
            background-image: linear-gradient(180deg, rgba(255, 255, 255, 0.28) 0%, rgba(255, 255, 255, 0) 48%) !important;
            -webkit-backdrop-filter: var(--liquid-filter) blur(5px) saturate(1.85) brightness(1.04) !important;
            backdrop-filter: var(--liquid-filter) blur(5px) saturate(1.85) brightness(1.04) !important;
        }

        html.dark .kt-xp-toast,
        html.dark .kt-xp-toast.glass-pill {
            background-color: rgba(15, 23, 42, 0.62) !important;
            background-image: linear-gradient(180deg, rgba(255, 255, 255, 0.10) 0%, rgba(255, 255, 255, 0) 48%) !important;
            box-shadow:
                inset 1.5px 1.5px 0 -0.5px #fff9,
                inset -1.5px -1.5px 0 -0.5px #ffffff4d,
                inset 0 0 14px #ffffff12,
                0 20px 46px rgba(0, 0, 0, 0.65) !important;
        }
        html.dark .kt-xp-toast[data-liquid],
        html.dark .kt-xp-toast.glass-pill[data-liquid] {
            background-color: rgba(15, 23, 42, 0.48) !important;
            background-image: linear-gradient(180deg, rgba(255, 255, 255, 0.08) 0%, rgba(255, 255, 255, 0) 48%) !important;
        }

        .kt-xp-toast::before,
        .kt-xp-toast.glass-pill::before,
        .kt-xp-toast.glass-pill[data-liquid]::before {
            display: none !important;
        }

        .kt-xp-toast::after,
        .kt-xp-toast.glass-pill::after,
        .kt-xp-toast.glass-pill[data-liquid]::after {
            content: "";
            border-radius: inherit;
            pointer-events: none;
            position: absolute;
            inset: 0;
            z-index: 2;
            box-shadow:
                inset 1.5px 1.5px 0 -0.5px #fffffff2,
                inset -1.5px -1.5px 0 -0.5px #fff9,
                inset 0 0 0 0.5px #00000014,
                inset 0 0 14px #fff3 !important;
        }
        html.dark .kt-xp-toast::after,
        html.dark .kt-xp-toast.glass-pill::after,
        html.dark .kt-xp-toast.glass-pill[data-liquid]::after {
            box-shadow:
                inset 1.5px 1.5px 0 -0.5px #fff9,
                inset -1.5px -1.5px 0 -0.5px #ffffff4d,
                inset 0 0 14px #ffffff12 !important;
        }

        .kt-xp-toast.kt-xp-lifted {
            bottom: calc(86px + env(safe-area-inset-bottom, 0px));
        }
        .kt-xp-toast.kt-xp-leaving {
            animation: ktXpBottomOut 0.30s ease forwards;
        }

        .kt-xp-shimmer-wrap {
            position: absolute;
            inset: 0;
            border-radius: inherit;
            overflow: hidden;
            pointer-events: none;
            z-index: 1;
        }
        .kt-xp-shimmer-wrap::after {
            content: "";
            position: absolute;
            top: 0; left: 0;
            width: 42%; height: 100%;
            background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.65), transparent);
            animation: ktXpShimmer 1.15s ease 0.15s 1 forwards;
        }
        .kt-xp-pill {
            position: relative;
            z-index: 3;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            padding: 6px 12px;
            border-radius: 9999px;
            background: linear-gradient(135deg, #4f46e5, #8b5cf6, #ec4899);
            color: #ffffff;
            font-weight: 900;
            font-size: 13px;
            letter-spacing: -0.02em;
            box-shadow: 0 6px 16px -3px rgba(79, 70, 229, 0.55);
            animation: ktXpBadgePop 0.55s cubic-bezier(0.22, 1, 0.36, 1) 0.08s both;
            white-space: nowrap;
        }
        .kt-xp-text-wrap {
            position: relative;
            z-index: 3;
            display: flex;
            flex-direction: column;
            min-width: 0;
        }
        .kt-xp-title {
            font-size: 13px;
            font-weight: 800;
            color: #0f172a;
            line-height: 1.2;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        html.dark .kt-xp-title { color: #f8fafc; }
        .kt-xp-sub {
            font-size: 11px;
            font-weight: 600;
            color: #475569;
            line-height: 1.25;
            margin-top: 1px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        html.dark .kt-xp-sub { color: #cbd5e1; }
        .kt-xp-spark {
            position: absolute;
            z-index: 4;
            width: 7px;
            height: 7px;
            border-radius: 9999px;
            pointer-events: none;
            animation: ktXpSpark 0.72s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
    `;
    document.head.appendChild(style);
}

/**
 * Triggers the bottom-docked OpenBlast Liquid Glass XP notification + haptics.
 */
export function showXPNotification(points, label = "XP Claimed!", subtext = "Rank updated · Tap to view") {
    injectXPStyles();
    document.querySelectorAll(".kt-xp-toast").forEach(el => el.remove());

    triggerHaptic("success");

    const toast = document.createElement("div");
    toast.className = "kt-xp-toast glass-pill";

    const hasBottomDock =
        (document.getElementById("pinned-rank-dock") && !document.getElementById("pinned-rank-dock").classList.contains("hidden")) ||
        (document.getElementById("return-flow-dock") && !document.getElementById("return-flow-dock").classList.contains("hidden")) ||
        (document.getElementById("floating-points-dock") && document.getElementById("floating-points-dock").classList.contains("dock-active"));
    if (hasBottomDock) toast.classList.add("kt-xp-lifted");

    toast.setAttribute("role", "status");
    toast.innerHTML = `
        <div class="kt-xp-shimmer-wrap"></div>
        <span class="kt-xp-pill">+${Number(points)} XP</span>
        <div class="kt-xp-text-wrap">
            <span class="kt-xp-title"></span>
            <span class="kt-xp-sub"></span>
        </div>
    `;

    toast.querySelector(".kt-xp-title").textContent = label;
    toast.querySelector(".kt-xp-sub").textContent = subtext;

    const colors = ["#6366f1", "#a855f7", "#ec4899", "#10b981", "#f59e0b", "#38bdf8"];
    for (let i = 0; i < 10; i++) {
        const spark = document.createElement("span");
        spark.className = "kt-xp-spark";
        const angle = (Math.PI * 2 * i) / 10 + (Math.random() * 0.35 - 0.17);
        const dist = 34 + Math.random() * 28;
        spark.style.left = "36px";
        spark.style.top = "50%";
        spark.style.background = colors[i % colors.length];
        spark.style.setProperty("--tx", `${Math.round(Math.cos(angle) * dist)}px`);
        spark.style.setProperty("--ty", `${Math.round(Math.sin(angle) * dist)}px`);
        toast.appendChild(spark);
    }

    document.body.appendChild(toast);

    let detachLiquid = null;
    requestAnimationFrame(() => {
        if (typeof window.LiquidGlass?.attach === "function") {
            detachLiquid = window.LiquidGlass.attach(toast, { bevel: 20, depth: 22, chromatic: false });
        } else if (typeof window.KTULiquidGlass?.attachLiquidPill === "function") {
            window.KTULiquidGlass.attachLiquidPill(toast, 20, 22);
        }
    });

    toast.addEventListener("click", () => {
        triggerHaptic("select");
        window.location.href = "https://keralatimetable.in/leaderboard.html";
    });

    setTimeout(() => {
        toast.classList.add("kt-xp-leaving");
        setTimeout(() => {
            if (typeof detachLiquid === "function") detachLiquid();
            toast.remove();
        }, 320);
    }, 3600);
}

// =========================================================================
// REGISTERED-ONLY ATOMIC XP AWARDER + XP ACTIVITY HISTORY LOGGER
// =========================================================================
export async function awardXP(db, auth, profile, points, options = {}) {
    try {
        const currentUser = auth?.currentUser;
        const username = String(profile?.username || "").trim().toLowerCase();
        if (!currentUser || !username) {
            return { ok: false, guest: true };
        }

        const xp = Math.floor(Number(points) || 0);
        if (!db || xp <= 0) {
            return { ok: false, error: "Invalid database or points." };
        }

        const {
            actionKey = "",
            label = "XP Claimed!",
            subtext = `@${username} · Live rank updated`,
            detail = "",
            type = "xp", // "daily" | "notes" | "poll" | "quiz" | "pyq" | "bonus" | "xp"
            silent = false
        } = options;

        if (actionKey) {
            const storageKey = `kt_xp_done_${username}_${actionKey}`;
            if (localStorage.getItem(storageKey) === "1") {
                return { ok: true, skipped: true };
            }
        }

        const weekKey = getCurrentWeekKey();
        const monthKey = getCurrentMonthKey();

        const snapshotMeta = {
            name: profile.name || profile.displayName || username,
            sem: profile.sem || "",
            branch: profile.branch || "",
            avatar: profile.avatar || { style: "notionists", seed: username, bg: "indigo", frame: "glass" },
            updatedAt: serverTimestamp()
        };

        const streakCount = Number(profile?.streak?.count || profile?.streak) || getCachedStreak(username) || 0;

        const paths = [
            `leaderboards/lifetime/${username}`,
            `leaderboards/monthly/${monthKey}/${username}`,
            `leaderboards/weekly/${weekKey}/${username}`
        ];

        const updates = {};
        for (const basePath of paths) {
            updates[`${basePath}/xp`] = increment(xp);
            updates[`${basePath}/name`] = snapshotMeta.name;
            updates[`${basePath}/sem`] = snapshotMeta.sem;
            updates[`${basePath}/branch`] = snapshotMeta.branch;
            updates[`${basePath}/avatar`] = snapshotMeta.avatar;
            updates[`${basePath}/updatedAt`] = snapshotMeta.updatedAt;
            if (streakCount > 0) {
                updates[`${basePath}/streak`] = streakCount;
            }
        }

        const histKey = push(ref(db, `xpHistory/${username}`)).key;
        updates[`xpHistory/${username}/${histKey}`] = {
            xp,
            label: String(label).slice(0, 50),
            detail: String(detail || subtext).slice(0, 90),
            type: String(type).slice(0, 16),
            createdAt: serverTimestamp()
        };

        await update(ref(db), updates);

        if (actionKey) {
            localStorage.setItem(`kt_xp_done_${username}_${actionKey}`, "1");
        }

        if (!silent) {
            showXPNotification(xp, label, subtext);
        }

        return { ok: true, skipped: false, weekKey, monthKey, awarded: xp };
    } catch (err) {
        console.error("awardXP failed:", err);
        return { ok: false, error: err.message || "Permission denied or network error" };
    }
}

// =========================================================================
// OPTIONAL STREAK MILESTONE BONUS HELPER (7-Day & 30-Day)
// =========================================================================
export async function awardStreakMilestoneXP(db, auth, profile, streakCount) {
    const count = Number(streakCount) || 0;
    if (count === 7) {
        return awardXP(db, auth, profile, XP_REWARDS.STREAK_7_DAY, {
            actionKey: `streak_milestone_7_${getCurrentMonthKey()}`,
            label: "7-Day Streak Bonus",
            detail: "7 consecutive days active",
            type: "bonus"
        });
    }
    if (count === 30) {
        return awardXP(db, auth, profile, XP_REWARDS.STREAK_30_DAY, {
            actionKey: `streak_milestone_30_${getCurrentMonthKey()}`,
            label: "30-Day Streak Bonus",
            detail: "30 consecutive days active",
            type: "bonus"
        });
    }
    return { ok: true, skipped: true };
}

// =========================================================================
// CROSS-SUBDOMAIN AUTO DAILY CHECK-IN (Once/day across all pages & devices)
// Works on both keralatimetable.in and account.keralatimetable.in
// =========================================================================
let dailyCheckInInFlight = false;

export async function runAutoDailyCheckIn(db = null, auth = null, profile = null) {
    const session = window.KTUFlow?.getAccountSession?.() || null;
    const uid = String(profile?.uid || auth?.currentUser?.uid || session?.uid || "").trim();
    const username = String(profile?.username || session?.username || "").trim().replace(/^@/, "").toLowerCase();

    if (!uid || !username) return { ok: false, guest: true };

    const cachedStreak = getCachedStreak(username);
    if (cachedStreak > 0) {
        window.KTUStreak = cachedStreak;
        window.dispatchEvent(new CustomEvent("ktu:streak-updated", { detail: { username, streak: cachedStreak } }));
    }

    const todayKey = getTodayISTKey();
    const cookieName = `kt_xp_checkin_${username}`;
    const localDoneKey = `kt_xp_done_${username}_checkin_${todayKey}`;

    if (dailyCheckInInFlight || getCookie(cookieName) === todayKey || localStorage.getItem(localDoneKey) === "1") {
        return { ok: true, skipped: true, streak: cachedStreak };
    }

    dailyCheckInInFlight = true;
    try {
        const res = await fetch(DAILY_CHECKIN_API_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ uid, username })
        });
        const data = await res.json().catch(() => ({}));

        if (res.ok && (data.ok || data.already_claimed)) {
            setCrossDomainCookie(cookieName, todayKey, 172800);
            try { localStorage.setItem(localDoneKey, "1"); } catch (_) {}

            const streak = Number(data.streak) || cachedStreak || 1;
            setCachedStreak(username, streak);

            if (data.ok) {
                const awarded = Number(data.xp) || XP_REWARDS.DAILY_CHECKIN;
                const freezeNote = data.freezeTriggered ? " · Freeze used" : "";
                showXPNotification(
                    awarded,
                    `Daily Visit Bonus · ${streak}-Day Streak`,
                    `@${username}${freezeNote} · Tap to view rank`
                );
                return { ok: true, skipped: false, awarded, streak };
            }
            return { ok: true, skipped: true, streak };
        }

        return { ok: false, error: data.detail || "Daily check-in request failed" };
    } catch (err) {
        console.error("runAutoDailyCheckIn failed:", err);
        return { ok: false, error: err.message || "Network error" };
    } finally {
        dailyCheckInInFlight = false;
    }
}
