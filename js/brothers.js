// ===========================
// Our Brothers page: map, state lists, bios, missing brothers and forms
// ===========================

// Web app URL from apps-script/mailchimp/SiteForm.gs. If it's empty, the forms open
// an email to the chapter instead, and the page shows only what's in brothers-data.js.
const SITE_API = 'https://script.google.com/macros/s/AKfycbyo0PY9aaxTXhaayDuYhTwbVhXJHBJN3AY9qpgV7xAJb7tpuiqfNT9ftOXk7lRaKw/exec';
// The update form stays hidden until the next Theta Thoughts, so it doesn't compete with
// HQ's bio update link in the mailer. Set to true to bring it back.
const SHOW_UPDATE_FORM = false;
const CHAPTER_EMAIL = 'sigep.mitheta.alumni@gmail.com';
const OUTSIDE_US = 'Outside the U.S.';
const STATES = ['Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado', 'Connecticut', 'Delaware', 'Florida', 'Georgia', 'Hawaii', 'Idaho', 'Illinois', 'Indiana', 'Iowa', 'Kansas', 'Kentucky', 'Louisiana', 'Maine', 'Maryland', 'Massachusetts', 'Michigan', 'Minnesota', 'Mississippi', 'Missouri', 'Montana', 'Nebraska', 'Nevada', 'New Hampshire', 'New Jersey', 'New Mexico', 'New York', 'North Carolina', 'North Dakota', 'Ohio', 'Oklahoma', 'Oregon', 'Pennsylvania', 'Rhode Island', 'South Carolina', 'South Dakota', 'Tennessee', 'Texas', 'Utah', 'Vermont', 'Virginia', 'Washington', 'Washington, D.C.', 'West Virginia', 'Wisconsin', 'Wyoming'];

const ABBREVIATIONS = 'AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA DC WV WI WY'.split(' '); // same order as STATES

const byId = id => document.getElementById(id);
const label = b => (b.y ? `${b.n} ${b.y}` : b.n);
const lastName = b => b.n.split(' ').slice(1).join(' ');

// Build an element. Text always goes in as text, never as HTML.
function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
}

function groupBy(list, key) {
    const groups = new Map();
    list.forEach(item => {
        const k = key(item);
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(item);
    });
    return groups;
}

// ===========================
// Rendering
// ===========================

function drawDots(svgId, brothers, field, radius) {
    const svg = byId(svgId);
    const cities = [...groupBy(brothers.filter(b => b[field]), b => `${b.c}|${b.s}`).values()];
    cities.sort((a, b) => b.length - a.length); // big dots first, so small ones stay tappable
    svg.querySelector('.dots').replaceChildren(...cities.map(group => {
        const { c, s } = group[0];
        const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        dot.setAttribute('cx', group[0][field][0]);
        dot.setAttribute('cy', group[0][field][1]);
        dot.setAttribute('r', (radius * Math.sqrt(group.length)).toFixed(1));
        dot.dataset.s = s;
        dot.dataset.l = `${c}, ${s}: ${group.map(label).join(', ')}`;
        dot.addEventListener('click', (e) => {
            e.stopPropagation();
            svg.nextElementSibling.textContent = dot.dataset.l;
            highlight(other => other.dataset.l === dot.dataset.l);
        });
        return dot;
    }));
    // Shade the states that have brothers
    const here = new Set(brothers.map(b => b.s));
    svg.querySelectorAll('path[data-n]').forEach(p => p.classList.toggle('on', here.has(p.dataset.n)));
}

function highlight(match) {
    document.querySelector('main').classList.toggle('dimmed', Boolean(match));
    document.querySelectorAll('.brother-map circle').forEach(dot => dot.classList.toggle('lit', Boolean(match) && match(dot)));
}

function nameList(brothers) {
    return [...brothers].sort((a, b) => lastName(a).localeCompare(lastName(b))).map(b => el('li', { textContent: label(b) }));
}

function render(brothers, bios, missing) {
    const groups = groupBy(brothers, b => b.s);
    const isAbroad = s => !STATES.includes(s);
    const places = [...groups.keys()].sort((a, b) => isAbroad(a) - isAbroad(b) || a.localeCompare(b));
    const states = places.filter(s => !isAbroad(s) && s !== 'Washington, D.C.');
    const others = places.filter(s => !states.includes(s));
    const parts = [`${states.length} states`, ...others];
    const where = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
    byId('map-summary').textContent = `${brothers.length} brothers, across ${where}.`;

    drawDots('us-map', brothers, 'us', 6);
    drawDots('mi-map', brothers, 'mi', 7);

    byId('state-list').replaceChildren(...places.filter(s => s !== 'Michigan').map(s => {
        const section = el('section', {}, el('h3', { textContent: s }), el('ul', {}, ...nameList(groups.get(s))));
        section.addEventListener('mouseenter', () => highlight(dot => dot.dataset.s === s));
        section.addEventListener('mouseleave', () => highlight(null));
        return section;
    }));

    const michigan = groups.get('Michigan') || [];
    byId('mi-count').textContent = michigan.length;
    byId('mi-list').replaceChildren(...nameList(michigan));

    byId('bio-grid').replaceChildren(...bios.map(b =>
        el('article', { className: 'card bio-card' }, el('h3', { textContent: b.h }), el('p', { textContent: b.t }))));

    byId('missing-count').textContent = missing.length;
    byId('missing-list').replaceChildren(...[...groupBy(missing, m => m.d)].map(([decade, list]) =>
        el('section', {}, el('h3', { textContent: `Joined in the ${decade}` }), el('ul', {}, ...list.map(m => {
            const button = el('button', { type: 'button', textContent: label(m) });
            button.addEventListener('click', () => {
                byId('mi-roll').value = m.r;
                byId('missing-form').scrollIntoView({ behavior: 'smooth', block: 'center' });
                byId('mi-email').focus({ preventScroll: true });
            });
            return el('li', {}, button);
        })))));
    const picked = byId('mi-roll').value;
    byId('mi-roll').replaceChildren(el('option', { value: '', textContent: 'Pick a brother' }),
        ...missing.map(m => el('option', { value: m.r, textContent: label(m) })));
    if (missing.some(m => m.r === picked)) byId('mi-roll').value = picked;
}

// ===========================
// Approved submissions
// ===========================

function loadScript(src) {
    return new Promise((resolve, reject) => {
        document.head.append(el('script', { src, onload: resolve, onerror: reject }));
    });
}

async function addApproved() {
    if (!SITE_API) return;
    try {
        const data = await (await fetch(SITE_API)).json();
        const gone = data.gone || [];
        if (!data.ok) return;

        let brothers = BROTHERS.filter(b => !gone.includes(b.r));
        let bios = [...BIOS];
        if (data.updates.length) {
            await loadScript('https://cdn.jsdelivr.net/npm/d3-array@3.2.4');
            await loadScript('https://cdn.jsdelivr.net/npm/d3-geo@3.1.1');
            const us = d3.geoAlbersUsa().scale(1300).translate([487.5, 305]);
            const mi = d3.geoMercator().scale(MI_PROJECTION.scale).translate(MI_PROJECTION.translate);
            data.updates.filter(u => !gone.includes(u.r)).forEach(u => {
                const b = { n: u.n, y: u.y, c: u.c, s: u.s };
                if (typeof u.lat === 'number') {
                    const at = [u.lng, u.lat];
                    if (STATES.includes(u.s)) b.us = us(at) || undefined;
                    if (u.s === 'Michigan') b.mi = mi(at);
                }
                // The newest approved update replaces what we had for him
                const isHim = x => (u.r && x.r === u.r) || x.n.toLowerCase() === u.n.toLowerCase();
                const known = brothers.find(isHim);
                b.r = u.r;
                if (!b.y && known) b.y = known.y;
                brothers = brothers.filter(x => !isHim(x)).concat(b);
                if (u.t) {
                    const state = ABBREVIATIONS[STATES.indexOf(u.s)] || u.s;
                    bios = bios.filter(x => !known || !x.h.startsWith(known.n + ' '));
                    bios.unshift({ h: `${label(b)}, ${u.c} ${state}`, t: u.t });
                }
            });
        }
        render(brothers, bios, MISSING.filter(m => !data.found.includes(m.r) && !gone.includes(m.r)));
    } catch (err) {
        console.warn('Could not load new updates', err);
    }
}

// ===========================
// Forms
// ===========================

function setUpForm(formId, type, subject, thanks) {
    const form = byId(formId);
    const status = form.querySelector('.form-status');
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(form));
        if (data.state === OUTSIDE_US) data.state = data.country;
        delete data.country;

        if (!SITE_API) {
            const who = MISSING.find(m => m.r === data.roll);
            const lines = type === 'missing'
                ? [`Brother: ${label(who)} (${who.r})`, `His email: ${data.email}`, `From: ${data.from}`]
                : [`Name: ${data.name}`, `Class year: ${data.year}`, `Email: ${data.email}`, `City: ${data.city}, ${data.state}`, `Update: ${data.text}`];
            window.location.href = `mailto:${CHAPTER_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\n'))}`;
            status.textContent = `Your email app should open with it filled in. Just hit send. Nothing opened? Email ${CHAPTER_EMAIL}.`;
            return;
        }

        const button = form.querySelector('button');
        button.disabled = true;
        status.textContent = 'Sending...';
        try {
            // Plain text keeps the browser from sending a preflight, which Apps Script can't answer
            const res = await fetch(SITE_API, { method: 'POST', body: JSON.stringify({ ...data, type }) });
            const out = await res.json();
            if (!out.ok) throw new Error(out.error);
            form.reset();
            byId('up-country-row').classList.add('hidden');
            status.textContent = thanks;
        } catch (err) {
            status.textContent = `That didn't go through. Please try again, or email ${CHAPTER_EMAIL}.`;
        }
        button.disabled = false;
    });
}

document.addEventListener('DOMContentLoaded', () => {
    byId('update').classList.toggle('hidden', !SHOW_UPDATE_FORM);
    render(BROTHERS, BIOS, MISSING);
    addApproved();
    document.addEventListener('click', () => highlight(null));

    byId('up-state').append(el('option', { value: '', textContent: 'Pick a state' }),
        ...[...STATES, OUTSIDE_US].map(s => el('option', { value: s, textContent: s })));
    byId('up-state').addEventListener('change', (e) => {
        const abroad = e.target.value === OUTSIDE_US;
        byId('up-country-row').classList.toggle('hidden', !abroad);
        byId('up-country').required = abroad;
    });

    setUpForm('missing-form', 'missing', 'Missing brother', 'Thank you! We\'ll reach out to him.');
    setUpForm('update-form', 'update', 'Brother update', 'Thank you! It\'ll show up here once the chapter approves it.');

    // Links like brothers.html#missing open that section
    const openLinked = () => {
        const fold = document.querySelector(`${/^#[a-z-]+$/.test(location.hash) ? location.hash : '#none'} .fold`);
        if (fold) {
            fold.open = true;
            fold.parentElement.scrollIntoView();
        }
    };
    window.addEventListener('hashchange', openLinked);
    openLinked();

    const btn = byId('share-btn');
    btn.addEventListener('click', async () => {
        const url = window.location.href;
        try {
            if (navigator.share) {
                await navigator.share({ title: 'MI Theta Alumni Updates', url });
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
