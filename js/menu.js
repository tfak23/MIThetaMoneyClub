// Close the site menu on an outside tap or Escape (opening and closing by its button is built in)
(function () {
    const menu = document.getElementById('site-menu');
    document.addEventListener('click', e => {
        if (!menu.contains(e.target)) menu.open = false;
    });
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && menu.open) {
            menu.open = false;
            menu.querySelector('summary').focus();
        }
    });
})();
