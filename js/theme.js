/* theme.js

   Extras for the light and dark mode switch in the corner of every page:
     the M key does the same thing as clicking the switch
     the favicon follows the current mode  */

(function () {
    const root = document.documentElement;
    const icon = document.querySelector('link[rel="icon"]');
    const toggle = document.querySelector('.content_mode-container img');

    const matchFavicon = () => {
        const mode = root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
        icon.href = icon.href.replace(/favicon-(light|dark)/, `favicon-${mode}`);
    };
    matchFavicon();
    new MutationObserver(matchFavicon).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

    document.addEventListener('keydown', (e) => {
        // leave browser shortcuts and typing alone, and ignore a held-down key
        if ((e.key !== 'm' && e.key !== 'M') || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.target.closest('input, textarea, select, [contenteditable]')) return;
        toggle.click();
    });
})();
