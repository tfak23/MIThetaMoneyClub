// Brother map page: tap a dot to see who lives there, hover a state to light up its dots.
document.addEventListener('DOMContentLoaded', () => {
    const main = document.querySelector('main');
    const dots = [...document.querySelectorAll('.brother-map circle')];

    function highlight(match) {
        main.classList.toggle('dimmed', Boolean(match));
        dots.forEach(dot => dot.classList.toggle('lit', Boolean(match) && match(dot)));
    }

    dots.forEach(dot => dot.addEventListener('click', (e) => {
        e.stopPropagation();
        dot.closest('svg').nextElementSibling.textContent = dot.dataset.l;
        highlight(other => other.dataset.l === dot.dataset.l);
    }));

    document.querySelectorAll('.state-list section').forEach(section => {
        section.addEventListener('mouseenter', () => highlight(dot => dot.dataset.s === section.dataset.s));
        section.addEventListener('mouseleave', () => highlight(null));
    });

    document.addEventListener('click', () => highlight(null));

    const btn = document.getElementById('share-btn');
    btn.addEventListener('click', async () => {
        const url = window.location.href;
        try {
            if (navigator.share) {
                await navigator.share({ title: 'MI Theta: Where Our Brothers Are', url });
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
