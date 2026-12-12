// kt-xp.js — Atomic Weekly / Monthly / Lifetime XP Engine for Kerala Timetable
import { ref, update, increment, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-database.js";

/**
 * Returns current date components in IST (Asia/Kolkata)
 * so weekly/monthly resets happen at 12:00 AM IST.
 */
function getISTDate() {
    const now = new Date();
    const istString = now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" });
    return new Date(istString);
}

/**
 * Current Month key: "YYYY-MM" (e.g., "2026-12")
 */
export function getCurrentMonthKey(date = getISTDate()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    return `${y}-${m}`;
}

/**
 * Current ISO Week key: "YYYY-Www" (e.g., "2026-W50")
 * Weeks start on Monday 00:00 IST.
 */
export function getCurrentWeekKey(date = getISTDate()) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7; // Make Sunday = 7
    d.setUTCDate(d.getUTCDate() + 4 - dayNum); // Nearest Thursday decides the ISO year
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
    return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

/**
 * Standard XP weights — keeps scoring consistent across all pages.
 */
export const XP_REWARDS = {
    DAILY_CHECKIN: 5,
    PYQ_COMPLETE: 5,
    QUIZ_PARTICIPATE: 15,
    QUIZ_HIGH_SCORE: 25,
    DOUBT_ANSWER: 15,
    NOTES_UPLOAD_APPROVED: 50
};

/**
 * Atomically awards XP to weekly, monthly, and lifetime leaderboards.
 *
 * @param {object} db        - Firebase RTDB instance (from getDatabase(app))
 * @param {object} profile   - { username, name, sem, branch, avatar }
 * @param {number} points    - Positive integer (client rules cap at <= 50 per call)
 * @param {string} [actionKey] - Optional unique key (e.g., "checkin_2026-12-12") to prevent duplicate local triggers
 * @returns {Promise<{ok: boolean, skipped?: boolean, weekKey?: string, monthKey?: string, error?: string}>}
 */
export async function awardXP(db, profile, points, actionKey = "") {
    try {
        const username = String(profile?.username || "").trim().toLowerCase();
        const xp = Math.floor(Number(points) || 0);

        if (!db || !username || xp <= 0) {
            return { ok: false, error: "Invalid database, username, or points." };
        }

        // Optional local dedupe guard (e.g. prevent double-clicking daily check-in)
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

        // Build single atomic multi-path update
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

        return { ok: true, skipped: false, weekKey, monthKey, awarded: xp };
    } catch (err) {
        console.error("awardXP failed:", err);
        return { ok: false, error: err.message || "Permission denied or network error" };
    }
}
