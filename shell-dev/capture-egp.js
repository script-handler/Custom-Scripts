// Paste into DevTools on the live portal page to capture (Timeline, Attendance, Leave Record, ...), fully loaded. It downloads the
// page as a static fixture for compare.js / host-run.js: scripts and everything the widget or ATCShell added are
// removed, URLs made absolute. Save the files to shell-dev/ref/egp/ (gitignored: they hold your personal data).
(() => {
    const d = document.documentElement.cloneNode(true);
    d.querySelectorAll('script, noscript, iframe, #attendance-modern-styles, #att-biz-styles, [id^="atc-"], #total-time-summary, .atc-chip, .atc-time, .atc-r, .settings-modal-overlay, .achievements-modal-overlay, .xp-milestone-notification, .ach-ui, .pip-placeholder').forEach(e => e.remove());
    d.querySelectorAll('.atc-hide').forEach(e => e.classList.remove('atc-hide'));
    ['data-att-skin', 'data-atc-theme', 'data-x-fam', 'data-atc-web', 'style'].forEach(a => d.removeAttribute(a)); d.classList.remove('atc-mat', 'atc-liquid', 'lg-nofx');
    d.querySelectorAll('[src]').forEach(e => e.setAttribute('src', e.src));
    d.querySelectorAll('link[href]').forEach(e => e.setAttribute('href', e.href));
    // Named by route (#/time-absence/leave-record → time-absence-leave-record.html); Timeline and Attendance keep their fixture names.
    const r = location.hash.split('?')[0].replace(/^#\/?/, '').replace(/\W+/g, '-');
    const html = '<!doctype html>\n' + d.outerHTML, a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' })); a.download = (({ 'home-Timeline': 'timeline', 'time-absence-attendence-record': 'attendance' })[r] || r || 'page') + '.html'; a.click();
    console.log('saved', a.download, Math.round(html.length / 1024) + ' KB');
})();
