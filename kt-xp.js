// kt-xp.js — Registered-Only XP Engine + XP Activity History + Bottom OpenBlast Liquid Glass Toast + Auto Daily Check-In
import { ref, update, push, increment, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-database.js";

function getISTDate() {
    const istString = new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" });
    return new Date(istString);
}

export function getTodayISTKey() {
    return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }); // "YYYY-MM-DD"
}

export function getCurrentMonthKey(date = getISTDate()) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function getCurrentWeekKey(date = getISTDate()) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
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
    QUIZ_HIGH_SCORE: 25,
    DOUBT_ANSWER: 15,
    NOTES_UPLOAD_APPROVED: 50
};

// =========================================================================
// CROSS-SUBDOMAIN COOKIE HELPERS (Prevents double XP across subdomains)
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
// BOTTOM-DOCKED OPENBLAST LIQUID GLASS XP TOAST
// =========================================================================
let xpStylesInjected = false;

function injectXPStyles() {
    if (xpStylesInjected || document.getElementById("kt-xp-toast-styles")) return;
    xpStylesInjected = true;

    const style = document.createElement("style");
    style.id = "kt-xp-toast-styles";
    style.textContent = `
        :root {
            --glassMaterialBackground: rgba(248, 250, 252, 0.62);
            --glassMaterialShadowColor: rgba(15, 23, 42, 0.14);
        }
        html.dark, [data-appearance="dark"] {
            --glassMaterialBackground: rgba(38, 38, 40, 0.65);
            --glassMaterialShadowColor: rgba(0, 0, 0, 0.55);
        }

        @keyframes ktXpBottomIn {
            0%   { opacity: 0; transform: translate3d(-50%, 34px, 0) scale(0.86); }
            60%  { opacity: 1; transform: translate3d(-50%, -6px, 0) scale(1.03); }
            100% { opacity: 1; transform: translate3d(-50%, 0, 0) scale(1); }
        }
        @keyframes ktXpBottomOut {
            0%   { opacity: 1; transform: translate3d(-50%, 0, 0) scale(1); }
            100% { opacity: 0; transform: translate3d(-50%, 26px, 0) scale(0.92); }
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

        .kt-xp-toast {
            position: fixed;
            bottom: calc(20px + env(safe-area-inset-bottom, 0px));
            left: 50%;
            transform: translate3d(-50%, 0, 0);
            z-index: 9999;
            isolation: isolate;
            display: flex;
            align-items: center;
            gap: 12px;
            padding: 10px 18px 10px 11px;
            border-radius: 9999px;
            font-family: 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif;
            overflow: visible;
            cursor: pointer;
            user-select: none;
            max-width: calc(100vw - 28px);
            animation: ktXpBottomIn 0.52s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .kt-xp-toast.kt-xp-lifted {
            bottom: calc(86px + env(safe-area-inset-bottom, 0px));
        }
        .kt-xp-toast.kt-xp-leaving {
            animation: ktXpBottomOut 0.32s ease forwards;
        }

        /* OpenBlast Liquid Glass Fallback + Active State */
        .kt-xp-toast::before,
        .kt-xp-toast::after {
            content: "";
            border-radius: inherit;
            pointer-events: none;
            position: absolute;
            inset: 0;
        }
        .kt-xp-toast::before {
            z-index: -1;
            background-color: var(--glassMaterialBackground);
            -webkit-backdrop-filter: saturate(1.9) blur(28px);
            backdrop-filter: saturate(1.9) blur(28px);
            box-shadow: 0 16px 44px var(--glassMaterialShadowColor);
            background-image: linear-gradient(#ffffff14, #0000 55%);
        }
        .kt-xp-toast[data-liquid]::before {
            -webkit-backdrop-filter: var(--liquid-filter) blur(5px) saturate(1.8) brightness(1.04) !important;
            backdrop-filter: var(--liquid-filter) blur(5px) saturate(1.8) brightness(1.04) !important;
            background-color: color-mix(in srgb, var(--glassMaterialBackground) 52%, transparent) !important;
            background-image: linear-gradient(#ffffff1a, #0000 45%) !important;
            box-shadow: 0 16px 44px var(--glassMaterialShadowColor) !important;
        }
        .kt-xp-toast::after,
        .kt-xp-toast[data-liquid]::after {
            z-index: 2;
            box-shadow:
                inset 1.5px 1.5px 0 -0.5px #fffffff2,
                inset -1.5px -1.5px 0 -0.5px #fff9,
                inset 0 0 0 0.5px #00000014,
                inset 0 0 14px #fff3 !important;
        }
        html.dark .kt-xp-toast::after,
        html.dark .kt-xp-toast[data-liquid]::after {
            box-shadow:
                inset 1.5px 1.5px 0 -0.5px #fff9,
                inset -1.5px -1.5px 0 -0.5px #ffffff4d,
                inset 0 0 14px #ffffff12 !important;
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

    // Auto-lift above bottom docks (e.g., leaderboard pinned rank bar or return dock)
    const hasBottomDock =
        (document.getElementById("pinned-rank-dock") && !document.getElementById("pinned-rank-dock").classList.contains("hidden")) ||
        (document.getElementById("return-flow-dock") && !document.getElementById("return-flow-dock").classList.contains("hidden"));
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

    // 10 celebratory burst sparks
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

    // Attach OpenBlast Liquid Glass refraction if engine is available on the page
    let detachLiquid = null;
    if (typeof window.LiquidGlass?.attach === "function") {
        detachLiquid = window.LiquidGlass.attach(toast, { bevel: 18, depth: 18, chromatic: false });
    } else if (typeof window.KTULiquidGlass?.attachLiquidPill === "function") {
        window.KTULiquidGlass.attachLiquidPill(toast, 18, 18);
    }

    toast.addEventListener("click", () => {
        triggerHaptic("select");
        window.location.href = "https://keralatimetable.in/leaderboard.html";
    });

    setTimeout(() => {
        toast.classList.add("kt-xp-leaving");
        setTimeout(() => {
            if (typeof detachLiquid === "function") detachLiquid();
            toast.remove();
        }, 340);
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
        }

        // Append chronological entry to public read-only xpHistory/{username}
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
// AUTOMATIC DAILY CHECK-IN (Called by components.js on first visit/day)
// =========================================================================
let dailyCheckInInFlight = false;

export async function runAutoDailyCheckIn(db, auth, profile) {
    const username = String(profile?.username || "").trim().toLowerCase();
    if (!auth?.currentUser || !username) return { ok: false, guest: true };

    const todayKey = getTodayISTKey();
    const cookieName = `kt_xp_checkin_${username}`;

    // Prevent double claim across tabs/subdomains or slow connections
    if (dailyCheckInInFlight || getCookie(cookieName) === todayKey) {
        return { ok: true, skipped: true };
    }

    dailyCheckInInFlight = true;
    try {
        const res = await awardXP(db, auth, profile, XP_REWARDS.DAILY_CHECKIN, {
            actionKey: `checkin_${todayKey}`,
            type: "daily",
            label: "Daily Visit Bonus",
            detail: "First visit of the day",
            subtext: `@${username} · Tap to see your live rank`
        });

        if (res.ok) {
            setCrossDomainCookie(cookieName, todayKey, 172800);
        }
        return res;
    } finally {
        dailyCheckInInFlight = false;
    }
}
