// kt-xp.js — Registered-Only XP Engine + Site-Wide Animated XP Toast
import { ref, update, increment, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-database.js";

function getISTDate() {
    const istString = new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" });
    return new Date(istString);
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
    QUIZ_PARTICIPATE: 15,
    QUIZ_HIGH_SCORE: 25,
    DOUBT_ANSWER: 15,
    NOTES_UPLOAD_APPROVED: 50
};

// =========================================================================
// 1. SITE-WIDE LIQUID GLASS XP CELEBRATION TOAST (Auto-Injects CSS)
// =========================================================================
let xpStylesInjected = false;

function injectXPStyles() {
    if (xpStylesInjected || document.getElementById("kt-xp-toast-styles")) return;
    xpStylesInjected = true;

    const style = document.createElement("style");
    style.id = "kt-xp-toast-styles";
    style.textContent = `
        @keyframes ktXpSpringIn {
            0%   { opacity: 0; transform: translate3d(-50%, -28px, 0) scale(0.84); }
            60%  { opacity: 1; transform: translate3d(-50%, 6px, 0) scale(1.04); }
            100% { opacity: 1; transform: translate3d(-50%, 0, 0) scale(1); }
        }
        @keyframes ktXpFadeOut {
            0%   { opacity: 1; transform: translate3d(-50%, 0, 0) scale(1); }
            100% { opacity: 0; transform: translate3d(-50%, -18px, 0) scale(0.92); }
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
            top: 76px;
            left: 50%;
            transform: translate3d(-50%, 0, 0);
            z-index: 9999;
            display: flex;
            align-items: center;
            gap: 12px;
            padding: 10px 16px 10px 11px;
            border-radius: 9999px;
            background: rgba(255, 255, 255, 0.88);
            backdrop-filter: blur(22px) saturate(190%);
            -webkit-backdrop-filter: blur(22px) saturate(190%);
            border: 1.5px solid rgba(99, 102, 241, 0.35);
            box-shadow: 0 18px 40px -10px rgba(79, 70, 229, 0.32), 0 0 0 1px rgba(255, 255, 255, 0.6) inset;
            font-family: 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif;
            overflow: visible;
            cursor: pointer;
            user-select: none;
            max-width: calc(100vw - 28px);
            animation: ktXpSpringIn 0.52s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        html.dark .kt-xp-toast {
            background: rgba(15, 23, 42, 0.88);
            border-color: rgba(129, 140, 248, 0.4);
            box-shadow: 0 18px 42px -10px rgba(0, 0, 0, 0.65), 0 0 24px -4px rgba(99, 102, 241, 0.35);
        }
        .kt-xp-toast.kt-xp-leaving {
            animation: ktXpFadeOut 0.32s ease forwards;
        }
        .kt-xp-shimmer-wrap {
            position: absolute;
            inset: 0;
            border-radius: inherit;
            overflow: hidden;
            pointer-events: none;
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
            color: #64748b;
            line-height: 1.25;
            margin-top: 1px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        html.dark .kt-xp-sub { color: #94a3b8; }
        .kt-xp-spark {
            position: absolute;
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
 * Triggers the site-wide animated XP notification.
 * Clicking it takes the student to the live leaderboard.
 */
export function showXPNotification(points, label = "XP Claimed!", subtext = "Rank updated · Tap to view") {
    injectXPStyles();

    // Remove any existing XP toast so rapid claims don't stack awkwardly
    document.querySelectorAll(".kt-xp-toast").forEach(el => el.remove());

    try { navigator.vibrate?.([12, 35, 18]); } catch (_) {}

    const toast = document.createElement("div");
    toast.className = "kt-xp-toast";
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

    // Spawn 10 celebratory burst sparks around the XP pill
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

    toast.addEventListener("click", () => {
        window.location.href = "https://keralatimetable.in/leaderboard.html";
    });

    document.body.appendChild(toast);

    setTimeout(() => {
        toast.classList.add("kt-xp-leaving");
        setTimeout(() => toast.remove(), 340);
    }, 3400);
}

// =========================================================================
// 2. REGISTERED-ONLY ATOMIC XP AWARDER
// =========================================================================
/**
 * Atomically awards XP to weekly, monthly, and lifetime leaderboards.
 * Strictly blocks guests (requires registered @username + active auth).
 *
 * @param {object} db          - Firebase RTDB instance
 * @param {object} auth        - Firebase Auth instance (pass `auth` to enforce registered-only)
 * @param {object} profile     - { username, name, sem, branch, avatar }
 * @param {number} points      - Positive integer (<= 50 for client writes)
 * @param {object} [options]   - { actionKey, label, subtext, silent }
 */
export async function awardXP(db, auth, profile, points, options = {}) {
    try {
        // Hard gate: Registered & signed-in users ONLY (no guests)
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
            name: profile.name || username,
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
