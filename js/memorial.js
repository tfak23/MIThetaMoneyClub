// ===========================
// Memorial page: the dedication wall, plaque names, and the "let us know" form
// ===========================
//
// The center plaque holds brothers who passed before the 50th Anniversary. After that, one
// small plaque per five years, placed left to right and top to bottom around the center:
// 55th, 60th | 65th, 70th, then 75th on the next row, and so on.

const SITE_API = 'https://script.google.com/macros/s/AKfycbyo0PY9aaxTXhaayDuYhTwbVhXJHBJN3AY9qpgV7xAJb7tpuiqfNT9ftOXk7lRaKw/exec';
const CHAPTER_EMAIL = 'sigep.mitheta.alumni@gmail.com';
const FOUNDED = 1971;
const ANNIVERSARY = [9, 23]; // October 23, the day the chapter was founded
const SMALL_PLAQUES = 10; // 55th through 100th

const byId = id => document.getElementById(id);
let brothers = MEMORIAL;
let chosen = 1; // 0 is the center plaque, 1 is the 55th, 2 the 60th...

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
    while (plaque < SMALL_PLAQUES && time > new Date(FOUNDED + anniversary(plaque), ...ANNIVERSARY)) plaque++;
    return plaque;
}

function onPlaque(plaque) {
    const time = b => (parseDate(b.d) || { time: new Date() }).time;
    return brothers.filter(b => plaqueFor(b) === plaque).sort((a, b) => time(a) - time(b));
}

function choose(plaque) {
    chosen = plaque;
    const list = onPlaque(plaque);
    byId('names-title').textContent = plaque === 0 ? 'Dedication Plaque' : `${ordinal(anniversary(plaque))} Anniversary Plaque`;
    byId('names-note').textContent = plaque === 0
        ? 'Brothers who passed before our 50th Anniversary in 2021'
        : `Brothers who passed between our ${ordinal(anniversary(plaque) - 5)} and ${ordinal(anniversary(plaque))} Anniversaries, ${FOUNDED + anniversary(plaque) - 5} to ${FOUNDED + anniversary(plaque)}`;
    byId('names-list').replaceChildren(...list.map(b => {
        const when = parseDate(b.d);
        const details = [b.f && 'Founder', when && when.year && `passed in ${when.year}`].filter(Boolean).join(', ').replace(/^p/, 'P');
        return el('li', { textContent: label(b) }, ...(details ? [el('small', { textContent: details })] : []));
    }));
    document.querySelectorAll('#wall button').forEach(p => p.setAttribute('aria-pressed', String(+p.dataset.plaque === plaque)));
}

function render() {
    const wall = byId('wall');
    wall.querySelectorAll('.plaque').forEach(p => p.remove());
    byId('dedication-names').replaceChildren(...onPlaque(0).map(b => el('span', { textContent: label(b) })));
    for (let plaque = 1; plaque <= SMALL_PLAQUES; plaque++) {
        const count = onPlaque(plaque).length;
        const node = el(count ? 'button' : 'div', { className: `plate plaque${count ? '' : ' blank'}` },
            el('strong', { textContent: ordinal(anniversary(plaque)) }),
            el('span', { textContent: FOUNDED + anniversary(plaque) }));
        if (count) {
            node.type = 'button';
            node.dataset.plaque = plaque;
            node.append(el('span', { textContent: `${count} ${count === 1 ? 'name' : 'names'}` }));
        }
        // Four to a row. The last row has two, so each one spans both columns on its side.
        const wide = plaque > 8;
        node.style.setProperty('--row', wide ? 3 : Math.ceil(plaque / 4));
        node.style.setProperty('--col', wide ? ['1 / 3', '4 / 6'][plaque - 9] : [1, 2, 4, 5][(plaque - 1) % 4]);
        if (wide) node.classList.add('wide');
        wall.append(node);
    }
    wall.querySelectorAll('button').forEach(p => {
        p.onclick = () => {
            choose(+p.dataset.plaque);
            byId('names').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        };
        p.onmouseenter = () => choose(+p.dataset.plaque);
    });
    choose(chosen);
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
