const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DATA_PATH = path.join(ROOT, 'data', 'notes.json');
const SITE_URL = 'https://keralatimetable.in';
const ALL_SEMS = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8'];

const esc = (str = '') =>
    String(str).replace(/[&<>"']/g, m => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));

const escJson = (obj) => JSON.stringify(obj, null, 2).replace(/<\/script>/gi, '<\\/script>');

function ensureDir(dir) {
    fs.mkdirSync(dir, { recursive: true });
}

function getSubjectUrl(s) {
    return `/KTU/${s.branch}/${s.sem}/notes/${s.code}.html`;
}

// ============================================================================
// 1. SUBJECT PAGE GENERATOR (KTU/{branch}/{sem}/notes/{code}.html)
// ============================================================================
function renderSubjectPage(s, branchesMap) {
    const code = s.code.toUpperCase();
    const sem = s.sem.toUpperCase();
    const scheme = s.scheme || '2024';
    const credits = s.credits || 4;
    const icon = s.icon || 'fa-book-open';
    const branchInfo = branchesMap[s.branch] || { name: s.branch, short: s.branch };
    const relUrl = getSubjectUrl(s);
    const canonical = `${SITE_URL}${relUrl}`;
    const pageTitle = `KTU ${code} ${sem} ${s.title} Notes PDF Download`;
    const modNumbers = (s.modules || []).map(m => m.number).join(', ');
    const metaDesc = `Download comprehensive KTU ${sem} ${s.title} (${code}) notes PDF. Direct, wait-free downloads for Modules ${modNumbers || '1–5'} under the ${scheme} Scheme.`;

    const keywords = (s.keywords && s.keywords.length)
        ? s.keywords
        : [
            `${sem.toLowerCase()} ${s.title.toLowerCase()} ${code.toLowerCase()} notes ktu`,
            `ktu ${s.title.toLowerCase()} ${sem.toLowerCase()} notes pdf`,
            `${code.toLowerCase()} notes ktu ${scheme} scheme`,
            `ktu ${s.branch.toLowerCase()} ${sem.toLowerCase()} notes`
        ];

    const faqs = (s.faqs && s.faqs.length)
        ? s.faqs
        : [
            {
                q: `What is included in these ${code} ${s.title} PDFs?`,
                a: `Each module PDF is structured according to the official KTU ${sem} ${code} (${scheme} Scheme) syllabus with clear explanations, diagrams, and exam-focused highlights.`
            },
            {
                q: 'Are these direct PDF links without ads or waiting timers?',
                a: 'Yes! We provide direct Google Drive links with zero wait time, popup ads, or forced redirects for a fast study experience on mobile and desktop.'
            }
        ];

    const modulesHTML = (s.modules || []).map(m => {
        const hasUrl = Boolean(m.url && m.url.trim());
        const topicsHTML = (m.topics || []).length
            ? `<div class="flex flex-wrap gap-1.5 mb-5">
                ${m.topics.map(t => `<span class="inner-glass text-[10px] sm:text-[11px] font-semibold text-slate-600 dark:text-slate-300 px-2.5 py-1 rounded-lg">${esc(t)}</span>`).join('')}
               </div>`
            : '';

        const pagesHTML = m.pages
            ? `<div class="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-300 inner-glass px-2.5 py-0.5 rounded-md">
                    <i class="far fa-file-pdf text-rose-500"></i><span>${esc(m.pages)} Pages</span>
               </div>`
            : '';

        const btnHTML = hasUrl
            ? `<a href="${esc(m.url)}" target="_blank" rel="noopener" class="btn-download-primary font-bold text-xs sm:text-sm py-3.5 px-4 rounded-xl transition-all active:scale-[0.98] flex items-center justify-center gap-2 w-full">
                    <i class="fas fa-file-download"></i> Download Module ${esc(m.number)} PDF
               </a>`
            : `<button type="button" disabled class="inner-glass text-slate-400 font-bold text-xs sm:text-sm py-3.5 px-4 rounded-xl flex items-center justify-center gap-2 w-full cursor-not-allowed opacity-70">
                    <i class="fas fa-clock"></i> Module ${esc(m.number)} Coming Soon
               </button>`;

        return `
                    <!-- MODULE ${esc(m.number)} -->
                    <div class="module-card ${hasUrl ? 'active' : 'opacity-80'} hybrid-card rounded-2xl p-5 sm:p-6 flex flex-col justify-between">
                        <div>
                            <div class="flex items-center justify-between gap-2 mb-3">
                                <span class="text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-500/20 px-3 py-1 rounded-lg border border-indigo-100 dark:border-indigo-400/30">
                                    Module ${esc(m.number)}
                                </span>
                                ${pagesHTML}
                            </div>
                            <h3 class="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white mb-2 leading-snug">
                                ${esc(m.title)}
                            </h3>
                            <p class="text-slate-500 dark:text-slate-300 text-xs sm:text-sm leading-relaxed mb-4">
                                ${esc(m.description || '')}
                            </p>
                            ${topicsHTML}
                        </div>
                        ${btnHTML}
                    </div>`;
    }).join('\n');

    const shareText = encodeURIComponent(`🚨 *KTU ${sem} ${s.title} (${code}) Notes* \nDownload wait-free module PDFs here: ${canonical}`);

    const contributorHTML = (s.contributor && s.contributor.name)
        ? `
                <!-- Contributor Spotlight -->
                <div class="mb-8 real-glass rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
                    <div class="flex flex-col sm:flex-row items-center gap-3.5">
                        <div class="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-500/20 text-rose-500 border border-rose-100 dark:border-rose-400/30 flex items-center justify-center shadow-sm flex-shrink-0">
                            <i class="fas fa-heart text-lg"></i>
                        </div>
                        <div>
                            <span class="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-500/20 px-2.5 py-0.5 rounded-full border border-indigo-100 dark:border-indigo-400/30 inline-block mb-1">
                                Contributor Spotlight
                            </span>
                            <h3 class="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                                Special Thanks to ${esc(s.contributor.name)}
                            </h3>
                            <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-300 font-medium">
                                ${s.contributor.college ? `<i class="fas fa-university text-indigo-500 mr-1"></i> ${esc(s.contributor.college)} — ` : ''}${esc(s.contributor.note || 'for creating and sharing these exam-oriented notes.')}
                            </p>
                        </div>
                    </div>
                    <a href="https://api.whatsapp.com/send?text=${shareText}" target="_blank" rel="noopener" class="bg-[#25D366] hover:bg-[#20bd5a] text-white text-xs sm:text-sm font-bold py-3.5 px-5 rounded-xl transition-all active:scale-95 inline-flex items-center justify-center gap-2 shadow-md flex-shrink-0 w-full sm:w-auto">
                        <i class="fas fa-share-alt"></i> Share with Classmates
                    </a>
                </div>`
        : `
                <!-- Quick Share Bar -->
                <div class="mb-8 real-glass rounded-2xl p-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
                    <p class="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200">
                        <i class="fas fa-share-nodes text-indigo-500 mr-1.5"></i> Found these ${esc(code)} notes helpful? Share with your class group!
                    </p>
                    <a href="https://api.whatsapp.com/send?text=${shareText}" target="_blank" rel="noopener" class="bg-[#25D366] hover:bg-[#20bd5a] text-white text-xs font-extrabold py-2.5 px-5 rounded-xl transition-all active:scale-95 inline-flex items-center justify-center gap-2 shadow-md shrink-0 w-full sm:w-auto">
                        <i class="fab fa-whatsapp text-sm"></i> Share on WhatsApp
                    </a>
                </div>`;

    const faqsHTML = faqs.map((f, idx) => `
                        <details class="group inner-glass rounded-xl p-4 cursor-pointer"${idx === 0 ? ' open' : ''}>
                            <summary class="flex items-center justify-between font-bold text-slate-800 dark:text-white text-xs sm:text-sm">
                                <span>${esc(f.q)}</span>
                                <i class="fas fa-chevron-down text-xs text-slate-400 transition-transform group-open:rotate-180 ml-2"></i>
                            </summary>
                            <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-300 mt-2.5 leading-relaxed">
                                ${esc(f.a)}
                            </p>
                        </details>`).join('\n');

    const schema = {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: `KTU ${code} ${sem} ${s.title} Notes`,
        url: canonical,
        description: metaDesc,
        publisher: { '@type': 'Organization', name: 'Kerala Timetable' }
    };

    const backHref = s.branch === 'CC' ? '/notes.html' : `/KTU/${s.branch}/${sem}/notes/index.html`;
    const backLabel = s.branch === 'CC' ? 'Browse All Subjects' : `Back to ${branchInfo.short} ${sem}`;

    return `<!DOCTYPE html>
<html lang="en" class="scroll-smooth">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5.0, viewport-fit=cover">
    <meta name="google-site-verification" content="cPHgzg8741NBFQ5HszgVIPA3EMrKJLlj7IHcyLGM2Lo" />
    <meta name="theme-color" content="#eef2ff">

    <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-7313827303298932" crossorigin="anonymous"></script>

    <title>${esc(pageTitle)}</title>
    <link rel="canonical" href="${esc(canonical)}" />
    <meta name="description" content="${esc(metaDesc)}">
    <meta name="keywords" content="${esc(keywords.join(', '))}">
    <meta name="robots" content="index, follow">

    <script src="/tailwind-local.js"
            onload="if(window.tailwind) tailwind.config = { darkMode: 'class' };"
            onerror="this.onerror=null;this.src='https://cdn.tailwindcss.com';"></script>
    <script>if (window.tailwind) tailwind.config = { darkMode: 'class' };</script>
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800;900&family=Fira+Code:wght@600;700&display=swap" rel="stylesheet">

    <style>
        body { font-family: 'Plus Jakarta Sans', sans-serif; -webkit-tap-highlight-color: transparent; }
        .font-mono-code { font-family: 'Fira Code', monospace; }
        .bg-mesh {
            background-color: #f1f5fb;
            background-image:
                radial-gradient(at 15% 15%, hsla(225, 100%, 78%, 0.24) 0px, transparent 50%),
                radial-gradient(at 85% 10%, hsla(192, 100%, 68%, 0.20) 0px, transparent 50%),
                radial-gradient(at 50% 60%, hsla(255, 100%, 84%, 0.16) 0px, transparent 55%);
        }
        .btn-download-primary {
            background: linear-gradient(135deg, #2563eb 0%, #4f46e5 100%) !important;
            color: #ffffff !important;
            border: 1px solid rgba(255, 255, 255, 0.22) !important;
            box-shadow: 0 8px 20px -4px rgba(37, 99, 235, 0.35), inset 0 1px 1px 0 rgba(255, 255, 255, 0.3) !important;
        }
        .btn-download-primary:hover {
            background: linear-gradient(135deg, #1d4ed8 0%, #4338ca 100%) !important;
            box-shadow: 0 12px 24px -4px rgba(37, 99, 235, 0.48) !important;
        }
        details > summary { list-style: none; }
        details > summary::-webkit-details-marker { display: none; }
        @keyframes fadeUp { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
        .animate-fade-up { animation: fadeUp 0.48s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
    </style>

    <script type="application/ld+json">
${escJson(schema)}
    </script>

    <link rel="icon" href="/favicon.png" type="image/png">
    <meta property="og:site_name" content="Kerala Timetable">
    <meta property="og:title" content="${esc(pageTitle)}">
    <meta property="og:description" content="${esc(metaDesc)}">
    <meta property="og:url" content="${esc(canonical)}">
    <meta property="og:image" content="${SITE_URL}/social-preview.png">
    <meta property="og:type" content="website">
</head>

<body class="bg-mesh text-slate-800 dark:text-slate-100 antialiased flex flex-col min-h-screen relative overflow-x-hidden">
    <div id="navigation-container" class="w-full z-50 sticky top-0"></div>
    <div id="coloros-live-capsule"></div>

    <main class="flex-grow max-w-4xl mx-auto px-3.5 sm:px-6 py-6 sm:py-10 w-full relative z-10 animate-fade-up">
        <div class="glass-panel rounded-3xl sm:rounded-[32px] p-5 sm:p-8 md:p-10 w-full relative overflow-hidden">
            <div class="relative z-10">

                <!-- Top Navigation -->
                <div class="flex flex-wrap items-center justify-between gap-2 mb-5">
                    <a href="${esc(backHref)}" class="inner-glass inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-200 hover:text-indigo-600 px-3.5 py-2 rounded-full transition-all active:scale-95 group">
                        <i class="fas fa-arrow-left transform group-hover:-translate-x-0.5 transition-transform text-xs text-indigo-500"></i>
                        ${esc(backLabel)}
                    </a>
                    <a href="/pyq/?q=${encodeURIComponent(code)}" class="inner-glass inline-flex items-center gap-1.5 text-xs font-extrabold text-indigo-600 dark:text-indigo-300 px-3.5 py-2 rounded-full transition-all active:scale-95">
                        <i class="fas fa-file-pdf text-[11px]"></i> ${esc(code)} PYQs
                    </a>
                </div>

                <!-- Hero Header -->
                <div class="text-center mb-7 sm:mb-9">
                    <div class="inline-flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16 bg-indigo-50 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300 rounded-2xl mb-4 shadow-sm border border-indigo-100 dark:border-indigo-400/30">
                        <i class="fas ${esc(icon)} text-2xl"></i>
                    </div>
                    <h1 class="text-2xl sm:text-3xl md:text-4xl font-black text-slate-900 dark:text-white mb-2.5 tracking-tight leading-tight">
                        KTU ${esc(sem)} ${esc(s.title)} Notes
                    </h1>
                    <p class="text-slate-500 dark:text-slate-300 font-medium text-xs sm:text-sm md:text-base max-w-2xl mx-auto mb-4">
                        ${esc(s.subtitle || `${sem} B.Tech (${branchInfo.short}) • Syllabus-Oriented Study Notes & Exam PDFs`)}
                    </p>

                    <div class="flex flex-wrap items-center justify-center gap-2">
                        <span class="inner-glass text-slate-700 dark:text-slate-200 text-[11px] sm:text-xs font-bold font-mono-code px-3 py-1.5 rounded-xl flex items-center gap-1.5">
                            <i class="fas fa-hashtag text-indigo-500"></i> ${esc(code)}
                        </span>
                        <span class="inner-glass text-slate-700 dark:text-slate-200 text-[11px] sm:text-xs font-bold px-3 py-1.5 rounded-xl flex items-center gap-1.5">
                            <i class="fas fa-award text-amber-500"></i> ${esc(credits)} Credits
                        </span>
                        <span class="inner-glass text-slate-700 dark:text-slate-200 text-[11px] sm:text-xs font-bold px-3 py-1.5 rounded-xl flex items-center gap-1.5">
                            <i class="fas fa-check-circle text-indigo-500"></i> ${esc(scheme)} Scheme
                        </span>
                        <span class="inner-glass text-slate-700 dark:text-slate-200 text-[11px] sm:text-xs font-bold px-3 py-1.5 rounded-xl flex items-center gap-1.5">
                            <i class="fas fa-bolt text-emerald-500"></i> Direct PDF
                        </span>
                    </div>
                </div>

                <!-- WhatsApp Channel Banner -->
                <a href="https://whatsapp.com/channel/0029Vb7zhxw5vKABedfmht0D" target="_blank" rel="noopener" class="w-full mx-auto mb-8 real-glass glass-panel-hover text-slate-800 dark:text-white p-4 sm:px-6 rounded-2xl transition-all flex items-center justify-between gap-3.5 active:scale-[0.99] group">
                    <div class="flex items-center gap-3.5">
                        <div class="bg-[#25D366] text-white w-11 h-11 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center shadow-md group-hover:scale-105 transition-transform duration-300 flex-shrink-0">
                            <i class="fab fa-whatsapp text-2xl"></i>
                        </div>
                        <div class="flex flex-col text-left">
                            <span class="text-sm sm:text-base font-black text-slate-900 dark:text-white">Join our KTU WhatsApp Channel</span>
                            <span class="text-[11px] sm:text-xs font-bold text-slate-500 dark:text-slate-400">Get solved question papers, formula sheets &amp; instant alerts</span>
                        </div>
                    </div>
                    <div class="w-8 h-8 rounded-full bg-emerald-50 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 border border-emerald-100 dark:border-emerald-400/30 flex items-center justify-center flex-shrink-0 group-hover:bg-[#25D366] group-hover:text-white transition-colors">
                        <i class="fas fa-chevron-right text-xs"></i>
                    </div>
                </a>

                <!-- Modules Grid (.module-card preserved for components.js ad injector) -->
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 mb-8">
${modulesHTML}
                </div>

${contributorHTML}

                <!-- Interactive FAQ Accordion -->
                <div class="text-left mb-8">
                    <h3 class="text-base sm:text-lg font-black text-slate-900 dark:text-white mb-3.5 flex items-center gap-2">
                        <i class="fas fa-question-circle text-indigo-600"></i> Frequently Asked Questions
                    </h3>
                    <div class="space-y-2.5">
${faqsHTML}
                    </div>
                </div>

                <!-- SEO Keywords -->
                <div class="pt-6 border-t border-slate-200/60 dark:border-white/10 text-left">
                    <h3 class="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-3">Related Topics &amp; Searches</h3>
                    <div class="flex flex-wrap gap-1.5 sm:gap-2">
                        ${keywords.map(k => `<span class="inner-glass text-slate-500 dark:text-slate-400 text-[10px] sm:text-[11px] font-semibold px-3 py-1.5 rounded-lg">${esc(k)}</span>`).join('\n                        ')}
                    </div>
                </div>
            </div>
        </div>
    </main>

    <footer class="w-full max-w-4xl mx-auto px-4 pb-8 relative z-10">
        <div id="note-footer-pill" class="glass-pill rounded-[1.75rem] sm:rounded-full px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-3">
            <p class="text-xs font-medium text-slate-600 dark:text-slate-300">Kerala Timetable • Independent KTU Student Hub</p>
            <div class="flex items-center gap-4 text-xs font-bold">
                <a href="/about.html" class="text-indigo-600 dark:text-indigo-400 hover:underline">About Us</a>
                <a href="/upload-notes/" class="text-emerald-600 dark:text-emerald-400 hover:underline">Upload Notes (+50 XP)</a>
                <a href="https://keralatimetable.stck.me/profile" target="_blank" rel="noopener" class="text-slate-500 dark:text-slate-400 hover:text-indigo-600">Support Us</a>
            </div>
        </div>
    </footer>

    <script src="/components.js?v=26"></script>
    <script>
        if (typeof loadNavigation === 'function') loadNavigation('notes', '/', false);
        document.addEventListener('DOMContentLoaded', () => {
            window.KTULiquidGlass?.attachLiquidPill?.(document.getElementById('note-footer-pill'), 18, 18);
        });
    </script>
</body>
</html>`;
}

// ============================================================================
// 2. SEMESTER INDEX GENERATOR (KTU/{branch}/{sem}/notes/index.html)
// ============================================================================
function renderSemesterIndex(branchKey, branchInfo, sem, subjects) {
    const canonical = `${SITE_URL}/KTU/${branchKey}/${sem}/notes/index.html`;
    const title = `KTU ${branchInfo.short} ${sem} Notes 2024 Scheme | PDF Download`;
    const desc = `Download all KTU ${branchInfo.name} (${branchInfo.short}) ${sem} B.Tech study notes PDFs under the 2024 Scheme.`;

    const cardsHTML = subjects.map(s => {
        const modCount = (s.modules || []).filter(m => m.url && m.url.trim()).length;
        const totalMods = (s.modules || []).length;
        return `
                <a href="${esc(getSubjectUrl(s))}" data-search="${esc((s.code + ' ' + s.title).toLowerCase())}"
                   class="subject-item hybrid-card rounded-2xl p-5 flex flex-col justify-between gap-4 group">
                    <div>
                        <div class="flex items-center justify-between gap-2 mb-3">
                            <span class="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300 text-[11px] font-black font-mono-code">
                                ${esc(s.code.toUpperCase())}
                            </span>
                            <span class="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                                <i class="fas fa-file-pdf"></i> ${modCount}/${totalMods} Modules
                            </span>
                        </div>
                        <h2 class="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white group-hover:text-indigo-600 transition-colors leading-snug">
                            ${esc(s.title)}
                        </h2>
                        <p class="text-xs text-slate-500 dark:text-slate-400 mt-1.5 font-medium">
                            ${esc(s.credits || 4)} Credits • ${esc(s.scheme || '2024')} Scheme${s.contributor?.name ? ` • by ${esc(s.contributor.name)}` : ''}
                        </p>
                    </div>
                    <div class="flex items-center justify-between pt-3 border-t border-slate-200/60 dark:border-white/10 text-xs font-extrabold text-indigo-600 dark:text-indigo-400">
                        <span>Open Module PDFs</span>
                        <i class="fas fa-arrow-right text-[10px] group-hover:translate-x-1 transition-transform"></i>
                    </div>
                </a>`;
    }).join('\n');

    return `<!DOCTYPE html>
<html lang="en" class="scroll-smooth">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5.0, viewport-fit=cover">
    <meta name="theme-color" content="#eef2ff">
    <title>${esc(title)}</title>
    <link rel="canonical" href="${esc(canonical)}" />
    <meta name="description" content="${esc(desc)}">
    <meta name="robots" content="index, follow">

    <script src="/tailwind-local.js"
            onload="if(window.tailwind) tailwind.config = { darkMode: 'class' };"
            onerror="this.onerror=null;this.src='https://cdn.tailwindcss.com';"></script>
    <script>if (window.tailwind) tailwind.config = { darkMode: 'class' };</script>
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800;900&family=Fira+Code:wght@600;700&display=swap" rel="stylesheet">
    <link rel="icon" href="/favicon.png" type="image/png">
    <style>
        body { font-family: 'Plus Jakarta Sans', sans-serif; }
        .font-mono-code { font-family: 'Fira Code', monospace; }
        @keyframes fadeUp { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
        .animate-fade-up { animation: fadeUp 0.45s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
    </style>
</head>
<body class="bg-mesh text-slate-800 dark:text-slate-100 antialiased flex flex-col min-h-screen relative overflow-x-hidden">
    <div id="navigation-container" class="w-full z-50 sticky top-0"></div>
    <div id="coloros-live-capsule"></div>

    <main class="flex-grow w-full max-w-5xl mx-auto px-4 pt-7 sm:pt-10 pb-20 relative z-10 animate-fade-up space-y-6">
        <div class="flex items-center flex-wrap text-xs font-bold text-slate-400 uppercase tracking-wider gap-2">
            <a href="/notes.html" class="hover:text-indigo-600 transition-colors">Notes Hub</a>
            <i class="fas fa-chevron-right text-[8px]"></i>
            <a href="/KTU/${esc(branchKey)}/notes.html" class="hover:text-indigo-600 transition-colors">${esc(branchInfo.short)}</a>
            <i class="fas fa-chevron-right text-[8px]"></i>
            <span class="text-indigo-600 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-500/20 px-2.5 py-0.5 rounded-full">${esc(sem)}</span>
        </div>

        <div class="glass-panel rounded-[2rem] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div class="flex items-center gap-4">
                <div class="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white flex items-center justify-center text-xl shadow-md shrink-0">
                    <i class="fas ${esc(branchInfo.icon || 'fa-folder-open')}"></i>
                </div>
                <div>
                    <h1 class="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">${esc(branchInfo.short)} ${esc(sem)} Notes</h1>
                    <p class="text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400 mt-0.5">${esc(branchInfo.name)} • ${subjects.length} ${subjects.length === 1 ? 'Subject' : 'Subjects'} Available</p>
                </div>
            </div>
            <div class="relative w-full md:w-64">
                <i class="fas fa-search absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
                <input id="sem-search" type="search" placeholder="Filter by code or name..."
                       class="glass-input inner-glass w-full pl-9 pr-3.5 py-2.5 rounded-xl text-xs font-bold text-slate-800 dark:text-white focus:outline-none">
            </div>
        </div>

        <div id="subjects-grid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
${cardsHTML}
        </div>
    </main>

    <script src="/components.js?v=26"></script>
    <script>
        if (typeof loadNavigation === 'function') loadNavigation('notes', '/', false);
        document.getElementById('sem-search')?.addEventListener('input', (e) => {
            const q = e.target.value.trim().toLowerCase();
            document.querySelectorAll('.subject-item').forEach(card => {
                card.style.display = card.dataset.search.includes(q) ? '' : 'none';
            });
        });
    </script>
</body>
</html>`;
}

// ============================================================================
// 3. BRANCH HUB GENERATOR (KTU/{branch}/notes.html)
// ============================================================================
function renderBranchHub(branchKey, branchInfo, semCounts) {
    const canonical = `${SITE_URL}/KTU/${branchKey}/notes.html`;
    const title = `KTU B.Tech ${branchInfo.short} Notes 2024 Scheme | ${branchInfo.name} PDFs`;
    const desc = `Download complete KTU B.Tech ${branchInfo.short} (${branchInfo.name}) Notes and study materials for the 2024 Scheme.`;

    const semCardsHTML = ALL_SEMS.map(sem => {
        const count = semCounts[sem] || 0;
        const semNum = sem.slice(1);
        if (count > 0) {
            return `
                <a href="/KTU/${esc(branchKey)}/${sem}/notes/index.html"
                   class="hybrid-card relative rounded-3xl p-5 sm:p-6 overflow-hidden group text-left flex flex-col justify-between min-h-[132px]">
                    <div class="absolute top-1 right-3 text-6xl font-black text-indigo-600/10 dark:text-white/10 group-hover:scale-110 transition-transform select-none pointer-events-none">${sem}</div>
                    <div class="relative z-10">
                        <span class="inline-block px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[10px] font-black uppercase">
                            ${count} ${count === 1 ? 'Subject' : 'Subjects'}
                        </span>
                    </div>
                    <div class="relative z-10 mt-4 flex items-end justify-between">
                        <div>
                            <h2 class="font-black text-3xl text-slate-900 dark:text-white group-hover:text-indigo-600 transition-colors leading-none">${sem}</h2>
                            <p class="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mt-1">Semester ${semNum}</p>
                        </div>
                        <span class="w-8 h-8 rounded-full bg-indigo-50 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300 group-hover:bg-indigo-600 group-hover:text-white flex items-center justify-center transition-colors">
                            <i class="fas fa-arrow-right text-[10px]"></i>
                        </span>
                    </div>
                </a>`;
        }
        return `
                <div class="inner-glass relative rounded-3xl p-5 sm:p-6 overflow-hidden opacity-60 cursor-not-allowed flex flex-col justify-between min-h-[132px]">
                    <div class="absolute top-1 right-3 text-6xl font-black text-slate-900/5 dark:text-white/5 select-none pointer-events-none">${sem}</div>
                    <div class="relative z-10">
                        <span class="inline-block px-2 py-0.5 rounded-full bg-slate-200/70 dark:bg-white/10 text-slate-500 text-[10px] font-bold uppercase">Soon</span>
                    </div>
                    <div class="relative z-10 mt-4 flex items-end justify-between">
                        <div>
                            <h2 class="font-black text-3xl text-slate-400 leading-none">${sem}</h2>
                            <p class="text-[11px] font-bold text-slate-400 uppercase tracking-wider mt-1">Coming Soon</p>
                        </div>
                        <span class="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 text-slate-400 flex items-center justify-center">
                            <i class="fas fa-lock text-[10px]"></i>
                        </span>
                    </div>
                </div>`;
    }).join('\n');

    return `<!DOCTYPE html>
<html lang="en" class="scroll-smooth">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5.0, viewport-fit=cover">
    <meta name="theme-color" content="#eef2ff">
    <title>${esc(title)}</title>
    <link rel="canonical" href="${esc(canonical)}" />
    <meta name="description" content="${esc(desc)}">
    <meta name="robots" content="index, follow">

    <script src="/tailwind-local.js"
            onload="if(window.tailwind) tailwind.config = { darkMode: 'class' };"
            onerror="this.onerror=null;this.src='https://cdn.tailwindcss.com';"></script>
    <script>if (window.tailwind) tailwind.config = { darkMode: 'class' };</script>
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
    <link rel="icon" href="/favicon.png" type="image/png">
    <style>
        body { font-family: 'Plus Jakarta Sans', sans-serif; }
        @keyframes fadeUp { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
        .animate-fade-up { animation: fadeUp 0.45s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
    </style>
</head>
<body class="bg-mesh text-slate-800 dark:text-slate-100 antialiased flex flex-col min-h-screen relative overflow-x-hidden">
    <div id="navigation-container" class="w-full z-50 sticky top-0"></div>
    <div id="coloros-live-capsule"></div>

    <main class="flex-grow w-full max-w-5xl mx-auto px-4 pt-7 sm:pt-10 pb-20 relative z-10 animate-fade-up space-y-6">
        <div class="flex items-center flex-wrap text-xs font-bold text-slate-400 uppercase tracking-wider gap-2">
            <a href="/notes.html" class="hover:text-indigo-600 transition-colors">Notes Hub</a>
            <i class="fas fa-chevron-right text-[8px]"></i>
            <span class="text-indigo-600 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-500/20 px-2.5 py-0.5 rounded-full">${esc(branchInfo.short)}</span>
        </div>

        <div class="glass-panel rounded-[2rem] p-6 sm:p-8 flex items-center gap-4">
            <div class="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white flex items-center justify-center text-xl shadow-md shrink-0">
                <i class="fas ${esc(branchInfo.icon || 'fa-folder-open')}"></i>
            </div>
            <div>
                <h1 class="text-2xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight">KTU ${esc(branchInfo.short)} Notes</h1>
                <p class="text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400 mt-0.5">B.Tech 2024 Scheme • ${esc(branchInfo.name)}</p>
            </div>
        </div>

        <div class="grid grid-cols-2 md:grid-cols-4 gap-3.5 sm:gap-5">
${semCardsHTML}
        </div>
    </main>

    <script src="/components.js?v=26"></script>
    <script>if (typeof loadNavigation === 'function') loadNavigation('notes', '/', false);</script>
</body>
</html>`;
}

// ============================================================================
// MAIN BUILD RUNNER
// ============================================================================
function build() {
    const raw = fs.readFileSync(DATA_PATH, 'utf8');
    const data = JSON.parse(raw);
    const branches = data.branches || {};
    const subjects = data.subjects || [];

    const indexMap = {}; // { branchKey: { S5: [subject, ...] } }
    const addToIndex = (bKey, sem, subj) => {
        if (!indexMap[bKey]) indexMap[bKey] = {};
        if (!indexMap[bKey][sem]) indexMap[bKey][sem] = [];
        if (!indexMap[bKey][sem].some(x => x.code === subj.code)) {
            indexMap[bKey][sem].push(subj);
        }
    };

    let subjectCount = 0;
    for (const s of subjects) {
        if (!s.code || !s.branch || !s.sem) continue;
        const code = s.code.toUpperCase();
        const sem = s.sem.toUpperCase();

        const outDir = path.join(ROOT, 'KTU', s.branch, sem, 'notes');
        ensureDir(outDir);
        fs.writeFileSync(path.join(outDir, `${code}.html`), renderSubjectPage(s, branches), 'utf8');
        subjectCount++;

        addToIndex(s.branch, sem, s);
        if (Array.isArray(s.alsoListIn)) {
            s.alsoListIn.forEach(b => addToIndex(b, sem, s));
        }
    }

    let semIndexCount = 0;
    let branchHubCount = 0;
    for (const [branchKey, semMap] of Object.entries(indexMap)) {
        const branchInfo = branches[branchKey] || { name: branchKey, short: branchKey, icon: 'fa-folder-open' };
        const semCounts = {};

        for (const [sem, list] of Object.entries(semMap)) {
            list.sort((a, b) => a.code.localeCompare(b.code));
            semCounts[sem] = list.length;

            const semDir = path.join(ROOT, 'KTU', branchKey, sem, 'notes');
            ensureDir(semDir);
            fs.writeFileSync(path.join(semDir, 'index.html'), renderSemesterIndex(branchKey, branchInfo, sem, list), 'utf8');
            semIndexCount++;
        }

        // Only generate branch hub for non-CC branches
        if (branchKey !== 'CC') {
            const branchDir = path.join(ROOT, 'KTU', branchKey);
            ensureDir(branchDir);
            fs.writeFileSync(path.join(branchDir, 'notes.html'), renderBranchHub(branchKey, branchInfo, semCounts), 'utf8');
            branchHubCount++;
        }
    }

    console.log(`Built ${subjectCount} subject pages, ${semIndexCount} semester indexes, and ${branchHubCount} branch hubs.`);
}

build();
