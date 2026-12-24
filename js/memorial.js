// ===========================
// Memorial page: the dedication wall, plaque names, and the "let us know" form
// ===========================
//
// The buttons around the center choose an anniversary, and the center plaque shows its names.
// The 50th holds everyone who passed up to then. After that there is one every five years,
// placed left to right and top to bottom: 50th | 55th, 60th, then 65th, 70th | 75th, 80th...

const SITE_API = 'https://script.google.com/macros/s/AKfycbyo0PY9aaxTXhaayDuYhTwbVhXJHBJN3AY9qpgV7xAJb7tpuiqfNT9ftOXk7lRaKw/exec';
const CHAPTER_EMAIL = 'sigep.mitheta.alumni@gmail.com';
const FOUNDED = 1971;
const ANNIVERSARY = [9, 23]; // October 23, the day the chapter was founded
const LAST_PLAQUE = 10; // 0 is the 50th, 1 the 55th, up to 10 for the 100th

const byId = id => document.getElementById(id);
let brothers = MEMORIAL;
let chosen = 0;

// Build an element. Text always goes in as text, never as HTML.
function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
}

const anniversary = plaque => 50 + 5 * plaque;
const ordinal = n => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : 'th'}`;
const label = b => (b.y ? `${b.n} ${b.y}` : b.n);

// Dates come from the sheet as 8/31/2026, 1986 or "By 2007"
function parseDate(text) {
    const full = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
    if (full) return { time: new Date(+full[3], full[1] - 1, +full[2]), year: full[3] };
    const year = /\d{4}/.exec(text);
    if (!year) return null;
    const exact = /^\d{4}$/.test(text);
    return { time: new Date(+year[0], 0, 1), year: exact ? year[0] : '' };
}

// Which plaque a brother belongs on. No date at all: the most recent one, until we learn more.
function plaqueFor(b) {
    const when = parseDate(b.d);
    const time = when ? when.time : new Date();
    let plaque = 0;
    while (plaque < LAST_PLAQUE && time > new Date(FOUNDED + anniversary(plaque), ...ANNIVERSARY)) plaque++;
    return plaque;
}

function onPlaque(plaque) {
    const time = b => (parseDate(b.d) || { time: new Date() }).time;
    return brothers.filter(b => plaqueFor(b) === plaque).sort((a, b) => time(a) - time(b));
}

const year = plaque => FOUNDED + anniversary(plaque);

function describe(plaque) {
    const nth = ordinal(anniversary(plaque));
    if (plaque === 0) return `In memory of the brothers who passed before our ${nth} Anniversary`;
    if (!onPlaque(plaque).length) return `This plaque is reserved for our ${nth} Anniversary`;
    return `In memory of the brothers who passed between our ${ordinal(anniversary(plaque - 1))} and ${nth} Anniversaries`;
}

// Put an anniversary on the center plaque
function show(plaque) {
    byId('plaque-year').textContent = `${ordinal(anniversary(plaque))} Anniversary, ${year(plaque)}`;
    byId('plaque-text').textContent = describe(plaque);
    byId('plaque-names').replaceChildren(...onPlaque(plaque).map(b => {
        const when = parseDate(b.d);
        const details = [b.f && 'Founder', when && when.year && `passed in ${when.year}`].filter(Boolean).join(', ').replace(/^p/, 'P');
        return el('li', { textContent: label(b) }, ...(details ? [el('small', { textContent: details })] : []));
    }));
    document.querySelectorAll('#wall button').forEach(p => p.setAttribute('aria-pressed', String(+p.dataset.plaque === plaque)));
}

// Keep the center plaque as tall as its longest list, so the page doesn't jump between years
function holdHeight() {
    const center = byId('dedication');
    center.style.minHeight = '';
    let tallest = 0;
    for (let plaque = 0; plaque <= LAST_PLAQUE; plaque++) {
        if (!onPlaque(plaque).length) continue;
        show(plaque);
        tallest = Math.max(tallest, center.offsetHeight);
    }
    center.style.minHeight = `${tallest}px`;
    show(chosen);
}

function render() {
    const wall = byId('wall');
    wall.querySelectorAll('.plaque').forEach(p => p.remove());
    for (let plaque = 0; plaque <= LAST_PLAQUE; plaque++) {
        const count = onPlaque(plaque).length;
        const node = el('button', { type: 'button', className: `plate plaque${count ? '' : ' blank'}${plaque ? '' : ' first'}` },
            el('strong', { textContent: ordinal(anniversary(plaque)) }),
            el('span', { textContent: year(plaque) }));
        node.dataset.plaque = plaque;
        node.setAttribute('aria-controls', 'dedication');
        // Four places to a row, two on each side. The 50th takes the first two.
        const place = plaque ? plaque + 1 : 0;
        node.style.setProperty('--row', Math.floor(place / 4) + 1);
        node.style.setProperty('--col', plaque ? [1, 2, 4, 5][place % 4] : '1 / 3');
        node.onclick = () => { chosen = plaque; show(plaque); };
        // Hovering previews an anniversary. Moving away goes back to the one that was clicked.
        node.onmouseenter = () => show(plaque);
        node.onmouseleave = () => show(chosen);
        wall.append(node);
    }
    holdHeight();
}

async function loadLive() {
    try {
        const data = await (await fetch(`${SITE_API}?page=memorial`)).json();
        if (!data.ok || !data.memorial || !data.memorial.length) return;
        brothers = data.memorial;
        render();
    } catch (err) {
        console.warn('Could not load the latest list', err);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    render();
    loadLive();
    document.fonts.ready.then(holdHeight);
    let width = window.innerWidth;
    window.addEventListener('resize', () => {
        if (window.innerWidth === width) return; // phone address bars resize the height while scrolling
        width = window.innerWidth;
        holdHeight();
    });

    const form = byId('passed-form');
    const status = form.querySelector('.form-status');
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const button = form.querySelector('button');
        button.disabled = true;
        status.textContent = 'Sending...';
        try {
            // Plain text keeps the browser from sending a preflight, which Apps Script can't answer
            const body = JSON.stringify({ ...Object.fromEntries(new FormData(form)), type: 'passed' });
            const out = await (await fetch(SITE_API, { method: 'POST', body })).json();
            if (!out.ok) throw new Error(out.error);
            form.reset();
            status.textContent = 'Thank you for telling us. We\'re sorry for the loss of a brother.';
        } catch (err) {
            status.textContent = `That didn't go through. Please try again, or email ${CHAPTER_EMAIL}.`;
        }
        button.disabled = false;
    });

    const btn = byId('share-btn');
    btn.addEventListener('click', async () => {
        const url = window.location.href;
        try {
            if (navigator.share) {
                await navigator.share({ title: 'MI Theta Memorial', url });
                return;
            }
            await navigator.clipboard.writeText(url);
            btn.classList.add('share-copied');
            setTimeout(() => btn.classList.remove('share-copied'), 2000);
        } catch (err) {
            // Share cancelled or clipboard blocked
        }
    });
});
