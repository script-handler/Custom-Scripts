(function() {
    'use strict';

    // ENHANCED ATTENDANCE TIME CHECKER 2026
    // BUILD_SEED: per-release nonce. Sync token = seed + dispatcher PAT + salt,
    // derived at runtime; the Actions workflow holds the match as BUILD_TOKEN_CURRENT.
    // Editing the seed alone makes every dispatch fail silently server-side.
    // Release: 1) fresh random hex seed  2) bump BUILD_LABEL (banner text only)
    //          3) recompute token (see sync.yml), rotate BUILD_TOKEN_CURRENT/PREVIOUS
    //          4) set BUILD_LABEL_CURRENT in github-actions-bot's sync.yml to the new label
    //             (pool-dev/sync-verify.js fails until the two match)
    const BUILD_SEED  = 'd7c94e21b8a05f36e1c8d94a70b25f3c';
    // Seed UNCHANGED on purpose: rotating it without BUILD_TOKEN_CURRENT breaks every sync.
    const BUILD_LABEL = 'v16';

    // Ordinal of a 'v<N>' label; null if malformed (callers then assume behind).
    function _buildOrdinal(label) {
        const m = /^v(\d+)$/i.exec(String(label || '').trim());
        return m ? parseInt(m[1], 10) : null;
    }

    function _clientIsBehindBuild(local, remote) {
        const l = _buildOrdinal(local), r = _buildOrdinal(remote);
        if (l === null || r === null) return true; // unrecognised format — fail safe
        return l < r;
    }

    // Portal-wide: the full widget runs on Attendance only; ATCShell.js (chip, skin, Material) on every route.
    if (location.host !== 'globalportal.mtbc.com') return;
    const onAtt = () => location.hash.split('?')[0] === '#/time-absence/attendence-record';
    const ATC = {};

    // COLOUR ICONS (design: Attendance widget · icon spec): one 24-grid SVG body each, in fixed colours
    // that read on Glass dark, Glass light and Cyberpunk. Their gradient ids are local, so attIcon()
    // prefixes every copy: two copies on one page would otherwise share, and lose, a gradient.
    const ATT_ICONS = {
        'crying': '<defs><radialGradient id="face" cx="0.38" cy="0.32" r="0.78"><stop offset="0" stop-color="#FFF2AE"/><stop offset=".55" stop-color="#FFD23F"/><stop offset="1" stop-color="#F29A1F"/></radialGradient><linearGradient id="tear" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B8EAFF"/><stop offset="1" stop-color="#3E9BF0"/></linearGradient></defs><circle cx="12" cy="12" r="9.6" fill="url(#face)" stroke="#D9861A" stroke-width=".6"/><ellipse cx="8.6" cy="6.6" rx="3.4" ry="1.7" fill="#FFFFFF" fill-opacity=".38" transform="rotate(-28 8.6 6.6)"/><path d="M6.9 7.9l2.6-1M17.1 7.9l-2.6-1" fill="none" stroke="#5A3412" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/><path d="M6.9 10.6c1-.9 2.4-.9 3.4 0M13.7 10.6c1-.9 2.4-.9 3.4 0" fill="none" stroke="#5A3412" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/><path d="M7.1 11.4c-.5 3-.3 5.9.6 8.4.9.5 2 .4 2.6-.3-.6-2.7-.9-5.4-.7-8.1z" fill="url(#tear)"/><path d="M16.9 11.4c.5 3 .3 5.9-.6 8.4-.9.5-2 .4-2.6-.3.6-2.7.9-5.4.7-8.1z" fill="url(#tear)"/><path d="M9.4 17.7c0-2.3 1.2-3.7 2.6-3.7s2.6 1.4 2.6 3.7c-.8.4-4.4.4-5.2 0z" fill="#5A3412"/><path d="M10.4 17.5c.4-.8 2.8-.8 3.2 0-.6.3-2.6.3-3.2 0z" fill="#FF7A8A"/>',
        'confounded': '<defs><radialGradient id="face" cx="0.38" cy="0.32" r="0.78"><stop offset="0" stop-color="#FFF2AE"/><stop offset=".55" stop-color="#FFD23F"/><stop offset="1" stop-color="#F29A1F"/></radialGradient><linearGradient id="tear" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B8EAFF"/><stop offset="1" stop-color="#3E9BF0"/></linearGradient></defs><circle cx="12" cy="12" r="9.6" fill="url(#face)" stroke="#D9861A" stroke-width=".6"/><ellipse cx="8.6" cy="6.6" rx="3.4" ry="1.7" fill="#FFFFFF" fill-opacity=".38" transform="rotate(-28 8.6 6.6)"/><path d="M7 8.6l2.8 1.6-2.8 1.6M17 8.6l-2.8 1.6 2.8 1.6" fill="none" stroke="#5A3412" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 16.4l1.3-1.1 1.3 1.1 1.4-1.1 1.4 1.1 1.3-1.1 1.3 1.1" fill="none" stroke="#5A3412" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="6.6" cy="13.6" rx="1.5" ry="0.9" fill="#FF6B5A" fill-opacity=".35"/><ellipse cx="17.4" cy="13.6" rx="1.5" ry="0.9" fill="#FF6B5A" fill-opacity=".35"/>',
        'worried': '<defs><radialGradient id="face" cx="0.38" cy="0.32" r="0.78"><stop offset="0" stop-color="#FFF2AE"/><stop offset=".55" stop-color="#FFD23F"/><stop offset="1" stop-color="#F29A1F"/></radialGradient><linearGradient id="tear" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B8EAFF"/><stop offset="1" stop-color="#3E9BF0"/></linearGradient></defs><circle cx="12" cy="12" r="9.6" fill="url(#face)" stroke="#D9861A" stroke-width=".6"/><ellipse cx="8.6" cy="6.6" rx="3.4" ry="1.7" fill="#FFFFFF" fill-opacity=".38" transform="rotate(-28 8.6 6.6)"/><path d="M7.2 8.2l2.6-1.2M16.8 8.2l-2.6-1.2" fill="none" stroke="#5A3412" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="9" cy="11.2" rx="0.95" ry="1.35" fill="#5A3412"/><ellipse cx="15" cy="11.2" rx="0.95" ry="1.35" fill="#5A3412"/><path d="M9 16.9c1.6-1.6 4.4-1.6 6 0" fill="none" stroke="#5A3412" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>',
        'sweat': '<defs><radialGradient id="face" cx="0.38" cy="0.32" r="0.78"><stop offset="0" stop-color="#FFF2AE"/><stop offset=".55" stop-color="#FFD23F"/><stop offset="1" stop-color="#F29A1F"/></radialGradient><linearGradient id="tear" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B8EAFF"/><stop offset="1" stop-color="#3E9BF0"/></linearGradient><linearGradient id="cold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5E8BFF" stop-opacity=".55"/><stop offset=".55" stop-color="#5E8BFF" stop-opacity="0"/></linearGradient></defs><circle cx="12" cy="12" r="9.6" fill="url(#face)" stroke="#D9861A" stroke-width=".6"/><circle cx="12" cy="12" r="9.6" fill="url(#cold)"/><ellipse cx="8.6" cy="6.6" rx="3.4" ry="1.7" fill="#FFFFFF" fill-opacity=".38" transform="rotate(-28 8.6 6.6)"/><path d="M7.4 9.1l2.4-.6M16.6 9.1l-2.4-.6" fill="none" stroke="#5A3412" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/><path d="M7.6 11.5c.7.6 1.9.6 2.6 0M13.8 11.5c.7.6 1.9.6 2.6 0" fill="none" stroke="#5A3412" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/><path d="M9.6 16.2h4.8" fill="none" stroke="#5A3412" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/><path d="M17.7 4.4c1.1 1.5 1.7 2.5 1.7 3.3a1.7 1.7 0 0 1-3.4 0c0-.8.6-1.8 1.7-3.3z" fill="url(#tear)" stroke="#2F7FD0" stroke-width=".4"/>',
        'yawn': '<defs><radialGradient id="face" cx="0.38" cy="0.32" r="0.78"><stop offset="0" stop-color="#FFF2AE"/><stop offset=".55" stop-color="#FFD23F"/><stop offset="1" stop-color="#F29A1F"/></radialGradient><linearGradient id="tear" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B8EAFF"/><stop offset="1" stop-color="#3E9BF0"/></linearGradient></defs><circle cx="12" cy="12" r="9.6" fill="url(#face)" stroke="#D9861A" stroke-width=".6"/><ellipse cx="8.6" cy="6.6" rx="3.4" ry="1.7" fill="#FFFFFF" fill-opacity=".38" transform="rotate(-28 8.6 6.6)"/><path d="M7.2 10c.8.5 2.2.5 3 0M13.8 10c.8.5 2.2.5 3 0" fill="none" stroke="#5A3412" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="12" cy="15.6" rx="2.2" ry="2.7" fill="#5A3412"/><ellipse cx="12" cy="17.2" rx="1.3" ry="0.8" fill="#FF7A8A"/><path d="M17.2 3.6h2l-2 2.2h2" fill="none" stroke="#5B6BD9" stroke-width="0.9" stroke-linecap="round" stroke-linejoin="round"/>',
        'drained': '<defs><radialGradient id="face" cx="0.38" cy="0.32" r="0.78"><stop offset="0" stop-color="#FFF6D2"/><stop offset=".55" stop-color="#EED98A"/><stop offset="1" stop-color="#C7A852"/></radialGradient><linearGradient id="tear" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B8EAFF"/><stop offset="1" stop-color="#3E9BF0"/></linearGradient></defs><circle cx="12" cy="12" r="9.6" fill="url(#face)" stroke="#A88A45" stroke-width=".6"/><ellipse cx="8.6" cy="6.6" rx="3.4" ry="1.7" fill="#FFFFFF" fill-opacity=".38" transform="rotate(-28 8.6 6.6)"/><path d="M7 10.6h3.4M13.6 10.6h3.4" fill="none" stroke="#5A3412" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/><path d="M7.4 12.3c.8.4 1.8.4 2.6 0M14 12.3c.8.4 1.8.4 2.6 0" fill="none" stroke="#A88A45" stroke-width="0.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 15.9h6" fill="none" stroke="#5A3412" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>',
        'dizzy': '<defs><radialGradient id="face" cx="0.38" cy="0.32" r="0.78"><stop offset="0" stop-color="#FFF2AE"/><stop offset=".55" stop-color="#FFD23F"/><stop offset="1" stop-color="#F29A1F"/></radialGradient><linearGradient id="tear" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B8EAFF"/><stop offset="1" stop-color="#3E9BF0"/></linearGradient></defs><circle cx="12" cy="12" r="9.6" fill="url(#face)" stroke="#D9861A" stroke-width=".6"/><ellipse cx="8.6" cy="6.6" rx="3.4" ry="1.7" fill="#FFFFFF" fill-opacity=".38" transform="rotate(-28 8.6 6.6)"/><path d="M7.4 8.6l2.8 2.8M10.2 8.6l-2.8 2.8M13.8 8.6l2.8 2.8M16.6 8.6l-2.8 2.8" fill="none" stroke="#5A3412" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/><path d="M8.4 16.2c1.2-1 2.4-1 3.6 0s2.4 1 3.6 0" fill="none" stroke="#5A3412" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/><path d="M5.6 3.6l.5 1.2 1.2.5-1.2.5-.5 1.2-.5-1.2-1.2-.5 1.2-.5z" fill="#7A6BFF"/><path d="M18.6 2.9l.4.9.9.4-.9.4-.4.9-.4-.9-.9-.4.9-.4z" fill="#7A6BFF"/>',
        'melting': '<defs><radialGradient id="face" cx="0.38" cy="0.32" r="0.78"><stop offset="0" stop-color="#FFF2AE"/><stop offset=".55" stop-color="#FFD23F"/><stop offset="1" stop-color="#F29A1F"/></radialGradient></defs><path d="M3.4 15.3a8.7 8.7 0 1 1 17.2 0c-.4 1.3-.2 2.4.6 3.6.4.7 0 1.5-.8 1.5H3.6c-.8 0-1.2-.8-.8-1.5.8-1.2 1-2.3.6-3.6z" fill="url(#face)" stroke="#D9861A" stroke-width=".6"/><ellipse cx="8.4" cy="6.4" rx="3.2" ry="1.6" fill="#FFFFFF" fill-opacity=".38" transform="rotate(-28 8.4 6.4)"/><ellipse cx="8.6" cy="10.6" rx="0.95" ry="1.3" fill="#5A3412"/><ellipse cx="15.2" cy="11.1" rx="0.95" ry="1.3" fill="#5A3412"/><path d="M8.4 14.7c1.2 1 2.4.6 3.6 0s2.4-.8 3.4.2" fill="none" stroke="#5A3412" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>',
        'zombie': '<defs><radialGradient id="face" cx="0.38" cy="0.32" r="0.78"><stop offset="0" stop-color="#DDF7A8"/><stop offset=".55" stop-color="#8CCB4E"/><stop offset="1" stop-color="#4E8A2C"/></radialGradient><linearGradient id="tear" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B8EAFF"/><stop offset="1" stop-color="#3E9BF0"/></linearGradient></defs><circle cx="12" cy="12" r="9.6" fill="url(#face)" stroke="#3F7524" stroke-width=".6"/><ellipse cx="8.6" cy="6.6" rx="3.4" ry="1.7" fill="#FFFFFF" fill-opacity=".38" transform="rotate(-28 8.6 6.6)"/><path d="M7.2 10.4h3" fill="none" stroke="#2E4A1A" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="15.3" cy="10.6" r="1.7" fill="#F4F7E8" stroke="#2E4A1A" stroke-width=".5"/><ellipse cx="15.5" cy="10.8" rx="0.6" ry="0.6" fill="#2E4A1A"/><path d="M8.6 15.8h6.8M10 14.7v2.2M12 14.7v2.2M14 14.7v2.2" fill="none" stroke="#2E4A1A" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/><path d="M8.4 5.6l2.6 1.8M9.2 7l.5-.9M10.3 7.7l.5-.9" fill="none" stroke="#3F6B22" stroke-width="0.7" stroke-linecap="round" stroke-linejoin="round"/>',
        'skull': '<defs><radialGradient id="bone" cx="0.38" cy="0.32" r="0.78"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".6" stop-color="#ECE9F2"/><stop offset="1" stop-color="#BDB7CC"/></radialGradient></defs><path d="M12 2.8a8.2 8.2 0 0 0-8.2 8.2c0 2.6 1.2 4.6 3.1 5.8v3.4c0 .5.4.9.9.9h8.4c.5 0 .9-.4.9-.9v-3.4c1.9-1.2 3.1-3.2 3.1-5.8A8.2 8.2 0 0 0 12 2.8z" fill="url(#bone)" stroke="#8E86A3" stroke-width=".6"/><ellipse cx="8.8" cy="11.8" rx="2" ry="2.2" fill="#3A3448"/><ellipse cx="15.2" cy="11.8" rx="2" ry="2.2" fill="#3A3448"/><path d="M12 14.4l-1.1 1.9h2.2z" fill="#3A3448"/><path d="M10.2 21v-2.3M12 21v-2.3M13.8 21v-2.3" fill="none" stroke="#8E86A3" stroke-width="0.8" stroke-linecap="round" stroke-linejoin="round"/>',
        'ghost': '<defs><radialGradient id="gh" cx="0.38" cy="0.32" r="0.78"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".6" stop-color="#EEEAFE"/><stop offset="1" stop-color="#BDB0F2"/></radialGradient></defs><path d="M5 11a7 7 0 0 1 14 0v9.4l-2.3-1.4-2.3 1.4-2.4-1.4-2.4 1.4-2.3-1.4L5 20.4z" fill="url(#gh)" stroke="#9A8BE0" stroke-width=".6" stroke-linejoin="round"/><ellipse cx="9.5" cy="10.6" rx="1" ry="1.4" fill="#2E2650"/><ellipse cx="14.5" cy="10.6" rx="1" ry="1.4" fill="#2E2650"/><ellipse cx="12" cy="14.6" rx="1.2" ry="1.5" fill="#2E2650"/><ellipse cx="7.8" cy="13" rx="1.1" ry="0.7" fill="#FF9FC0" fill-opacity=".45"/><ellipse cx="16.2" cy="13" rx="1.1" ry="0.7" fill="#FF9FC0" fill-opacity=".45"/>',
        'relieved': '<defs><radialGradient id="face" cx="0.38" cy="0.32" r="0.78"><stop offset="0" stop-color="#FFF2AE"/><stop offset=".55" stop-color="#FFD23F"/><stop offset="1" stop-color="#F29A1F"/></radialGradient><linearGradient id="tear" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B8EAFF"/><stop offset="1" stop-color="#3E9BF0"/></linearGradient></defs><circle cx="12" cy="12" r="9.6" fill="url(#face)" stroke="#D9861A" stroke-width=".6"/><ellipse cx="8.6" cy="6.6" rx="3.4" ry="1.7" fill="#FFFFFF" fill-opacity=".38" transform="rotate(-28 8.6 6.6)"/><path d="M7.2 10.6c.9.8 2.3.8 3.2 0M13.6 10.6c.9.8 2.3.8 3.2 0" fill="none" stroke="#5A3412" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/><path d="M7.4 8c.7-.5 1.6-.6 2.4-.4M16.6 8c-.7-.5-1.6-.6-2.4-.4" fill="none" stroke="#5A3412" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 15.2c1.7 1.4 4.3 1.4 6 0" fill="none" stroke="#5A3412" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="6.9" cy="13.7" rx="1.6" ry="1" fill="#FF7FA0" fill-opacity=".3"/><ellipse cx="17.1" cy="13.7" rx="1.6" ry="1" fill="#FF7FA0" fill-opacity=".3"/>',
        'smile': '<defs><radialGradient id="face" cx="0.38" cy="0.32" r="0.78"><stop offset="0" stop-color="#FFF2AE"/><stop offset=".55" stop-color="#FFD23F"/><stop offset="1" stop-color="#F29A1F"/></radialGradient><linearGradient id="tear" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B8EAFF"/><stop offset="1" stop-color="#3E9BF0"/></linearGradient></defs><circle cx="12" cy="12" r="9.6" fill="url(#face)" stroke="#D9861A" stroke-width=".6"/><ellipse cx="8.6" cy="6.6" rx="3.4" ry="1.7" fill="#FFFFFF" fill-opacity=".38" transform="rotate(-28 8.6 6.6)"/><ellipse cx="9" cy="10.6" rx="0.95" ry="1.35" fill="#5A3412"/><ellipse cx="15" cy="10.6" rx="0.95" ry="1.35" fill="#5A3412"/><path d="M8.6 14.6c1.9 1.7 4.9 1.7 6.8 0" fill="none" stroke="#5A3412" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>',
        'blush': '<defs><radialGradient id="face" cx="0.38" cy="0.32" r="0.78"><stop offset="0" stop-color="#FFF2AE"/><stop offset=".55" stop-color="#FFD23F"/><stop offset="1" stop-color="#F29A1F"/></radialGradient><linearGradient id="tear" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B8EAFF"/><stop offset="1" stop-color="#3E9BF0"/></linearGradient></defs><circle cx="12" cy="12" r="9.6" fill="url(#face)" stroke="#D9861A" stroke-width=".6"/><ellipse cx="8.6" cy="6.6" rx="3.4" ry="1.7" fill="#FFFFFF" fill-opacity=".38" transform="rotate(-28 8.6 6.6)"/><path d="M7.2 10.9c.9-1 2.3-1 3.2 0M13.6 10.9c.9-1 2.3-1 3.2 0" fill="none" stroke="#5A3412" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 15c1.7 1.4 4.3 1.4 6 0" fill="none" stroke="#5A3412" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="6.9" cy="13.7" rx="1.6" ry="1" fill="#FF7FA0" fill-opacity=".55"/><ellipse cx="17.1" cy="13.7" rx="1.6" ry="1" fill="#FF7FA0" fill-opacity=".55"/>',
        'grin': '<defs><radialGradient id="face" cx="0.38" cy="0.32" r="0.78"><stop offset="0" stop-color="#FFF2AE"/><stop offset=".55" stop-color="#FFD23F"/><stop offset="1" stop-color="#F29A1F"/></radialGradient><linearGradient id="tear" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B8EAFF"/><stop offset="1" stop-color="#3E9BF0"/></linearGradient></defs><circle cx="12" cy="12" r="9.6" fill="url(#face)" stroke="#D9861A" stroke-width=".6"/><ellipse cx="8.6" cy="6.6" rx="3.4" ry="1.7" fill="#FFFFFF" fill-opacity=".38" transform="rotate(-28 8.6 6.6)"/><path d="M7.2 10.9c.9-1 2.3-1 3.2 0M13.6 10.9c.9-1 2.3-1 3.2 0" fill="none" stroke="#5A3412" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/><path d="M7.8 13.4h8.4a4.2 4.2 0 0 1-8.4 0z" fill="#5A3412"/><path d="M8.1 13.4h7.8l-.4 1.3H8.5z" fill="#FFFFFF"/><path d="M10 17c.6-.9 3.4-.9 4 0-.9.6-3.1.6-4 0z" fill="#FF7A8A"/>',
        'run': '<defs><radialGradient id="skin" cx="0.38" cy="0.32" r="0.78"><stop offset="0" stop-color="#FFE3BF"/><stop offset="1" stop-color="#F2A65A"/></radialGradient><linearGradient id="cl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#C9D2E3"/></linearGradient></defs><circle cx="4.6" cy="14.8" r="1.9" fill="url(#cl)"/><circle cx="6.8" cy="13.4" r="2.1" fill="url(#cl)"/><circle cx="4.8" cy="12" r="1.5" fill="url(#cl)"/><path d="M14.2 8.4l3 1.5 1.5-2.2" fill="none" stroke="#E59A52" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M12.4 13l3.1 2.3-.9 4.4" fill="none" stroke="#3A5BD9" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/><path d="M12.4 13l-2.2 3.4H7.4" fill="none" stroke="#2E48B0" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/><path d="M14.7 7.6l-2.4 5.3" fill="none" stroke="#FF6B3D" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M14 8.7l-3.1.6-1.5 2.2" fill="none" stroke="#E59A52" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="15.7" cy="4.6" r="2.1" fill="url(#skin)" stroke="#C97A35" stroke-width=".5"/><ellipse cx="14.9" cy="20.2" rx="1.3" ry="0.7" fill="#262A3A"/><ellipse cx="6.8" cy="16.6" rx="0.7" ry="1.1" fill="#262A3A"/>',
        'clown1': '<defs><clipPath id="c"><circle cx="12" cy="12" r="12"/></clipPath></defs><image href="data:image/webp;base64,UklGRnAJAABXRUJQVlA4WAoAAAAgAAAAfwAAfwAASUNDUMgBAAAAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADZWUDggggcAADAnAJ0BKoAAgAA+bS6URyQiIiEpEOzYgA2JYwDTHFFWRKzubdZkXRDdwTNQFpeNnvxjXW7nvtY5KhJ3kYauRy9ckL4xg0iOsOdrFrDNdkNKofLhG+ppoYyzSvWjlotHZuTYg4MiZ4kIaBQZZrsbqrsezsqQ/sRm8Bomy/1Sa0Cs7GDWPF1xCObdB8XtE2A4Zph1Q9i+tOpxAZcuibaTCRmXLB7jcMrpSdemt8jZkgUArAo+bjYCKBTk3MhezAEMsoUqgwDHANGrNVnsE9tgXJ35roJ26gYcl9MnCblRffD39cpCcB47E8x8UC2p+nSKAJMN8meMGMqmR2bWgIWkaiB+YiO2FI1ZGLZ5nI1vIkbPEz98UHxXimsR/9a9fs91MQp9eM8Sw0e+F2LWulh4eyBomYLaf19Y+jTr1Umwqo+ehMAA/vw8pJzanOnTfqC35nrT+2LjgXIB7eY0NjxWGjWoA02wFoc5sdl3/8i8+GMfhezUKynNhai+/m9FcvNfX74s7NLFx9upK+3SX5TAZMZph3ErXXr/q0s7lQGrIHNbeUJwT0CR/cfk7rAp24jluveOIdnNAB2nonHmRHyuNIVn8vqb66bIYFnM1rnSGQKPEEnBlH/P/1XiB7dvwM0MlFk3XgFWH6Zhw+NmP4Uv30oy6WPZ6pjmG+JpsKnlHItB+7Cu9j3tcKlNGlpleC7sgvoWtCxYsr9gY1enmT7Yfi0WQlTiWntsqSU9UIdC7fjlkB1ekYasC5YKXwRs2Ud/xFc8KrIW0Kw2pouhYQDusty3XinS0Jvj1FekjXForPStFFs2hH0NNNTxdmahi7eKvhNlH76uIDnqKWZD0z5aFbfO6r9JyKPS1BRqp4X6r3JHts5BY2Xo+BqmhO81mdJKFy7lK99JBXo2veJB0LoMHfGBEqG6vHJRKNjISFlZ9Qe7LEWhctd4wYm7zO1uhqaUSQAvg2F5SUYZDmJhLOnr/jCYIC10j/Q4e6/eqOUxrkn84jdkZyA17OZrVo6h51fW6/aqDysMIImt6LTDUl807Qu1M735+skw2UV2e7+P96DdH+Tr4ay+s9iRNzOfiBd0nk2/bmhXF1S6GToxQORdisEnEMrFn0htR06T2cUHJgdWSo22y7TjPB3fD2l9kZNSrPRD06ZMmWNCqib61jikJ6maPhHUebi7sjxEfYBttTxty1xgZDkUlC8df+vCsn0JQ1aDkVReFDDq01sQP1A1NxVzSkJTS7B4alGQjWUOtp/uOllzFJeoeqKU4ThZhXXlB0xaPdTjRE6G3O4buolrsOwP5N2SCkP4yWBXMMF6J72OJjFwGh/EVIRYWUjbjz+v9pAevWK/bANDhTu1mi3hK19bN/DCdBRYwxK/WtD8Rb1XHu//DKOEOdhKr5eyepD/HW8jWTn/qopdfN4J6NMvAYjLRmFuu+WzKrFHLPtM7H4VluUCZzVLS33jJocS0wWnSMYjdyr13D8Bnv6MM8ha3sNXFZ28aA8PptCEQc8NBhFuQxDQg3kH7xDkgwxV/uXo/FsfP9crg7kv1Vvsp1pMe8DcpCgyzIZ+qWnlM4+VgZkOnmEF5ocwJ5Az5Z1ZQ3qEs6+257aAmbWuZjV22z9poz5zxPRYZhvlJgyZi/3enllFzCPbVlHqnljILejU1e6sGFLyYcLUkE7XKJIeEHgmJ7vrW5Y3ZbzMVTlErznC46xOKUfg95tNmZNBGgAPvvtM/Lu/8E4NeUHBdO+eQx7elnrQ55IXnPvvZQUKXiVgIFR4hPcOzaH9i9oUR8/b+u4jvsTM5Q00jaFxVmB4KESE6n7Wi5ALfeXVOzrC0C8gGFsdiy06Y7ztt8wh+Ys4BfxK7eUN1h4Z6AiSlCP4bZ8yLJ5Dhp6uH3dl6mWXnSWV/QAY6bx+5gTwXBhfZ6GmaGt4V4xBNq5ASSikDh+YFFpdrUZ3q1xpaxp0zpHPdf2k0eGrTidMbo37MFHKgVGTqnde6EpZtop7CVTTTcBQICGwhztvOnEK/yPF/ATj9ZJnn+9oFsJIz+YrTVw83nnhcdt1VN9E+dv9eE3QR5x70V1wWpX8X2CKrWQUmAGGEMhs0D4ruLgBo+0uPkKg/rNc7zw4CUKDfzVdLXvwjytd6flHlSe2NX6ra1oPGOcn1wRixN1MSV6DFFkiNPh69aQYmU88Cjy4ScJModgP9hadPM9QHJF0iMyvg6wGYe8KKutfEyArYPT67F1lVGUm6xNIMcxVCCxycLF+sajw2MebbabtXskMMLAvlLlxGGWg/pmb5ap7EyYffJ/0Gjt3Hpy16Be4IreknYCp+Zq/m1jJUnNuOSYZREzRne8KlEQpRD7CN6TKBK2b1U9Q5cospkZMCfdEQ9nABbz9ySVorpNHIKNoEjN1WR9ln6ZbDVeJEEJFfiySGk98+leNp3kNqjzlYjnlVV/OpMz+G3eshyVkz47QXibPBTO/2Casc/dfucxd+mW1sGohTeoGcyUDs2Hvu+s/iIazX2jdFttY4WbpjuVXnuAKHVyHZMvMQY3uYc4W6fzKFYtz2x24uUdIH7ScM+mAAAAA" width="24" height="24" clip-path="url(#c)"/>',
        'clown2': '<defs><clipPath id="c"><circle cx="12" cy="12" r="12"/></clipPath></defs><image href="data:image/webp;base64,UklGRiwKAABXRUJQVlA4WAoAAAAgAAAAfwAAfwAASUNDUMgBAAAAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADZWUDggPggAAFAoAJ0BKoAAgAA+ZSqSRaQioZn7BihABkSgDO5HIS/slJYA1wZtv7of7qLsqG/Z+swHTlzWPMPqG7q6uaM9WR9qhDAnlFN384dETKMfN9osp05zx6hcyg7+dOs4N9ToyAB7HwrG67ahWtgdW16XLbxY/POrwRPKqVjpyXZK3DQnmQ13ITElTmhnM4pvUCpNvvzPu7F+r4lZDIwHZVsYtoAdke/WPMIOH+y9vBFnSspfl4WMzLiaz0w4zzlKzgGOO60KgVvCErLaPPs+t2/mtCxOl74RVUxPQnpmXWutXnkuG4kaABode8f/1IzNHboP5/VyMnS7Iean4a/eNCgDrLao2FamKwM1EuX0Z5W7eUzN3j8Emc14Fbsqqwo0QO9rZBDa/qsYvcknzEimcZlG+pyDnn2oak/68kWNxwXPqal2hse22l3qHgRStwAA/vyR6um+nP28oC/lv5vbsq/glD4o1+sPzXeAXfPpiWlYkMIc1kd77VAFkmG/W/6TTlPV+eF6eMsQrWGbdsOU4EpOX9CnltB/NlTTkYeHcPEXEnmEAaB4bi+5weYh/MBklUGheLIo7F1ivVydRqkZpBsmzECnMzoKJWB2eJberNklvF+gyRnToagysQ7h+35YGhO90zDnR+QwwOe/pj/Y7t/9XOp7XcoTXp7/TqFdUtLoa2ol6mmNme10g90RslccITHiFTQjpFOuatQIBrNYU5oCu8m06euZr11/ZqVEwwNB9SANoInK5YfQCnavq2u5T2YI6Eu7Yyo3PyhPjtUb5ZGc1nE7auIEKc7QRsxVOxJaUvpATKBLXRvtOJ5owU/A94fp7VHvzNJfpe9HJ0GJgGyrLmBjOXgcUJ4/cOLPxtl+07rDgAwOAWxprdAaMPUqACDItOat7p4xBK96x+c6bfJPnCjtpxM/csAYtP6PWaGV2Q0t5fzC1/vlCVjUcxyfMniz8kxVTAsRan1f+wcTqZwEGZLuzgTpqiil04bboJci0RUb+P89agMaSCWsxMFe9EHJI2L478f/Y8DyPxPEfy47UoZWNUMYX61wRYTEn97d9CZU69kBM4gUGg2t5xj2Ri6tFZTghL7IgoCnypa+3KHHPqeW95eUf9TDsv6mDJDcFGeB2uWIxPyj7vq86SZDiNCibOlnHZya3bbGJV2o+W5WWDvHhXggKN1RL8a9BEUj7Y9Zkdw9SJzYSZSQejv8dURXMcybmC04vRY47Dq7hEgohsB6kkDnu/95W9WF3CFxCZHlU8nWcljaSb9m+JS/w6dYCWcdUaeGF4A71y9Bk763JC0nWC2ZNQCOiuuQ5ieNnSryZkbKwcqTvrHN1Fv76h4V1BO5eZbQoej9X5mbkdLbmsb8sf0LNxIQ5XzuAyUA5B8OypY0u6dNQFLwqpeZublLyyU1y7XPjyoQU/sqG0cFipwTsXNOsfr5GZntvL15jkdMvE6mJIKie/7qpup7QCH20JQNaNAQbZNzr6g+KHwo8XmD3huEUEn9vsgs1rN6FpGKa7n9yLX6UJLTorVLgaHyxI+uLImJm2iTvlBfMtlS7+tlEA6COiYDqDJwr7BYI+6B1eHqTUNIYCbpwfFIfp+GG1Gcve3yvP5tQGdpHF9hcZTl8zRbuvRww4lRlli3HDFdhSZZZ4oIA/gFmCyJAe0lJk6EQ3VF88NLlmbcBb2NPBJXIy+Y2jphRciw9dIFbFw+VJ/L1V+Pd49Pi0BU++zHIeclCKz32ESjMeXj3CLA2/UvJTitZSDXLjQPeGZLp8AjvvTFpz/aT00fJUmydzOJHEW4kUg8UQ/MU6unQCT1QF961or2Wvgb8LrjPHY0KDUQJEXZ+M8JKt1MOPRuFW6RrsF3Nnocq5AquTEuS1g03JYyInW1cSKL6PD96DXGa/SN0DyonYqlGJGm42L2P8CxKjHS65aPYl1eTe9gp2RTTMUoSVuQLmfhCd+vL/+YST4Xd3PD375P+m1Jd5M1PAWDbCwFbT5110YbxBgWaia2yBCFoGKpuoGH7wM6Yjij4Qt0iT1iWrut+7PQSPy8ToJumFuQuicCd+yPbG3XOP9toywUTWAFLJdyB96UV6puljY4wW6mO7MA2UsPLPxSKKAjfPdFRKdFdI2rIe2SlWDlZSHSiyEnW7Q8UhdksVsA2M7pYXhAHso3JEZCaiv7bwcPepxGViNqnlvOLhW+PmMCPItCZd2dwrrhtCkiMvTEptMsBoGC3v7nSSEpPbI3KdMDJdr4RJTXxYPmQFTtZ7b30HHJSQ1tATavm4hJm8Zklkk0okHiDBSiuNphDUZlT+v/UVPLj4EuCO/JSfIUfSl6N6fQzCdCJd3hJNsprJHs0DgiCezLvAkvH9Xf/MVR/uMOZLwqCGjY+vjt9AyrupL0WE3pJnwDuUJRpQm4goFdIlFLvVn4hwY2/I+xYnbl/gpNG7H9Sgt87YO8sQXb7YCtEYJRyunr5Efaen5379/XPrJ5l0nwBqDmf3V5Xv4afDbEFDe2uPbfDWpTHEX/mX1lsLa6hRygxE93AX2+KJCxt81BS7N4qPd1ZemcG+OyIZuwX49WuU8cT8wDbPT4/kCx5u4IkPxDs813+DqIBy9oOr4yvMldXgNsB+47JLGKJULXGMMe3gTySAtpaA3Vm9t21ifMgZMzHDCar4fSVdK7NizOogYWdJ2CGj0N13WrcywBYSVKEKDWcIcH2ccaIYDl0MLbd2j6/n2HPNgDL1+R9XmD1GR25OVCfH/PyIeU2aPP407hP9MBqK00dmQsUzLuONnc+/6Hoyfjl/wM5bXqeZ7415NakH309Tm7lK0AAAA=" width="24" height="24" clip-path="url(#c)"/>',
        'clown3': '<defs><clipPath id="c"><circle cx="12" cy="12" r="12"/></clipPath></defs><image href="data:image/webp;base64,UklGRsYKAABXRUJQVlA4WAoAAAAgAAAAfwAAfwAASUNDUMgBAAAAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADZWUDgg2AgAALArAJ0BKoAAgAA+aSySRaQioZgLRnxABoSgDMjEyM38551Nr/yXDlm2h/7htm5fIWldxr2p8eNAgdWrW/3LnkNKOoaSMKNzhcHSyfx/ND5Rr0nKn4gV+68/pm8TDn6K/h41jTGr2NThrN9kBdNnfVleZDDuXm9LgP5thsRfvc323dibBjM1d6qHrXVXsSpt6YxDYxbZzqx1fScFFQFJLGHplHR36/z5mH2tnuPy2LbPGdCqpCHuXwul4oQMfbVMxPuLJ3rqF+gM9QuMJGQsr5/LMQULnrFA3Q8Ghm9YajN2Xs39bO1PkWff3YszYCr0YUCcUaM7fDTQ9GduiD+soDLpsBlG4N+ei5Apdaxmu064K3ZEwBmfN1Z6ULfFf5RWCjEZ8bKbkEx8UUMDsVdNd3tP/ZUN1iWhdi4X9I8D6RIFIdjZK6nK5HaJ3cOqDjjpf+AlPv8nVjFuWCGivC28rc0I97cSkYgA/v6UJK+pmSNHx/PLk1X3eENlfjmv2osziUQBwNaY2ED9Wcxjz3VYR9DtO1abUKOVtTUzOlpgR9w4HGQnGv/l+PCTDBBbtdfHdacT4eHwZIw8hMko1m6kqFE4JT3/UtiJZEEQD4ZAeWE/TU1cQ90YbCXd23AzS9hOKFDWCaSnk/HJ2NMwvYU7xUahxM473MgnTv7g6gIG73H1uprIWnsFNPSnl/4d/Nkl+jO8J5n3UBu0uTSuShmRxg1LL99IiIIYH1xzK1Qivj0BU4Kvk4A1V50u3APV3MiF/NdEd7KX+RHloMKjw+aU1/mSwR4UVEMvYl+P1oCF7h6atTp+fdTgowjTB8shDtmONCq4mm+RVRfLWKUQhqnF2Es3MQnfMvo/BNa9KqKIM37yaZb4ScPyP2DrgkiaUacCiCeVv6K2+/Lkcgdd5EiS1MN862CHId3I4/K73MVb8XI+VF6Gfaua5afx7vi849LA3e3MbRY49tWf6hl+tgoMqPzoAxx5EaHEGRfNxqzw0PO7trpo0G+2lEMY1N34SN263zAymhw8uZYq5uIfPNcMwk5Eyy8HHNq3fe9ljBS9jX+8XFopWdeQK/dDV4xul2yTFow86xOo7tlLKkWD5qTSt/WPaL7kinxvmknYA8mzLdkHITkhsl/w/I/3HLJI/AOqkClULakrls7BZHjHUhOIJoFwQ7WpEUev7HZWFGONj7FFsX7SioO/smZc27NtIdLhEqGRKO7E8IW/4CXwD4oBd33WQbtEUW1efT+UVAuLQWrNiBNtHZljPlxQbq+dxWaz267S0GkgC37RBAyysWVp4vfDmuOo8tvozzg7a+ycj0E8txiNhpUhsdAq3DANY32JaMwssKt12SbBvw5K4DSNIX+zQrk6Kl3Ft0J33YsXjJp0ZkgP6+61b3YsZx/HXq78uxU5RfFb3Q7difT18/rcIValjpQ7wFA9xLXRXBMPNJeZfsvbMuKOZbZ9QMa1phkU7gwbUvelnkZ5vm46t90mB39eex3C/UvkGwdUisD5pm64nJV3sacsd4zhTeUbsPA48hGOqUjsJcjyeA0aRMxkBWrRcpcYs4yQIF7MMuRKiorSXXT6tV7S4W2dLCIyLR30tqRv/5RZNP/dALF1t92JB13h6DMZGABrjUUuoGjy1wz1ziPPLZxIpq4/0FyYkADZpSnuZOYe5UYGC3QZdw929mGVf06uO1xpx57SWt2rdqKYiMXS4PuiTIr7kc6J7GT6Swy/zVrMuEDsfeAct397ygzAYghDBFuvR/zFLPX+exrfYo0H0+IJSgAG/5LF4rzfyh6y4joqjdge6SafD+NAmkwueCgNeoRzoKfdNpFzbu3ctiOH3ecA6Bp11EGFscFtgIFsLJlncTJtTdZmj2mSMFOdiJyw5lVhVer5o1B3+Czfl/ufWpyybf4bKmRssTeMnrQN0A61qGdIpjo/RxwVvzULnCI+TvaC70JIMOjAPdvdTXtjwU4WOwm+aj4f5I/GzlQsAzWMQ+Gu6P/lKdok9Q+9860D7ySKla3iOosYUATVVxmCPltgshF0vh7EnHLdTWFoQTXUNaw+XN0E1bHOFWnNXvCuxilVSvdzJLh6qHqKzXIrV3X/+aqpSWph5WS6vRufywsOjZf/Oi2eigu/V/gQRexRlAbMlDyh7q2nFkSkZh0M46goTLyFnWwBN969mn/fz0FOEq7v0Appvy67tBmQHxxpMWoLxG/yfuE6CHBRrsiJAg4YRfMReyST852oDb75i9FCj2gBq6IiQW2BfEYuVlqAHLG/5v9OhOBRWyF7QikHKkzO0ogcVmoWFQjEmdtR/6jwBu552BVJ6/MoNVoe3MS1m+T4mfi9K6BZIzfG8zp44R2PDMqz89lRRvm/kQpxont7KC/5czMBI1uDYdDZOLmknTr5d32uLI93etlOQrRlKMEPXdDpv/GFeiKcB8zK1lV67/Mn+LWB+9U3G85AMwYB7UL7OvAUrYiPZ0nyBqQM62sLZqM5ld5kkP1kQT0pLZdj8Wjqj9GsnLRUDUIJRv8GpxNK1CZsKG1d28rCVpCsAfV+V+zYRwBY7R83hF1sMN2RahEvt3MRlM2hUqkxwUl6sa+VFuJQ01nw5cS8qzRy/axfo6l3KFCPF9jWgXYvIjBP/X+vu2twZVnPMBjIZbUrgeJ59zz7JXc+G/OTrwmtkDY/2qknRM1s9DAC2XIEMz9bx03v2P8Crrhzf8e9kZsXjY4Gxej3olISciqdQxLwt0KpNHkfyM/B3A05pqPTmlhD/ZqLv4jldkG8g/a+3pR1NZi4DL3dQAVUOSlxa6PZTOE/+838Z8YU6+sXSam4LsCogEAcwe6feFgBUohafL8d2b3xi2HdCor4THb/z/J1y+WMjTQKRe6fvbmF78W/a0cxPZbnPh1OIOyYYPBkpBMUh+D5lnOWrpzy6NjbaxFZjvvt0fB4+C8mL8ubM+uXq7C2/5oq7MH8GOQRrPVR1ZFJnzlQxeW08Wjf+ca0dSIgH+Fqugmlz7XgQr0fHGXqakK6AAAA" width="24" height="24" clip-path="url(#c)"/>',
        'clown4': '<defs><clipPath id="c"><circle cx="12" cy="12" r="12"/></clipPath></defs><image href="data:image/webp;base64,UklGRqQLAABXRUJQVlA4WAoAAAAgAAAAfwAAfwAASUNDUMgBAAAAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADZWUDggtgkAANArAJ0BKoAAgAA+bSySRaQioZfKVmxABsSyAGmOGmNCSLZn8nvvxv7Gvrg3BPOvaeDPpvn1srdPYrtx21DO/l7aeCa55eNQbdd/1gVRFuY/7O9ie9FBahvjBpkGGMZ3/d2QXnZzELWQQrrPiIMSKNm3HrfgZWaHriu2Cc3w/EyH7zEBsyIqDsOMmuUStzEbMfVwQwdvsa8Khs9Is6qmOOK2rsUoH1n2sv1gBQ9urxhLBvl5vHNcqUVEnkk2zQdUFbSqsgQ2vk4GwfypYkxk+JuabUvGGUBYiBhpZkHbu9OteoVv8tam37hqp9I9vnutYKEHudEbY5nvvCVYwZAHOLR73SspayCXIVbevaLSDqdoYY05LXZ0alkQFj3RKZwLuWnU9u4a5sDuiy3JGnkzWPF8h3kG3hr2TCJvWxOHWoT6JJ1/JXmzWtq16E4WufWeM088KaD0LpM+S/l+gw//MlMtRBj0S/gAAP78kcJO02oR5PNJlZ8eUdHeYi/hRCD5nhxf/nKkTOtFQ91xlrjyg6YXrVFbZbhADAqQlgdQvALEovt6fdDvEGqvn56Nka2TpeV5/PHq7kw81znTADF+XJtZhIo3bwTkxmhpVXDO8NE/KCadi0Lx2U7s+jxIkTCFVFPdxsYEFA5dEcpgS69yDp3rC8OWwX5S9zqH2oiqIkt3g6PEHa3TVGMVzyThLdTpI9D5VixQZQ+brjzTOacr5QvHR9E9JiMHHzjzye6XeBLNhjgBdXOJsHYYBk8ArOpuPd9aahcorEaCnL7aSAOiCO9r5ageutibhCmFqQlz/8qnudxSnyP8hWBk1nTtxf0p1Ke9i1ItkFKb/14GXkZjmJP+UaqQjjzYqCqn/t82Zgc9io+m3ff7I05H46OVQCgv0GRuaS7Yuldf3lIloWoFj3icJ7j4y8M7V3XNCzrI5Kcc9r8LnKsxOfIWMCDzx/1kq/ic4UZ3aWO1CtYTLFqs9RfbvKW4WuTbkOQRE49Z6E5pNd6GzqJ/yVT8u/paybLs+BuTjGkbWLyZWtg3PLMd8Vm+8c4Fsmerw85ysJE/y6J7zp/ptYWRWfCtweDktMflBLcR0OJWPYt0phyo2TJ4tp86NNSUwmXT3DFoSHLY2u+qEyKWgvHM5+N8suPxJqX9jsjxyM5mqhbZ40HmMIUBGp9sD8qVF7IAhPzOg5oyntcrngAveDDr/gOJc+f/iJ4xWnA9VMVVD+TqVoymf9eDGdIgmT0ZSPbmoNvkBDbw6sOCq1pn8BVCOZvpv/Ya7Ieoe/0WbBOP5v3G/23e9KMZiIqi5b3CSVJKyoT7jVPxhuXFX6RjzfAKozTA6Tl+hFHMQJg97yUnBGzK7++j93wOV0SeWh1cP2E/Rf281gt3AfqlMULJR3dO7XpL/UbYXFfDOcap4RXeEp1cLoyxm8wWECgKufZF3qGLgDFILQztQM1n0Aqi0e1GjuMGs80E7fEtYdztbHORWvc9yHSak93TSOy/O8fEXZFsWETiB2hSIvzgEdM/As0F8m0CwVvaEQ5QRlApRU4WKxvCwYnfqs/JEJqdzhfZm/Lr9djSIwqxfGcMCIgBvbjPzK86fQU7So6d1NfjiW5uQ0PNTq4sMOjiAuUSsT2feXTtUCEC90pzlJVNiFiVvSSi/Jwbyl14BJMB3Xz0aUwSyOqvBJJoABxR3z8Q/rsSvX48q3No4nG5122RMY+v+P1KCqG/nSkqi2yXwaw7grwxjPCu9yTOttw3JsEM0IVUHg4+EarsXB95EZ370xDMMlvK3+GQtwThw46XLBgXM3+t8c4cD4WkcQuyMUEI+JoSFfWbbjQlqsZtO5sJmIleOxn07acVmkNgK9Yj8/7/0Pi2ggvdZF191iVg3jz7lTGOJrnL1FVqQYbf8PIDpIBb7E8YuVDvCylzRQrjOTWaaqlVP/2GITaOpqk8cH2l8GqOUyYuBqK484q4xNalv/3FlhTA9gBvErVxymI1t6dSOPjRR40ZrtdYfEdwZP+S8Xs7WZhgBIJYsfGSuOd3tZeNknigQJEl0eb9ZC5ImPLDV+d7Z8j04USQZstqETptu7qkSyju7IBQonETQM7tb1mMLDT+H+bXKP5V8qudABjgjH8kjdX1a8Xk+rp10Kz5ONnJZbul+DP7ObEkZn2uBflSMvIwMd1wh712su22j9PZqmmJWYHAC5Wvwb/azlnTaS3w3Xt2N+nkHVCm/6m1mRc4rEGcgtWFmlEBehpHR7BE2SolgzLRD0bsU9lRKtwfHsjaxGG6W1Ds4qjCSLVidl8BOLqivZr4/lQAWoi8eB1rVbQlflhoOYov2a+aWE7ri8mdKylHXDmggtSiXhj5eUL9w+kBy/4sgO0yp7BKDnJ3yPmDDZ+y5yG3Pbj6tSJ2bYGII5AUK8U1iNPc/dn+u1bUANWTT2520yQu8DwXmoGk6i3ZzGLgxBjd/vb/HuihQnfkTkaaZZn6gpOEweO6KTn+DnFMiLyHXf1Gn8+rs0KqTjcHIBV0NcZZ3o4nKfIU0fsHhZdZmimhRvacY7QniHcHCe8S0Ocx8przKtlBwUN6SfWo4LQv7lVvxcZ7TBBsekG7E2IK49Zzt8S6WDufLj4DpUAzgrRrG5FAQMIJ0QgwOaJjfHTv6+KvmMzwof+QFevQZT14EhMzjh3rOuIQOyOv9zTfg6vszJrhVFEvC6rCGUueQ0knLtx4mrGeg0i0H/JNYSIxY7CpP7CPzvs7Ug2BTdzTHaWRrkGm+jw61JiHbdvW7DN03x9xQDO92c/QBmJIxzQXO2jtQn2GHCGPN5rF7vhzbeX2Tx0/1RJ0/S0MnoOCTuozEv89L2Dq4wGTcYV5nZvhldWy4fLp63pz2N52qFCF2/wcUgaiZr6ny3x4edgPjAzzqVV7/jAWvMt9g0uHj+kd5P3/9Ltl/aBGC6MexP/Og+c91XsW43gSd439/Hhz2H+QuY5vto9ZOhl28Dw0JRpdtujId74C1hNUNCPSifpcAihRN2RB0BBLqfErb8jAficmDq7aSfPn42GRgKcChpqz7qDLpd8Ciss9hcKidLGVhYXyX/9lnAdwLgYGPjuNK4RSveo5PHml+k3HJxQHvreejWFCqDwnc7V7aw68KgQCePje27Hm4mPTgsz3UDrbaGxykxyDL9DsKxLI187s3295X+a6sZ7Y/J/ECVUtHbJ33z1h/+ovsUOMq4CD8ivs+fI5mIC2UaKmvHP3ekrZ7rC4oknz+a96fzSXEq7aHASfEEKkHqhO9Fie4mPuZ5dLySC2dC7gw2szs72VTekO7LG7mWz6vT1MeaWSlItYAAAA" width="24" height="24" clip-path="url(#c)"/>',
        'g-snake': '<defs><linearGradient id="sk" x1="4" y1="6" x2="20" y2="19" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#B6F06A"/><stop offset="0.5" stop-color="#3FCB6B"/><stop offset="1" stop-color="#16935A"/></linearGradient><radialGradient id="gold" cx="0.35" cy="0.3" r="0.8"><stop offset="0" stop-color="#FFF6C2"/><stop offset="0.5" stop-color="#FFC93C"/><stop offset="1" stop-color="#E08A00"/></radialGradient></defs><ellipse cx="12" cy="21.4" rx="7.5" ry="1.1" fill="#1A1430" fill-opacity=".18"/><path d="M5 18.4h9.4a3.2 3.2 0 0 0 0-6.4H9.6a3.2 3.2 0 0 1 0-6.4h5.2" fill="none" stroke="#11704A" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" transform="translate(0 .35)"/><path d="M5 18.4h9.4a3.2 3.2 0 0 0 0-6.4H9.6a3.2 3.2 0 0 1 0-6.4h5.2" fill="none" stroke="url(#sk)" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M5.6 17.7h8.6M8 10.6c-.6-.6-.9-1.4-.9-2.2M10 5h4" fill="none" stroke="#E6FFC4" stroke-width=".7" stroke-linecap="round" stroke-opacity=".75"/><ellipse cx="16.2" cy="5.6" rx="2.6" ry="2.2" fill="url(#sk)"/><circle cx="16.9" cy="4.9" r=".75" fill="#FFFFFF"/><circle cx="17.1" cy="5" r=".38" fill="#14301F"/><path d="M18.7 6.1l1.4.4M20.1 6.5l.6-.5M20.1 6.5l.5.6" fill="none" stroke="#FF4D6D" stroke-width=".55" stroke-linecap="round"/><circle cx="19.4" cy="16.6" r="2" fill="url(#gold)"/><ellipse cx="18.8" cy="15.9" rx="0.7" ry="0.4" fill="#FFFFFF" fill-opacity="0.55" transform="rotate(-30 18.8 15.9)"/><path d="M19.4 14.6c.2-.7.7-1.1 1.3-1.2" fill="none" stroke="#6A4A12" stroke-width=".5" stroke-linecap="round"/>',
        'g-pool': '<defs><radialGradient id="ball" cx="0.35" cy="0.3" r="0.85"><stop offset="0" stop-color="#5B5670"/><stop offset="0.45" stop-color="#22202E"/><stop offset="1" stop-color="#07060C"/></radialGradient><linearGradient id="cue" x1="14" y1="3" x2="21" y2="10" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#F3D9A4"/><stop offset="0.7" stop-color="#C98A45"/><stop offset="1" stop-color="#7A4A1E"/></linearGradient></defs><ellipse cx="12" cy="21.4" rx="7.5" ry="1.1" fill="#1A1430" fill-opacity=".18"/><path d="M14.6 9.4L21 3" stroke="#6A3E16" stroke-width="2" stroke-linecap="round"/><path d="M14.6 9.4L21 3" stroke="url(#cue)" stroke-width="1.5" stroke-linecap="round"/><path d="M14.6 9.4l1-1" stroke="#2F6BFF" stroke-width="1.5" stroke-linecap="round"/><circle cx="10.5" cy="13.5" r="7.2" fill="url(#ball)"/><circle cx="10.1" cy="12.9" r="3.1" fill="#FFFFFF"/><circle cx="10.1" cy="12" r=".95" fill="none" stroke="#14121C" stroke-width=".75"/><circle cx="10.1" cy="13.75" r="1.15" fill="none" stroke="#14121C" stroke-width=".75"/><ellipse cx="7.2" cy="9.6" rx="2.2" ry="1.1" fill="#FFFFFF" fill-opacity="0.45" transform="rotate(-35 7.2 9.6)"/><ellipse cx="14.2" cy="17.8" rx="1.3" ry="0.5" fill="#FFFFFF" fill-opacity="0.12" transform="rotate(-35 14.2 17.8)"/>',
        'g-typist': '<defs><linearGradient id="kbd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#A493FF"/><stop offset="1" stop-color="#6A55E0"/></linearGradient></defs><ellipse cx="12" cy="20.4" rx="9" ry="1.1" fill="#1A1430" fill-opacity=".18"/><rect x="2" y="5.5" width="20" height="13" rx="3" fill="url(#kbd)"/><rect x="2.5" y="6" width="19" height="12" rx="2.6" fill="none" stroke="#FFFFFF" stroke-opacity=".25"/><g fill="#F4F1FF"><rect x="4.6" y="8.3" width="2.2" height="2.2" rx=".5"/><rect x="7.7" y="8.3" width="2.2" height="2.2" rx=".5"/><rect x="10.8" y="8.3" width="2.2" height="2.2" rx=".5"/><rect x="13.9" y="8.3" width="2.2" height="2.2" rx=".5"/><rect x="17" y="8.3" width="2.2" height="2.2" rx=".5"/><rect x="6.1" y="11.4" width="2.2" height="2.2" rx=".5"/><rect x="9.2" y="11.4" width="2.2" height="2.2" rx=".5"/><rect x="12.3" y="11.4" width="2.2" height="2.2" rx=".5"/><rect x="15.4" y="11.4" width="2.2" height="2.2" rx=".5"/><rect x="7" y="14.6" width="10" height="2" rx=".6"/></g>',
        'g-reflex': '<defs><radialGradient id="case" cx="0.35" cy="0.3" r="0.8"><stop offset="0" stop-color="#FFB27A"/><stop offset="0.6" stop-color="#FF6A3D"/><stop offset="1" stop-color="#C9341A"/></radialGradient><radialGradient id="face" cx="0.4" cy="0.35" r="0.8"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#E9E4F2"/></radialGradient><linearGradient id="bolt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF27A"/><stop offset="1" stop-color="#FFB400"/></linearGradient></defs><ellipse cx="12" cy="21.4" rx="7.5" ry="1.1" fill="#1A1430" fill-opacity=".18"/><rect x="10.4" y="1.8" width="3.2" height="1.8" rx=".6" fill="#C9341A"/><rect x="11.3" y="3.2" width="1.4" height="1.6" fill="#E0502A"/><rect x="17.2" y="4.6" width="2" height="1.4" rx=".5" fill="#C9341A" transform="rotate(45 18.2 5.3)"/><circle cx="12" cy="13" r="8.2" fill="url(#case)"/><circle cx="12" cy="13" r="6.2" fill="url(#face)"/><path d="M12 7.6v.9M12 17.5v.9M6.6 13h.9M16.5 13h.9" stroke="#B9B2C8" stroke-width=".7" stroke-linecap="round"/><path d="M12.9 8.4L9.6 13.6h2.6l-1 4 3.4-5.4h-2.6z" fill="url(#bolt)" stroke="#E08A00" stroke-width=".45" stroke-linejoin="round"/><ellipse cx="8.4" cy="8.2" rx="2.4" ry="1.1" fill="#FFFFFF" fill-opacity="0.45" transform="rotate(-38 8.4 8.2)"/>',
        'g-tasbih': '<defs><radialGradient id="bd" cx="0.35" cy="0.3" r="0.8"><stop offset="0" stop-color="#7FF0D8"/><stop offset="0.55" stop-color="#17B897"/><stop offset="1" stop-color="#0B6E5E"/></radialGradient><radialGradient id="gd" cx="0.35" cy="0.3" r="0.8"><stop offset="0" stop-color="#FFF2B0"/><stop offset="0.6" stop-color="#FFC93C"/><stop offset="1" stop-color="#C98500"/></radialGradient></defs><ellipse cx="12" cy="21.4" rx="7.5" ry="1.1" fill="#1A1430" fill-opacity=".18"/><ellipse cx="12" cy="9.6" rx="6.3" ry="5.6" fill="none" stroke="#9A7A4A" stroke-width=".5"/><circle cx="12.00" cy="4.00" r="1.35" fill="url(#bd)"/><circle cx="11.55" cy="3.55" r=".42" fill="#FFFFFF" fill-opacity=".75"/><circle cx="15.15" cy="4.75" r="1.35" fill="url(#bd)"/><circle cx="14.70" cy="4.30" r=".42" fill="#FFFFFF" fill-opacity=".75"/><circle cx="17.46" cy="6.80" r="1.35" fill="url(#bd)"/><circle cx="17.01" cy="6.35" r=".42" fill="#FFFFFF" fill-opacity=".75"/><circle cx="18.30" cy="9.60" r="1.35" fill="url(#bd)"/><circle cx="17.85" cy="9.15" r=".42" fill="#FFFFFF" fill-opacity=".75"/><circle cx="17.46" cy="12.40" r="1.35" fill="url(#bd)"/><circle cx="17.01" cy="11.95" r=".42" fill="#FFFFFF" fill-opacity=".75"/><circle cx="15.15" cy="14.45" r="1.35" fill="url(#bd)"/><circle cx="14.70" cy="14.00" r=".42" fill="#FFFFFF" fill-opacity=".75"/><circle cx="8.85" cy="14.45" r="1.35" fill="url(#bd)"/><circle cx="8.40" cy="14.00" r=".42" fill="#FFFFFF" fill-opacity=".75"/><circle cx="6.54" cy="12.40" r="1.35" fill="url(#bd)"/><circle cx="6.09" cy="11.95" r=".42" fill="#FFFFFF" fill-opacity=".75"/><circle cx="5.70" cy="9.60" r="1.35" fill="url(#bd)"/><circle cx="5.25" cy="9.15" r=".42" fill="#FFFFFF" fill-opacity=".75"/><circle cx="6.54" cy="6.80" r="1.35" fill="url(#bd)"/><circle cx="6.09" cy="6.35" r=".42" fill="#FFFFFF" fill-opacity=".75"/><circle cx="8.85" cy="4.75" r="1.35" fill="url(#bd)"/><circle cx="8.40" cy="4.30" r=".42" fill="#FFFFFF" fill-opacity=".75"/><circle cx="12" cy="15.6" r="1.6" fill="url(#gd)"/><path d="M12 17.2v1.2M10.6 21.2l1.4-2.8 1.4 2.8z" fill="url(#gd)" stroke="#C98500" stroke-width=".5" stroke-linejoin="round"/><path d="M11.2 21.1l.4-1.6M12 21.2v-1.8M12.8 21.1l-.4-1.6" stroke="#B07000" stroke-width=".35" stroke-linecap="round"/>',
        'g-ludo': '<defs><linearGradient id="base" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#DCD6EA"/></linearGradient></defs><ellipse cx="12" cy="21.4" rx="7.5" ry="1.1" fill="#1A1430" fill-opacity=".18"/><rect x="2.6" y="3.4" width="18.8" height="18" rx="2.6" fill="#B9B0D1"/><rect x="2.6" y="2.6" width="18.8" height="18" rx="2.6" fill="url(#base)"/><rect x="3.6" y="3.6" width="6.6" height="6.6" rx="1.4" fill="#FF5A5F"/><circle cx="6.9" cy="6.9" r="1.6" fill="#FFFFFF"/><circle cx="6.9" cy="6.9" r=".9" fill="#D7263D"/><rect x="13.8" y="3.6" width="6.6" height="6.6" rx="1.4" fill="#3DCB6E"/><circle cx="17.1" cy="6.9" r="1.6" fill="#FFFFFF"/><circle cx="17.1" cy="6.9" r=".9" fill="#1E9A4C"/><rect x="3.6" y="13" width="6.6" height="6.6" rx="1.4" fill="#3B8CFF"/><circle cx="6.9" cy="16.3" r="1.6" fill="#FFFFFF"/><circle cx="6.9" cy="16.3" r=".9" fill="#1C5FD0"/><rect x="13.8" y="13" width="6.6" height="6.6" rx="1.4" fill="#FFC93C"/><circle cx="17.1" cy="16.3" r="1.6" fill="#FFFFFF"/><circle cx="17.1" cy="16.3" r=".9" fill="#E09A00"/><path d="M10.2 10.2L12 11.6 13.8 10.2z" fill="#3DCB6E"/><path d="M10.2 10.2L12 11.6 10.2 13z" fill="#FF5A5F"/><path d="M10.2 13L12 11.6 13.8 13z" fill="#3B8CFF"/><path d="M13.8 10.2L12 11.6 13.8 13z" fill="#FFC93C"/><ellipse cx="6" cy="4.6" rx="2.2" ry="0.7" fill="#FFFFFF" fill-opacity="0.35" transform="rotate(-15 6 4.6)"/>',
        'g-tetris': '<defs></defs><ellipse cx="12" cy="21.4" rx="7.5" ry="1.1" fill="#1A1430" fill-opacity=".18"/><rect x="3" y="10" width="3.6" height="3.6" rx=".7" fill="#5B2BB5"/><rect x="3.35" y="10.3" width="2.9000000000000004" height="2.85" rx=".55" fill="#9B5CF6"/><rect x="3.6" y="10.5" width="2.4000000000000004" height="1.1520000000000001" rx=".4" fill="#E6CCFF" fill-opacity=".9"/><rect x="6.6" y="10" width="3.6" height="3.6" rx=".7" fill="#5B2BB5"/><rect x="6.949999999999999" y="10.3" width="2.9000000000000004" height="2.85" rx=".55" fill="#9B5CF6"/><rect x="7.199999999999999" y="10.5" width="2.4000000000000004" height="1.1520000000000001" rx=".4" fill="#E6CCFF" fill-opacity=".9"/><rect x="10.2" y="10" width="3.6" height="3.6" rx=".7" fill="#5B2BB5"/><rect x="10.549999999999999" y="10.3" width="2.9000000000000004" height="2.85" rx=".55" fill="#9B5CF6"/><rect x="10.799999999999999" y="10.5" width="2.4000000000000004" height="1.1520000000000001" rx=".4" fill="#E6CCFF" fill-opacity=".9"/><rect x="6.6" y="6.4" width="3.6" height="3.6" rx=".7" fill="#5B2BB5"/><rect x="6.949999999999999" y="6.7" width="2.9000000000000004" height="2.85" rx=".55" fill="#9B5CF6"/><rect x="7.199999999999999" y="6.9" width="2.4000000000000004" height="1.1520000000000001" rx=".4" fill="#E6CCFF" fill-opacity=".9"/><rect x="13.8" y="10" width="3.6" height="3.6" rx=".7" fill="#B4520F"/><rect x="14.15" y="10.3" width="2.9000000000000004" height="2.85" rx=".55" fill="#FF9A3D"/><rect x="14.4" y="10.5" width="2.4000000000000004" height="1.1520000000000001" rx=".4" fill="#FFE0B0" fill-opacity=".9"/><rect x="13.8" y="13.6" width="3.6" height="3.6" rx=".7" fill="#B4520F"/><rect x="14.15" y="13.9" width="2.9000000000000004" height="2.85" rx=".55" fill="#FF9A3D"/><rect x="14.4" y="14.1" width="2.4000000000000004" height="1.1520000000000001" rx=".4" fill="#FFE0B0" fill-opacity=".9"/><rect x="13.8" y="17.2" width="3.6" height="3.6" rx=".7" fill="#B4520F"/><rect x="14.15" y="17.5" width="2.9000000000000004" height="2.85" rx=".55" fill="#FF9A3D"/><rect x="14.4" y="17.7" width="2.4000000000000004" height="1.1520000000000001" rx=".4" fill="#FFE0B0" fill-opacity=".9"/><rect x="17.4" y="17.2" width="3.6" height="3.6" rx=".7" fill="#B4520F"/><rect x="17.75" y="17.5" width="2.9000000000000004" height="2.85" rx=".55" fill="#FF9A3D"/><rect x="18.0" y="17.7" width="2.4000000000000004" height="1.1520000000000001" rx=".4" fill="#FFE0B0" fill-opacity=".9"/><rect x="3" y="17.2" width="3.6" height="3.6" rx=".7" fill="#1E7A45"/><rect x="3.35" y="17.5" width="2.9000000000000004" height="2.85" rx=".55" fill="#3DCB6E"/><rect x="3.6" y="17.7" width="2.4000000000000004" height="1.1520000000000001" rx=".4" fill="#D2FFB8" fill-opacity=".9"/><rect x="6.6" y="17.2" width="3.6" height="3.6" rx=".7" fill="#1E7A45"/><rect x="6.949999999999999" y="17.5" width="2.9000000000000004" height="2.85" rx=".55" fill="#3DCB6E"/><rect x="7.199999999999999" y="17.7" width="2.4000000000000004" height="1.1520000000000001" rx=".4" fill="#D2FFB8" fill-opacity=".9"/><rect x="6.6" y="13.6" width="3.6" height="3.6" rx=".7" fill="#1E7A45"/><rect x="6.949999999999999" y="13.9" width="2.9000000000000004" height="2.85" rx=".55" fill="#3DCB6E"/><rect x="7.199999999999999" y="14.1" width="2.4000000000000004" height="1.1520000000000001" rx=".4" fill="#D2FFB8" fill-opacity=".9"/><rect x="10.2" y="13.6" width="3.6" height="3.6" rx=".7" fill="#1E7A45"/><rect x="10.549999999999999" y="13.9" width="2.9000000000000004" height="2.85" rx=".55" fill="#3DCB6E"/><rect x="10.799999999999999" y="14.1" width="2.4000000000000004" height="1.1520000000000001" rx=".4" fill="#D2FFB8" fill-opacity=".9"/>',
        'g-breakout': '<defs><radialGradient id="ball" cx="0.35" cy="0.3" r="0.8"><stop offset="0" stop-color="#FFFFFF"/><stop offset="0.6" stop-color="#E6E0FF"/><stop offset="1" stop-color="#9C8CF0"/></radialGradient><linearGradient id="pad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B7A6FF"/><stop offset="1" stop-color="#5B3FD9"/></linearGradient></defs><ellipse cx="12" cy="21.4" rx="7.5" ry="1.1" fill="#1A1430" fill-opacity=".18"/><rect x="2.6" y="3" width="5.8" height="3" rx=".6" fill="#B5203A"/><rect x="2.9" y="3.25" width="5.2" height="2.4" rx=".5" fill="#FF5A6E"/><rect x="3.2" y="3.45" width="4.6" height=".8" rx=".4" fill="#FFD0D6" fill-opacity=".9"/><rect x="9.1" y="3" width="5.8" height="3" rx=".6" fill="#B4620F"/><rect x="9.4" y="3.25" width="5.2" height="2.4" rx=".5" fill="#FFA83D"/><rect x="9.7" y="3.45" width="4.6" height=".8" rx=".4" fill="#FFE6B0" fill-opacity=".9"/><rect x="15.6" y="3" width="5.8" height="3" rx=".6" fill="#B48A00"/><rect x="15.9" y="3.25" width="5.2" height="2.4" rx=".5" fill="#FFD23F"/><rect x="16.2" y="3.45" width="4.6" height=".8" rx=".4" fill="#FFF5B0" fill-opacity=".9"/><rect x="2.6" y="6.6" width="5.8" height="3" rx=".6" fill="#1E7A45"/><rect x="2.9" y="6.85" width="5.2" height="2.4" rx=".5" fill="#3DCB6E"/><rect x="3.2" y="7.05" width="4.6" height=".8" rx=".4" fill="#D2FFB8" fill-opacity=".9"/><rect x="15.6" y="6.6" width="5.8" height="3" rx=".6" fill="#1C4FB8"/><rect x="15.9" y="6.85" width="5.2" height="2.4" rx=".5" fill="#3B8CFF"/><rect x="16.2" y="7.05" width="4.6" height=".8" rx=".4" fill="#C9E3FF" fill-opacity=".9"/><path d="M11.9 7.6l1 4.6" stroke="#B7A6FF" stroke-width=".6" stroke-dasharray=".8 .8" stroke-linecap="round"/><circle cx="13.6" cy="14.4" r="1.9" fill="url(#ball)"/><ellipse cx="13" cy="13.8" rx="0.6" ry="0.35" fill="#FFFFFF" fill-opacity="0.55" transform="rotate(-30 13 13.8)"/><rect x="7" y="18.6" width="10" height="2.4" rx="1.2" fill="url(#pad)"/><rect x="8" y="18.9" width="8" height=".7" rx=".35" fill="#FFFFFF" fill-opacity=".6"/>',
        'g-aim': '<defs><radialGradient id="rim" cx="0.4" cy="0.35" r="0.75"><stop offset="0" stop-color="#FF8A8A"/><stop offset="0.7" stop-color="#E5263D"/><stop offset="1" stop-color="#A3122A"/></radialGradient><linearGradient id="fl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7FB2FF"/><stop offset="1" stop-color="#2F5FE0"/></linearGradient></defs><ellipse cx="12" cy="21.4" rx="7.5" ry="1.1" fill="#1A1430" fill-opacity=".18"/><circle cx="11" cy="12.4" r="8.4" fill="url(#rim)"/><circle cx="11" cy="12.4" r="6.4" fill="#FFFFFF"/><circle cx="11" cy="12.4" r="4.4" fill="url(#rim)"/><circle cx="11" cy="12.4" r="2.4" fill="#FFFFFF"/><circle cx="11" cy="12.4" r="1.1" fill="#E5263D"/><path d="M11.2 12.2l7.2-7.2" stroke="#3A3448" stroke-width=".9" stroke-linecap="round"/><path d="M18.4 5l1.6-2.6.7 1.9 1.9.7L20 6.6z" fill="url(#fl)"/><ellipse cx="7.4" cy="7.6" rx="2.4" ry="1.1" fill="#FFFFFF" fill-opacity="0.4" transform="rotate(-38 7.4 7.6)"/>',
        'g-board': '<defs><linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE58A"/><stop offset="1" stop-color="#F0A500"/></linearGradient><linearGradient id="silv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F2F4F8"/><stop offset="1" stop-color="#A9B2C3"/></linearGradient><linearGradient id="brz" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFC79A"/><stop offset="1" stop-color="#C8743A"/></linearGradient><radialGradient id="cup" cx="0.35" cy="0.3" r="0.85"><stop offset="0" stop-color="#FFF6C2"/><stop offset="0.55" stop-color="#FFC93C"/><stop offset="1" stop-color="#D08A00"/></radialGradient></defs><ellipse cx="12" cy="21.4" rx="7.5" ry="1.1" fill="#1A1430" fill-opacity=".18"/><rect x="8.6" y="12" width="6.8" height="9.4" rx=".8" fill="url(#gold)"/><rect x="8.6" y="12" width="6.8" height="1.2" rx=".6" fill="#FFF3C0"/><rect x="2.6" y="14.6" width="6.2" height="6.8" rx=".8" fill="url(#silv)"/><rect x="2.6" y="14.6" width="6.2" height="1.1" rx=".55" fill="#FFFFFF"/><rect x="15.2" y="16.4" width="6.2" height="5" rx=".8" fill="url(#brz)"/><rect x="15.2" y="16.4" width="6.2" height="1.1" rx=".55" fill="#FFE2C8"/><path d="M11.3 15.6l1-.7v3.9" fill="none" stroke="#A86A00" stroke-width=".9" stroke-linecap="round" stroke-linejoin="round"/><path d="M9.4 3h5.2v2.8a2.6 2.6 0 0 1-5.2 0z" fill="url(#cup)"/><path d="M9.4 3.6H8.2a1.3 1.3 0 0 0 1.4 1.9M14.6 3.6h1.2a1.3 1.3 0 0 1-1.4 1.9" fill="none" stroke="#E0A000" stroke-width=".6"/><rect x="11.4" y="8.2" width="1.2" height="1.6" fill="#E0A000"/><rect x="10.2" y="9.8" width="3.6" height="1.4" rx=".4" fill="#B57A00"/><ellipse cx="10.6" cy="3.9" rx="0.6" ry="0.9" fill="#FFFFFF" fill-opacity="0.55" transform="rotate(0 10.6 3.9)"/>',
        'f-xp': '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E1D2FF"/><stop offset="1" stop-color="#8B6CF0"/></linearGradient><clipPath id="c"><path d="M12 3l7.5 4.5v9L12 21l-7.5-4.5v-9z"/></clipPath></defs><path d="M12 3l7.5 4.5v9L12 21l-7.5-4.5v-9z" fill="url(#g)"/><path d="M12 3l7.5 4.5v9L12 21l-7.5-4.5v-9z" fill="#FFFFFF" fill-opacity=".22" transform="translate(-.5 -.6)" clip-path="url(#c)"/><path d="M12 3l7.5 4.5v9L12 21l-7.5-4.5v-9zM8.5 13.5L12 10l3.5 3.5" fill="none" stroke="#4B2FA8" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M8.5 13.5L12 10l3.5 3.5" fill="none" stroke="#8B6CF0" stroke-width=".8" stroke-linecap="round" stroke-linejoin="round"/>',
        'f-ach': '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFEDAE"/><stop offset="1" stop-color="#F5B83D"/></linearGradient><clipPath id="c"><path d="M12 14a5 5 0 1 0 0-10a5 5 0 0 0 0 10z"/></clipPath></defs><path d="M12 14a5 5 0 1 0 0-10a5 5 0 0 0 0 10z" fill="url(#g)"/><path d="M12 14a5 5 0 1 0 0-10a5 5 0 0 0 0 10z" fill="#FFFFFF" fill-opacity=".22" transform="translate(-.5 -.6)" clip-path="url(#c)"/><path d="M12 14a5 5 0 1 0 0-10a5 5 0 0 0 0 10zM9 13l-1.5 7.5L12 18l4.5 2.5L15 13" fill="none" stroke="#9A6200" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 13l-1.5 7.5L12 18l4.5 2.5L15 13" fill="none" stroke="#F5B83D" stroke-width=".8" stroke-linecap="round" stroke-linejoin="round"/>',
        'f-cloud': '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B7DCFF"/><stop offset="1" stop-color="#3B8CFF"/></linearGradient><clipPath id="c"><path d="M7 18.5a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 11.3 1.5 3.8 3.8 0 0 1-.7 7.5z"/></clipPath></defs><path d="M7 18.5a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 11.3 1.5 3.8 3.8 0 0 1-.7 7.5z" fill="url(#g)"/><path d="M7 18.5a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 11.3 1.5 3.8 3.8 0 0 1-.7 7.5z" fill="#FFFFFF" fill-opacity=".22" transform="translate(-.5 -.6)" clip-path="url(#c)"/><path d="M7 18.5a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 11.3 1.5 3.8 3.8 0 0 1-.7 7.5zM10 13l2-2 2 2M12 11v5" fill="none" stroke="#1C4FB8" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M10 13l2-2 2 2M12 11v5" fill="none" stroke="#3B8CFF" stroke-width=".8" stroke-linecap="round" stroke-linejoin="round"/>',
        'f-integrity': '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C9F59A"/><stop offset="1" stop-color="#4CC26A"/></linearGradient><clipPath id="c"><path d="M12 3l7 3v5c0 4.4-3 8.2-7 10-4-1.8-7-5.6-7-10V6l7-3z"/></clipPath></defs><path d="M12 3l7 3v5c0 4.4-3 8.2-7 10-4-1.8-7-5.6-7-10V6l7-3z" fill="url(#g)"/><path d="M12 3l7 3v5c0 4.4-3 8.2-7 10-4-1.8-7-5.6-7-10V6l7-3z" fill="#FFFFFF" fill-opacity=".22" transform="translate(-.5 -.6)" clip-path="url(#c)"/><path d="M12 3l7 3v5c0 4.4-3 8.2-7 10-4-1.8-7-5.6-7-10V6l7-3zM8.8 12l2.2 2.2 4.2-4.4" fill="none" stroke="#1F7A45" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M8.8 12l2.2 2.2 4.2-4.4" fill="none" stroke="#4CC26A" stroke-width=".8" stroke-linecap="round" stroke-linejoin="round"/>',
        'f-skins': '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFD0E6"/><stop offset="1" stop-color="#FF5FA8"/></linearGradient><clipPath id="c"><path d="M12 21a9 9 0 1 1 9-9c0 2-1.5 3-3.5 3H15a2 2 0 0 0-1.4 3.4c.4.4.6.9.6 1.4 0 .7-.6 1.2-1.3 1.2H12z"/></clipPath></defs><path d="M12 21a9 9 0 1 1 9-9c0 2-1.5 3-3.5 3H15a2 2 0 0 0-1.4 3.4c.4.4.6.9.6 1.4 0 .7-.6 1.2-1.3 1.2H12z" fill="url(#g)"/><path d="M12 21a9 9 0 1 1 9-9c0 2-1.5 3-3.5 3H15a2 2 0 0 0-1.4 3.4c.4.4.6.9.6 1.4 0 .7-.6 1.2-1.3 1.2H12z" fill="#FFFFFF" fill-opacity=".22" transform="translate(-.5 -.6)" clip-path="url(#c)"/><path d="M12 21a9 9 0 1 1 9-9c0 2-1.5 3-3.5 3H15a2 2 0 0 0-1.4 3.4c.4.4.6.9.6 1.4 0 .7-.6 1.2-1.3 1.2H12zM7.5 12.5h.01M9.5 8h.01M14.5 8h.01" fill="none" stroke="#A31F63" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
        'f-pip': '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B7DCFF"/><stop offset="1" stop-color="#3B8CFF"/></linearGradient><clipPath id="c"><path d="M4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11A1.5 1.5 0 0 1 4.5 5zM12.5 12h5.5v4.5h-5.5z"/></clipPath></defs><path d="M4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11A1.5 1.5 0 0 1 4.5 5zM12.5 12h5.5v4.5h-5.5z" fill="url(#g)"/><path d="M4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11A1.5 1.5 0 0 1 4.5 5zM12.5 12h5.5v4.5h-5.5z" fill="#FFFFFF" fill-opacity=".22" transform="translate(-.5 -.6)" clip-path="url(#c)"/><path d="M4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11A1.5 1.5 0 0 1 4.5 5zM12.5 12h5.5v4.5h-5.5z" fill="none" stroke="#1C4FB8" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
        'f-theme': '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E1D2FF"/><stop offset="1" stop-color="#8B6CF0"/></linearGradient><clipPath id="c"><path d="M12 3a9 9 0 0 1 0 18z"/></clipPath></defs><path d="M12 3a9 9 0 0 1 0 18z" fill="url(#g)"/><path d="M12 3a9 9 0 0 1 0 18z" fill="#FFFFFF" fill-opacity=".22" transform="translate(-.5 -.6)" clip-path="url(#c)"/><path d="M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18zM12 3v18M12 7.5a4.5 4.5 0 0 1 0 9" fill="none" stroke="#4B2FA8" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 3v18M12 7.5a4.5 4.5 0 0 1 0 9" fill="none" stroke="#8B6CF0" stroke-width=".8" stroke-linecap="round" stroke-linejoin="round"/>',
        'f-shifts': '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFD9A0"/><stop offset="1" stop-color="#FF9A3D"/></linearGradient><clipPath id="c"><path d="M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18z"/></clipPath></defs><path d="M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18z" fill="url(#g)"/><path d="M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18z" fill="#FFFFFF" fill-opacity=".22" transform="translate(-.5 -.6)" clip-path="url(#c)"/><path d="M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18zM12 7v5l3.5 2" fill="none" stroke="#B4520F" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 7v5l3.5 2" fill="none" stroke="#FF9A3D" stroke-width=".8" stroke-linecap="round" stroke-linejoin="round"/>',
        'f-quotes': '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E6EBF2"/><stop offset="1" stop-color="#8D9AAE"/></linearGradient><clipPath id="c"><path d="M4 7h4.5v5.8c0 2.6-1.6 4.6-4 5.2V12.5H4zM14 7h4.5v5.8c0 2.6-1.6 4.6-4 5.2V12.5H14z"/></clipPath></defs><path d="M4 7h4.5v5.8c0 2.6-1.6 4.6-4 5.2V12.5H4zM14 7h4.5v5.8c0 2.6-1.6 4.6-4 5.2V12.5H14z" fill="url(#g)"/><path d="M4 7h4.5v5.8c0 2.6-1.6 4.6-4 5.2V12.5H4zM14 7h4.5v5.8c0 2.6-1.6 4.6-4 5.2V12.5H14z" fill="#FFFFFF" fill-opacity=".22" transform="translate(-.5 -.6)" clip-path="url(#c)"/><path d="M4.5 18c2.4-.6 4-2.6 4-5.2V7H4v5.5h4.5M14.5 18c2.4-.6 4-2.6 4-5.2V7H14v5.5h4.5" fill="none" stroke="#3E4A5E" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M4.5 18c2.4-.6 4-2.6 4-5.2V7H4v5.5h4.5M14.5 18c2.4-.6 4-2.6 4-5.2V7H14v5.5h4.5" fill="none" stroke="#8D9AAE" stroke-width=".8" stroke-linecap="round" stroke-linejoin="round"/>',
        'u-app': '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B7DCFF"/><stop offset="1" stop-color="#3B8CFF"/></linearGradient><clipPath id="c"><path d="M5.5 5h13A1.5 1.5 0 0 1 20 6.5v12a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-12A1.5 1.5 0 0 1 5.5 5z"/></clipPath></defs><path d="M5.5 5h13A1.5 1.5 0 0 1 20 6.5v12a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-12A1.5 1.5 0 0 1 5.5 5z" fill="url(#g)"/><path d="M5.5 5h13A1.5 1.5 0 0 1 20 6.5v12a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-12A1.5 1.5 0 0 1 5.5 5z" fill="#FFFFFF" fill-opacity=".22" transform="translate(-.5 -.6)" clip-path="url(#c)"/><path d="M5.5 5h13A1.5 1.5 0 0 1 20 6.5v12a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-12A1.5 1.5 0 0 1 5.5 5zM8.5 3v4M15.5 3v4M4 9.5h16M8 13.5h.01M12 13.5h.01M16 13.5h.01M8 16.5h.01M12 16.5h.01" fill="none" stroke="#1C4FB8" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M8.5 3v4M15.5 3v4M4 9.5h16" fill="none" stroke="#3B8CFF" stroke-width=".8" stroke-linecap="round" stroke-linejoin="round"/>',
        'u-settings': '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E6EBF2"/><stop offset="1" stop-color="#8D9AAE"/></linearGradient><clipPath id="c"><path d="M12 15a3 3 0 1 0 0-6a3 3 0 0 0 0 6zM10.3 3.5h3.4l.5 2.4 1.7 1 2.3-.8 1.7 3-1.8 1.6v1.9l1.8 1.6-1.7 3-2.3-.8-1.7 1-.5 2.4h-3.4l-.5-2.4-1.7-1-2.3.8-1.7-3 1.8-1.6v-1.9L3.9 9.1l1.7-3 2.3.8 1.7-1z"/></clipPath></defs><path d="M12 15a3 3 0 1 0 0-6a3 3 0 0 0 0 6zM10.3 3.5h3.4l.5 2.4 1.7 1 2.3-.8 1.7 3-1.8 1.6v1.9l1.8 1.6-1.7 3-2.3-.8-1.7 1-.5 2.4h-3.4l-.5-2.4-1.7-1-2.3.8-1.7-3 1.8-1.6v-1.9L3.9 9.1l1.7-3 2.3.8 1.7-1z" fill="url(#g)"/><path d="M12 15a3 3 0 1 0 0-6a3 3 0 0 0 0 6zM10.3 3.5h3.4l.5 2.4 1.7 1 2.3-.8 1.7 3-1.8 1.6v1.9l1.8 1.6-1.7 3-2.3-.8-1.7 1-.5 2.4h-3.4l-.5-2.4-1.7-1-2.3.8-1.7-3 1.8-1.6v-1.9L3.9 9.1l1.7-3 2.3.8 1.7-1z" fill="#FFFFFF" fill-opacity=".22" transform="translate(-.5 -.6)" clip-path="url(#c)"/><path d="M12 15a3 3 0 1 0 0-6a3 3 0 0 0 0 6zM10.3 3.5h3.4l.5 2.4 1.7 1 2.3-.8 1.7 3-1.8 1.6v1.9l1.8 1.6-1.7 3-2.3-.8-1.7 1-.5 2.4h-3.4l-.5-2.4-1.7-1-2.3.8-1.7-3 1.8-1.6v-1.9L3.9 9.1l1.7-3 2.3.8 1.7-1z" fill="none" stroke="#3E4A5E" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
        'u-float': '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E1D2FF"/><stop offset="1" stop-color="#8B6CF0"/></linearGradient><clipPath id="c"><path d="M4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11A1.5 1.5 0 0 1 4.5 5zM12.5 12h5.5v4.5h-5.5z"/></clipPath></defs><path d="M4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11A1.5 1.5 0 0 1 4.5 5zM12.5 12h5.5v4.5h-5.5z" fill="url(#g)"/><path d="M4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11A1.5 1.5 0 0 1 4.5 5zM12.5 12h5.5v4.5h-5.5z" fill="#FFFFFF" fill-opacity=".22" transform="translate(-.5 -.6)" clip-path="url(#c)"/><path d="M4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11A1.5 1.5 0 0 1 4.5 5zM12.5 12h5.5v4.5h-5.5zM7 9l3 3M10 9.5V12H7.5" fill="none" stroke="#4B2FA8" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M7 9l3 3M10 9.5V12H7.5" fill="none" stroke="#8B6CF0" stroke-width=".8" stroke-linecap="round" stroke-linejoin="round"/>',
        'u-info': '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B7DCFF"/><stop offset="1" stop-color="#3B8CFF"/></linearGradient><clipPath id="c"><path d="M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18z"/></clipPath></defs><path d="M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18z" fill="url(#g)"/><path d="M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18z" fill="#FFFFFF" fill-opacity=".22" transform="translate(-.5 -.6)" clip-path="url(#c)"/><path d="M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18zM12 11v5.5M12 7.8h.01" fill="none" stroke="#1C4FB8" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 11v5.5" fill="none" stroke="#3B8CFF" stroke-width=".8" stroke-linecap="round" stroke-linejoin="round"/>',
        'u-tip': '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFEDAE"/><stop offset="1" stop-color="#F5B83D"/></linearGradient><clipPath id="c"><path d="M12 3a6 6 0 0 0-3.6 10.8c.5.4.6 1 .6 1.7V16h6v-.5c0-.7.2-1.3.7-1.7A6 6 0 0 0 12 3z"/></clipPath></defs><path d="M12 3a6 6 0 0 0-3.6 10.8c.5.4.6 1 .6 1.7V16h6v-.5c0-.7.2-1.3.7-1.7A6 6 0 0 0 12 3z" fill="url(#g)"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.5.4.6 1 .6 1.7V16h6v-.5c0-.7.2-1.3.7-1.7A6 6 0 0 0 12 3z" fill="#FFFFFF" fill-opacity=".22" transform="translate(-.5 -.6)" clip-path="url(#c)"/><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.5.4.6 1 .6 1.7V16h6v-.5c0-.7.2-1.3.7-1.7A6 6 0 0 0 12 3z" fill="none" stroke="#9A6200" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 18h6M10 21h4" fill="none" stroke="#F5B83D" stroke-width=".8" stroke-linecap="round" stroke-linejoin="round"/>',
        'u-back': '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E1D2FF"/><stop offset="1" stop-color="#8B6CF0"/></linearGradient><clipPath id="c"><path d="M4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11A1.5 1.5 0 0 1 4.5 5z"/></clipPath></defs><path d="M4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11A1.5 1.5 0 0 1 4.5 5z" fill="url(#g)"/><path d="M4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11A1.5 1.5 0 0 1 4.5 5z" fill="#FFFFFF" fill-opacity=".22" transform="translate(-.5 -.6)" clip-path="url(#c)"/><path d="M4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11A1.5 1.5 0 0 1 4.5 5zM16.5 9.5l-5 5M11.5 10.5v4h4" fill="none" stroke="#4B2FA8" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M16.5 9.5l-5 5M11.5 10.5v4h4" fill="none" stroke="#8B6CF0" stroke-width=".8" stroke-linecap="round" stroke-linejoin="round"/>',
        'u-close': '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E6EBF2"/><stop offset="1" stop-color="#8D9AAE"/></linearGradient></defs><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="#3E4A5E" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="#8D9AAE" stroke-width=".8" stroke-linecap="round" stroke-linejoin="round"/>',
        gear: '<defs><radialGradient id="m" cx="0.38" cy="0.3" r="0.85"><stop offset="0" stop-color="#FFFFFF"/><stop offset="0.5" stop-color="#C9D1DE"/><stop offset="1" stop-color="#6F7C92"/></radialGradient><linearGradient id="h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3C4658"/><stop offset="1" stop-color="#1F2633"/></linearGradient></defs><path d="M10.3 3.5h3.4l.5 2.4 1.7 1 2.3-.8 1.7 3-1.8 1.6v1.9l1.8 1.6-1.7 3-2.3-.8-1.7 1-.5 2.4h-3.4l-.5-2.4-1.7-1-2.3.8-1.7-3 1.8-1.6v-1.9L3.9 9.1l1.7-3 2.3.8 1.7-1z" fill="url(#m)"/><circle cx="12" cy="12" r="3.4" fill="url(#h)"/><circle cx="12" cy="12" r="3.4" fill="none" stroke="#FFFFFF" stroke-opacity=".5" stroke-width=".5"/><ellipse cx="8.6" cy="7.2" rx="2.2" ry="0.9" fill="#FFFFFF" fill-opacity="0.55" transform="rotate(-35 8.6 7.2)"/>',
        info: '<defs><radialGradient id="b" cx="0.35" cy="0.3" r="0.85"><stop offset="0" stop-color="#B9DEFF"/><stop offset="0.55" stop-color="#3B8CFF"/><stop offset="1" stop-color="#1C4FB8"/></radialGradient></defs><circle cx="12" cy="12" r="9.4" fill="url(#b)"/><ellipse cx="8.4" cy="7.2" rx="3" ry="1.4" fill="#FFFFFF" fill-opacity="0.5" transform="rotate(-35 8.4 7.2)"/><circle cx="12" cy="7.6" r="1.4" fill="#FFFFFF"/><rect x="10.8" y="10.2" width="2.4" height="7.4" rx="1.2" fill="#FFFFFF"/>',
        float: '<defs><linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C9B8FF"/><stop offset="1" stop-color="#6D4FE0"/></linearGradient><linearGradient id="p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#E4DCFF"/></linearGradient></defs><rect x="2.6" y="4.4" width="18.8" height="15.2" rx="3" fill="url(#w)"/><rect x="2.6" y="4.4" width="18.8" height="3.4" rx="3" fill="#FFFFFF" fill-opacity=".22"/><circle cx="5.2" cy="6.1" r=".6" fill="#FFFFFF" fill-opacity=".8"/><circle cx="7.1" cy="6.1" r=".6" fill="#FFFFFF" fill-opacity=".8"/><rect x="11.6" y="11" width="7.6" height="6.4" rx="1.4" fill="url(#p)"/><path d="M6.2 10l3.4 3.4M9.6 10.7v2.7H6.9" fill="none" stroke="#FFFFFF" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>',
        spark: '<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF2A8"/><stop offset="0.5" stop-color="#FFC93C"/><stop offset="1" stop-color="#E08A00"/></linearGradient></defs><path d="M12 2.5l2.3 7.2 7.2 2.3-7.2 2.3L12 21.5l-2.3-7.2L2.5 12l7.2-2.3z" fill="url(#s)"/><path d="M12 2.5l2.3 7.2L12 12z" fill="#FFFFFF" fill-opacity=".45"/>',
        flame: '<defs><linearGradient id="o" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFD45A"/><stop offset="0.55" stop-color="#FF7A2E"/><stop offset="1" stop-color="#E0341F"/></linearGradient><linearGradient id="i" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF6C2"/><stop offset="1" stop-color="#FFC93C"/></linearGradient></defs><path d="M12 2.6c1 3.4 5.6 5.6 5.6 11a5.6 5.6 0 0 1-11.2 0c0-2.3.9-3.9 2.3-5.1.2 1.8 1.1 2.9 2.4 3.4C10.3 8.6 11.2 5.2 12 2.6z" fill="url(#o)"/><path d="M12 11.4c.6 1.6 2.6 2.6 2.6 4.8a2.6 2.6 0 0 1-5.2 0c0-1.2.5-2 1.2-2.6.2.8.6 1.3 1.1 1.5-.2-1.4.1-2.7.3-3.7z" fill="url(#i)"/>',
    };
    // Icons the pack lacks, drawn in its own recipe from 3-stop palettes (light, mid, dark):
    // [body, open strokes, palette]. attDuo() is that recipe, byte-for-byte what the pack's duotone
    // icons are: a gradient body, a white inner light offset up-left and clipped to it, a dark
    // outline over body and strokes, and a mid-tone core down the open strokes.
    const ATT_PAL = { violet: '#E1D2FF #8B6CF0 #4B2FA8', gold: '#FFEDAE #F5B83D #9A6200', blue: '#B7DCFF #3B8CFF #1C4FB8', green: '#C9F59A #4CC26A #1F7A45', orange: '#FFD9A0 #FF9A3D #B4520F', steel: '#E6EBF2 #8D9AAE #3E4A5E', pink: '#FFD0E6 #FF5FA8 #A31F63', red: '#FFB8AE #F0503F #9C1F14', brick: '#FFC9AE #E2774E #97381A', ice: '#D4F3FF #5CC8F0 #1A6E96', bronze: '#F6CFA6 #C9803F #7A4416' };
    const ATT_CIRCLE = 'M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18z', ATT_MEDAL = ['M12 14a5 5 0 1 0 0-10a5 5 0 0 0 0 10z', 'M9 13l-1.5 7.5L12 18l4.5 2.5L15 13'];
    const ATT_DUO = {
        play: ['M8 5.4v13.2a.9.9 0 0 0 1.4.8l10.2-6.6a.9.9 0 0 0 0-1.6L9.4 4.6A.9.9 0 0 0 8 5.4z', '', 'green'],
        pause: ['M6.5 5h3.8v14H6.5zM13.7 5h3.8v14h-3.8z', '', 'blue'],
        reset: ['', 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.6 4.2v4.3h-4.3', 'blue'],
        swap: ['', 'M4 8.5h14.5M15 5l3.5 3.5L15 12M20 15.5H5.5M9 12l-3.5 3.5L9 19', 'violet'],
        easy: ['M12 13c0-4-2.5-6.5-7-6.5 0 4 2.5 6.5 7 6.5zM12 11c0-3.6 2.4-6 6.5-6 0 3.6-2.4 6-6.5 6z', 'M12 20.5V11M8.5 20.5h7', 'green'],
        normal: ['', 'M4.5 4.5l10 10M19.5 4.5l-10 10M7 13.5l3.5 3.5M17 13.5L13.5 17M5 19l2.5-2.5M19 19l-2.5-2.5', 'steel'],
        hard: ['M12 21a6.5 6.5 0 0 0 6.5-6.5c0-3.8-2.6-5.6-3.6-8.8-.5 2-1.6 3.3-2.9 3.9.1-3.2-1.2-5.8-3.8-7.6.4 3.4-2.7 5.9-2.7 10.4A6.5 6.5 0 0 0 12 21z', 'M12 18.6a2.4 2.4 0 0 0 2.4-2.4c0-1.6-1.2-2.3-1.7-3.8-.9 1.3-3.1 2.1-3.1 3.9a2.4 2.4 0 0 0 2.4 2.3z', 'orange'],
        pro: [ATT_CIRCLE, 'M12 16.5a4.5 4.5 0 1 0 0-9a4.5 4.5 0 0 0 0 9zM12 12.6a.6.6 0 1 0 0-1.2a.6.6 0 0 0 0 1.2z', 'red'],
        book: ['M5.5 4h11A1.5 1.5 0 0 1 18 5.5v15H7.5a2 2 0 0 1-2-2z', 'M5.5 18.5a2 2 0 0 1 2-2H18M9 8h5.5M9 11h3.5', 'blue'],
        people: ['M9 11a3 3 0 1 0 0-6a3 3 0 0 0 0 6zM3.5 19.5c.4-3 2.7-5 5.5-5s5.1 2 5.5 5z', 'M15.5 5.2a3 3 0 0 1 0 5.6M17 14.6c2 .5 3.3 2.3 3.5 4.9', 'violet'],
        star: ['M12 3.3l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z', '', 'gold'],
        home: ['M4 10.8L12 4l8 6.8v8.7a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z', '', 'orange'],
        heart: ['M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z', '', 'red'],
        gold: ATT_MEDAL.concat('gold'),
        silver: ATT_MEDAL.concat('steel'),
        bronze: ATT_MEDAL.concat('bronze'),
        lock: ['M6 10.5h12a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8.5a1 1 0 0 1 1-1z', 'M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.5v3', 'steel'],
        warn: ['M10.3 4.3a2 2 0 0 1 3.4 0l7.5 13a2 2 0 0 1-1.7 3H4.5a2 2 0 0 1-1.7-3z', 'M12 9.5v4.2M12 16.9h.01', 'gold'],
        trophy: ['M7 4h10v5.5a5 5 0 0 1-10 0z', 'M7 6.5H4.5a2.8 2.8 0 0 0 3 3.6M17 6.5h2.5a2.8 2.8 0 0 1-3 3.6M12 14.5v3M8.5 20.5h7M9.5 20.5c.2-1.8 1.2-3 2.5-3s2.3 1.2 2.5 3', 'gold'],
        snooker: ['M12 20a8 8 0 1 0 0-16a8 8 0 0 0 0 16z', 'M8.3 9.2a4.4 4.4 0 0 1 3-2.6', 'red'],
        sparkle: ['M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z', '', 'gold'],
        party: ['M3.8 20.2L8.5 8.5l7 7z', 'M12.5 6.5c.8-1.2.7-2.4 0-3.3M17.5 11.5c1.2-.8 2.4-.7 3.3 0M15 9l3.5-3.5M18.5 3.5h.01M20.5 8h.01M9.5 4h.01', 'pink'],
        rocket: ['M12 2.8c3.4 2 4.9 5.6 4.4 10.2l-2 2.5H9.6l-2-2.5C7.1 8.4 8.6 4.8 12 2.8z', 'M12 10.8a1.6 1.6 0 1 0 0-3.2a1.6 1.6 0 0 0 0 3.2zM9.6 15.5L6.8 18l.6-4M14.4 15.5l2.8 2.5-.6-4M10.6 18.5L12 21l1.4-2.5', 'blue'],
        check: [ATT_CIRCLE, 'M8 12.4l2.8 2.8 5.5-5.7', 'green'],
        cross: [ATT_CIRCLE, 'M9 9l6 6M15 9l-6 6', 'red'],
        block: [ATT_CIRCLE, 'M5.8 5.8l12.4 12.4', 'red'],
        hourglass: ['M7.5 4h9c0 4.2-4.5 5.6-4.5 8 0-2.4-4.5-3.8-4.5-8zM7.5 20c0-4.2 4.5-5.6 4.5-8 0 2.4 4.5 3.8 4.5 8z', 'M6 4h12M6 20h12', 'gold'],
        walled: ['M3 5h18v14H3z', 'M3 9.7h18M3 14.3h18M9 5v4.7M15 5v4.7M6 9.7v4.6M12 9.7v4.6M18 9.7v4.6M9 14.3V19M15 14.3V19', 'brick'],
        endless: ['', 'M12 12c-2-2.6-3.7-4-5.6-4a4 4 0 0 0 0 8c1.9 0 3.6-1.4 5.6-4zm0 0c2 2.6 3.7 4 5.6 4a4 4 0 0 0 0-8c-1.9 0-3.6 1.4-5.6 4z', 'violet'],
        levels: ['M6 4h11.5l-2.6 3.6 2.6 3.6H6z', 'M6 21V4', 'green'],
        monitor: ['M4 4.5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1z', 'M8.5 20.5h7M12 16.5v4', 'blue'],
        wave: ['', 'M3 9.5c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 15c2-2 4-2 6 0s4 2 6 0 4-2 6 0', 'ice'],
        setsquare: ['M4 20V4l16 16z', 'M8 16v-4.8l4.8 4.8z', 'gold'],
        image: ['M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z', 'M3.5 16.5l5-5 4 4 2.5-2.5 5.5 5.5M15.5 9.5h.01', 'green'],
        bolt: ['M13.5 2.5L5 13.5h6l-1.2 8 8.7-11.2h-6.2z', '', 'gold'],
        snow: ['', 'M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.6 4.6L12 6.2l2.4-1.6M9.6 19.4L12 17.8l2.4 1.6', 'ice'],
        widen: ['', 'M3.5 12h17M7 8.5L3.5 12 7 15.5M17 8.5l3.5 3.5-3.5 3.5', 'green'],
        narrow: ['', 'M3.5 12H9M20.5 12H15M6 8.5L9.5 12 6 15.5M18 8.5L14.5 12l3.5 3.5', 'red'],
        multiball: ['M7.5 16a3.5 3.5 0 1 0 0-7a3.5 3.5 0 0 0 0 7zM16.5 11.5a3.5 3.5 0 1 0 0-7a3.5 3.5 0 0 0 0 7zM16.5 20a3.5 3.5 0 1 0 0-7a3.5 3.5 0 0 0 0 7z', '', 'gold'],
        sticky: ['M12 3.5c3.5 4.3 5.8 7.6 5.8 10.6a5.8 5.8 0 0 1-11.6 0c0-3 2.3-6.3 5.8-10.6z', 'M9.5 14.5a2.6 2.6 0 0 0 2.2 2.4', 'violet'],
        laser: ['M10.3 2.5h3.4V15h-3.4z', 'M12 18v3.5M8 19l-2 2M16 19l2 2', 'pink'],
        burst: ['M12 2.5l1.9 4.8 4.8-2.1-2.1 4.8 4.8 1.9-4.8 1.9 2.1 4.8-4.8-2.1-1.9 4.8-1.9-4.8-4.8 2.1 2.1-4.8-4.8-1.9 4.8-1.9-2.1-4.8 4.8 2.1z', '', 'orange'],
        through: ['M12 18a6 6 0 1 0 0-12a6 6 0 0 0 0 12z', 'M2.5 12h3.5M18 12h3.5M19 9.5l2.5 2.5-2.5 2.5', 'ice'],
        calendar: ['M5.5 5h13A1.5 1.5 0 0 1 20 6.5v12a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-12A1.5 1.5 0 0 1 5.5 5z', 'M8.5 3v4M15.5 3v4M4 9.5h16M8.3 13h.4M11.8 13h.4M15.3 13h.4M8.3 16.5h.4M11.8 16.5h.4', 'blue'],
    };
    const attDuo = ([b, o, pal]) => { const [l, m, d] = ATT_PAL[pal].split(' ');
        const st = (p, c, w) => `<path d="${p}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
        return `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${l}"/><stop offset="1" stop-color="${m}"/></linearGradient>` +
            (b ? `<clipPath id="c"><path d="${b}"/></clipPath></defs><path d="${b}" fill="url(#g)"/><path d="${b}" fill="#FFFFFF" fill-opacity=".22" transform="translate(-.5 -.6)" clip-path="url(#c)"/>` : '</defs>') +
            st(b + o, d, '1.7') + (o ? st(o, m, '.8') : ''); };
    let attIconN = 0;
    // n: a CSS length; the default sits an icon in a line of text the way an emoji sat there.
    const attIcon = (id, n = '1.25em') => { const p = 'ai' + (++attIconN) + '-', body = ATT_ICONS[id] || (ATT_ICONS[id] = attDuo(ATT_DUO[id]));
        return `<svg class="att-ico" data-icon="${id}" viewBox="0 0 24 24" width="${n}" height="${n}" aria-hidden="true" focusable="false">${body.replace(/id="/g, 'id="' + p).replace(/url\(#/g, 'url(#' + p)}</svg>`; };
    // Canvas: one cached image per icon, loaded up front for the ones the games draw.
    const attIconImgs = {};
    const attIconImg = id => attIconImgs[id] || (attIconImgs[id] = typeof Image !== 'function' ? {} : Object.assign(new Image(),
        { src: 'data:image/svg+xml,' + encodeURIComponent(attIcon(id, 24).replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')) }));
    const attDrawIcon = (ctx, id, x, y, n) => { const img = attIconImg(id); if (img.complete) ctx.drawImage(img, x - n / 2, y - n / 2, n, n); };
    // An icon and its text, the pair centred on x (textAlign 'center', textBaseline 'middle').
    function attIconText(ctx, id, text, x, y, n) {
        const w = ctx.measureText(text).width, gap = n * 0.4, x0 = x - (w + n + gap) / 2;
        attDrawIcon(ctx, id, x0 + n / 2, y, n);
        ctx.fillText(text, x0 + n + gap + w / 2, y);
    }
    ['pause', 'trophy', 'levels', 'g-ludo', 'widen', 'narrow', 'multiball', 'snow', 'bolt', 'heart', 'sticky', 'laser', 'hard', 'through', 'burst'].forEach(attIconImg);
    // Mood path: shifts up to 8h walk the 8 standard faces; each hour past 8 adds one overtime face
    // (yawn … ghost) between the first four and the last four. Then Run for 10 min, then the clown
    // makeup timelapse: clown1–4 at +10, +25, +35 and +50 min of overtime.
    const ATT_MOODS = ['crying', 'confounded', 'worried', 'sweat', 'yawn', 'drained', 'dizzy', 'melting', 'zombie', 'skull', 'ghost', 'relieved', 'smile', 'blush', 'grin'];
    function attMood(worked, shift) {
        const H = Math.round(shift / 3600), lad = ATT_MOODS.slice(0, Math.max(4, H - 4)).concat(ATT_MOODS.slice(11));
        if (worked >= shift + 600) return { id: 'clown' + [600, 1500, 2100, 3000].filter(t => worked >= shift + t).length, tone: 'home', kind: 'home', lad, i: lad.length };
        if (worked >= shift) return { id: 'run', tone: 'run', kind: 'run', lad, i: lad.length };
        const i = Math.min(lad.length - 1, Math.floor(worked / shift * lad.length));
        return { id: lad[i], tone: i < 2 ? 'low' : i < 4 ? 'tense' : i >= lad.length - 4 ? 'up' : 'void', kind: 'shift', lad, i };
    }

    let lastTotalWorkedTime = -1; // Track if we need to re-render
    let lastAttLive = false; // last session still open (ATCShell)
    let keptPanel = null; // the panel Angular dropped on in-app navigation, games and all
    let isFirstRender = true; // Track first render
    let animationFrameId = null; // For requestAnimationFrame
    let pipWindow = null; // Picture-in-Picture window reference
    let isPipActive = false; // Track PiP status

    let featuresInitialized = false;

    // Guards awardXP until loadUserXP() has run — else defaults overwrite saved XP.
    let xpSystemReady = false;

    // Snake state/storage/render-ts live in the SNAKE ENGINE block (byte-identical to
    // snake-dev/). Nothing outside it reads them before initSnakeGame().

    // MULTI-GAME SYSTEM VARIABLES
    let currentGame = 'snake';


    let tetrisCanvas, tetrisCtx;
    let tetrisBoard = [];
    let tetrisCurrentPiece = null;
    let tetrisNextPiece = null;
    let tetrisBag = []; // 7-bag randomizer queue (Fisher-Yates shuffled indices)
    let tetrisScore = 0;
    let tetrisHighScore = 0;
    let tetrisLines = 0;
    let tetrisLevel = 1;
    let tetrisGameRunning = false;
    let tetrisGameOver = false;
    let tetrisLastDrop = 0;
    let tetrisAnimFrame = null;
    const TETRIS_COLS = 10;
    const TETRIS_ROWS = 20;
    const TETRIS_CELL = 18;
    const TETRIS_PIECES = [
        { shape: [[1,1,1,1]], color: '#00f0ff' },           // I
        { shape: [[1,1],[1,1]], color: '#f0f000' },          // O
        { shape: [[0,1,0],[1,1,1]], color: '#a000f0' },      // T
        { shape: [[0,1,1],[1,1,0]], color: '#00f000' },      // S
        { shape: [[1,1,0],[0,1,1]], color: '#f00000' },      // Z
        { shape: [[1,0,0],[1,1,1]], color: '#f0a000' },      // J
        { shape: [[0,0,1],[1,1,1]], color: '#0000f0' },      // L
    ];

    let quotesArray = []; // the desk card's quotes (customQuotes)

    // A level-1 record. loadUserXP lays a saved one over it: a field that is missing or falsy
    // (a record from before the field existed) takes its default.
    const XP_DEFAULTS = {
        level: 1, currentXP: 0, totalXP: 0, lastHourTracked: -1, todayHours: 0, consecutiveDays: 0, totalWorkDays: 0,
        gameSessions: 0, lastAttendanceDate: null, lastShiftCompletedDate: null, lastStreakBonusDate: null,
        hadStreakReset: false, longestStreak: 0, achievements: [], milestonesReached: [],
        // dayLog: what each attendance day has been paid (see dayEntry); todayKey: the day the
        // one-day fields above (todayHours, lastHourTracked, milestonesReached) belong to.
        dayLog: null, todayKey: null
    };
    function xpFrom(d) {
        const out = {};
        for (const k in XP_DEFAULTS) out[k] = d[k] || (Array.isArray(XP_DEFAULTS[k]) ? [] : XP_DEFAULTS[k]);
        return out;
    }
    let userXP = xpFrom({});

    const XP_PER_HOUR = 15;           // Base hourly reward (increased from 10)
    const STREAK_BONUS = 20;          // Daily streak bonus (per streak day, capped below)
    // Bonus = STREAK_BONUS * min(streak, STREAK_BONUS_MAX_DAYS), once per work day.
    // Capped: uncapped it grew linearly and dominated the leaderboard.
    const STREAK_BONUS_MAX_DAYS = 7;
    // Min hours logged before a day counts toward the streak.
    const STREAK_MIN_HOURS = 1; let streakWaitT = 0, achWaitT = 0; // streakWaitT: when calculateStreak first waited on portal leave data
    // The attendance day: Pakistan's date, still the day before until 5 AM, so a shift that runs
    // past midnight is one day. calculateTotalTime picks it once, with the rows it reads, and passes
    // it with their hours to awardXP; every per-day XP record (hourly XP, milestones, the shift, the
    // streak) keys on it, as toDateString() text. They used the browser's midnight, so between
    // midnight and 5 AM the day's hours were paid and its shift credited a second time.
    const ATTENDANCE_TZ = 'Asia/Karachi', ATTENDANCE_ROLLOVER_H = 5;
    const attendanceClock = new Intl.DateTimeFormat('en-US', { timeZone: ATTENDANCE_TZ, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }); // made once: dear
    const attendanceNow = () => new Date(attendanceClock.format(new Date()));
    function attendanceDay(now) {
        const d = new Date(now || attendanceNow());
        if (d.getHours() < ATTENDANCE_ROLLOVER_H) d.setDate(d.getDate() - 1);
        d.setHours(0, 0, 0, 0);
        return d;
    }
    // What each attendance day has been paid: hours (h), milestones (m), its shift (s) and the
    // streak bonus (b). Keyed by the day, not "the last day seen", so a clock moved forward and back
    // finds its day already paid, and a day key from a clock that was ahead blocks nothing. The
    // last DAY_LOG_KEEP days are kept.
    const DAY_LOG_KEEP = 40;
    function dayEntry(day, hoursNow) {
        const log = userXP.dayLog || (userXP.dayLog = seedDayLog(day, hoursNow));
        if (!log[day]) {
            log[day] = { h: 0, m: [], s: false, b: false };
            const keys = Object.keys(log);
            keys.slice(0, Math.max(0, keys.length - DAY_LOG_KEEP)).forEach(k => delete log[k]);
        }
        return log[day];
    }
    // The first run after the upgrade, or after a restore: the one-day fields become today's entry
    // only where they can be today's. Their day (todayKey, else the old xpLastDay, written at the
    // browser's midnight) must be today or tomorrow, their hours no more than today's rows show,
    // and the shift counts only if today's rows complete one. Otherwise today starts unpaid.
    function seedDayLog(day, hoursNow) {
        const x = userXP, e = { h: 0, m: [], s: false, b: false };
        const near = k => !!k && (k === day || new Date(k) - new Date(day) === 864e5);
        const paid = Math.max(0, x.lastHourTracked || 0);
        if (near(x.todayKey || localStorage.getItem('xpLastDay')) && paid <= Math.floor(hoursNow || 0)) {
            e.h = paid; e.m = (x.milestonesReached || []).slice();
        }
        if (near(x.lastShiftCompletedDate) && (hoursNow || 0) >= getShiftSeconds() / 3600) e.s = true;
        if (near(x.lastStreakBonusDate)) e.b = true;
        localStorage.removeItem('xpLastDay');
        return { [day]: e };
    }
    // Runaway backstop for the level-curve loops (level 10000 needs ~1.2e11 XP).
    const LEVEL_LOOP_GUARD = 10000;
    const levelTitle = l => ([[50, 'Partner'], [40, 'VP'], [30, 'Director'], [20, 'Principal'], [15, 'Lead'], [10, 'Senior'], [6, 'Specialist'], [3, 'Associate']].find(t => (l || 1) >= t[0]) || [0, 'Intern'])[1]; // level → office title
    const MILESTONE_BONUSES = {
        2: { xp: 10, label: '2-Hour Checkpoint' },
        4: { xp: 25, label: '4-Hour Halfway' },
        6: { xp: 40, label: '6-Hour Almost There' },
        8: { xp: 50, label: '8-Hour Full Day' }
    };

    // Achievements — every one requires real user action; weekends never count.
    // d: its stroke glyph on the 24 grid (POOL_V2_PLAN.md, Achievement icons); achMedal draws it.
    const ACHIEVEMENTS = {
        // Shift completion
        firstDay:     { name: 'Day One',          desc: 'Complete a full shift for the first time', d: 'M2.5 18h19M7 18a5 5 0 0 1 10 0M12 7v3M5.3 10.3l2.1 2.1M18.7 10.3l-2.1 2.1M8 21.2h8' },
        week1:        { name: 'Full Week',         desc: 'Complete 5 full shifts', d: 'M5.5 4.5v15M9.5 4.5v15M13.5 4.5v15M17.5 4.5v15M3 16.5l18-9' },
        workdays20:   { name: 'Month Done',        desc: 'Complete 20 full shifts', d: 'M5.5 5h13A1.5 1.5 0 0 1 20 6.5v12a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-12A1.5 1.5 0 0 1 5.5 5zM8.5 3v4M15.5 3v4M4 9.5h16M8.8 14.6l2.3 2.3 4.2-4.4' },
        centurion:    { name: 'Centurion',         desc: 'Complete 100 full shifts', d: 'M7 3h10v5.5a5 5 0 0 1-10 0zM7 5H4.5v1a3.5 3.5 0 0 0 3.2 3.5M17 5h2.5v1a3.5 3.5 0 0 1-3.2 3.5M12 13.5v3M7 21h10M8.5 21v-4.5h7V21M13.8 6.3a2.3 2.3 0 1 0 0 3.4' },
        onTime:       { name: 'Badge of Balance',  desc: 'Clock exactly your shift (within 5 min, no overtime)', d: 'M12 4v16M8 20.5h8M5 7h14M10.5 4.5h3M5 7l-2.2 5.5a2.2 2.2 0 0 0 4.4 0zM19 7l-2.2 5.5a2.2 2.2 0 0 0 4.4 0z' },
        marathon:     { name: 'Marathon',          desc: 'Work 10+ hours in a single day', d: 'M3 18.5h18V17c0-1.7-1.2-2.8-2.9-3.1L14 13l-2.3-5.5H8.4L7.6 9.4 4.4 10A1.7 1.7 0 0 0 3 11.7zM3 15.5h18M10 10.2l2 .9M11 12.6l2 .8' },
        overtimeHero: { name: 'Overtime Hero',     desc: 'Work shift + 2 hours in a single day', d: 'M11 20.5a7 7 0 1 0 0-14a7 7 0 0 0 0 14zM11 10v3.5l2.5 1.5M19 2.8v5M16.5 5.3h5' },

        // Streaks
        streak7:      { name: 'On Fire',           desc: 'Maintain a 7-day work streak', d: 'M12 3c.8 3.2 5 5.2 5 10a5 5 0 0 1-10 0c0-2 .8-3.4 2-4.5.2 1.6 1 2.6 2.2 3C10.6 8.6 11.4 5.6 12 3z' },
        streak30:     { name: 'Unstoppable',       desc: 'Maintain a 30-day work streak', d: 'M12 2.8c2.8 2 4.2 5.2 4.2 9V16H7.8v-4.2c0-3.8 1.4-7 4.2-9zM7.8 12.2L5 15v3.5h2.8M16.2 12.2L19 15v3.5h-2.8M10.5 18.5v2.7M13.5 18.5v2.7M12 10.4a1.4 1.4 0 1 0 0-2.8a1.4 1.4 0 0 0 0 2.8z' },
        comeback:     { name: 'Comeback Kid',      desc: 'Rebuild a 3-day streak after missing days', d: 'M3 4c1.3 8 3.8 13.5 7.6 13.5 3.3 0 5.6-4.4 7.4-11M14.5 8l3.6-2 1.7 3.8' },

        // Leveling
        level10:      { name: 'Level 10',          desc: 'Reach level 10', d: 'M3 20.5h5v-5h4.5v-5H17V5.5h4M3 20.5h18' },
        level25:      { name: 'Level 25',          desc: 'Reach level 25', d: 'M12 3l7 3v5c0 4.4-3 8.2-7 10-4-1.8-7-5.6-7-10V6l7-3zM8.5 12.5L12 9l3.5 3.5M8.5 16L12 12.5l3.5 3.5' },
        level50:      { name: 'Veteran',           desc: 'Reach level 50', d: 'M9.5 21C5.4 19.4 3 16 3.4 10.5M14.5 21c4.1-1.6 6.5-5 6.1-10.5M3.6 14.2c2 0 3.3 1 3.8 2.8M3.6 10.2c1.8-.4 3.1.4 3.6 2M20.4 14.2c-2 0-3.3 1-3.8 2.8M20.4 10.2c-1.8-.4-3.1.4-3.6 2M12 3.5l1.3 2.6 2.8.4-2 2 .5 2.8-2.6-1.4-2.6 1.4.5-2.8-2-2 2.8-.4z' },
        level100:     { name: 'Legend',            desc: 'Reach level 100', d: 'M2.8 20.5l6.4-10.5 3.3 5 2.2-3.2 6.5 8.7zM9.2 10V3.2l5 2-5 2' },

        // Gaming
        gamer:        { name: 'Office Gamer',      desc: 'Earn XP in 50 game sessions', d: 'M7 8h10a4 4 0 0 1 4 4v2.5a2.5 2.5 0 0 1-4.6 1.4L15 14H9l-1.4 1.9A2.5 2.5 0 0 1 3 14.5V12a4 4 0 0 1 4-4zM8 10.5v3M6.5 12h3M15.5 11.5h.01M17.5 13h.01' },
        gamer50:      { name: 'Game Addict',       desc: 'Earn XP in 100 game sessions', d: 'M12 9.5a3 3 0 1 0 0-6a3 3 0 0 0 0 6zM12 9.5V15M4.5 15h15l1.5 5.5H3zM15.5 12.5h3' },
        snakeCharmer: { name: 'Snake Charmer',     desc: 'Score 40+ in Snake', d: 'M6 21h12M9 21c0-3.5 7-3.5 7-7.2S8.5 9.8 8.5 6.6C8.5 4.6 10 3 12 3s3.5 1.4 3.5 3.3M15.5 6.3l2.8-.9M15.5 6.3l2.2 1.8' },
        // Snake v2. First two also unlock skins: renaming a key orphans its skin
        // (snake-verify.js asserts every SNAKE_SKINS.unlock still resolves).
        snakeEndless:   { name: 'Round Trip',    desc: 'Score 40+ in Endless mode', d: 'M12 12c-1.8-2.4-3.4-4-5.5-4a4 4 0 0 0 0 8c2.1 0 3.7-1.6 5.5-4s3.4-4 5.5-4a4 4 0 0 1 0 8c-1.5 0-2.7-.8-3.8-2M14.6 15.1l-1.9.4M14.6 15.1l-.3 1.9' },
        snakeWalled:    { name: 'Wallflower',    desc: 'Score 40+ in Walled mode', d: 'M19 3v18M19 8.5h2M19 15.5h2M9 21v-8.5M9 12.5c-3 0-4.2-2.6-4.2-6.2l2.2 1.4L9 4.5l2 3.2 2.2-1.4c0 3.6-1.2 6.2-4.2 6.2zM9 17.5c1.4-1.9 3-2.6 4.8-2.6' },
        snakeGourmand:  { name: 'Gourmand',      desc: 'Eat 10 golden bites in one run', d: 'M12 7.8C10.5 6.6 8.4 6.4 6.8 7.2 4.4 8.5 3.8 11.6 4.8 14.6c.9 2.8 2.9 5.4 4.9 5.4.9 0 1.5-.5 2.3-.5s1.4.5 2.3.5c2 0 3.8-2.4 4.7-5-1.6-.2-2.8-1.6-2.8-3.2 0-1.2.6-2.2 1.6-2.8-.5-.6-1.1-1-1.8-1.3-1.5-.6-3.2-.4-4.8.6zM12 7.8c0-2 1-3.6 2.8-4.6' },
        snakeCampaign:  { name: 'Pathfinder',    desc: 'Clear stage 6 in Levels mode', d: 'M12 21V3M12 5h6l2.5 2.5L18 10h-6M12 12.5H6L3.5 15 6 17.5h6M9 21h6' },
        snakeConqueror: { name: 'Grand Serpent', desc: 'Clear all 12 stages in one run', d: 'M4 18.6c0 1.3 3.6 2.4 8 2.4s8-1.1 8-2.4-3.6-2.4-8-2.4M6.6 15.6c.8-1 2.9-1.6 5.4-1.6s4.6.6 5.4 1.6M9.4 12.9c.7-.6 1.6-.9 2.6-.9 1.6 0 2.8.6 3 1.4M15 13.4c1.1-2.4 1-5.1-.6-7.3M14.4 6.1C13.2 4.4 10.8 4 9.3 5.2c-.8.6-.5 1.8.5 1.9l4.6-1' },
        snakeLong:      { name: 'Long Boy',      desc: 'Reach a length of 60 segments', d: 'M3.5 5.5h15a2 2 0 0 1 0 4h-13a2 2 0 0 0 0 4h13a2 2 0 0 1 0 4H9.5M7.5 17.5h.01' },
        flapMaster:   { name: 'Sky Captain',       desc: 'Cleared 50+ pipes in Flappy (retired game)', retired: 1, d: 'M12 15a2.5 2.5 0 1 0 0-5a2.5 2.5 0 0 0 0 5zM9.5 12.5c-3 0-5.5-1.4-7-3.5 2.4 0 4.4.4 6 1M14.5 12.5c3 0 5.5-1.4 7-3.5-2.4 0-4.4.4-6 1M9.8 13.8c-1.8.6-3.4.6-5 .2M14.2 13.8c1.8.6 3.4.6 5 .2' },
        typistFast:   { name: 'Swift Keys',        desc: 'Type 60+ wpm at 95% accuracy on Normal or Hard', d: 'M3 7h18v10H3zM6.5 10h.01M9.5 10h.01M12.5 10h.01M15.5 10h.01M8 14h8' },
        typistBlaze:  { name: 'Storm Fingers',     desc: 'Type 100+ wpm at 95% accuracy on Hard', d: 'M3 9h18v10H3zM7 15.5h10M13.5 2.5 10.5 6h3.5l-3 3.5' },
        tetrisMaster: { name: 'Block Master',      desc: 'Clear 50+ lines in one Tetris run', d: 'M3 8h18v6h-6v6H9v-6H3zM9 8v6M15 8v6M9 14h6' },
        sharpshooter: { name: 'Sharpshooter',      desc: 'Hit 95%+ accuracy with 600+ score in Aim (retired game)', retired: 1, d: 'M12 19a7 7 0 1 0 0-14a7 7 0 0 0 0 14zM12 2.5v6M12 15.5v6M2.5 12h6M15.5 12h6' },
        aimSprinter:  { name: 'Sprinter',          desc: 'Gold in AimLab\'s Sprint 50, five times (retired game)', retired: 1, d: 'M15.5 15a3.5 3.5 0 1 0 0-7a3.5 3.5 0 0 0 0 7zM3 8.5h7M2 11.5h7M3 14.5h7' },
        aimSurvivor:  { name: 'Survivor',          desc: 'Survive 2:00 in AimLab\'s Endless (retired game)', retired: 1, d: 'M12 12c-2.4-3.1-4.1-4.3-6-4.3a4.3 4.3 0 0 0 0 8.6c1.9 0 3.6-1.2 6-4.3s4.1-4.3 6-4.3a4.3 4.3 0 0 1 0 8.6c-1.9 0-3.6-1.2-6-4.3z' },
        aimGiantSlayer: { name: 'Giant Slayer',    desc: 'Beat the Stage 10 boss in AimLab (retired game)', retired: 1, d: 'M12 3.4l7.2 2.6v5.5c0 4.4-3.1 7.7-7.2 9.1-4.1-1.4-7.2-4.7-7.2-9.1V6zM9 11.5l2 2 4-4' },
        aimCampaigner: { name: 'Campaigner',       desc: 'Collect all 30 stars in AimLab Levels (retired game)', retired: 1, d: 'M5.5 21V3.5M5.5 4h12l-3 4.2 3 4.2h-12' },
        lightning:    { name: 'Lightning Reflexes', desc: 'Average under 220ms in RefleX (retired game)', retired: 1, d: 'M13.5 2.5L5 13.5h6.2L10 21.5l8.5-11h-6.2z' },
        // The shooting range (aim-dev): live from awardGameXP('aim'); all but Dead Eye are provable from rangeBests.
        rangeAlley:   { name: 'Alley Cat',         desc: 'Gold on The Alley', d: 'M12 8.4a2.7 2.7 0 1 0 0-5.4a2.7 2.7 0 0 0 0 5.4zM6.8 18.5c0-4.8 1.6-7.8 5.2-7.8s5.2 3 5.2 7.8zM12 18.5V22' },
        rangeClean:   { name: 'Clean Sweep',       desc: 'The Depot with every target down and no blue ones hit', d: 'M3.5 20.5h17M5 16.5l4.5-1.3M7.2 10.8l3.8 3.8L19.5 5.5' },
        rangeLine:    { name: 'Dead Eye',          desc: '1,900 points on the Firing Line at 90% accuracy', d: 'M2.5 12C5 7.8 8.3 5.7 12 5.7s7 2.1 9.5 6.3c-2.5 4.2-5.8 6.3-9.5 6.3S5 16.2 2.5 12zM12 15a3 3 0 1 0 0-6a3 3 0 0 0 0 6zM12 2.5v3.2M12 18.3v3.2' },
        rangeLong:    { name: 'Far Sight',         desc: 'Hit a head at 110 m on Long Range', d: 'M12 20a8 8 0 1 0 0-16a8 8 0 0 0 0 16zM12 2v7M12 15v7M2 12h7M15 12h7' },
        rangeDraw:    { name: 'Fast Hands',        desc: 'Gold in Quick Draw: 520 ms or better', d: 'M3 7h17.5v4.2H14l-1 3H9.6L8 20.5H4l2-9.3H3zM11 11.2v2.2' },
        rangeMedals:  { name: 'House Regular',     desc: 'A medal on all six at the Shooting Range', d: 'M12 14.5a4.7 4.7 0 1 0 0-9.4a4.7 4.7 0 0 0 0 9.4zM8.7 13.2L7 21l5-2.6L17 21l-1.7-7.8' },
        rangeMaster:  { name: 'Range Master',      desc: 'Gold on all six at the Shooting Range', d: 'M4.5 8.5l3.6 3L12 5.5l3.9 6 3.6-3-1.6 8H6.1zM6.5 20h11' },
        // Last Shift, the zombies: live from awardGameXP('aim') too, all three provable from rangeBests.
        hordeOut:     { name: 'Clocked Out',       desc: 'Leave Last Shift by the lift', d: 'M5 21V4h14v17M3 21h18M12 4v17M8.2 13l1.3-2 1.3 2M13.2 11l1.3 2 1.3-2' },
        hordeLate:    { name: 'Overtime',          desc: 'Reach wave 15 in Last Shift', d: 'M12 21a8.5 8.5 0 1 0 0-17a8.5 8.5 0 0 0 0 17zM12 8v4.6l3.2 2M9 1.8h6' },
        hordeChain:   { name: 'Chain Reaction',    desc: 'Put six down with one blast in Last Shift', d: 'M12 2.5l2 5 4.8-2.2-2.2 4.8 5 2-5 2 2.2 4.8-4.8-2.2-2 5-2-5-4.8 2.2 2.2-4.8-5-2 5-2-2.2-4.8 4.8 2.2z' },
        hordeMedic:   { name: 'No One Left Behind', desc: 'Pick up a mate five times in one shift with a squad', d: 'M12 20.5C6 16.6 3 13.4 3 9.6A4.6 4.6 0 0 1 12 7.4a4.6 4.6 0 0 1 9 2.2c0 3.8-3 7-9 10.9zM12 9.6v5M9.5 12.1h5' },
        teamUnder:    { name: 'Outnumbered', desc: 'Win a Team Deathmatch with fewer players than they have', d: 'M7 20v-5a3 3 0 0 1 6 0v5M10 9.5a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4M16.5 6v5M14 8.5h5M17 14.5l3 3-3 3' },
        brickBuster:  { name: 'Brick Buster',      desc: 'Reach level 30 in Breakout', d: 'M3 3.5h5.5V8H3zM15.5 3.5H21V8h-5.5zM7 20.5h10M10.8 18.5l2.5-5M14.5 11.5a2 2 0 1 0 0-4a2 2 0 0 0 0 4z' },
        poolShark:    { name: 'Pool Shark',        desc: 'Win 100 pool games against the CPU', d: 'M3 17c2 0 2-1.5 4.5-1.5S10 17 12 17s2-1.5 4.5-1.5S19 17 21 17M7 15.5C9 11 11.5 6.5 16 5c-1.2 3.3-1.5 7-.8 10.5' },
        calledIt:     { name: 'Called It',         desc: 'Beat the Pro pool CPU, every shot called', d: 'M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18zM12 16.5a4.5 4.5 0 1 0 0-9a4.5 4.5 0 0 0 0 9zM12 12.8a.8.8 0 1 0 0-1.6a.8.8 0 0 0 0 1.6z' },
        // Snooker (POOL_V2_PLAN.md, S6): breaks against the CPU; a 147 needs 15 reds.
        snookerCentury: { name: 'Century',         desc: 'Make a century break against the snooker CPU', d: 'M8 3l2.5 5M16 3l-2.5 5M12 21a6 6 0 1 0 0-12a6 6 0 0 0 0 12zM10.5 13.5L12 12.5v5' },
        snookerMaximum: { name: 'Maximum',         desc: 'Make a 147 against the snooker CPU', d: 'M4 18h16M5 18L3.5 8l5 4L12 6l3.5 6 5-4L19 18' },
        ludoChamp:    { name: 'Ludo Champion',     desc: 'Win 100 Ludo games against the CPU', d: 'M12 2.8l8 4.6v9.2l-8 4.6-8-4.6V7.4zM4 7.4l8 4.6 8-4.6M12 12v9.2M12 7.4h.01M7.2 12.6h.01M8.8 16.4h.01M15.2 13.6h.01M16.8 16.4h.01' },
        ludoFlawless: { name: 'Flawless',          desc: 'Win a Ludo game without losing a single token', d: 'M6.5 4h11L21 9l-9 11.5L3 9zM3 9h18M9.5 4L8 9l4 11.5L16 9l-1.5-5' },
        ludoHunter:   { name: 'Token Hunter',      desc: 'Capture 5 opponent tokens in one Ludo match', d: 'M6 21h9l-1.4-5.5H7.4zM8.4 15.5L9 12M12.6 15.5L12 12M10.5 12a3 3 0 1 0 0-6a3 3 0 0 0 0 6zM16.5 4.5l1.5-2M19 8l2.5-.8M18 11.8l2.6.8' },

        // Engagement / Customization
        curator:      { name: 'Curator',           desc: 'Add a custom motivational quote', d: 'M4.5 18c2.4-.6 4-2.6 4-5.2V7H4v5.5h4.5M14.5 18c2.4-.6 4-2.6 4-5.2V7H14v5.5h4.5' },
        picturePerfect:{ name: 'Picture Perfect',  desc: 'Set a custom widget image', d: 'M4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11A1.5 1.5 0 0 1 4.5 5zM3 15.5l5-5 4 4 2.5-2.5 6.5 6.5M15.5 10a1.5 1.5 0 1 0 0-3a1.5 1.5 0 0 0 0 3z' },
        meditative:   { name: 'Devoted',           desc: 'Reach 1000 on the prayer counter', d: 'M12 4.2a1.3 1.3 0 1 0 0-2.6a1.3 1.3 0 0 0 0 2.6zM16.8 6.2a1.3 1.3 0 1 0 0-2.6a1.3 1.3 0 0 0 0 2.6zM18.6 10.9a1.3 1.3 0 1 0 0-2.6a1.3 1.3 0 0 0 0 2.6zM5.4 10.9a1.3 1.3 0 1 0 0-2.6a1.3 1.3 0 0 0 0 2.6zM7.2 6.2a1.3 1.3 0 1 0 0-2.6a1.3 1.3 0 0 0 0 2.6zM16.6 15.4a1.3 1.3 0 1 0 0-2.6a1.3 1.3 0 0 0 0 2.6zM7.4 15.4a1.3 1.3 0 1 0 0-2.6a1.3 1.3 0 0 0 0 2.6zM12 14.5v2.5M10 21.5l2-4.5 2 4.5' },
        teamPlayer:   { name: 'Team Player',       desc: 'Join the leaderboard', d: 'M9 11a3.5 3.5 0 1 0 0-7a3.5 3.5 0 0 0 0 7zM2.5 20c.6-3.4 3.2-5.5 6.5-5.5s5.9 2.1 6.5 5.5M16 4.5a3.2 3.2 0 0 1 0 6.2M18 14.8c2 .6 3.2 2.4 3.5 5.2' }
    };
    const achOn = (k, have) => !ACHIEVEMENTS[k].retired || have.includes(k); // a retired one counts only for those who hold it

    // What localStorage holds for the Image Box: a link, or IMAGE_BOX_IDB_REF for an uploaded
    // file, which lives in IndexedDB because a data: URL of a photo can outgrow localStorage.
    let currentImageURL = '';
    let currentImageFit = 'cover';   // 'cover' fills the frame, 'contain' shows the whole image
    // What the <img> shows: the link itself, or an object URL made from imageBoxBlob.
    let imageBoxSrc = '';
    let imageBoxBlob = null;
    let imageBoxReady = false;  // false until the upload is read back, so the drop zone doesn't flash
    let imageBoxFailed = false;

    const IMAGE_BOX_IDB_REF = 'idb:customImage';

    let userPreferences = {
        emojiSet: 'fun', // 'fun', 'none'
        displayTheme: 'glassmorphic', // 'glassmorphic' | 'retro-futuristic' | 'business' (Just Business) | 'material' (Material You) | 'liquid' (Liquid Glass)
        gameModeHidden: true, // true = Game Mode ON (panels visible); false = Game Mode OFF (panels hidden, widget shrinks)
        webTheme: true, // Plus: Timeline and Attendance follow the Display Theme (ATCShell.js); off themes the widget only
        shiftDuration: 'auto', shiftV: 1, // 'auto' = the portal's shift (ATCShell, Plus; else 8h), '4h' = short leave, '8h' = standard, up to '15h' (SHIFT_DURATIONS)
        // ⚙️ Table Cloth: a preset ('green', 'red', 'blue', 'lightgrey', 'purple', 'teal', 'charcoal') or
        // 'custom', which draws the two colours below (centre and edge of the gradient). Snooker's
        // own pick is '' until made, and follows pool's until then.
        poolTableColor: 'green',
        poolFeltCustom: { centre: '#2E8F70', edge: '#114534' },
        snookerTableColor: '',
        snookerFeltCustom: { centre: '#2E8F70', edge: '#114534' },
        poolCamera: '3d',        // pool's aim camera: '3d' (behind the cue ball) or '2d' (top-down)
        poolLean: 0,             // 0–100: the 3D camera's lean, Cue (0) · Stand (45) · High (100)
        // While the balls run: 'overhead' eases up to the broadcast view; '3d' stands up
        // and stays in 3D, the whole table in view (POOL_V2_PLAN.md, gap decision 9).
        poolShotCam: 'overhead',
        poolLockSpeed: 'medium', // mouse lock (L): how fast the aim turns, 'slow' | 'medium' | 'fast' (the unlocked rate)
        // 'adaptive' | 'easy' | 'normal' | 'hard' | 'pro'. Adaptive follows your record against
        // the CPU but never climbs to pro, which makes you call every shot too. Locked per frame.
        poolDifficulty: 'adaptive',
        // The cue game the pool panel plays: 'pool' (8-ball) or 'snooker' (POOL_V2_PLAN.md,
        // Snooker), set by the switch in the panel's header. Snooker's reds (15, 10 or 6) apply
        // from a fresh rack; its CPU is picked like pool's, adaptive by default.
        poolVariant: 'pool',
        // ⚙️ Aim Guide: 'full' (the object ball's line, as far as the cue's aim runs it) or 'none'
        // (the aim line and the ghost ball only). The old 'long' | 'medium' | 'short' read as 'full'.
        poolGuideLen: 'full',
        poolMaxLayout: 'full',   // ⚙️ Max View: 'full' (the table, overlays on it) or 'bars' (the table between bars)
        // ⚙️ Shot Clock for quick frames, in seconds; 0 is off. A tournament sets its own.
        poolClock: 30,           // 30 | 45 | 0
        snookerClock: 45,
        // ⚙️ Cloth Speed (rolling resistance; online plays the default): 'napped' | 'worsted' | 'tournament', snooker 'club' | 'standard' | 'championship'
        poolCloth: 'napped',
        snookerCloth: 'standard',
        snookerRing: 'on',       // ⚙️ Ball Ring: the ring round the nominated ball, 'on' | 'off'        // 30 | 45 | 60 | 0
        // 2 Players' names, from the Game mode sheet ('' plays as Player 1 / Player 2).
        poolP1Name: '',
        poolP2Name: '',
        snookerReds: 15,
        snookerDifficulty: 'adaptive',
        gameFps: 60, // 30 or 60 — half or full vsync; 0: every frame the screen has
        gameSound: 'medium', // ⚙️ Game Sounds, every game's effects (sfxPlay): 'high' | 'medium' | 'low' | 'off'
        gameAmbience: 'on',  // ⚙️ Room Sounds: the pub's music, the range (sndScene): 'on' | 'off'
        // Ludo rule toggles — flat, not nested: .toggle-switch writes
        // userPreferences[data-pref] directly. ludoRules() reads them live (mid-match).
        ludoBlocks: true,       // 2+ own tokens bar opponents (never on a safe square)
        // on = block also seals the track (Ludo Star); off = hop over, never land on
        ludoBlockPassing: true,
        ludoThreeSixes: true,   // three 6s forfeit the whole banked sequence
        ludoExactHome: true,    // exact roll needed to finish
        ludoFreeRelease: false, // leave base on any roll, not just a 6
        // 0-3 CCW quarter-turns of the board; presentational only
        ludoRotation: 0,
        // 'adaptive' | 'easy' | 'normal' | 'hard'; adaptive promotes on win rate — see ludoDifficultyTier
        ludoDifficulty: 'adaptive',
        // Cyberpunk HUD customizable colors (only applied when displayTheme === 'retro-futuristic')
        cyberBgPrimary: '#0a0608',
        cyberBgSecondary: '#160b10',
        cyberAccent: '#fcee0a',
        cyberHighlight: '#5ef6ff',
        cyberPanelTint: '#ff3b4e',  // tint for inner glass panels (table, side containers)
        // Legibility swatches — NOT derived from cyberAccent or either bg, and the only
        // source for type/bloom/frame colour. See CYBER_TOKENS.
        cyberText: '#f6ece8',       // all type
        cyberGlow: '#ff3b4e',       // every bloom / glow / drop-shadow
        cyberBorder: '#ff3b4e',     // frames, corner brackets, grid, scanlines
        cyberGlowIntensity: 0.6,    // 0–1 multiplier on every glow
        // 'chamfered' | 'notched' | 'stepped' | 'rounded' — see CYBER_PANEL_SHAPES; cyFx: 'perf' | 'calm' | 'full'
        cyberPanelShape: 'chamfered', cyFx: 'calm', cyV: 1,
        cyberBgImage: '',       // URL for custom background image
        cyberBgOpacity: 0.15,   // 0–1 opacity for background image overlay
        // Liquid Glass (ATCShell.js): a palette or 'custom' (the three colours); background 'auto' (the palette's image, if any) | 'mesh' | 'image' (lgBgUrl: a URL, or 'idb:<stamp>' for the file in IndexedDB 'liquid'); optics multipliers
        lgPalette: 'violet', lgV: 1, lgAccent: '#64B5F6', lgInk: '#101B2D', lgHi: '#F4F8FF', lgBg: 'auto', lgBgUrl: '', lgBgDim: 0.15, lgHoverFx: true,
        lgRefract: 1, lgEdge: 1, lgChroma: 1, lgSpec: 1, lgLegible: 1,
        auBg: 'mesh', auBgUrl: '', auBgDim: 0.15, auBgV: 2, auPalette: 'glacier', cyBg: 'grid', cyBgUrl: '', cyBgDim: 0.35, myColor: 'blue', mySeed: '#1A73E8', myStyle: 'soft', myMode: 'auto', myContrast: 'std' // my*: Material You's seed (ATCShell MY_SEEDS | 'custom' | 'image'…'image4'), intensity, light/dark, contrast; auPalette: Aurora's colours (ATCShell AU_PAL); cy*: Cyberpunk's portal background ('grid' | 'image', file: IndexedDB 'cyber'). Glassmorphic Aurora's background, as Liquid's ('auto': aurora-glass.png; file: IndexedDB 'aurora'); Hover Effects is lgHoverFx for both
    };

    // Convert "#rrggbb" → "r, g, b" (for use inside rgba(var(--x-rgb), a))
    function hexToRgbStr(hex) {
        const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '');
        if (!m) return '0, 0, 0';
        return `${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}`;
    }

    // ⚙️ Shift Duration: the select's options and the length each one means, in one list.
    const SHIFT_DURATIONS = [
        ['auto', 'Auto'], ['4h', 'Standard Short Leave'], ['5h', 'Overtime Short Leave'], ['8h', 'Standard'], ['9h', 'Overtime'],
        ['10h', 'Corporate Servant'], ['11h', 'Wage Slave'], ['12h', 'Corporate Slave'],
        ['13h', 'Disposable Asset'], ['14h', 'Human Resource'], ['15h', 'Company Property'],
    ];

    // Selected shift in seconds: 'auto' = the portal's (ATC.target, ATCShell), 8h without it or for anything not on the list
    function getShiftSeconds() {
        const d = SHIFT_DURATIONS.find(s => s[0] === userPreferences.shiftDuration);
        return userPreferences.shiftDuration === 'auto' ? ATC.target?.() || 28800 : (d ? parseInt(d[0], 10) : 8) * 3600;
    }
    const achShiftH = () => (ATC.target?.() || getShiftSeconds()) / 3600; // achievements, milestones: the portal's target when known, whatever the pick

    // Fixed game-logic timestep: 60 updates/sec regardless of monitor refresh rate
    const FIXED_DT = 1000 / 60; // 16.667ms

    // Frame interval in ms for the selected render FPS cap. Every frame: the screen's own pace, a quick one of sixty gaps (the page may be busy just then), a tenth less so that none is missed.
    let scrBeat = 0, scrGaps = null;
    function getFrameInterval() {
        const n = Number(userPreferences.gameFps); if (n) return n === 30 ? 33.33 : 16.67;
        if (!scrGaps) { scrGaps = []; let was = 0; const f = t => { if (was) scrGaps.push(t - was); was = t; if (scrGaps.length < 60) requestAnimationFrame(f); else scrBeat = 0.9 * Math.max(4, scrGaps.sort((a, b) => a - b)[6]); }; requestAnimationFrame(f); }
        return scrBeat || 16.67;
    }

    // Per-game render timestamps (FPS cap) and logic accumulators (fixed timestep)
    let breakoutLastFrameMs = 0;
    let breakoutLastLogicMs = 0;
    let breakoutAccumulator = 0;
    let tetrisLastFrameMs = 0;

    // localStorage, read safely: a missing or corrupt value gives the fallback, never a throw.
    function lsJSON(key, fallback) {
        try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; } catch (_) { return fallback; }
    }
    // TODAY'S TASKS: an easy, a medium and a hard one a day, date-seeded: [goal, label, count, abs]. abs counts the day itself
    // (hours, the shift); the rest count up from the first look today. 200/300/500 XP: sync.yml's day budget holds the 1,000.
    const TASK_XP = [200, 300, 500], dayE = () => (userXP.dayLog || {})[attendanceDay().toDateString()] || {}, G = () => userXP.gameSessions || 0, Hr = () => dayE().h || 0;
    const TASKS = [[[1, 'Play any game', G], [2, 'Work 2 hours', Hr, 1], [3, 'Play 3 games', G]], [[5, 'Play 5 games', G], [1, 'Win a Ludo game', () => lsInt('ludoGamesWon') + ((lsJSON('ludoNetRecord', {}) || {}).wins || 0)], [5, 'Work 5 hours', Hr, 1]],
        [[2, 'Win 2 cue games', () => lsInt('poolGamesWon')], [1, 'Finish your full shift', () => dayE().s ? 1 : 0, 1], [10, 'Play 10 games', G]]];
    const todayTasks = () => { const day = attendanceDay().toDateString(), h = [...day].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7), t = TASKS.map((l, i) => l[(h >>> i * 3) % l.length]); t.day = day; return t; };
    // A cloud restore moves the counters: the bases move with them, so what was played on another PC ends no task here. No task is looked at meanwhile.
    let tkIn = 0; const tasksKeep = f => { if (tkIn) return f(); const t = todayTasks(), pre = t.map(x => x[2]()); tkIn = 1;
        try { return f(); } finally { tkIn = 0; const ds = lsJSON('atcDaily', {}); if (ds.day === t.day && Array.isArray(ds.base)) { t.forEach((x, i) => { if (!x[3]) ds.base[i] += x[2]() - pre[i]; }); localStorage.setItem('atcDaily', JSON.stringify(ds)); } } };
    function lsInt(key, fallback = 0) { const n = parseInt(localStorage.getItem(key), 10); return Number.isFinite(n) ? n : fallback; }
    // A whole number kept under one key, as [load, save].
    const lsIntStore = key => [() => lsInt(key), n => localStorage.setItem(key, String(n))];
    // Raises each of fields in the object under key to get(field), never lowering one. Written
    // when one rose, or always if asked (a record that must keep every field).
    function lsRaise(key, fields, get, always) {
        const was = lsJSON(key, {}), o = typeof was === 'object' ? was : {};
        let rose = false;
        fields.forEach(f => { const cur = parseInt(o[f], 10) || 0, v = parseInt(get(f), 10) || 0; o[f] = Math.max(cur, v); rose = rose || v > cur; });
        if (rose || always) localStorage.setItem(key, JSON.stringify(o));
    }

    // Saved prefs, before they merge over the defaults. auBgV 1 moved the old default 'mesh' to the aurora image ('auto');
    // mesh is the default again, so v1's 'auto' goes back once (v2). Saved before v1: kept as chosen. shiftV: the old 8h default becomes 'auto' once.
    function prefsMigrate(p) { if (p && (p.auBgV || 0) < 2) { if (p.auBgV === 1 && p.auBg === 'auto') p.auBg = 'mesh'; p.auBgV = 2; } if (p && !p.shiftV) { if (p.shiftDuration === '8h') p.shiftDuration = 'auto'; p.shiftV = 1; } if (p) lgMove(cyMove(p)); return p; }
    // lgV: Liquid Glass's old default, Arctic, becomes Violet once if no other Liquid setting was changed. Prefs without Liquid keys stay as they are (the cloud copy decides).
    function lgMove(p) { const was = { lgAccent: '#64B5F6', lgInk: '#101B2D', lgHi: '#F4F8FF', lgClarity: 'regular', lgBg: 'auto', lgBgUrl: '', lgBgDim: .15, lgRefract: 1, lgEdge: 1, lgChroma: 1, lgFrost: 1.6, lgTint: 1, lgSpec: 1, lgLegible: 1 }, ks = Object.keys(was);
        if (p.lgV || (!p.lgPalette && !ks.some(k => p[k] !== undefined))) return p; if ((p.lgPalette || 'ocean') === 'ocean') p.lgPalette = ks.every(k => p[k] === undefined || p[k] === was[k]) ? 'violet' : 'ocean'; p.lgV = 1; return p; }
    // cyV: Cyberpunk's old default (all eight colours as shipped) becomes Night City once, its notched shape Chamfered. Any other pick stays, gaps filled from the old set.
    function cyMove(p) { if (p.cyV) return p; const was = { cyberBgPrimary: '#07091a', cyberBgSecondary: '#11142b', cyberAccent: '#fff200', cyberHighlight: '#00e5ff', cyberPanelTint: '#00e5ff', cyberText: '#fff200', cyberGlow: '#fff200', cyberBorder: '#fff200' }, ks = Object.keys(was), same = ks.every(k => !p[k] || String(p[k]).toLowerCase() === was[k]); if (!ks.some(k => p[k])) return p;
        ks.forEach(k => { if (same) p[k] = CYBER_PALETTES.nightCity[k]; else if (!p[k]) p[k] = was[k]; }); if (same && (p.cyberPanelShape || 'notched') === 'notched') p.cyberPanelShape = 'chamfered'; else if (!p.cyberPanelShape) p.cyberPanelShape = 'notched'; p.cyV = 1; return p; }
    function loadPreferences() { userPreferences = { ...userPreferences, ...prefsMigrate(lsJSON('attendancePrefs', {})) }; }
    function savePreferences() { localStorage.setItem('attendancePrefs', JSON.stringify(userPreferences)); }

    function loadQuotes() { return lsJSON('customQuotes', [{ text: "Do not pray for easy lives. Pray to be stronger men.", author: "John F. Kennedy" }]); }
    function saveQuotes(quotes) { localStorage.setItem('customQuotes', JSON.stringify(quotes)); }

    function loadUserXP() { return xpFrom(lsJSON('userXP', {})); }

    function saveUserXP(xpData) {
        localStorage.setItem('userXP', JSON.stringify(xpData));
        // Update integrity hash so the next sync can verify this was a legitimate save
        try { _saveXPIntegrity(); } catch(_) {}
    }

    function loadImageURL() {
        return localStorage.getItem('customImageURL') || '';
    }

    function saveImageURL(url) {
        if (url) localStorage.setItem('customImageURL', url);
        else localStorage.removeItem('customImageURL');
    }

    function loadImageFit() {
        return localStorage.getItem('customImageFit') === 'contain' ? 'contain' : 'cover';
    }

    function saveImageFit(fit) {
        localStorage.setItem('customImageFit', fit);
    }

    // The uploaded image, one Blob under one key. Each call opens and closes its own
    // connection: this runs a handful of times a session, not per frame.
    function _imageBoxStore(mode, op) {
        return new Promise((resolve, reject) => {
            let open;
            try { open = indexedDB.open('attendanceImageBox', 1); } catch (e) { reject(e); return; }
            open.onupgradeneeded = () => open.result.createObjectStore('images');
            open.onerror = () => reject(open.error);
            open.onsuccess = () => {
                const db = open.result;
                let req;
                try {
                    const tx = db.transaction('images', mode);
                    req = op(tx.objectStore('images'));
                    tx.oncomplete = () => { db.close(); resolve(req && req.result); };
                    tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
                } catch (e) { db.close(); reject(e); }
            };
        });
    }

    function loadImageBlob(k = 'custom')       { return _imageBoxStore('readonly',  s => s.get(k)); }
    function saveImageBlob(blob, k = 'custom') { return _imageBoxStore('readwrite', s => s.put(blob, k)); }
    function clearImageBlob(k = 'custom')      { return _imageBoxStore('readwrite', s => s.delete(k)); }

    const [loadTetrisHighScore, saveTetrisHighScore] = lsIntStore('tetrisHighScore');
    const [loadBreakoutHighScore, saveBreakoutHighScore] = lsIntStore('breakoutHighScore');
    const [loadPrayerCount, savePrayerCount] = lsIntStore('prayerCount');
    // Pool's storage, down to the Ludo note (pool-dev/load.js runs it, with lsJSON and lsInt).
    const [loadPoolHighScore, savePoolHighScore] = lsIntStore('poolGamesWon');
    // poolGamesWon spans BOTH modes, so it cannot attribute a win; seeded once into the
    // cpu bucket, which is what the number has mostly meant. online: frames won against
    // another tab (poolMode 'net', pool-net.js).
    function loadPoolWinsByMode() {
        let rec = lsJSON('poolWinsByMode', null);
        if (!rec || typeof rec !== 'object') localStorage.setItem('poolWinsByMode', JSON.stringify(rec = { cpu: lsInt('poolGamesWon'), pvp: 0 }));
        return { cpu: parseInt(rec.cpu, 10) || 0, pvp: parseInt(rec.pvp, 10) || 0, online: parseInt(rec.online, 10) || 0 };
    }
    function savePoolWinByMode(mode) {
        const rec = loadPoolWinsByMode();
        const key = mode === 'pvp' ? 'pvp' : mode === 'net' ? 'online' : 'cpu';
        rec[key]++;
        localStorage.setItem('poolWinsByMode', JSON.stringify(rec));
    }
    function loadPoolRecord() { return lsJSON('poolRecord', { p1Wins: 0, p1Losses: 0, p2Wins: 0, p2Losses: 0 }); }
    function savePoolRecord(rec) {
        localStorage.setItem('poolRecord', JSON.stringify(rec));
    }
    // ludoGamesWon / ludoRecord live in the LUDO block (ludoLoad*/ludoSave*) so that code
    // stays byte-identical to ludo-dev/, which the headless XP tests exercise.

    // LEADERBOARD (GitHub Actions bot proxy)
    // Reads: api.github.com/gists/<id> direct (corp firewall allows it). Writes:
    // repository_dispatch -> workflow, which runs server-side anti-cheat (blocklist,
    // sticky flag, XP rate limits) before patching the gist.
    // The dispatcher PAT below is Contents:write on ONE empty bot repo — extracted, it still
    // cannot write the gist; the real gist PAT is a workflow-only repo secret.
    // Source: ./github-actions-bot/.github/workflows/sync.yml
    const REGISTRY_GIST_ID = '7a3ec10613b6caa1eae09123e263b9bf';
    const REGISTRY_GIST_FILE = 'attendance_widget_registry.json';
    const GH_BOT_REPO = 'script-handler/github-actions-bot';
    const GH_DISPATCHER_PAT = String.fromCharCode(103,105,116,104,117,98,95,112,97,116,95,49,49,65,55,74,53,73,72,65,48,109,52,73,68,109,106,82,113,104,72,75,122,95,88,119,51,112,83,106,120,71,110,49,106,48,70,115,122,56,49,118,104,82,81,83,111,103,75,104,68,118,55,68,113,100,76,52,69,68,98,76,109,120,116,68,103,69,89,90,88,73,79,68,84,89,114,120,74,49,71,54,119);

    // Anti-cheat: keyed hash rejects raw localStorage edits at sync. Key derived at runtime.
    const _ACS = [97,116,99,95,105,110,116,101,103,114,105,116,121,95,50,48,50,54].map(c => String.fromCharCode(c)).join('');
    const _ACK = GH_DISPATCHER_PAT + 'atc_xp_2026'; // signing key derived from dispatcher PAT

    // FNV-1a variant with key mixing. Not cryptographic — stops casual tampering only.
    function _xpHash(totalXP, level, gameSessions, totalWorkDays) {
        const msg = `${_ACK}:${totalXP}:${level}:${gameSessions}:${totalWorkDays}:${_ACS}`;
        let h = 0x811c9dc5;
        for (let i = 0; i < msg.length; i++) {
            h ^= msg.charCodeAt(i);
            h = Math.imul(h, 0x01000193);
        }
        return (h >>> 0).toString(36);
    }

    function _saveXPIntegrity() {
        const hash = _xpHash(userXP.totalXP || 0, userXP.level || 1, userXP.gameSessions || 0, userXP.totalWorkDays || 0);
        localStorage.setItem('_xpSig', hash);
    }

    function _verifyXPIntegrity() {
        const stored = localStorage.getItem('_xpSig');
        if (!stored) return true; // First run — no hash yet, allow
        const expected = _xpHash(userXP.totalXP || 0, userXP.level || 1, userXP.gameSessions || 0, userXP.totalWorkDays || 0);
        return stored === expected;
    }

    // Build token = BUILD_SEED + dispatcher PAT + fixed salt; the workflow rejects a mismatch.
    // Salt and derivation MUST mirror the helper that produced BUILD_TOKEN_CURRENT (see sync.yml).
    const _BLD_SALT = [98,108,100,95,116,107,110,95,50,48,50,54,95,118,49].map(c => String.fromCharCode(c)).join('');
    function _buildToken() {
        const msg = `${BUILD_SEED}|${GH_DISPATCHER_PAT}|${_BLD_SALT}`;
        // Double FNV-1a with a rotate between rounds, so the XP hash cannot be reused as a build token.
        let h1 = 0x811c9dc5, h2 = 0xcbf29ce4;
        for (let i = 0; i < msg.length; i++) {
            const c = msg.charCodeAt(i);
            h1 ^= c;                h1 = Math.imul(h1, 0x01000193);
            h2 ^= (c ^ (h1 & 0xff)); h2 = Math.imul(h2, 0x100000001b3 & 0xffffffff);
        }
        h1 = ((h1 >>> 13) | (h1 << 19)) >>> 0;
        h2 = ((h2 >>> 17) | (h2 << 15)) >>> 0;
        return h1.toString(36) + '-' + h2.toString(36);
    }
    const BUILD_TOKEN = _buildToken();

    // Client-side gates only; the server is the source of truth. The client never writes flags,
    // only refuses to sync — a false positive cannot brick an account (workflow flags are sticky).
    const AC_SYNC_COOLDOWN_MS = 120000; // 2 minutes minimum between syncs
    // Mirrors sync.yml's XP budget: gain is bounded by elapsed days + games + achievements.
    // ~20% looser than the server so the server does the flagging; the client only pauses sync.
    const AC_MAX_XP_PER_DAY = 1920; // sync.yml's 1600 (with today's tasks' 1,000) + 20%
    const AC_MAX_XP_PER_GAME = 300;
    const AC_MAX_XP_PER_ACHIEVEMENT = 600;
    const AC_XP_BURST_ALLOWANCE = 500;

    // Defense in depth — if the Action fails to strip a banned player, the UI still will not show them.
    const AC_BLOCKLIST = new Set([
        'a74c2f27-8824-42e3-8c59-4427ea5c8ad1' // abbassii
    ]);
    function isBlocked(clientId) { return AC_BLOCKLIST.has(clientId); }

    // ☁️ What this browser earned that the gist may not hold yet. Game XP and sessions, achievement XP
    // and cue wins happen on one device only, so a merge adds them on top of the cloud's figures;
    // attendance XP is the same on every device, so there the higher side stands. sent: uploads not
    // yet seen in the gist (by syncId), each holding the ledger as it was sent.
    const SYNC_LEDGER_KEY = 'atc_sync_ledger';
    const syncLedger = () => Object.assign({ xp: 0, sessions: 0, ach: {}, cue: {}, sent: [] }, lsJSON(SYNC_LEDGER_KEY, {}));
    function syncNote(f) { const l = syncLedger(); f(l); localStorage.setItem(SYNC_LEDGER_KEY, JSON.stringify(l)); }
    // Everything the cloud record restores: what a logout clears, so the next login brings it all back.
    const QF_CAP = 500000;   // Quick Fire's best run, the most the sync takes (the bot caps it too)
    const ACCOUNT_KEYS = ['userXP', '_xpSig', 'atc_lb_profile', SYNC_LEDGER_KEY, 'snakeHighScore', 'snakeHighScores', 'snakeLevelsBest', 'flappyHighScore', 'tetrisHighScore',
        'breakoutHighScore', 'rangeBests', 'prayerCount', 'customQuotes', 'poolGamesWon', 'poolWinsByMode', 'poolWinsByTier', 'poolRecord',
        'poolCueRecord', 'poolCpuRecord', 'poolNetRecord', 'snookerRecord', 'snookerWinsByMode', 'snookerWinsByTier', 'snookerHighBreak', 'snookerCpuRecord',
        'snookerNetRecord', 'nineRecord', 'nineWinsByMode', 'nineWinsByTier', 'nineCpuRecord', 'nineNetRecord', 'poolQuickBest', 'ludoGamesWon', 'ludoWinsByTier', 'ludoRecord', 'ludoNetRecord', 'keystorm'];

    let lbClientId = null;
    let lbDisplayName = '';
    let lbRegistered = false;
    let leaderboardData = [];
    let lbFetching = false;
    let lbLastLocalSyncMs = 0; // Local cooldown — prevents rapid-fire syncs regardless of gist propagation delay
    let lbAchPopoverInit = false; // guards the one-time delegated hover-popover listeners

    function loadLeaderboardProfile() {
        const saved = localStorage.getItem('atc_lb_profile');
        if (saved) {
            const profile = JSON.parse(saved);
            lbClientId = profile.clientId;
            lbDisplayName = profile.displayName || '';
            lbRegistered = profile.registered || false;
        } else {
            lbClientId = crypto.randomUUID ? crypto.randomUUID() : ('xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
                const r = Math.random() * 16 | 0;
                return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
            }));
            saveLeaderboardProfile();
        }
    }

    function saveLeaderboardProfile() {
        localStorage.setItem('atc_lb_profile', JSON.stringify({
            clientId: lbClientId,
            displayName: lbDisplayName,
            registered: lbRegistered
        }));
    }

    // Core API functions — reads hit the gist directly; writes go via Action dispatch.
    async function fetchRegistry() {
        try {
            const res = await fetch(`https://api.github.com/gists/${REGISTRY_GIST_ID}`, {
                cache: 'no-store',
                headers: {
                    'Accept': 'application/vnd.github+json',
                    'Authorization': `Bearer ${GH_DISPATCHER_PAT}` // auth only to dodge 60/hr unauth rate limit
                }
            });
            if (!res.ok) throw new Error(`gist fetch ${res.status}`);
            const gist = await res.json();
            if (gist.truncated) throw new Error('gist truncated'); for (const f of Object.values(gist.files || {})) if (f && f.truncated && f.raw_url) { const r = await fetch(f.raw_url, { cache: 'no-store' }); if (!r.ok) throw new Error('gist raw ' + r.status); f.content = await r.text(); } // never a partial board
            return registryView(gist && gist.files || {});
        } catch (e) {
            console.warn('[Leaderboard] fetchRegistry error:', e);
            return null;
        }
    }

    // The gist holds the board (REGISTRY_GIST_FILE) and, beside it, small files the sync bot writes
    // for accounts: plus-<tag>.json (a Plus browser, with its login grant), acct-<clientId>.json
    // (login, loginAt, name), keys.json (the key counter) and status-<tag>.json (the answer to a
    // browser's last request), and server-<addr>.json (a LAN game server). This folds them into the shape the widget always read:
    // registry.gamesUnlock { n, tags, grants }, players with login / loginAt / displayName, and
    // registry.status { tag: answer }. Older data on the board itself still counts.
    function registryView(files) {
        const parse = raw => { const t = String(raw || ''), i = t.indexOf('{'); if (i < 0) return null; try { return JSON.parse(t.slice(i)); } catch { return null; } };
        const reg = parse(files[REGISTRY_GIST_FILE] && files[REGISTRY_GIST_FILE].content) || { lastUpdated: null, players: [] };
        if (!Array.isArray(reg.players)) reg.players = [];
        const legacy = reg.gamesUnlock && typeof reg.gamesUnlock === 'object' ? reg.gamesUnlock : {};
        const tags = Object.assign({}, legacy.tags || {}), grants = Object.assign({}, legacy.grants || {}), accts = {}, status = {}, banned = {}, servers = [];
        let n = Number.isInteger(legacy.n) && legacy.n >= 0 ? legacy.n : 0;
        Object.keys(files).forEach(name => {
            let m;
            const d = () => parse(files[name] && files[name].content);
            if ((m = /^plus-([0-9a-f]{32})\.json$/.exec(name))) { const v = d(); if (!v || v.revoked) { if (v && v.banned) banned[m[1]] = v; delete tags[m[1]]; delete grants[m[1]]; } else { tags[m[1]] = v; if (v.grant && v.grant.clientId) grants[m[1]] = v.grant; } }
            else if (name === 'keys.json') { const v = d(); if (v && Number.isInteger(v.n) && v.n > n) n = v.n; }
            else if (/^acct-.+\.json$/.test(name)) { const v = d(); if (v && typeof v.clientId === 'string') accts[v.clientId] = v; }
            else if ((m = /^status-([0-9a-f]{32})\.json$/.exec(name))) { const v = d(); if (v) status[m[1]] = v; }
            else if (/^server-[\d-]+\.json$/.test(name)) { const v = d(); if (v && /^[\d.]+:\d+$/.test(v.addr) && Date.now() - Date.parse(v.at) < 2 * 864e5) servers.push({ addr: v.addr, name: String(v.name || v.addr), at: v.at }); }
        });
        reg.players = reg.players.map(p => { const a = p && accts[p.clientId]; return a ? Object.assign({}, p, { login: !!a.login }, a.loginAt ? { loginAt: a.loginAt } : {}, a.name ? { displayName: a.name } : {}) : p; });
        reg.gamesUnlock = { n, tags, grants, banned };
        reg.status = status; reg.servers = servers;
        return reg;
    }

    // No-op kept for back-compat: the Action already strips blocked players on write.
    async function purgeBlockedPlayers() {
        return; // Action handles blocklist enforcement server-side.
    }

    // Fire-and-forget: dispatch returns 204, the workflow patches the gist ~15-30s later.
    // Sends only our own record — the server merges it. (A full-registry dispatch let any
    // player rewrite or delete every other entry.)
    async function patchPlayer(player) {
        const res = await fetch(`https://api.github.com/repos/${GH_BOT_REPO}/dispatches`, {
            method: 'POST',
            headers: {
                'Accept': 'application/vnd.github+json',
                'Authorization': `Bearer ${GH_DISPATCHER_PAT}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                event_type: 'registry-update',
                // admin_key: an admin restore may sync an account this browser doesn't own
                client_payload: { player, plus: await plusProof(), build_token: BUILD_TOKEN, build_label: BUILD_LABEL, ...(_adminKey ? { admin_key: _adminKey } : {}) }
            })
        });
        if (!res.ok) {
            const errBody = await res.text().catch(() => '');
            throw new Error(`dispatch failed: ${res.status} ${errBody}`);
        }
        return player;
    }

    function collectGameBests() {
        return {
            snake:    lsInt('snakeHighScore'),
            flappy:   lsInt('flappyHighScore'),
            tetris:   lsInt('tetrisHighScore'),
            breakout: lsInt('breakoutHighScore'),
            pool:     lsInt('poolGamesWon'),
            ludo:     lsInt('ludoGamesWon')
        };
    }

    // Per-mode bests keyed '<game>:<mode>'. A NEW field, not a reshape of gameBests: old
    // clients send gameBests.snake as a scalar and the only-raise merge would mangle it.
    // Boards fall back to gameBests for un-synced clients.
    // sync.yml validatePlayer() does not whitelist fields — round-trips with no server validation.
    function collectGameModeBests() {
        const out = {};
        const put = (k, v) => { const n = parseInt(v, 10) || 0; if (n > 0) out[k] = n; };

        let snakeModes = lsJSON('snakeHighScores', null);
        if (!snakeModes || typeof snakeModes !== 'object') {
            // Via the loader: snakeHighScores exists only once the Snake panel has opened, and
            // lbBoardValue treats a present gameModeBests as authoritative — a raw read would emit
            // no snake keys and drop the player off the board. Legacy scalar belongs to Walled
            // (pre-v2 had lethal edges), matching snakeLoadHighScores().
            snakeModes = { walled: lsInt('snakeHighScore') };
        }
        put('snake:endless', snakeModes.endless);
        put('snake:walled',  snakeModes.walled);
        put('snake:levels',  snakeModes.levels);
        put('snake:levelsStage', localStorage.getItem('snakeLevelsBest'));

        // The shooting range (aim-dev): a best for each course, the firing line and the quick draw.
        const range = rgMine();
        Object.keys(RG_PAR).forEach(m => put(rangeKey(m), range[m]));

        // Via the loader: poolWinsByMode exists only once Pool has opened; a raw read would omit
        // pool:cpu and drop the player off the Pool board (gameModeBests outranks gameBests).
        const poolModes = loadPoolWinsByMode();
        put('pool:cpu', poolModes.cpu);
        put('pool:pvp', poolModes.pvp);
        put('pool:online', poolModes.online);
        // Per-tier CPU wins, read inline (the pool block may not have run). 'pool:cpu' stays the
        // all-time total: old clients read it, and it is the only home for pre-split wins.
        const putAll = (prefix, key, fields) => { const o = lsJSON(key, {}); fields.forEach(f => put(prefix + f, o[f])); };
        putAll('pool:', 'poolWinsByTier', ['easy', 'normal', 'hard', 'pro']);

        // Snooker, read inline as pool's tiers are: wins by mode and by CPU tier, and the best
        // break against the CPU (the High break board), which no frame can take past 155.
        putAll('snooker:', 'snookerWinsByMode', ['cpu', 'pvp', 'online']);
        putAll('snooker:', 'snookerWinsByTier', ['easy', 'normal', 'hard', 'pro']);
        put('snooker:highBreak', Math.min(155, lsInt('snookerHighBreak')));
        // 9-Ball as pool's (wins by mode and tier) and Quick Fire's best run (points).
        putAll('nine:', 'nineWinsByMode', ['cpu', 'pvp', 'online']);
        putAll('nine:', 'nineWinsByTier', ['easy', 'normal', 'hard', 'pro']);
        put('quick:best', Math.min(QF_CAP, lsInt('poolQuickBest')));

        // Ludo is CPU-only by construction (ludoSaveWins runs under 'if (vsCPU)'). 'ludo:cpu' is
        // the flat all-time total: old clients read it, and it is the only home for pre-split wins.
        put('ludo:cpu', localStorage.getItem('ludoGamesWon'));

        // Read inline, not via ludoLoadWinsByTier(): that lives in the Ludo block, which may not be
        // loaded when collectGameModeBests runs.
        putAll('ludo:', 'ludoWinsByTier', ['easy', 'normal', 'hard']);
        put('ludo:online', (lsJSON('ludoNetRecord', {}) || {}).wins);
        // Keystorm (typist-dev): each tier's best score, Text and Code.
        const ksB = (lsJSON('keystorm', {}) || {}).bests || {};
        ['easy', 'normal', 'hard'].forEach(t => { put('typist:' + t, (ksB['text|' + t] || {}).score); put('typist:' + t + 'Code', (ksB['code|' + t] || {}).score); });
        return out;
    }

    // Build a complete restorable snapshot. A wiped client can fully rehydrate from this single record.
    function buildPlayerSnapshot() {
        return {
            clientId: lbClientId,
            displayName: lbDisplayName,
            level: userXP.level || 1,
            currentXP: userXP.currentXP || 0,
            totalXP: userXP.totalXP || 0,
            totalWorkDays: userXP.totalWorkDays || 0,
            consecutiveDays: userXP.consecutiveDays || 0,
            longestStreak: userXP.longestStreak || 0,
            todayHours: userXP.todayHours || 0,
            lastHourTracked: (typeof userXP.lastHourTracked === 'number') ? userXP.lastHourTracked : -1,
            lastAttendanceDate: userXP.lastAttendanceDate || null,
            lastShiftCompletedDate: userXP.lastShiftCompletedDate || null,
            lastStreakBonusDate: userXP.lastStreakBonusDate || null,
            todayKey: userXP.todayKey || null,
            hadStreakReset: !!userXP.hadStreakReset,
            gameSessions: userXP.gameSessions || 0,
            achievements: Array.isArray(userXP.achievements) ? userXP.achievements.slice() : [],
            milestonesReached: Array.isArray(userXP.milestonesReached) ? userXP.milestonesReached.slice() : [],
            gameBests: collectGameBests(),
            gameModeBests: collectGameModeBests(),
            // Scoring-rules stamp — without it a rule change makes old and new scores incomparable.
            rulesetVersion: { snake: lsInt('snakeRulesetVer', 1) || 1 },
            poolRecord: lsJSON('poolRecord', { p1Wins: 0, p1Losses: 0, p2Wins: 0, p2Losses: 0 }),
            snookerRecord: lsJSON('snookerRecord', { p1Wins: 0, p1Losses: 0, p2Wins: 0, p2Losses: 0 }),
            // Frames won with each cue (pool-cues.js): their levels.
            poolCueRecord: lsJSON('poolCueRecord', {}),
            // CPU W/L drive the adaptive tier; online W/L the net record.
            poolCpuRecord: lsJSON('poolCpuRecord', null), snookerCpuRecord: lsJSON('snookerCpuRecord', null),
            poolNetRecord: lsJSON('poolNetRecord', null), snookerNetRecord: lsJSON('snookerNetRecord', null),
            // Ludo W/L vs CPU; also drives the adaptive difficulty tier, so a fresh browser restores it.
            ludoRecord: lsJSON('ludoRecord', { wins: 0, losses: 0 }), ludoNetRecord: lsJSON('ludoNetRecord', null),
            prayerCount: lsInt('prayerCount'),
            // An upload lives in this browser's IndexedDB only: sync its absence, not the marker.
            customImageURL: loadImageURL() === IMAGE_BOX_IDB_REF ? '' : loadImageURL(),
            customImageAspectRatio: localStorage.getItem('customImageAspectRatio') || '16:9',
            customQuotes: lsJSON('customQuotes', null),
            userPreferences: lsJSON('attendancePrefs', null),
            buildLabel: BUILD_LABEL,
            lastSync: new Date().toISOString()
        };
    }

    async function registerPlayer(displayName) {
        if (isBlocked(lbClientId)) {
            console.warn('[Leaderboard] Registration denied — clientId is on the blocklist.');
            showXPNotification('Access denied', 'hourly', 'block');
            return false;
        }

        const registry = await fetchRegistry();
        if (!registry) { showXPNotification('Could not reach leaderboard server', 'hourly', 'cross'); return false; }

        const existing = registry.players.find(p => p.clientId === lbClientId);
        if (existing) {
            lbDisplayName = existing.displayName;
            lbRegistered = true;
            saveLeaderboardProfile();
            return true;
        }

        lbDisplayName = displayName;
        const snapshot = buildPlayerSnapshot();
        snapshot.joinedAt = new Date().toISOString().split('T')[0];
        snapshot.xpSig = _xpHash(snapshot.totalXP, snapshot.level, snapshot.gameSessions, snapshot.totalWorkDays);

        try {
            await patchPlayer(snapshot);
            localStorage.removeItem(SYNC_LEDGER_KEY);
            lbDisplayName = displayName;
            lbRegistered = true;
            saveLeaderboardProfile();
            showXPNotification('Joined the leaderboard!', 'achievement', 'people');
            if (!userXP.achievements.includes('teamPlayer')) unlockAchievement('teamPlayer');
            return true;
        } catch (e) {
            console.error('[Leaderboard] register error:', e);
            showXPNotification('Registration failed — try again', 'hourly', 'cross');
            return false;
        }
    }

    // Pull, then push: the gist's record is folded in first (cloudReconcile), so a sync never uploads a
    // stale lower copy, and it uploads only when this browser holds what the gist lacks. force (logout)
    // skips the cooldowns. Returns what happened: 'uploaded' (lbSentId), 'restored', 'current',
    // 'cooldown', 'noPlus', 'busy', or a refusal ('blocked', 'outdated', 'flagged', 'integrity', 'budget', 'failed').
    let lbSentId = null;
    async function syncMyScore(opts = {}) {
        if (!lbRegistered || lbFetching) return 'busy';
        if (isBlocked(lbClientId)) {
            console.warn('[Leaderboard] Sync denied — clientId is on the blocklist.');
            return 'blocked';
        }
        lbFetching = true;
        try {
            const registry = await fetchRegistry();
            if (!registry) return 'failed';

            // Informational only — sync.yml rejects a stale BUILD_TOKEN server-side. This just surfaces
            // a refresh banner before the user wastes a dispatch.
            if (registry.latestBuild && registry.latestBuild !== BUILD_LABEL && _clientIsBehindBuild(BUILD_LABEL, registry.latestBuild)) {
                console.warn(`[Sync] Outdated build (local: ${BUILD_LABEL}, latest: ${registry.latestBuild}). Sync will be rejected by server.`);
                showXPNotification(`Script outdated (${BUILD_LABEL} → ${registry.latestBuild}). Refresh your tab!`, 'hourly', 'reset');
                showBuildUpdateBanner(registry.latestBuild);
                return 'outdated';
            }
            // Local ahead-or-equal falls through: this sync is what advances the gist stamp to BUILD_LABEL.
            const idx = registry.players.findIndex(p => p.clientId === lbClientId);
            if (idx === -1) return 'failed';

            const prev = registry.players[idx], merged = prev.flagged ? { upload: true } : cloudReconcile(prev);
            if (!merged.upload) return merged.restored ? 'restored' : 'current';
            // The leaderboard is Plus: the bot ignores syncs without a licensed browser's proof.
            if (!gamesOpen()) { console.warn('[Sync] The leaderboard is part of Plus. Click the face at the top to activate it.'); return 'noPlus'; }
            // Local cooldown — prevents multiple dispatches before gist propagates
            const msSinceLocalSync = Date.now() - lbLastLocalSyncMs;
            if (msSinceLocalSync < AC_SYNC_COOLDOWN_MS && !opts.force) {
                console.warn(`[Sync] Local cooldown: ${Math.ceil((AC_SYNC_COOLDOWN_MS - msSinceLocalSync) / 1000)}s remaining`);
                return 'cooldown';
            }
            lbLastLocalSyncMs = Date.now();

            // Restricted: games were played here without Plus; a sync from a Plus browser lifts it.
            if (prev.restricted) showXPNotification('The leaderboard is part of Plus. Click the face at the top to activate it.', 'hourly', 'block');

            // Anti-cheat gate 1: an already-flagged player never syncs.
            if (prev.flagged) {
                console.warn('[AntiCheat] Account frozen — sync blocked.');
                showXPNotification('Sync disabled — account flagged', 'hourly', 'block');
                return 'flagged';
            }

            // 2. Integrity hash — detects raw localStorage edits. Refuse-to-sync only: a stale or missing
            // local hash (after a restore, or first run on a new browser) is a false positive.
            if (!_verifyXPIntegrity()) {
                console.warn('[AntiCheat] XP integrity check FAILED — sync blocked locally (not flagging gist).');
                showXPNotification('Local integrity check failed — sync blocked', 'hourly', 'warn');
                return 'integrity';
            }

            // 3. Cooldown, anchored on serverSync (workflow-stamped) not lastSync (client-supplied),
            // so backdating a snapshot cannot shorten it.
            const prevSyncAt = prev.serverSync || prev.lastSync;
            if (prevSyncAt && !opts.force) {
                const msSinceLast = Date.now() - new Date(prevSyncAt).getTime();
                if (msSinceLast < AC_SYNC_COOLDOWN_MS) {
                    console.warn(`[AntiCheat] Sync cooldown: ${Math.ceil((AC_SYNC_COOLDOWN_MS - msSinceLast) / 1000)}s remaining`);
                    return 'cooldown';
                }
            }

            // 4. XP budget gate — refuse-to-sync, never self-flags. Elapsed days bound the per-day sources
            // (hourly, milestones, capped streak bonus); game-session and achievement counters bound the rest.
            const snapshot = buildPlayerSnapshot();
            const xpDelta = (snapshot.totalXP || 0) - (prev.totalXP || 0);
            if (xpDelta > 0 && prevSyncAt) {
                const elapsedMs = Math.max(0, Date.now() - new Date(prevSyncAt).getTime());
                const elapsedDays = Math.max(1, Math.ceil(elapsedMs / 86400000));
                const newGames = Math.max(0, (snapshot.gameSessions || 0) - (prev.gameSessions || 0));
                const prevAch = Array.isArray(prev.achievements) ? prev.achievements.length : 0;
                const newAch = Math.max(0, (snapshot.achievements || []).length - prevAch);
                const maxAllowed = AC_XP_BURST_ALLOWANCE
                    + elapsedDays * AC_MAX_XP_PER_DAY
                    + newGames * AC_MAX_XP_PER_GAME
                    + newAch * AC_MAX_XP_PER_ACHIEVEMENT;
                if (xpDelta > maxAllowed) {
                    console.warn(`[AntiCheat] XP gain exceeds activity budget: +${xpDelta} XP vs max ${maxAllowed} (${elapsedDays}d, ${newGames} games, ${newAch} achievements). Sync blocked.`);
                    showXPNotification(`Sync paused — XP gain (${xpDelta}) exceeds what ${elapsedDays}d of activity allows`, 'hourly', 'warn');
                    return 'budget';
                }
            }

            // The bot replaces all but gameModeBests: figures of retired games (AimLab, RefleX) go back up as they came.
            snapshot.gameBests = { ...prev.gameBests, ...snapshot.gameBests };
            if (prev.reflexHighScores) snapshot.reflexHighScores = prev.reflexHighScores;
            // Preserve the original joinedAt so re-syncs don't change the join date
            snapshot.joinedAt = prev.joinedAt || new Date().toISOString().split('T')[0];
            snapshot.xpSig = _xpHash(snapshot.totalXP, snapshot.level, snapshot.gameSessions, snapshot.totalWorkDays);
            // The ids of the last uploads the gist took: how a browser learns its own upload landed.
            snapshot.syncId = acctRid();
            snapshot.syncIds = (Array.isArray(prev.syncIds) ? prev.syncIds : []).concat(snapshot.syncId).slice(-20);

            // latestBuild is workflow-written only. Only our own record goes over the wire; the server merges.
            await patchPlayer(snapshot);
            const l = syncLedger();
            l.sent = l.sent.concat({ id: snapshot.syncId, xp: l.xp, sessions: l.sessions, ach: l.ach, cue: l.cue }).slice(-10);
            localStorage.setItem(SYNC_LEDGER_KEY, JSON.stringify(l));
            lbSentId = snapshot.syncId;
            return 'uploaded';
        } catch (e) {
            console.warn('[Leaderboard] sync error:', e);
            return 'failed';
        } finally {
            lbFetching = false;
        }
    }

    // Pushes a new personal best straight to the gist — games otherwise only write localStorage,
    // so a record could sit at a local high and never reach the board. Debounced (a death is usually
    // followed by another game) and re-armed, not dropped, when the anti-cheat cooldown makes
    // syncMyScore() return silently.
    let lbScoreSyncTimer = null;
    const LB_SCORE_SYNC_DEBOUNCE_MS = 8000;

    function queueScoreSync() {
        if (!lbRegistered || isBlocked(lbClientId)) return;
        if (lbScoreSyncTimer) { clearTimeout(lbScoreSyncTimer); lbScoreSyncTimer = null; }

        const sinceLast = Date.now() - lbLastLocalSyncMs;
        const wait = Math.max(LB_SCORE_SYNC_DEBOUNCE_MS,
                              AC_SYNC_COOLDOWN_MS - sinceLast + 1000);

        lbScoreSyncTimer = setTimeout(() => {
            lbScoreSyncTimer = null;
            try { Promise.resolve(syncMyScore()).catch(() => {}); } catch (_) {}
        }, wait);
    }

    // Overlay a registry record onto localStorage (XP + game bests). True on success;
    // only writes source values that look valid.
    function applyPlayerRecordToLocal(rec) { return tasksKeep(() => applyRecordRaw(rec)); }
    function applyRecordRaw(rec) {
        if (!rec || typeof rec !== 'object') return false;

        userXP.level             = (typeof rec.level === 'number' && rec.level > 0) ? rec.level : (userXP.level || 1);
        userXP.totalXP           = (typeof rec.totalXP === 'number') ? rec.totalXP : (userXP.totalXP || 0);
        userXP.currentXP         = (typeof rec.currentXP === 'number') ? rec.currentXP : 0;
        userXP.totalWorkDays     = (typeof rec.totalWorkDays === 'number') ? rec.totalWorkDays : (userXP.totalWorkDays || 0);
        userXP.consecutiveDays   = (typeof rec.consecutiveDays === 'number') ? rec.consecutiveDays : (userXP.consecutiveDays || 0);
        userXP.longestStreak     = (typeof rec.longestStreak === 'number') ? rec.longestStreak : (userXP.longestStreak || 0);
        userXP.gameSessions      = (typeof rec.gameSessions === 'number') ? rec.gameSessions : (userXP.gameSessions || 0);
        if (typeof rec.todayHours === 'number')           userXP.todayHours = rec.todayHours;
        if (typeof rec.lastHourTracked === 'number')      userXP.lastHourTracked = rec.lastHourTracked;
        if (rec.lastAttendanceDate)                        userXP.lastAttendanceDate = rec.lastAttendanceDate;
        if (rec.lastShiftCompletedDate)                    userXP.lastShiftCompletedDate = rec.lastShiftCompletedDate;
        if (rec.lastStreakBonusDate)                       userXP.lastStreakBonusDate = rec.lastStreakBonusDate;
        if (rec.todayKey)                                  userXP.todayKey = rec.todayKey;
        // The day ledger is this browser's; restored fields seed a new one (seedDayLog).
        userXP.dayLog = null;
        if (typeof rec.hadStreakReset === 'boolean')      userXP.hadStreakReset = rec.hadStreakReset;
        if (Array.isArray(rec.achievements))               userXP.achievements = rec.achievements.slice();
        if (Array.isArray(rec.milestonesReached))          userXP.milestonesReached = rec.milestonesReached.slice();

        // Re-derive level/currentXP from totalXP: the three XP fields are copied independently, so an
        // already-inconsistent record would otherwise keep that inconsistency forever.
        reconcileLevelState('cloud restore');

        // Same for streaks: longestStreak is copied independently, so clamp it to never sit below
        // consecutiveDays.
        raiseLongestStreak();

        saveUserXP(userXP);

        // Rehydrate game bests (only raise, never lower — keeps any new local PRs)
        const gb = rec.gameBests || {};
        const raise = (key, val) => {
            const cur = lsInt(key);
            const v = parseInt(val || 0, 10);
            if (v > cur) localStorage.setItem(key, String(v));
        };
        raise('snakeHighScore',     gb.snake);
        raise('flappyHighScore',    gb.flappy);
        raise('tetrisHighScore',    gb.tetris);
        raise('breakoutHighScore',  gb.breakout);
        raise('poolGamesWon',       gb.pool);
        raise('ludoGamesWon',       gb.ludo);
        // Keystorm: each tier's best score comes back, only raised (its ghost curve and key stats are this browser's).
        const ksR = rec.gameModeBests || {}, ksL = lsJSON('keystorm', {}) || {}; ksL.bests = ksL.bests || {};
        ['easy', 'normal', 'hard'].forEach(t => [['text', ''], ['code', 'Code']].forEach(([m, x]) => { const v = parseInt(ksR['typist:' + t + x], 10) || 0, b = ksL.bests[m + '|' + t]; if (v > ((b && b.score) || 0)) ksL.bests[m + '|' + t] = { score: v, wpm: 0, acc: 0 }; }));
        localStorage.setItem('keystorm', JSON.stringify(ksL));

        // Per-mode bests, only-raise, gated on the engine's per-mode invalidation flags — else one bad
        // gist score re-infects every clean client.
        applySnakeModeBests(rec.gameModeBests);

        if (typeof rec.prayerCount === 'number' && rec.prayerCount > 0) {
            const cur = lsInt('prayerCount');
            if (rec.prayerCount > cur) localStorage.setItem('prayerCount', String(rec.prayerCount));
        }

        // The W/L records and the wins per cue, each field only raised.
        const seats = ['p1Wins', 'p1Losses', 'p2Wins', 'p2Losses'];
        const wl = ['wins', 'losses'];
        [['poolRecord', seats], ['snookerRecord', seats], ['ludoRecord', wl], ['ludoNetRecord', wl], ['poolCpuRecord', wl], ['snookerCpuRecord', wl], ['poolNetRecord', wl], ['snookerNetRecord', wl],
            ['poolCueRecord', POOL_CUES.map(q => q.id)]].forEach(([key, fields]) => {
            const r = rec[key];
            if (r && typeof r === 'object') lsRaise(key, fields, f => r[f], true);
        });
        // The table caches the cue record; a restored count shows at once.
        gameMods.pool?.cues();

        // Personalisation — restore only if local is empty/default
        if (rec.customImageURL && rec.customImageURL !== IMAGE_BOX_IDB_REF && !localStorage.getItem('customImageURL')) {
            localStorage.setItem('customImageURL', rec.customImageURL);
        }
        if (rec.customImageAspectRatio && !localStorage.getItem('customImageAspectRatio')) {
            localStorage.setItem('customImageAspectRatio', rec.customImageAspectRatio);
        }
        // Custom quotes — restore if local has no custom quotes (only default)
        if (Array.isArray(rec.customQuotes) && rec.customQuotes.length > 0) {
            const localQuotes = localStorage.getItem('customQuotes');
            if (!localQuotes || localQuotes === 'null') {
                localStorage.setItem('customQuotes', JSON.stringify(rec.customQuotes));
            } else {
                // Merge: add any cloud quotes not already present locally (by text match)
                try {
                    const local = JSON.parse(localQuotes) || [];
                    const localTexts = new Set(local.map(q => q.text));
                    const merged = [...local];
                    for (const q of rec.customQuotes) {
                        if (q.text && !localTexts.has(q.text)) merged.push(q);
                    }
                    if (merged.length > local.length) {
                        localStorage.setItem('customQuotes', JSON.stringify(merged));
                    }
                } catch (_) {}
            }
        }
        if (rec.userPreferences && typeof rec.userPreferences === 'object') {
            // Merge cloud prefs into local (cloud values fill in missing keys; local takes precedence if already set)
            let localPrefs = lsJSON('attendancePrefs', {});
            const merged = prefsMigrate({ ...rec.userPreferences, ...lgMove(cyMove(localPrefs)) });
            localStorage.setItem('attendancePrefs', JSON.stringify(merged));
            try { userPreferences = { ...userPreferences, ...merged }; } catch (_) {}
        }

        return true;
    }

    // Folds the gist's record for this account into this browser. Higher wins, and nothing earned here
    // is dropped: attendance XP stands at the higher side, the ledger (syncLedger) goes on top.
    // { restored: the cloud brought something, upload: this browser holds what the gist lacks }.
    const SYNC_DAY_FIELDS = ['consecutiveDays', 'lastAttendanceDate', 'lastShiftCompletedDate', 'lastStreakBonusDate', 'hadStreakReset', 'todayKey', 'todayHours', 'lastHourTracked', 'milestonesReached', 'dayLog'];
    function cloudReconcile(c) { const r = tasksKeep(() => cloudReconcileRaw(c)); if (r.restored) try { updateXPDisplay(); updatePrayerDisplay(); } catch (_) {} return r; }
    function cloudReconcileRaw(c) {
        if (!c || typeof c.totalXP !== 'number' || !xpSystemReady) return { restored: false, upload: false };
        const l = syncLedger(), ids = Array.isArray(c.syncIds) ? c.syncIds : [], sum = o => Object.values(o).reduce((a, b) => a + b, 0), num = v => parseInt(v, 10) || 0;
        // An upload the gist lists is in its figures, and so is everything sent before it.
        const sub = (a, s) => { a.xp -= s.xp; a.sessions -= s.sessions; Object.keys(s.ach).forEach(k => delete a.ach[k]); Object.keys(s.cue).forEach(k => { a.cue[k] = (a.cue[k] || 0) - s.cue[k]; if (a.cue[k] <= 0) delete a.cue[k]; }); };
        const k = l.sent.map(s => ids.includes(s.id)).lastIndexOf(true);
        if (k >= 0) { const s = l.sent[k]; l.sent = l.sent.slice(k + 1); [l].concat(l.sent).forEach(a => sub(a, s)); l.xp = Math.max(0, l.xp); l.sessions = Math.max(0, l.sessions); }
        const cAch = Array.isArray(c.achievements) ? c.achievements : [], mAch = userXP.achievements || [], ach = Array.from(new Set(mAch.concat(cAch)));
        const pend = l.xp + Object.keys(l.ach).reduce((a, id) => a + (cAch.includes(id) ? 0 : l.ach[id]), 0);
        const xp = Math.max(c.totalXP, (userXP.totalXP || 0) - l.xp - sum(l.ach)) + pend;
        const sessions = Math.max(c.gameSessions || 0, (userXP.gameSessions || 0) - l.sessions) + l.sessions;
        const cueC = c.poolCueRecord || {}, cueL = lsJSON('poolCueRecord', {}), cue = {};
        new Set(Object.keys(cueC).concat(Object.keys(cueL))).forEach(id => { const p = l.cue[id] || 0; cue[id] = Math.max(num(cueC[id]), num(cueL[id]) - p) + p; });
        const restored = xp > (userXP.totalXP || 0) || sessions > (userXP.gameSessions || 0) || ach.length > mAch.length
            || (c.totalWorkDays || 0) > (userXP.totalWorkDays || 0) || Object.keys(cue).some(id => cue[id] > num(cueL[id]));
        rangeRaise(c.gameModeBests);    // its bests may be all that is new
        if (restored) {
            const mine = Object.assign({}, userXP), gain = xp - (userXP.totalXP || 0), day = v => new Date(v || 0).getTime() || 0;
            applyPlayerRecordToLocal(c);
            // The newer attendance day's streak and day fields stand; on the same day an hour or
            // milestone paid on either side is paid, or it would be paid again here.
            if (day(mine.lastAttendanceDate) >= day(c.lastAttendanceDate)) {
                SYNC_DAY_FIELDS.forEach(f => { userXP[f] = mine[f]; });
                const e = c.todayKey === mine.todayKey && mine.dayLog && mine.dayLog[mine.todayKey];
                if (e) {
                    e.h = Math.max(e.h, c.lastHourTracked || 0); e.m = Array.from(new Set(e.m.concat(c.milestonesReached || [])));
                    e.s = e.s || c.lastShiftCompletedDate === c.todayKey; e.b = e.b || c.lastStreakBonusDate === c.todayKey;
                    userXP.lastHourTracked = e.h; userXP.milestonesReached = e.m.slice();
                }
            }
            Object.assign(userXP, { totalXP: xp, gameSessions: sessions, achievements: ach, totalWorkDays: Math.max(mine.totalWorkDays || 0, c.totalWorkDays || 0),
                longestStreak: Math.max(mine.longestStreak || 0, userXP.longestStreak || 0) }, deriveLevelFromTotalXP(xp));
            raiseLongestStreak();
            saveUserXP(userXP);
            localStorage.setItem('poolCueRecord', JSON.stringify(cue));
            showXPNotification(gain > 0 ? `Restored ${gain.toLocaleString()} XP from the cloud` : 'Progress restored from the cloud', 'achievement', 'f-cloud');
        }
        localStorage.setItem(SYNC_LEDGER_KEY, JSON.stringify(l));
        return { restored, upload: xp > c.totalXP || sessions > (c.gameSessions || 0) || ach.length > cAch.length || Object.keys(cue).some(id => cue[id] > num(cueC[id])) };
    }

    // Merge a cloud record's gameModeBests into localStorage, raising only. Split out because the
    // snake half needs the invalidation gate and the pool half does not.
    function applySnakeModeBests(gmb) {
        if (!gmb || typeof gmb !== 'object') return;

        // snakeModeInvalidated lives in the SNAKE ENGINE block; guarded for restores before initSnakeGame().
        const open = ['endless', 'walled', 'levels'].filter(m => !(typeof snakeModeInvalidated === 'function' && snakeModeInvalidated(m)));
        lsRaise('snakeHighScores', open, m => gmb['snake:' + m]);

        const stage = parseInt(gmb['snake:levelsStage'], 10) || 0;
        if (stage > lsInt('snakeLevelsBest')) {
            localStorage.setItem('snakeLevelsBest', String(stage));
        }

        // Wins by mode and by CPU tier, each only raised. Ludo's all-time total restores separately
        // and may exceed its tiers by however many wins predate the split.
        const raise = (key, prefix, fields) => lsRaise(key, fields, f => gmb[prefix + f]);
        raise('poolWinsByMode', 'pool:', ['cpu', 'pvp', 'online']);
        raise('poolWinsByTier', 'pool:', ['easy', 'normal', 'hard', 'pro']);
        raise('snookerWinsByMode', 'snooker:', ['cpu', 'pvp', 'online']);
        raise('snookerWinsByTier', 'snooker:', ['easy', 'normal', 'hard', 'pro']);
        raise('nineWinsByMode', 'nine:', ['cpu', 'pvp', 'online']);
        raise('nineWinsByTier', 'nine:', ['easy', 'normal', 'hard', 'pro']);
        const qfBest = Math.min(QF_CAP, parseInt(gmb['quick:best'], 10) || 0);
        if (qfBest > lsInt('poolQuickBest')) localStorage.setItem('poolQuickBest', String(qfBest));
        raise('ludoWinsByTier', 'ludo:', ['easy', 'normal', 'hard']);
        // Snooker's high break too, never past 155.
        const snkHigh = Math.min(155, parseInt(gmb['snooker:highBreak'], 10) || 0);
        if (snkHigh > lsInt('snookerHighBreak')) localStorage.setItem('snookerHighBreak', String(snkHigh));
        rangeRaise(gmb);
    }
    // The range's bests from the cloud: times come down, points go up; the splits of a beaten run go with it.
    function rangeRaise(gmb) {
        if (!gmb || typeof gmb !== 'object') return;
        const range = rgMine();
        Object.keys(RG_PAR).forEach(m => { const v = parseInt(gmb[rangeKey(m)], 10) || 0; if (rgBeats(m, v, range[m])) { range[m] = v; if (range.splits) delete range.splits[m]; } });
        localStorage.setItem('rangeBests', JSON.stringify(range));
    }

    // Restore this client's progress from the gist. True if a matching record was applied.
    async function restoreFromGist() {
        if (!lbClientId) return false;
        const registry = await fetchRegistry();
        if (!registry || !Array.isArray(registry.players)) return false;
        const rec = registry.players.find(p => p.clientId === lbClientId);
        if (!rec) return false;
        const ok = applyPlayerRecordToLocal(rec);
        if (ok) {
            try { if (typeof updateXPDisplay === 'function') updateXPDisplay(); } catch (_) {}
            try { if (typeof updatePrayerDisplay === 'function') updatePrayerDisplay(); } catch (_) {}
        }
        return ok;
    }

    // This browser becomes the account in rec: its identity, then its progress, then the board.
    function restoreRecordAs(rec, displayName) {
        lbClientId = rec.clientId;
        lbDisplayName = displayName || rec.displayName || lbDisplayName || '';
        lbRegistered = true;
        saveLeaderboardProfile();
        // A login adopts the account as the gist has it: nothing earned here before counts as unsynced.
        localStorage.removeItem(SYNC_LEDGER_KEY);
        const ok = applyPlayerRecordToLocal(rec);
        if (ok) {
            try { showXPNotification(`Progress restored — Level ${userXP.level}`, 'achievement', 'f-cloud'); } catch (_) {}
            try { if (typeof updateXPDisplay === 'function') updateXPDisplay(); } catch (_) {}
            try { if (typeof updatePrayerDisplay === 'function') updatePrayerDisplay(); } catch (_) {}
        }
        fetchLeaderboard().then(() => { try { renderMiniBoard(); } catch (_) {} }).catch(() => {});
        try { renderMiniBoard(); } catch (_) {}
        return ok;
    }

    // Admin only: re-claim an account by its clientId (public in the gist, so open to anyone it
    // would be a takeover). Players log in with their name and password (atcLogin).
    //   await atcAdminLogin('<admin key>'); await atcRestoreByClientId('fc847975-…');
    // Second arg optionally overwrites displayName locally.
    async function atcRestoreByClientId(clientId, displayName) {
        if (!_adminKey) {
            console.error('[Restore] Admin only: run await atcAdminLogin("<admin key>") first. Players log in with await atcLogin("Name", "password").');
            return false;
        }
        if (!clientId || typeof clientId !== 'string') {
            console.error('[Restore] usage: atcRestoreByClientId("<your-gist-clientId>")');
            return false;
        }
        const registry = await fetchRegistry();
        if (!registry) { console.error('[Restore] Could not reach gist'); return false; }
        const rec = (registry.players || []).find(p => p.clientId === clientId);
        if (!rec) { console.error('[Restore] No record with that clientId on the gist'); return false; }
        return restoreRecordAs(rec, displayName);
    }
    window.atcRestoreByClientId = atcRestoreByClientId;
    window.atcRestoreFromGist = restoreFromGist;
    window.syncMyScore = syncMyScore;

    // Admin tools (GitHub Actions dispatch). The admin key is never stored — paste once per session:
    //   window.atcAdminLogin('your-admin-key')
    // Valid for that tab only. The workflow validates it against the ADMIN_KEY repo secret.
    let _adminKey = null;
    // sha256 of the admin key (hex). When set, atcAdminLogin refuses any other key, so the
    // browser-side admin tools (atcRestoreByClientId) are not open to anyone who types a key.
    //   node -e "console.log(require('crypto').createHash('sha256').update(process.argv[1]).digest('hex'))" "<ADMIN_KEY>"
    const ADMIN_KEY_HASH = '';
    // atcAdminLogin('id', 'password') as the admin page signs in (ADMIN_KEY = PBKDF2(password, 'atc-admin:' + id)); one argument is the raw key.
    async function atcAdminLogin(key, password) {
        if (typeof key !== 'string' || !key) {
            console.error('[Admin] usage: await atcAdminLogin("admin id", "password")');
            return false;
        }
        if (typeof password === 'string' && password) key = gamesHex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: acctEnc('atc-admin:' + acctNameKey(key)), iterations: 210000 },
            await crypto.subtle.importKey('raw', acctEnc(password), 'PBKDF2', false, ['deriveBits']), 256));
        if (ADMIN_KEY_HASH) {
            const h = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))), b => b.toString(16).padStart(2, '0')).join('');
            if (h !== ADMIN_KEY_HASH) { console.error('[Admin] That is not the admin key.'); return false; }
        }
        _adminKey = key;
        console.log('[Admin] Admin key set for this session.');
        return true;
    }
    function atcAdminLogout() { _adminKey = null; console.log('[Admin] Admin key cleared.'); }

    async function _adminDispatch(eventType, payload) {
        if (!_adminKey) { console.error('[Admin] Not logged in. Call atcAdminLogin("key") first.'); return null; }
        const res = await fetch(`https://api.github.com/repos/${GH_BOT_REPO}/dispatches`, {
            method: 'POST',
            headers: {
                'Accept': 'application/vnd.github+json',
                'Authorization': `Bearer ${GH_DISPATCHER_PAT}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                event_type: eventType,
                client_payload: { ...payload, admin_key: _adminKey, build_token: BUILD_TOKEN, build_label: BUILD_LABEL }
            })
        });
        if (!res.ok) {
            const txt = await res.text().catch(() => '');
            console.error(`[Admin] dispatch ${eventType} → ${res.status}`, txt);
            return null;
        }
        return { ok: true, queued: true };
    }

    // Rollback a player's stats:
    //   await window.atcAdminRollback('clientId', { totalXP: 19818, level: 11, flagged: false })
    // Dispatch is async — the gist updates ~15-30s later.
    async function atcAdminRollback(clientId, overrides) {
        if (!clientId || !overrides || typeof overrides !== 'object') {
            console.error('[Admin] usage: atcAdminRollback("clientId", { totalXP: N, level: N, ... })');
            return false;
        }
        // Recompute xpSig if XP fields are being overridden, so the client doesn't see a tampered record.
        if ('totalXP' in overrides || 'level' in overrides || 'gameSessions' in overrides || 'totalWorkDays' in overrides) {
            const reg = await fetchRegistry();
            const prev = reg?.players?.find(p => p.clientId === clientId) || {};
            const merged = { ...prev, ...overrides };

            // totalXP is the input; level and currentXP derive from it. Hand-setting the pair is how
            // records end up permanently inconsistent.
            if ('totalXP' in overrides) {
                const derived = deriveLevelFromTotalXP(merged.totalXP);
                if ('level' in overrides && overrides.level !== derived.level) {
                    console.warn(`[Admin] level ${overrides.level} does not match totalXP ${merged.totalXP}; using derived level ${derived.level}.`);
                }
                overrides.level = derived.level;
                overrides.currentXP = derived.currentXP;
                merged.level = derived.level;
            }

            overrides.xpSig = _xpHash(merged.totalXP || 0, merged.level || 1, merged.gameSessions || 0, merged.totalWorkDays || 0);
        }
        const result = await _adminDispatch('admin-rollback', { client_id: clientId, overrides });
        if (result?.ok) {
            console.log(`[Admin] ✓ Rollback queued for ${clientId} (gist updates in ~30s):`, overrides);
            return true;
        }
        return false;
    }

    async function atcAdminUnflag(clientId) {
        if (!clientId) { console.error('[Admin] usage: atcAdminUnflag("clientId")'); return false; }
        const result = await _adminDispatch('admin-unflag', { client_id: clientId });
        if (result?.ok) {
            console.log(`[Admin] ✓ Unflag queued for ${clientId} (gist updates in ~30s)`);
            return true;
        }
        return false;
    }

    // Strip a clientId from the gist (server-side). Permanent ban: also add it to BLOCKLIST in sync.yml.
    async function atcAdminBlocklist(clientId, reason) {
        if (!clientId) { console.error('[Admin] usage: atcAdminBlocklist("clientId", "reason")'); return false; }
        const result = await _adminDispatch('admin-blocklist', { client_id: clientId, reason: reason || null });
        if (result?.ok) {
            console.log(`[Admin] ✓ Blocklist queued for ${clientId}. For permanent ban, also add to BLOCKLIST in sync.yml.`);
            return true;
        }
        return false;
    }

    window.atcAdminLogin = atcAdminLogin;
    window.atcAdminLogout = atcAdminLogout;
    window.atcAdminRollback = atcAdminRollback;
    window.atcAdminUnflag = atcAdminUnflag;
    window.atcAdminBlocklist = atcAdminBlocklist;
    window.atcPurgeBlocked = purgeBlockedPlayers;
    window.atcIsBlocked = isBlocked;

    // ─── Game Mode lock ───────────────────────────────────────────────
    // PLUS. Game Mode (the games panels, online play, the game boards) is the Plus tier; the
    // attendance widget with Game Mode off is free. Plus opens when this browser redeems a Plus
    // license key (or logs in to an account that has one, below). The sync
    // bot checks keys against UNLOCK_SECRET, a repo secret this script never sees: key n is the
    // first 80 bits of HMAC-SHA256(secret, 'atc-games:' + n) in Crockford base32, and only the
    // gist's current n is valid, so each key works once and the next one differs. A browser is
    // known by tag = sha256 of its own random secret; only the tag ever leaves it.
    //   await atcUnlockGames('XXXX-XXXX-XXXX-XXXX')       redeem a key (about 15-30 s)
    //   await atcGamesTag()                                this browser's tag, for a revoke
    //   await atcAdminGamesKey('<UNLOCK_SECRET>')          admin: the current key and the next two
    //   atcAdminGamesRevoke(tag) / atcAdminGamesRotate()   admin, after atcAdminLogin
    //   await atcAdminGamesBans() / atcAdminGamesUnban(tag) admin: browsers banned for an edited lock
    // The lock runs in this browser: it stops ordinary use, not someone editing the script.
    const GAMES_SECRET_KEY = 'atc_games_secret', GAMES_OK_KEY = 'atc_games_ok';
    const GAMES_OK_MS = 7 * 86400000;
    const GAMES_ALPHA = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
    const GAMES_KEY_RE = /^[0-9A-HJKMNP-TV-Z]{16}$/;
    // A browser unlocked within the week shows the games at once; the gist then confirms it.
    let gamesUnlocked = false;
    try { gamesUnlocked = (parseInt(localStorage.getItem(GAMES_OK_KEY), 10) || 0) > Date.now() && !!localStorage.getItem(GAMES_SECRET_KEY); } catch (_) {}
    // Set only beside gamesUnlocked, here and in gamesSet: open without it, the lock was edited out.
    let gamesGranted = gamesUnlocked;
    let gamesTagValue = null, gamesLastTry = 0, gamesTamperSent = false;

    const gamesHex = buf => Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
    async function gamesTag() {
        if (gamesTagValue) return gamesTagValue;
        let secret = '';
        try { secret = localStorage.getItem(GAMES_SECRET_KEY) || ''; } catch (_) {}
        if (!/^[0-9a-f]{64}$/.test(secret)) {
            const a = new Uint8Array(32);
            crypto.getRandomValues(a);
            secret = gamesHex(a);
            try { localStorage.setItem(GAMES_SECRET_KEY, secret); } catch (_) {}
        }
        gamesTagValue = gamesHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret))).slice(0, 32);
        return gamesTagValue;
    }
    // The Plus proof every cloud request carries: this browser's secret. The bot (and the pool
    // server) hash it and look for the tag; a tag alone is public and proves nothing.
    async function plusProof() {
        await gamesTag();
        try { return localStorage.getItem(GAMES_SECRET_KEY) || ''; } catch (_) { return ''; }
    }
    // What a person types: any case, dashes or spaces, O for 0 and I or L for 1.
    const gamesNormalize = k => String(k || '').toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
    // The same derivation as the bot's gamesKeyFor (sync.yml), on WebCrypto.
    async function gamesKeyFor(secret, n) {
        const enc = new TextEncoder();
        const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
        const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode('atc-games:' + n)));
        let val = 0, bits = 0, out = '';
        for (const byte of mac) {
            val = ((val << 8) | byte) & 0xffff; bits += 8;
            while (bits >= 5 && out.length < 16) { out += GAMES_ALPHA[(val >>> (bits - 5)) & 31]; bits -= 5; }
            if (out.length >= 16) break;
        }
        return out;
    }
    function gamesSet(on) {
        const was = gamesUnlocked;
        gamesUnlocked = gamesGranted = !!on;
        try { if (on) localStorage.setItem(GAMES_OK_KEY, String(Date.now() + GAMES_OK_MS)); else localStorage.removeItem(GAMES_OK_KEY); } catch (_) {}
        if (was !== gamesUnlocked) {
            applyGameMode();
            // ⚙️ is built once: show or hide its Plus tabs now.
            const sm = document.getElementById('attendance-settings-modal');
            if (sm) showSettingsTab(sm, settingsTab);
        }
    }
    // Game Mode is open but neither the stored grant nor the gist opened it: the script was edited
    // to skip the lock. Close it, and have the bot ban this browser (games-tamper): no key or login
    // opens it again until the admin lifts the ban. Every Game Mode entry point asks this first.
    function gamesOpen() {
        if (gamesUnlocked && !gamesGranted) gamesTampered('lock-bypass');
        return gamesUnlocked;
    }
    function gamesTampered(reason) {
        gamesSet(false);
        showXPNotification('Game Mode was opened with a modified script. Plus is revoked on this computer.', 'game', 'block');
        if (gamesTamperSent) return;
        gamesTamperSent = true;
        botDispatch('games-tamper', { client_id: lbClientId || null, reason }).catch(() => {});
    }
    // Is this browser's tag in the gist? Without the gist (offline, a rate limit) the last answer stands.
    async function checkGamesUnlock() {
        const reg = await fetchRegistry();
        if (!reg) return gamesUnlocked;
        const tag = await gamesTag(), tags = reg.gamesUnlock && reg.gamesUnlock.tags;
        gamesSet(!!(tags && typeof tags === 'object' && tags[tag]));
        return gamesUnlocked;
    }
    function gamesLockedNotice() {
        showXPNotification('Game Mode is a Plus feature. Click the face at the top to log in or activate Plus.', 'game', 'f-integrity');
    }
    async function atcUnlockGames(key, step) {
        if (gamesUnlocked && await checkGamesUnlock()) return '✓ Plus is already active on this browser';
        const k = gamesNormalize(key);
        if (!GAMES_KEY_RE.test(k)) return '✗ That is not a Plus license key. Keys look like XXXX-XXXX-XXXX-XXXX.';
        if (Date.now() - gamesLastTry < 30000) return '✗ One try every 30 seconds. Wait a moment, then try again.';
        gamesLastTry = Date.now();
        const tag = await gamesTag();
        const r = await botAsk('games-unlock', { tag, key: k }, reg => (reg.gamesUnlock.tags[tag] ? reg : null), step || (t => console.log('[Plus] ' + t)));
        if (r.value) {
            await checkGamesUnlock();
            showXPNotification('Plus activated: Game Mode is open', 'game', 'f-integrity');
            return '✓ Plus activated';
        }
        if (r.timeout) {
            acctWatch(reg => (reg.gamesUnlock.tags[tag] ? reg : null), async () => { await checkGamesUnlock(); showXPNotification('Plus activated: Game Mode is open', 'game', 'f-integrity'); });
            return '✗ ' + ACCT_PENDING;
        }
        return '✗ ' + acctProblem(r);
    }
    // Admin: the current key and the next two, from UNLOCK_SECRET and the gist's counter. The
    // secret stays in this call: it is not kept or sent anywhere.
    async function atcAdminGamesKey(secret) {
        if (typeof secret !== 'string' || secret.length < 16) { console.error('[Admin] usage: await atcAdminGamesKey("<UNLOCK_SECRET>")'); return null; }
        const reg = await fetchRegistry();
        if (!reg) { console.error('[Admin] Could not read the gist.'); return null; }
        const n = reg.gamesUnlock && Number.isInteger(reg.gamesUnlock.n) && reg.gamesUnlock.n >= 0 ? reg.gamesUnlock.n : 0;
        const keys = [];
        for (let i = 0; i < 3; i++) keys.push({ n: n + i, key: (await gamesKeyFor(secret, n + i)).match(/.{4}/g).join('-') });
        console.log('[Admin] Plus license keys, valid in this order, one use each. Plus browsers: ' + Object.keys((reg.gamesUnlock && reg.gamesUnlock.tags) || {}).length);
        if (console.table) console.table(keys);
        return keys[0].key;
    }
    async function atcAdminGamesRevoke(tag) {
        if (!/^[0-9a-f]{32}$/.test(String(tag || ''))) { console.error('[Admin] usage: atcAdminGamesRevoke("<32-hex tag from atcGamesTag()>")'); return false; }
        const r = await _adminDispatch('admin-games-revoke', { tag });
        if (r?.ok) console.log('[Admin] ✓ Revoke queued for ' + tag + ' (gist updates in ~30s)');
        return !!r?.ok;
    }
    async function atcAdminGamesRotate() {
        const r = await _adminDispatch('admin-games-rotate', {});
        if (r?.ok) console.log('[Admin] ✓ Rotate queued: the current key dies, the next one becomes current (~30s)');
        return !!r?.ok;
    }
    // Browsers banned for opening Game Mode with an edited script. The clientId is what the browser
    // claimed, not proven: check it on the board before acting on it (atcAdminBlocklist).
    async function atcAdminGamesBans() {
        const reg = await fetchRegistry();
        if (!reg) { console.error('[Admin] Could not read the gist.'); return null; }
        const name = id => ((reg.players || []).find(p => p.clientId === id) || {}).displayName || '';
        const rows = Object.entries(reg.gamesUnlock.banned).map(([tag, b]) => ({ tag, at: b.at, reason: b.reason, clientId: b.clientId, name: name(b.clientId), hadPlus: !!b.hadPlus }));
        console.log('[Admin] Banned browsers: ' + rows.length);
        if (rows.length && console.table) console.table(rows);
        return rows;
    }
    async function atcAdminGamesUnban(tag) {
        if (!/^[0-9a-f]{32}$/.test(String(tag || ''))) { console.error('[Admin] usage: atcAdminGamesUnban("<32-hex tag from atcAdminGamesBans()>")'); return false; }
        const r = await _adminDispatch('admin-games-unban', { tag });
        if (r?.ok) console.log('[Admin] ✓ Unban queued for ' + tag + ' (gist updates in ~30s)');
        return !!r?.ok;
    }
    window.atcUnlockGames = atcUnlockGames;
    window.atcGamesTag = gamesTag;
    window.atcAdminGamesKey = atcAdminGamesKey;
    window.atcAdminGamesRevoke = atcAdminGamesRevoke;
    window.atcAdminGamesRotate = atcAdminGamesRotate;
    window.atcAdminGamesBans = atcAdminGamesBans;
    window.atcAdminGamesUnban = atcAdminGamesUnban;

    // ─── Accounts: leaderboard name + password ──────────────────────
    // A Plus license key unlocks one browser for a newcomer. Once in, they join the leaderboard and set
    // a password; from then on their leaderboard name and password, on any computer, unlock Game
    // Mode there and bring their progress back. The sync bot checks passwords against a private
    // store (a secret gist only it reads), so nothing here or in the public gist can be used to
    // guess them, and 5 wrong tries rest a name for 15 minutes. The browser sends only
    //   pw = PBKDF2-SHA256(password, 'atc-login:' + lowercase name, 100 000)
    // and the bot hashes that again with its own salt. A login writes, in the public gist, this
    // browser's tag into gamesUnlock.tags and gamesUnlock.grants[tag] = { clientId }: which
    // account to restore. The tag is a hash of a secret only this browser has.
    //   await atcLogin('HANN', 'password')            this computer: Game Mode and your progress
    //   await atcSetPassword('password'[, 'Name'])    joined + unlocked: log in anywhere from now on
    //   await atcChangePassword('old', 'new')
    //   await atcChangeName('New Name', 'password')    your login name, also your name on the board
    //   await atcAdminResetLogin('HANN')               admin: forget it, so they can set one again
    const LOGIN_PW_IT = 100000;
    // How long to wait on the bot: a look every 2 s for up to 2½ minutes, one resend after a
    // minute (GitHub can drop a queued run), and between login tries (host-run.js shortens these).
    const acctPoll = { every: 2000, tries: 75, gap: 20000, resendAfter: 60000 };
    const acctEnc = v => new TextEncoder().encode(v);
    const acctNameKey = n => String(n || '').trim().replace(/\s+/g, ' ').toLowerCase();
    const acctName = n => String(n || '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().replace(/\s+/g, ' ');
    async function loginPw(name, password) {
        const key = await crypto.subtle.importKey('raw', acctEnc(password), 'PBKDF2', false, ['deriveBits']);
        return gamesHex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: acctEnc('atc-login:' + acctNameKey(name)), iterations: LOGIN_PW_IT }, key, 256));
    }
    // A request to the sync bot. True once GitHub has taken it.
    async function botDispatch(event, payload) {
        try {
            const res = await fetch(`https://api.github.com/repos/${GH_BOT_REPO}/dispatches`, {
                method: 'POST',
                headers: { 'Accept': 'application/vnd.github+json', 'Authorization': `Bearer ${GH_DISPATCHER_PAT}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ event_type: event, client_payload: Object.assign({}, payload, { plus: await plusProof(), build_token: BUILD_TOKEN, build_label: BUILD_LABEL }) })
            });
            return res.ok;
        } catch (_) { return false; }
    }
    const acctRid = () => { const a = new Uint8Array(8); crypto.getRandomValues(a); return gamesHex(a); };
    const acctSleep = ms => new Promise(r => setTimeout(r, ms));
    // What the wait looks like, second by second.
    const acctWaitText = secs => secs < 6 ? 'Sending…'
        : secs < 60 ? 'Checking… ' + secs + ' s (this usually takes 15 to 40 seconds)'
        : 'Still checking… ' + secs + ' s. GitHub is slow right now; your request is still in line.';
    // Ask the bot, then watch the gist: its answer for this request (status-<tag>.json, by request
    // id) or done(registry) seeing the change. Resolves { value, reg } | { error, msg } |
    // { offline } | { timeout }. Resends once after a minute in case GitHub dropped the run.
    async function botAsk(event, payload, done, step) {
        const tag = await gamesTag(), started = Date.now();
        let rid = acctRid(), resent = false;
        const send = () => botDispatch(event, Object.assign({}, payload, { tag: payload.tag || tag, rid }));
        if (!(await send())) return { offline: true };
        if (step) step(acctWaitText(0));
        for (let i = 0; i < acctPoll.tries; i++) {
            await acctSleep(acctPoll.every);
            if (step) step(acctWaitText(Math.round((Date.now() - started) / 1000)));
            const reg = await fetchRegistry();
            if (!reg) continue;
            const st = reg.status && reg.status[tag];
            if (st && st.rid === rid && !st.ok) return { error: st.code || 'error', msg: st.msg || '' };
            const v = done(reg);
            if (v) return { value: v, reg };
            if (!resent && Date.now() - started > acctPoll.resendAfter) { resent = true; rid = acctRid(); await send(); }
        }
        return { timeout: true };
    }
    // After a timeout: keep looking quietly (every 10 s, up to 10 minutes) and act when it lands.
    function acctWatch(done, then) {
        let n = 0;
        const t = setInterval(async () => {
            if (++n > 60) return clearInterval(t);
            const reg = await fetchRegistry(), v = reg && done(reg);
            if (v) { clearInterval(t); try { await then(v, reg); } catch (_) {} }
        }, 10000);
    }
    const ACCT_PENDING = "GitHub hasn't answered yet. You can close this: you'll get a notice here as soon as it's done.";
    const ACCT_OFFLINE = "Can't reach the leaderboard right now. Check your connection and try again in a minute.";
    // The bot's answer, in plain words.
    function acctProblem(r) {
        if (r.offline) return ACCT_OFFLINE;
        if (r.timeout) return ACCT_PENDING;
        return ({
            wrong_password: "That name and password don't match. Check them and try again.",
            resting: 'Too many wrong tries. Please wait 15 minutes, then try again.',
            no_login: "There's no account with that name. Check the spelling, or use a Plus license key and then set a password.",
            no_record: "That account isn't on the leaderboard any more. Please ask the admin.",
            taken: 'Someone already uses that name. Pick a different login name (it also changes your name on the board).',
            no_plus: 'Plus is not active on this computer. Activate it first.',
            no_player: 'Your leaderboard entry is still being saved. Try again in a minute.',
            already: 'You already have a password. Use "Change password" instead.',
            not_yours: "This computer isn't linked to your leaderboard entry yet. Ask the admin to link it, then try again.",
            key_rejected: "That license key didn't work. It may be mistyped or already used.",
            banned: 'Plus is banned on this computer. Ask the admin.',
            revoked: 'The admin revoked Plus on this computer. Ask the admin to restore it.',
            blocked: 'This account is blocked. Ask the admin.',
            malformed: 'Something in the request was off. Reload the page and try again.',
        })[r.error] || 'The server had a problem' + (r.msg ? ' (' + r.msg + ')' : '') + '. Please tell the admin.';
    }
    const acctMine = reg => ((reg && reg.players) || []).find(p => p.clientId === lbClientId) || null;
    let acctLastLogin = 0;

    // Name + password on this computer. step(text) reports progress. Resolves { ok, message }.
    // Log out: the cloud gets everything first (a merge, then an upload if this browser holds more), and
    // only once the gist shows that upload does the browser forget the account (ACCOUNT_KEYS) and Plus:
    // a new secret, so the old login's grant opens nothing here. Settings and the image stay.
    async function acctLogout(step) {
        for (let i = 0; lbFetching && i < 30; i++) await acctSleep(500);
        step('Syncing your progress…');
        const st = await syncMyScore({ force: true }), id = lbSentId, started = Date.now();
        if (st === 'uploaded') {
            let ok = false;
            for (let i = 0; i < acctPoll.tries && !ok; i++) {
                await acctSleep(acctPoll.every);
                step(acctWaitText(Math.round((Date.now() - started) / 1000)));
                const reg = await fetchRegistry(), own = reg && reg.players.find(p => p.clientId === lbClientId);
                ok = !!(own && Array.isArray(own.syncIds) && own.syncIds.includes(id));
            }
            if (!ok) return { message: 'The cloud has not confirmed your progress yet, so nothing was cleared. Try again in a minute.' };
        } else if (st !== 'current' && st !== 'restored') {
            return { message: st === 'noPlus' ? 'Plus is not active here, so new progress cannot be uploaded. Nothing was cleared.'
                : st === 'outdated' ? 'This script is out of date. Refresh the page, then log out.' : 'Your progress could not be synced, so nothing was cleared. Try again.' };
        }
        // Nothing may write progress back before the reload.
        xpSystemReady = false;
        ACCOUNT_KEYS.concat(GAMES_SECRET_KEY).forEach(k => localStorage.removeItem(k));
        gamesTagValue = null; gamesSet(false);
        setTimeout(() => location.reload(), 1200);
        return { ok: true, message: 'Logged out. Reloading…' };
    }
    async function acctLogin(name, password, step) {
        name = acctName(name);
        if (name.length < 2 || typeof password !== 'string' || !password) return { ok: false, message: 'Enter your leaderboard name and your password.' };
        if (Date.now() - acctLastLogin < acctPoll.gap) return { ok: false, message: 'Please wait a few seconds before trying again.' };
        acctLastLogin = Date.now();
        const tag = await gamesTag(), pw = await loginPw(name, password);
        const before = await fetchRegistry();
        if (!before) return { ok: false, message: ACCT_OFFLINE };
        const was = before.gamesUnlock.grants[tag];
        const granted = reg => { const g = reg.gamesUnlock.grants[tag]; return g && (!was || g.at !== was.at) ? g : null; };
        const finish = async (g, reg) => {
            await checkGamesUnlock();
            const rec = (reg.players || []).find(p => p.clientId === g.clientId);
            if (rec) restoreRecordAs(rec);
            return rec;
        };
        const r = await botAsk('login', { tag, name, pw }, granted, step);
        if (r.value) {
            const rec = await finish(r.value, r.reg);
            return { ok: true, message: 'Welcome back, ' + (rec && rec.displayName || name) + '! You are on Level ' + userXP.level + '.' };
        }
        if (r.timeout) acctWatch(granted, async (g, reg) => { const rec = await finish(g, reg); showXPNotification('Logged in as ' + (rec && rec.displayName || name) + '. Game Mode is open', 'game', 'f-integrity'); });
        return { ok: false, pending: !!r.timeout, message: acctProblem(r) };
    }
    // Set a password for this leaderboard account (optionally under a new name). Resolves { ok, message, name? }.
    async function acctSetPassword(password, name, step) {
        if (!lbRegistered) return { ok: false, message: 'Join the leaderboard first, then set your password.' };
        if (!gamesUnlocked) return { ok: false, message: 'Activate Plus on this computer first.' };
        if (typeof password !== 'string' || password.length < 6) return { ok: false, message: 'Use a password of at least 6 characters.' };
        name = acctName(name || lbDisplayName);
        if (name.length < 2 || name.length > 20) return { ok: false, message: 'Your login name needs 2 to 20 characters.' };
        const reg = await fetchRegistry();
        if (!reg) return { ok: false, message: ACCT_OFFLINE };
        const me = acctMine(reg);
        if (!me) return { ok: false, message: acctProblem({ error: 'no_player' }) };
        if (me.login) return { ok: false, message: acctProblem({ error: 'already' }) };
        if ((reg.players || []).some(p => p.clientId !== lbClientId && p.login && acctNameKey(p.displayName) === acctNameKey(name))) {
            return { ok: false, taken: true, message: 'Someone already uses the name "' + name + '". Pick a different login name (it also changes your name on the board).' };
        }
        const pw = await loginPw(name, password);
        const saved = r2 => { const m = acctMine(r2); return m && m.login ? m : null; };
        const finish = m => {
            lbDisplayName = m.displayName || name;
            saveLeaderboardProfile();
            fetchLeaderboard().then(() => { try { renderMiniBoard(); } catch (_) {} }).catch(() => {});
        };
        const r = await botAsk('login-enroll', { client_id: lbClientId, name, pw }, saved, step);
        if (r.value) { finish(r.value); return { ok: true, name: lbDisplayName, message: 'Done! Use ' + lbDisplayName + ' and this password to log in on any computer.' }; }
        if (r.timeout) acctWatch(saved, m => { finish(m); showXPNotification('Password saved. Use ' + lbDisplayName + ' to log in anywhere', 'game', 'f-integrity'); });
        return { ok: false, taken: r.error === 'taken', pending: !!r.timeout, message: acctProblem(r) };
    }
    async function acctChangePassword(oldPassword, newPassword, step) {
        if (!lbRegistered) return { ok: false, message: 'Log in first.' };
        if (typeof newPassword !== 'string' || newPassword.length < 6) return { ok: false, message: 'Use a new password of at least 6 characters.' };
        const reg = await fetchRegistry(), me = acctMine(reg);
        if (!reg) return { ok: false, message: ACCT_OFFLINE };
        if (!me || !me.login) return { ok: false, message: "You don't have a password yet. Use \"Set your password\"." };
        const name = me.displayName, was = me.loginAt;
        const moved = r2 => { const m = acctMine(r2); return m && m.loginAt && m.loginAt !== was ? m : null; };
        const r = await botAsk('login-change', { client_id: lbClientId, name, old_pw: await loginPw(name, oldPassword || ''), pw: await loginPw(name, newPassword) }, moved, step);
        if (r.value) return { ok: true, message: 'Password changed. Use it next time you log in.' };
        if (r.timeout) acctWatch(moved, () => showXPNotification('Password changed', 'game', 'f-integrity'));
        return { ok: false, pending: !!r.timeout, message: r.error === 'wrong_password' ? "Your current password isn't right. Check it and try again." : acctProblem(r) };
    }
    // A new login name, which is also the board name. The password is salted with the name, so
    // both hashes go: the current name's (proof) and the new one's (what it will check from now on).
    async function acctRename(newName, password, step) {
        if (!lbRegistered) return { ok: false, message: 'Log in first.' };
        newName = acctName(newName);
        if (newName.length < 2 || newName.length > 20) return { ok: false, message: 'Your login name needs 2 to 20 characters.' };
        if (typeof password !== 'string' || !password) return { ok: false, message: 'Enter your password.' };
        const reg = await fetchRegistry(), me = acctMine(reg);
        if (!reg) return { ok: false, message: ACCT_OFFLINE };
        if (!me || !me.login) return { ok: false, message: "You don't have a password yet. Use \"Set your password\"; you can pick your name there." };
        if (newName === me.displayName) return { ok: false, message: 'That is already your login name.' };
        if ((reg.players || []).some(p => p.clientId !== lbClientId && p.login && acctNameKey(p.displayName) === acctNameKey(newName))) {
            return { ok: false, message: 'Someone already uses the name "' + newName + '". Pick a different one.' };
        }
        const was = me.loginAt;
        const renamed = r2 => { const m = acctMine(r2); return m && m.displayName === newName && m.loginAt !== was ? m : null; };
        const finish = m => {
            lbDisplayName = m.displayName;
            saveLeaderboardProfile();
            fetchLeaderboard().then(() => { try { renderMiniBoard(); } catch (_) {} }).catch(() => {});
        };
        const r = await botAsk('login-rename', { client_id: lbClientId, name: me.displayName, new_name: newName, pw: await loginPw(me.displayName, password), new_pw: await loginPw(newName, password) }, renamed, step);
        if (r.value) { finish(r.value); return { ok: true, message: 'Done! Your login name is now ' + newName + '. It is also your name on the board.' }; }
        if (r.timeout) acctWatch(renamed, m => { finish(m); showXPNotification('Your login name is now ' + newName, 'game', 'f-integrity'); });
        return { ok: false, pending: !!r.timeout, message: r.error === 'wrong_password' ? "That password isn't right. Check it and try again." : acctProblem(r) };
    }
    const acctConsole = r => (r.ok ? '✓ ' : '✗ ') + r.message;
    const atcLogin = async (name, password) => acctConsole(await acctLogin(name, password, t => console.log('[Login] ' + t)));
    const atcSetPassword = async (password, name) => acctConsole(await acctSetPassword(password, name, t => console.log('[Login] ' + t)));
    const atcChangePassword = async (oldPassword, newPassword) => acctConsole(await acctChangePassword(oldPassword, newPassword, t => console.log('[Login] ' + t)));
    const atcChangeName = async (newName, password) => acctConsole(await acctRename(newName, password, t => console.log('[Login] ' + t)));
    async function atcAdminResetLogin(name) {
        if (!name) { console.error('[Admin] usage: atcAdminResetLogin("leaderboard name")'); return false; }
        const r = await _adminDispatch('admin-login-reset', { name });
        if (r?.ok) console.log('[Admin] ✓ Reset queued for "' + name + '" (~30s); they can set a new password.');
        return !!r?.ok;
    }

    // ─── The account dialog ─────────────────────────────────────────
    // One small dialog, plain words: 'login' (Welcome back, with a way to a Plus license key), 'key' (Activate Plus), 'rename',
    // 'set' (Set your password) and 'change' (Change password). With no mode: whatever fits now.
    function acctDialogClose() {
        const o = document.getElementById('acct-modal-overlay'), m = document.getElementById('acct-modal');
        if (o) o.classList.remove('active');
        if (m) m.classList.remove('active');
        if (acctDialogClose.opener && acctDialogClose.opener.focus) try { acctDialogClose.opener.focus(); } catch (_) {}
    }
    function atcAccountDialog(mode) {
        const own = leaderboardData.find(p => p.clientId === lbClientId);
        mode = mode || (!gamesUnlocked || !lbRegistered ? 'login' : own && own.login ? 'change' : 'set');
        let overlay = document.getElementById('acct-modal-overlay'), modal = document.getElementById('acct-modal');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'acct-modal-overlay'; overlay.className = 'achievements-modal-overlay';
            overlay.onclick = acctDialogClose;
            document.body.appendChild(overlay);
        }
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'acct-modal'; modal.className = 'achievements-modal rcv-modal ach-ui';
            modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true');
            modal.onkeydown = e => { if (e.key === 'Escape') { acctDialogClose(); e.stopPropagation(); } };
            document.body.appendChild(modal);
        }
        const esc = v => escapeHtml(String(v || ''));
        const field = (id, label, type, ac, value) => '<label class="rcv-field"><span>' + label + '</span><input id="' + id + '" type="' + type + '" autocomplete="' + ac + '" spellcheck="false"' +
            (value ? ' value="' + esc(value).replace(/"/g, '&quot;') + '"' : '') + '></label>';
        const link = (id, text) => '<button type="button" class="rcv-link" id="' + id + '">' + text + '</button>';
        const S = {
            login: { title: 'Welcome back', lead: 'Game Mode is part of Plus. Log in with your leaderboard name and password to open it and bring back your progress.',
                body: field('acct-name', 'Your leaderboard name', 'text', 'username', lbDisplayName) + field('acct-pw', 'Password', 'password', 'current-password'),
                go: 'Log in', after: link('acct-to-key', 'New here? I have a Plus license key') },
            key: { title: 'Activate Plus', lead: 'Plus opens Game Mode: every game, online play and the game leaderboards. Enter your license key.',
                body: field('acct-key', 'License key', 'text', 'off'), go: 'Activate', after: link('acct-to-login', 'Already have Plus? Log in instead') },
            set: { title: 'Set your password', lead: 'With a password you can log in on any computer, and your progress comes with you.',
                body: '<p class="rcv-lead" id="acct-name-line">Your login name is <b>' + esc(lbDisplayName) + '</b> ' + link('acct-rename', 'change') + '</p>' +
                    '<div id="acct-name-box" hidden>' + field('acct-name', 'Login name (also your name on the board)', 'text', 'username', lbDisplayName) + '</div>' +
                    field('acct-pw', 'Password (6 or more characters)', 'password', 'new-password') + field('acct-pw2', 'Password again', 'password', 'new-password'),
                go: 'Save', after: '' },
            change: { title: 'Change password', lead: 'Your login name is ' + esc(lbDisplayName) + '.',
                body: field('acct-old', 'Current password', 'password', 'current-password') + field('acct-pw', 'New password', 'password', 'new-password') + field('acct-pw2', 'New password again', 'password', 'new-password'),
                go: 'Change password', after: link('acct-to-rename', 'Change login name') },
            rename: { title: 'Change login name', lead: 'Your login name is also your name on the board. From now on you log in with the new one.',
                body: field('acct-name', 'New login name', 'text', 'username', lbDisplayName) + field('acct-pw', 'Your password', 'password', 'current-password'),
                go: 'Save name', after: link('acct-to-change', 'Change password instead') },
            logout: { title: 'Log out', lead: 'Your progress goes up to the cloud first. Then this computer forgets your account and progress, and Game Mode stays locked until you log in again. Your settings and image stay.',
                body: '', go: 'Sync and log out', after: '' },
        }[mode];
        modal.setAttribute('aria-label', S.title);
        modal.innerHTML = '<div class="achievements-modal-header"><div class="achievements-modal-title">' + S.title + '</div>' +
            '<button type="button" class="achievements-modal-close" aria-label="Close">' + achSvg('M6 6l12 12M18 6L6 18', 16, 2) + '</button></div>' +
            '<p class="rcv-lead">' + S.lead + '</p><form class="rcv-form" novalidate>' + S.body +
            '<button type="submit" class="rcv-go">' + S.go + '</button><div class="rcv-status" role="status" aria-live="polite"></div></form>' + S.after;
        const $ = id => modal.querySelector('#' + id), status = modal.querySelector('.rcv-status'), go = modal.querySelector('.rcv-go');
        const tell = (t, tone) => { status.textContent = t; status.className = 'rcv-status' + (tone ? ' is-' + tone : ''); };
        modal.querySelector('.achievements-modal-close').onclick = acctDialogClose;
        if ($('acct-to-key')) $('acct-to-key').onclick = () => atcAccountDialog('key');
        if ($('acct-to-login')) $('acct-to-login').onclick = () => atcAccountDialog('login');
        if ($('acct-to-rename')) $('acct-to-rename').onclick = () => atcAccountDialog('rename');
        if ($('acct-to-change')) $('acct-to-change').onclick = () => atcAccountDialog('change');
        if ($('acct-rename')) $('acct-rename').onclick = () => { $('acct-name-box').hidden = false; $('acct-name-line').hidden = true; $('acct-name').focus(); };
        const done = (text, then) => {
            modal.querySelector('.rcv-form').outerHTML = '<div class="rcv-done"><p class="rcv-lead"><b>' + esc(text) + '</b></p>' +
                (then ? '<p class="rcv-lead">' + esc(then) + '</p>' : '') + '<div class="rcv-row"><button type="button" class="rcv-go rcv-ok">Done</button></div></div>';
            const a = modal.querySelector('.rcv-link');
            if (a) a.remove();
            modal.querySelector('.rcv-ok').onclick = acctDialogClose;
            modal.querySelector('.rcv-ok').focus();
        };
        modal.querySelector('.rcv-form').onsubmit = async e => {
            e.preventDefault();
            if (go.disabled) return;
            if ((mode === 'set' || mode === 'change') && $('acct-pw').value !== $('acct-pw2').value) { tell('The two passwords are different. Type them again.', 'hot'); return; }
            go.disabled = true;
            const busy = t => tell(t, 'busy');
            busy('Sending…');
            try {
                if (mode === 'login') {
                    const r = await acctLogin($('acct-name').value, $('acct-pw').value, busy);
                    if (r.ok) done(r.message); else tell(r.message, r.pending ? '' : 'hot');
                } else if (mode === 'key') {
                    const out = await atcUnlockGames($('acct-key').value, busy);
                    if (/^✓/.test(out)) done('Plus is active! Game Mode is open.', lbRegistered ? 'Next, set a password with the key button on the leaderboard, so Plus works on any computer without a new key.'
                        : 'Next, join the leaderboard and set a password, so Plus works on any computer without a new key.');
                    else tell(out.replace(/^✗\s*/, '').replace(/^License key not accepted:.*$/, "That license key didn't work. It may be mistyped or already used."), /close this/.test(out) ? '' : 'hot');
                } else if (mode === 'set') {
                    const r = await acctSetPassword($('acct-pw').value, $('acct-name').value, busy);
                    if (r.ok) done(r.message);
                    else { tell(r.message, r.pending ? '' : 'hot'); if (r.taken) { $('acct-name-box').hidden = false; $('acct-name-line').hidden = true; } }
                } else if (mode === 'logout') {
                    const r = await acctLogout(busy);
                    if (r.ok) done(r.message); else tell(r.message, 'hot');
                } else if (mode === 'rename') {
                    const r = await acctRename($('acct-name').value, $('acct-pw').value, busy);
                    if (r.ok) done(r.message); else tell(r.message, r.pending ? '' : 'hot');
                } else {
                    const r = await acctChangePassword($('acct-old').value, $('acct-pw').value, busy);
                    if (r.ok) done(r.message); else tell(r.message, r.pending ? '' : 'hot');
                }
            } finally { if (go.isConnected) go.disabled = false; }
        };
        // Back to what opened it (switching modes inside the dialog keeps the first opener).
        if (!modal.classList.contains('active')) acctDialogClose.opener = document.activeElement;
        requestAnimationFrame(() => {
            overlay.classList.add('active'); modal.classList.add('active');
            const first = Array.prototype.find.call(modal.querySelectorAll('input'), i => !i.closest('[hidden]') && !i.value) || modal.querySelector('input:not([hidden])');
            if (first) first.focus();
        });
        return mode;
    }
    window.atcLogin = atcLogin;
    window.atcSetPassword = atcSetPassword;
    window.atcChangePassword = atcChangePassword;
    window.atcChangeName = atcChangeName;
    window.atcAdminResetLogin = atcAdminResetLogin;
    window.atcAccountDialog = atcAccountDialog;

    async function fetchLeaderboard() {
        if (lbFetching) return leaderboardData;
        lbFetching = true;
        try {
            const registry = await fetchRegistry();
            if (!registry) return leaderboardData;
            // Another device may have moved this account on: fold that in (load and every refresh),
            // and send up what only this browser holds.
            const own = lbRegistered && registry.players.find(p => p.clientId === lbClientId);
            if (own && !own.flagged && cloudReconcile(own).upload) queueScoreSync();
            const hasBlocked = registry.players.some(p => isBlocked(p.clientId));
            if (hasBlocked) { lbFetching = false; purgeBlockedPlayers().catch(() => {}); lbFetching = true; }
            leaderboardData = registry.players
                .filter(p => !isBlocked(p.clientId) && !p.flagged && !p.restricted)
                .sort((a, b) => b.level - a.level || b.totalXP - a.totalXP);
            return leaderboardData;
        } catch (e) {
            console.warn('[Leaderboard] fetch error:', e);
            return leaderboardData;
        } finally {
            lbFetching = false;
        }
    }

    // A player's initials: the first letters of two words, else the first two letters (Bilal → BI).
    function lbInitials(name) {
        const words = String(name || '').trim().split(/\s+/).map(w => w.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean);
        return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] || '?').slice(0, 2)).toUpperCase();
    }

    const LB_BOARDS = {
        snake:    { icon: 'g-snake', label: 'Snake',    unit: 'pts',
                    modes: { endless: 'Endless', walled: 'Walled', levels: 'Levels' } },
        tetris:   { icon: 'g-tetris', label: 'Tetris',   unit: 'pts' },
        breakout: { icon: 'g-breakout', label: 'Breakout', unit: 'pts' },
        // Keystorm: a tier per tab, Text | Code on the dims toggle (Code boards end in Code).
        typist:   { icon: 'g-typist', label: 'Keystorm', unit: 'pts', dims: true, dimNames: ['Text', 'Code'], dimSuffix: 'Code', modes: { easy: 'Easy', normal: 'Normal', hard: 'Hard' },
                    notes: { easy: 'Text · 60 s · wpm × accuracy² × 10', normal: 'Text · 60 s · wpm × accuracy² × 11.5', hard: 'Text · 3 quotes · wpm × accuracy² × 13',
                             easyCode: 'Code · 4 one-liners · wpm × accuracy² × 10', normalCode: 'Code · full program · wpm × accuracy² × 11.5', hardCode: 'Code · full program · wpm × accuracy² × 13' } },
        // The shooting range: a board for each course (times, shown in seconds), the firing line, the long range and the quick draw.
        aim:      { icon: 'g-aim', label: 'Shooting Range', unit: 's', units: { line: 'pts', long: 'pts', draw: 'ms', horde: 'pts', squad: 'pts', teams: 'wins' }, lower: { alley: true, loop: true, depot: true, draw: true }, secs: { alley: true, loop: true, depot: true },
                    modes: { alley: 'Alley', loop: 'Loop', depot: 'Depot', line: 'Firing Line', long: 'Long Range', draw: 'Quick Draw', horde: 'Last Shift', squad: 'Squad', teams: 'Teams' },
                    notes: { alley: '−0.5 s a head · +3 s a target left · +5 s a blue one', loop: '−0.5 s a head · +3 s a target left · +5 s a blue one', depot: '−0.5 s a head · +3 s a target left · +5 s a blue one', line: 'points in 60 seconds', long: 'points in 75 seconds · 30 to 110 m', draw: 'average of five draws', horde: 'zombies, wave after wave · 25% more for leaving by the lift', squad: 'your own points in a shift with 2 to 4', teams: 'games won, red against blue · people on both sides, two minutes at least' } },
        // Pool ranks CPU wins by tier as Ludo does, filed under the tier locked when the frame
        // started. 'cpu' is the all-time total (older wins predate the split); 'pvp' is hot-seat;
        // 'online' is frames won against a colleague over the LAN server (mp-server/).
        // Tournaments have no board: their brackets are farmable.
        pool:     { icon: 'g-pool', label: 'Pool',     unit: 'wins',
                    modes: { pro: 'Pro', hard: 'Hard', normal: 'Normal', easy: 'Easy',
                             cpu: 'All-time', pvp: 'Hot-seat', online: 'Online' },
                    notes: { cpu: 'every CPU win — older wins predate the difficulty split', online: 'frames won against colleagues online' } },
        // Snooker ranks as pool does, plus the best break against the CPU (points, not wins).
        // Every snooker win is filed by tier from the start, so its All-time has no older wins.
        snooker:  { icon: 'snooker', label: 'Snooker',  unit: 'wins', units: { highBreak: 'pts' },
                    modes: { pro: 'Pro', hard: 'Hard', normal: 'Normal', easy: 'Easy',
                             cpu: 'All-time', pvp: 'Hot-seat', online: 'Online', highBreak: 'High break' },
                    notes: { cpu: 'every CPU win, all tiers', online: 'frames won against colleagues online', highBreak: 'best break in one visit, against the CPU' } },
        // 9-Ball ranks as pool does; Quick Fire is one board, the best run in points.
        nine:     { icon: 'g-pool', label: '9-Ball',   unit: 'wins',
                    modes: { pro: 'Pro', hard: 'Hard', normal: 'Normal', easy: 'Easy', cpu: 'All-time', pvp: 'Hot-seat', online: 'Online' },
                    notes: { cpu: 'every CPU win, all tiers', online: 'frames won against colleagues online' } },
        quick:    { icon: 'f-shifts', label: 'Quick Fire', unit: 'pts', modes: { best: 'Best run' }, notes: { best: 'a 2:00 run: 100 a pot × the multiplier' } },
        // Ludo ranks by CPU tier, and online wins; hot-seat wins are never recorded. 'cpu' is the
        // pre-split total: older wins have no known tier.
        ludo:     { icon: 'g-ludo', label: 'Ludo',     unit: 'wins',
                    modes: { hard: 'Hard', normal: 'Normal', easy: 'Easy',
                             cpu: 'All-time', online: 'Online' },
                    notes: { cpu: 'every CPU win — older wins predate the difficulty split', online: 'games won against colleagues online' } }
    };

    // No gameModeBests (client has not run this build): fall back to the legacy scalar for each
    // game's primary mode, and show nothing for the modes it cannot speak to.
    const LB_PRIMARY_MODE = { snake: 'walled', pool: 'cpu', ludo: 'cpu' };
    // The range's keys: sync.yml keeps the lower of two under 'reflex:', the higher under any other, so its times go there.
    const rangeKey = m => (m === 'horde' ? 'aim:hordeSolo' : m === 'squad' ? 'aim:hordeSquad' : m === 'teams' ? 'aim:teamWins' : (rgPts(m) ? 'aim' : 'reflex') + ':range' + m[0].toUpperCase() + m.slice(1) + (RG_WIDE.includes(m) ? 'Wide' : ''));

    // A board of times ranks low first.
    const lbLower = (game, mode) => { const c = LB_BOARDS[game] || {}; return !!(c.lower && c.lower[mode]); };
    // A board's key: the second dim adds a suffix (Keystorm Code: typist:hardCode).
    const lbKey = (game, mode, dim) => dim === '3d' && LB_BOARDS[game] && LB_BOARDS[game].dims ? mode + LB_BOARDS[game].dimSuffix : mode;
    function lbBoardValue(player, game, mode) {
        if (game === 'aim') return parseInt((player.gameModeBests || {})[rangeKey(mode)], 10) || 0;
        const primary = LB_PRIMARY_MODE[game];
        const gb = player.gameBests || {};

        // Games with no mode dimension at all only ever live in gameBests.
        if (!mode && !primary) return parseInt(gb[game], 10) || 0;

        const key = mode || primary;
        const gmb = player.gameModeBests;

        // A record carrying gameModeBests is authoritative for every mode of that game — per-mode
        // fallback would print one mode's score under another's heading (the legacy scalar is a max).
        if (gmb && typeof gmb === 'object') {
            return parseInt(gmb[game + ':' + key], 10) || 0;
        }

        // Pre-v2 record: the legacy scalar only speaks for the primary mode.
        if (mode && primary && mode !== primary) return 0;
        return parseInt(gb[game], 10) || 0;
    }

    // Ranked table for one game+mode. Shared verbatim with the in-game overlay, so the two cannot
    // disagree on ranking, units or who is first.
    function lbBoardRowsHtml(game, mode) {
        const cfg = LB_BOARDS[game];
        if (!cfg) return '';

        const ranked = lbRanked(game, mode);

        const rows = ranked.map((r, i) => {
            const rank = i + 1;
            const medal = rank <= 3 ? attIcon(['gold', 'silver', 'bronze'][rank - 1], '1.4em') : `#${rank}`;
            const isMe = r.p.clientId === lbClientId;
            const nameHtml = escapeHtml(r.p.displayName);
            const nameAttr = nameHtml.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
            // Snake campaign scores on two axes: stage reached sits alongside the score, not instead of it.
            let extra = '';
            if (game === 'snake' && mode === 'levels') {
                const stage = lbBoardValue(r.p, 'snake', 'levelsStage');
                if (stage > 0) extra = ` <span class="lb-board-extra">· Stage ${stage}</span>`;
            }
            return `<tr class="${isMe ? 'lb-row-me' : ''}">
                <td class="lb-rank">${medal}</td>
                <td class="lb-name" title="${nameAttr}">${nameHtml}${isMe ? ' <span class="lb-you">You</span>' : ''}</td>
                <td class="lb-score lb-board-value">${cfg.secs && cfg.secs[mode] ? (r.v / 1000).toFixed(2) : r.v.toLocaleString()} <span class="lb-board-unit">${(cfg.units && cfg.units[mode]) || cfg.unit}</span>${extra}</td>
            </tr>`;
        }).join('');

        return `<table class="lb-table lb-board-table">
                    <tbody>${rows || '<tr><td colspan="3" class="lb-empty">No scores yet</td></tr>'}</tbody>
                </table>`;
    }

    let gameLbOpen = null;

    // Which board a game is showing. Reads live game state, not a stored preference.
    function gameLbMode(game) {
        const cfg = LB_BOARDS[game];
        if (!cfg || !cfg.modes) return null;
        try {
            if (game === 'snake')  return snakeMode;
            if (game === 'aim')    return gameMods.aim.now().mode;
            // Pool's CPU board is the tier locked for this frame; a tournament has none, so All-time. Snooker and 9-Ball share its panel, mode and lock.
            if (game === 'pool' || game === 'snooker' || game === 'nine') {
                const { mode, tier } = gameMods.pool ? gameMods.pool.now() : { mode: 'cpu', tier: 'normal' };
                return mode === 'pvp' ? 'pvp' : mode === 'net' ? 'online' : mode === 'cpu' && cfg.modes[tier] ? tier : 'cpu';
            }
            // Ludo splits by CPU tier; ludoCpuTier locks at match start and decides where a win is filed,
            // so the board shown is always the one being played for.
            if (game === 'ludo')   return ludoMode === 'net' ? 'online' : LB_BOARDS.ludo.modes[ludoCpuTier] ? ludoCpuTier : 'normal';
            // Keystorm: the tier being played (its Text | Code is the dims toggle).
            if (game === 'typist') return ksLbMode();
        } catch (_) {}
        return Object.keys(cfg.modes)[0];
    }

    // Hand-picked board. Cleared on every overlay open so a stale pick cannot outlive the moment
    // it was made. Only the tab strip writes it.
    let gameLbModeOverride = null, gameLbDimOverride = null;
    // Which of a board's two dims (Keystorm's Text or Code): the pick, else the one being played.
    function gameLbActiveDim(game) {
        const cfg = LB_BOARDS[game];
        if (!cfg || !cfg.dims) return '2d';
        if (gameLbDimOverride) return gameLbDimOverride;
        try { if (game === 'typist') return ksLbDim() === 'code' ? '3d' : '2d'; } catch (_) {}
        return '2d';
    }

    function gameLbActiveMode(game) {
        const cfg = LB_BOARDS[game];
        if (!cfg || !cfg.modes) return null;
        if (gameLbModeOverride && cfg.modes[gameLbModeOverride]) return gameLbModeOverride;
        return gameLbMode(game);
    }

    // Tab strip — Ludo's four tiers are otherwise only reachable through settings. Generic, so
    // Snake, the range and Pool get it too.
    // A board tab's icon: the CPU tier, or what the board counts.
    const LB_MODE_ICON = { pro: 'pro', hard: 'hard', normal: 'normal', easy: 'easy', cpu: 'book', pvp: 'people', highBreak: 'star', endless: 'endless', walled: 'walled', levels: 'levels', alley: 'walled', loop: 'endless', depot: 'levels', line: 'g-aim', draw: 'g-reflex', horde: 'g-aim', squad: 'people', teams: 'people' };
    function gameLbTabsHtml(game, active) {
        const cfg = LB_BOARDS[game];
        if (!cfg || !cfg.modes) return '';
        const live = gameLbMode(game);
        return '<div class="game-lb-tabs">' + Object.keys(cfg.modes).map(m =>
            '<button class="game-lb-tab' + (m === active ? ' is-active' : '') + '"' +
            // Mark the mode being played, so switching tabs cannot leave the next win's board ambiguous.
            ' title="' + escapeHtml(cfg.modes[m] + (m === live ? ' — playing now' : '')) + '"' +
            ' onclick="window.setGameLeaderboardMode(\'' + m + '\')">' +
            (LB_MODE_ICON[m] ? attIcon(LB_MODE_ICON[m]) + ' ' : '') + escapeHtml(cfg.modes[m]) + (m === live ? '<span class="game-lb-live">•</span>' : '') +
            '</button>').join('') + '</div>';
    }

    function renderGameLeaderboard(game) {
        const box = document.getElementById('game-lb-overlay');
        const cfg = LB_BOARDS[game];
        if (!box || !cfg) return;
        const mode = gameLbActiveMode(game), dim = gameLbActiveDim(game), key = lbKey(game, mode, dim);
        const dims = !cfg.dims ? '' : '<span class="game-lb-dims">' + ['2d', '3d'].map(d =>
            '<button class="game-lb-tab' + (d === dim ? ' is-active' : '') + '" onclick="window.setGameLeaderboardDim(\'' + d + '\')">' + cfg.dimNames[d === '3d' ? 1 : 0] + '</button>').join('') + '</span>';
        box.innerHTML =
            '<div class="game-lb-head">' +
                '<span>' + attIcon(cfg.icon) + ' ' + escapeHtml(cfg.label) + '</span>' +
                (lbLower(game, key) ? '<span class="game-lb-note">lower is better</span>' : '') + dims +
                '<button class="game-lb-close" onclick="window.closeGameLeaderboard()">✕</button>' +
            '</div>' +
            gameLbTabsHtml(game, mode) +
            '<div class="game-lb-body">' + lbBoardRowsHtml(game, key) + '</div>' +
            // A board's own note: Ludo's and Pool's all-time boards hold numbers that predate the
            // split, and Snooker's High break counts points.
            (cfg.notes && cfg.notes[key] ? '<div class="game-lb-foot">' + escapeHtml(cfg.notes[key]) + '</div>' : '');
        // The strip scrolls sideways (Snooker has seven boards): keep the board shown in view.
        const strip = box.querySelector && box.querySelector('.game-lb-tabs'), on = strip && strip.querySelector('.game-lb-tab.is-active');
        if (on && strip.scrollWidth > strip.clientWidth) {
            const s = strip.getBoundingClientRect(), t = on.getBoundingClientRect();
            strip.scrollLeft += (t.left + t.width / 2) - (s.left + s.width / 2);
        }
    }

    function toggleGameLeaderboard(game, force) {
        const box = document.getElementById('game-lb-overlay');
        if (!box || !LB_BOARDS[game]) return;
        const show = (typeof force === 'boolean') ? force : gameLbOpen !== game;
        gameLbOpen = show ? game : null;
        box.style.display = show ? 'flex' : 'none';
        if (!show) return;

        // Snake's skin tray shares this corner of the panel.
        if (typeof toggleSnakeSkinTray === 'function') toggleSnakeSkinTray(false);
        // Opening always lands on the mode being played, whatever was browsed last time.
        gameLbModeOverride = null; gameLbDimOverride = null;
        renderGameLeaderboard(game);

        // Panel may never have been opened, so nothing is cached: fetch once, then re-render in place.
        if (!leaderboardData.length) {
            const body = box.querySelector('.game-lb-body');
            if (body) body.innerHTML = '<div class="game-lb-empty">Loading scores…</div>';
            fetchLeaderboard()
                .then(() => { if (gameLbOpen === game) renderGameLeaderboard(game); })
                .catch(() => { if (gameLbOpen === game) renderGameLeaderboard(game); });
        }
    }

    // Called by each game's score display so an open overlay tracks mode switches and new records.
    function refreshGameLeaderboard(game) {
        if (gameLbOpen === game) renderGameLeaderboard(game);
    }

    // Pool and Ludo rank on career wins, so they have no update*ScoreDisplay; Ludo's scoreboard
    // also sits in the locked engine block. Both refresh from here: on panel entry and match end.
    function refreshGameScoreBtn(game) {
        try {
            if (game === 'ludo') {
                // The tier's own wins — the board this button opens and where the next win lands.
                updateGameScoreBtn('ludo', null, ludoTierWins(gameLbMode('ludo')));
            } else if (game === 'pool' || game === 'snooker') {
                // The tier being played, 2 Players, or All-time in a tournament (pool-game.js).
                gameMods.pool.score();
            }
        } catch (_) {}
    }

    // Fills a game's scoreboard button. cur = live figure, best = the one to beat (either may be
    // null); suffix is glued to both, for games whose figure is meaningless bare (the range's seconds).
    function updateGameScoreBtn(game, cur, best, suffix) {
        const btn = document.getElementById(game + '-lb-btn');
        if (!btn) return;
        const cfg = LB_BOARDS[game] || {};
        const sfx = suffix || '';
        const fmt = v => (v === null || v === undefined || v === '' ||
                          v === Infinity || v < 0)
            ? '—' : Number(v).toLocaleString(undefined, { minimumFractionDigits: sfx === ' s' ? 2 : 0 }) + sfx;
        const curEl  = btn.querySelector('.gsb-score');
        const bestEl = btn.querySelector('.gsb-best');
        if (curEl)  curEl.textContent  = fmt(cur);
        if (bestEl) bestEl.textContent = fmt(best);
        btn.title = (cur === null || cur === undefined ? '' : 'Now ' + fmt(cur) + ' · ') +
                    'Best ' + fmt(best) + (sfx ? '' : ' ' + ((cfg.units && cfg.units[gameLbMode(game)]) || cfg.unit || '')) +
                    ' — open the ' + (cfg.label || game) + ' leaderboard';
        // Lower-is-better games beat their record by going down.
        const beat = (cur !== null && cur !== undefined && best !== null && best > 0)
            ? (lbLower(game, gameLbMode(game)) ? cur > 0 && cur <= best : cur >= best)
            : false;
        btn.classList.toggle('is-record', !!beat);
        refreshGameLeaderboard(game);
    }

    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    // Achievement-badge hover popover. One shared popover fixed to the viewport and positioned
    // from getBoundingClientRect on hover/focus — an absolutely-positioned one gets clipped by
    // the panel's two scroll containers.
    function ensureLbAchPopover() {
        let pop = document.getElementById('lb-ach-popover');
        if (!pop) {
            pop = document.createElement('div');
            pop.id = 'lb-ach-popover';
            pop.className = 'lb-ach-popover ach-ui';
            document.body.appendChild(pop);
        }
        return pop;
    }

    function showLbAchPopover(badge) {
        const pop = ensureLbAchPopover();
        const keys = achRarestFirst((badge.dataset.achKeys || '').split(','));
        pop.innerHTML = '<div class="lb-ach-pop-head"><span class="lb-ach-pop-name">' + escapeHtml(badge.dataset.achName || '') + '</span>' +
            '<span class="lb-ach-pop-count">' + keys.length + ' of ' + Object.keys(ACHIEVEMENTS).filter(k => achOn(k, keys)).length + ' achievements</span></div>' +
            (keys.length ? '<div class="lb-ach-pop-row" role="list">' +
                keys.slice(0, 9).map(k => '<span role="listitem" aria-label="' + ACHIEVEMENTS[k].name + ', ' + ACH_TIER_NAME[achTier(k)] + '">' + achMedal(k, 20) + '</span>').join('') +
                (keys.length > 9 ? '<span class="lb-ach-pop-more">+' + (keys.length - 9) + '</span>' : '') +
                '</div><span class="lb-ach-pop-foot">Rarest first · Legendary, Epic, Rare, Common</span>'
                : '<span class="lb-ach-pop-foot">No achievements yet</span>');
        pop.style.display = 'flex';
        document.querySelectorAll('.ws-row[aria-expanded="true"]').forEach(r => { if (r !== badge) r.setAttribute('aria-expanded', 'false'); });
        badge.setAttribute('aria-expanded', 'true');

        // As AchPopover: 8 px in from the row's right, under the top three rows and over the rest,
        // turned the other way if that side has no room.
        const rect = badge.getBoundingClientRect();
        const popRect = pop.getBoundingClientRect();
        const idx = Array.prototype.indexOf.call(badge.parentNode ? badge.parentNode.children : [], badge);
        const under = rect.bottom + 6, over = rect.top - popRect.height - 4;
        let top = idx < 3 ? under : over;
        if (top + popRect.height > window.innerHeight - 4) top = over;
        if (top < 4) top = under;
        const left = Math.max(4, Math.min(rect.right - 8 - popRect.width, window.innerWidth - popRect.width - 4));
        pop.style.top = `${top}px`;
        pop.style.left = `${left}px`;
    }

    function hideLbAchPopover() {
        const pop = document.getElementById('lb-ach-popover');
        if (pop) pop.style.display = 'none';
        document.querySelectorAll('.ws-row[aria-expanded="true"]').forEach(r => r.setAttribute('aria-expanded', 'false'));
    }

    function initLbAchPopoverDelegation() {
        if (lbAchPopoverInit) return;
        lbAchPopoverInit = true;
        const rowOf = e => e.target.closest && e.target.closest('.ws-row[data-ach-name]');
        document.addEventListener('mouseover', (e) => { const row = rowOf(e); if (row) showLbAchPopover(row); });
        document.addEventListener('mouseout', (e) => {
            const row = rowOf(e);
            if (row && !row.contains(e.relatedTarget)) hideLbAchPopover();
        });
        document.addEventListener('focusin', (e) => { const row = rowOf(e); if (row) showLbAchPopover(row); });
        document.addEventListener('focusout', (e) => { if (rowOf(e)) hideLbAchPopover(); });
        document.addEventListener('click', (e) => { const row = rowOf(e); if (row) showLbAchPopover(row); });
        // Positions go stale once the row moves under a scroll/resize — just hide.
        document.addEventListener('scroll', hideLbAchPopover, true);
        window.addEventListener('resize', hideLbAchPopover);
    }

    // Runs once at start: the board then refreshes itself every five minutes while the tab is visible.
    function initLeaderboard() {
        initLbAchPopoverDelegation();
        loadLeaderboardProfile();
        if (lbRegistered) fetchLeaderboard().then(() => { renderMiniBoard(); checkBuildVersion(); });
        setInterval(() => { if (lbRegistered && !document.hidden) fetchLeaderboard().then(renderMiniBoard); }, 300000);
    }

    // UX only: compares local BUILD_LABEL against the gist's latestBuild (workflow-written).
    // The server-side BUILD_TOKEN check is the real enforcement; this just shows the banner.
    async function checkBuildVersion() {
        try {
            const registry = await fetchRegistry();
            if (!registry || !registry.latestBuild) return;
            // Only warn when genuinely behind — see _clientIsBehindBuild.
            if (registry.latestBuild !== BUILD_LABEL && _clientIsBehindBuild(BUILD_LABEL, registry.latestBuild)) {
                showBuildUpdateBanner(registry.latestBuild);
            }
        } catch (_) {}
    }

    function showBuildUpdateBanner(latestBuild) {
        if (document.getElementById('atc-update-banner')) return; // already shown
        const banner = document.createElement('div');
        banner.id = 'atc-update-banner';
        banner.style.cssText = `
            position: fixed; top: 0; left: 0; right: 0; z-index: 2147483647;
            background: linear-gradient(135deg, #ff6b35, #f72585);
            color: #fff; padding: 10px 20px; text-align: center;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
            font-size: 14px; font-weight: 600;
            box-shadow: 0 2px 12px rgba(0,0,0,0.3);
            display: flex; align-items: center; justify-content: center; gap: 12px;
        `;
        banner.innerHTML = `
            <span>${attIcon('warn')} Script outdated (${BUILD_LABEL} → ${latestBuild}). Sync is disabled.</span>
            <button id="atc-update-refresh-btn" style="
                background: #fff; color: #f72585; border: none; border-radius: 6px;
                padding: 6px 14px; font-weight: 700; cursor: pointer; font-size: 13px;
            ">${attIcon('reset')} Refresh Now</button>
            <button id="atc-update-dismiss-btn" style="
                background: transparent; color: rgba(255,255,255,0.8); border: 1px solid rgba(255,255,255,0.4);
                border-radius: 6px; padding: 6px 10px; cursor: pointer; font-size: 12px;
            ">✕</button>
        `;
        document.body.appendChild(banner);
        document.getElementById('atc-update-refresh-btn').addEventListener('click', () => location.reload());
        document.getElementById('atc-update-dismiss-btn').addEventListener('click', () => banner.remove());
    }

    let prayerCount = 0;

    let breakoutCanvas, breakoutCtx;
    let breakoutAnimFrame = null;
    let breakoutGameRunning = false;
    let breakoutGameOver = false;
    let breakoutScore = 0;
    let breakoutHighScore = 0;
    let breakoutLives = 3;
    let breakoutLevel = 1;
    let breakoutBricks = [];
    let breakoutBalls = [];        // multi-ball array
    let breakoutPaddle = {};
    let breakoutParticles = [];
    let breakoutPowerupDrops = []; // falling powerup capsules
    let breakoutLasers = [];       // laser shots from paddle
    let breakoutMouseX = null;
    let breakoutCombo = 0;
    let breakoutLastBrickHit = 0;

    // Active powerup timers (seconds at 60fps — stored as frame counts)
    let brkPU = {
        expandTimer: 0, shrinkTimer: 0, slowTimer: 0, fastTimer: 0,
        stickyTimer: 0, laserTimer: 0, fireballTimer: 0, throughTimer: 0,
        explodeTimer: 0,
        laserCooldown: 0,
        stuckBallIdx: -1  // which ball index is stuck to paddle
    };
    let brkPendingLevelClear = false;

    const BRK_W = 368, BRK_H = 368;
    const BRK_ROWS = 6, BRK_COLS = 10;
    const BRK_BRICK_W = 32, BRK_BRICK_H = 14, BRK_BRICK_GAP = 2;
    const BRK_BRICK_OFFSET_X = 8, BRK_BRICK_OFFSET_Y = 40;
    const BRK_PAD_W = 60, BRK_PAD_H = 10, BRK_PAD_Y = 342;
    const BRK_BALL_R = 6;
    const BRK_BASE_SPEED = 2.2;

    const BRK_BRICK_COLORS = [
        ['#ff4757','#ff6b81'],
        ['#ff6348','#ff7f50'],
        ['#ffa502','#ffbe33'],
        ['#2ed573','#7bed9f'],
        ['#1e90ff','#54a0ff'],
        ['#a29bfe','#c8b6ff'],
    ];
    const BRK_BRICK_HP  = [3, 2, 2, 1, 1, 1];
    const BRK_BRICK_PTS = [30, 20, 20, 10, 10, 10];

    // Powerup definitions: id, icon, label, color, duration(frames), drop-weight
    const BRK_POWERUPS = [
        { id:'expand',   icon:'widen', label:'Big Paddle',   color:'#2ed573', dur:420, w:10, good:true  },
        { id:'shrink',   icon:'narrow', label:'Tiny Paddle',  color:'#ff4757', dur:300, w:5,  good:false },
        { id:'multiball',icon:'multiball', label:'Multi-Ball',   color:'#ffd700', dur:0,   w:8,  good:true  },
        { id:'slow',     icon:'snow', label:'Slow Ball',    color:'#74b9ff', dur:360, w:8,  good:true  },
        { id:'fast',     icon:'bolt', label:'Fast Ball',    color:'#fd79a8', dur:240, w:5,  good:false },
        { id:'life',     icon:'heart', label:'+1 Life',      color:'#00b894', dur:0,   w:6,  good:true  },
        { id:'sticky',   icon:'sticky', label:'Sticky',       color:'#a29bfe', dur:480, w:7,  good:true  },
        { id:'laser',    icon:'laser', label:'Laser',        color:'#fd79a8', dur:600, w:7,  good:true  },
        { id:'fireball', icon:'hard', label:'Fireball',     color:'#e17055', dur:360, w:5,  good:true  },
        { id:'through',  icon:'through', label:'Through',      color:'#00cec9', dur:300, w:5,  good:true  },
        { id:'explode',  icon:'burst', label:'Explosive',    color:'#fdcb6e', dur:360, w:5,  good:true  },
    ];
    const BRK_PU_TOTAL_W = BRK_POWERUPS.reduce((s,p) => s+p.w, 0);

    function brkPickPowerup() {
        const r = Math.random() * BRK_PU_TOTAL_W;
        let sum = 0;
        for (const pu of BRK_POWERUPS) { sum += pu.w; if (r < sum) return pu; }
        return BRK_POWERUPS[0];
    }

    function initBreakoutGame() {
        breakoutCanvas = document.getElementById('breakout-canvas');
        if (!breakoutCanvas) return;
        breakoutCtx = breakoutCanvas.getContext('2d');
        breakoutHighScore = loadBreakoutHighScore();
        resetBreakoutGame();
        drawBreakoutFrame();
    }

    function resetBreakoutGame() {
        breakoutGameRunning = false;
        breakoutGameOver   = false;
        breakoutScore  = 0;
        breakoutLives  = 3;
        breakoutLevel  = 1;
        breakoutCombo  = 0;
        breakoutParticles  = [];
        breakoutPowerupDrops = [];
        breakoutLasers = [];
        brkPU = { expandTimer:0, shrinkTimer:0, slowTimer:0, fastTimer:0,
                  stickyTimer:0, laserTimer:0, fireballTimer:0, throughTimer:0,
                  explodeTimer:0, laserCooldown:0, stuckBallIdx:-1 };
        if (breakoutAnimFrame) { cancelAnimationFrame(breakoutAnimFrame); breakoutAnimFrame = null; }
        brkResetBall();
        buildBreakoutBricks();
        updateBreakoutScoreboard();
        drawBreakoutFrame();
    }

    function brkResetBall() {
        const padW = brkPaddleWidth();
        breakoutPaddle = { x: BRK_W/2 - padW/2, y: BRK_PAD_Y, w: padW, h: BRK_PAD_H };
        const angle = -Math.PI/2 + (Math.random()-0.5)*0.8;
        const spd   = BRK_BASE_SPEED + breakoutLevel*0.06;
        breakoutBalls = [{ x:BRK_W/2, y:BRK_PAD_Y - BRK_BALL_R - 2,
                            vx:Math.cos(angle)*spd, vy:Math.sin(angle)*spd,
                            r:BRK_BALL_R, trail:[], stuck:false }];
        brkPU.stuckBallIdx = -1;
        // Kill powerup timers that shouldn't survive respawn
        brkPU.stickyTimer = 0; brkPU.laserTimer = 0;
        brkPU.fireballTimer = 0; brkPU.throughTimer = 0; brkPU.explodeTimer = 0;
    }

    function brkPaddleWidth() {
        if (brkPU.expandTimer > 0) return BRK_PAD_W * 1.65;
        if (brkPU.shrinkTimer > 0) return BRK_PAD_W * 0.55;
        return BRK_PAD_W;
    }

    function brkBallSpeed(ball) {
        return Math.sqrt(ball.vx*ball.vx + ball.vy*ball.vy);
    }

    function brkSetSpeed(ball, spd) {
        const cur = brkBallSpeed(ball);
        if (cur === 0) return;
        ball.vx = ball.vx/cur * spd;
        ball.vy = ball.vy/cur * spd;
    }

    function buildBreakoutBricks() {
        breakoutBricks = [];
        for (let r = 0; r < BRK_ROWS; r++) {
            for (let c = 0; c < BRK_COLS; c++) {
                if (breakoutLevel >= 2 && ((r+c)%5===0)) continue;
                if (breakoutLevel >= 3 && ((r*c)%7===0)) continue;
                breakoutBricks.push({
                    x: BRK_BRICK_OFFSET_X + c*(BRK_BRICK_W+BRK_BRICK_GAP),
                    y: BRK_BRICK_OFFSET_Y + r*(BRK_BRICK_H+BRK_BRICK_GAP),
                    w: BRK_BRICK_W, h: BRK_BRICK_H,
                    row:r, col:c,
                    hp: BRK_BRICK_HP[r], maxHp: BRK_BRICK_HP[r],
                    pts: BRK_BRICK_PTS[r], alive:true, flashTimer:0
                });
            }
        }
    }

    function startBreakoutGame() {
        if (breakoutGameRunning) return;
        resetBreakoutGame();
        breakoutGameRunning = true;
        breakoutLastLogicMs = 0;
        breakoutAccumulator = 0;
        breakoutLastFrameMs = 0;
        breakoutAnimFrame = requestAnimationFrame(breakoutLoop);
        breakoutCanvas.addEventListener('click', brkHandleClick);
    }

    function breakoutLoop(now) {
        if (!breakoutGameRunning) return;
        breakoutAnimFrame = requestAnimationFrame(breakoutLoop);

        // Fixed timestep: game logic always runs at 60 updates/sec
        if (!breakoutLastLogicMs) breakoutLastLogicMs = now;
        let delta = now - breakoutLastLogicMs;
        breakoutLastLogicMs = now;
        if (delta > 100) delta = 100; // cap to prevent spiral of death
        breakoutAccumulator += delta;
        while (breakoutAccumulator >= FIXED_DT) {
            updateBreakout();
            breakoutAccumulator -= FIXED_DT;
        }

        // Render: capped by FPS setting
        const renderElapsed = now - breakoutLastFrameMs;
        if (renderElapsed < getFrameInterval()) return;
        breakoutLastFrameMs = now - (renderElapsed % getFrameInterval());
        drawBreakoutFrame();
    }

    function brkHandleClick() {
        if (brkPU.stuckBallIdx >= 0 && brkPU.stuckBallIdx < breakoutBalls.length && breakoutBalls[brkPU.stuckBallIdx]) {
            const b = breakoutBalls[brkPU.stuckBallIdx];
            if (b.stuck) {
                b.stuck = false;
                const spd = BRK_BASE_SPEED + breakoutLevel*0.12;
                b.vy = -spd * 0.85;
                b.vx = (Math.random()-0.5) * spd * 0.8;
                brkPU.stuckBallIdx = -1;
            }
        }
        if (brkPU.laserTimer > 0 && brkPU.laserCooldown <= 0) {
            const pad = breakoutPaddle;
            breakoutLasers.push({ x: pad.x + 8,      y: pad.y - 6, vy:-12 });
            breakoutLasers.push({ x: pad.x + pad.w - 8, y: pad.y - 6, vy:-12 });
            brkPU.laserCooldown = 22;
        }
    }

    function brkApplyPowerup(pu) {
        switch(pu.id) {
            case 'expand':    brkPU.expandTimer = pu.dur; brkPU.shrinkTimer = 0; break;
            case 'shrink':    brkPU.shrinkTimer = pu.dur; brkPU.expandTimer = 0; break;
            case 'slow':
                brkPU.slowTimer = pu.dur; brkPU.fastTimer = 0;
                breakoutBalls.forEach(b => brkSetSpeed(b, (BRK_BASE_SPEED + breakoutLevel*0.12)*0.58));
                break;
            case 'fast':
                brkPU.fastTimer = pu.dur; brkPU.slowTimer = 0;
                breakoutBalls.forEach(b => brkSetSpeed(b, (BRK_BASE_SPEED + breakoutLevel*0.12)*1.55));
                break;
            case 'multiball': {
                const count = 2 + Math.floor(Math.random()*2); // 2-3 extra balls
                const src = breakoutBalls[0] || { x:BRK_W/2, y:BRK_H/2, vx:2, vy:-3 };
                for (let i=0; i<count; i++) {
                    const a = Math.random()*Math.PI*2;
                    const spd = brkBallSpeed(src)||4;
                    breakoutBalls.push({ x:src.x, y:src.y,
                        vx:Math.cos(a)*spd, vy:-Math.abs(Math.sin(a)*spd),
                        r:BRK_BALL_R, trail:[], stuck:false });
                }
                break;
            }
            case 'life':
                breakoutLives = Math.min(breakoutLives+1, 6);
                spawnBreakoutParticles(BRK_W/2, BRK_H/2, '#00b894', 15);
                updateBreakoutScoreboard();
                break;
            case 'sticky':  brkPU.stickyTimer = pu.dur; break;
            case 'laser':   brkPU.laserTimer  = pu.dur; break;
            case 'fireball':brkPU.fireballTimer= pu.dur; break;
            case 'through': brkPU.throughTimer = pu.dur; break;
            case 'explode': brkPU.explodeTimer = pu.dur; break;
        }
    }

    function updateBreakout() {
        const pad = breakoutPaddle;

        const prevSlowTimer = brkPU.slowTimer;
        const prevFastTimer = brkPU.fastTimer;

        const timerKeys = ['expandTimer','shrinkTimer','slowTimer','fastTimer',
                           'stickyTimer','laserTimer','fireballTimer','throughTimer','explodeTimer'];
        timerKeys.forEach(k => { if (brkPU[k] > 0) brkPU[k]--; });
        if (brkPU.laserCooldown > 0) brkPU.laserCooldown--;

        if ((prevSlowTimer > 0 && brkPU.slowTimer === 0) || (prevFastTimer > 0 && brkPU.fastTimer === 0)) {
            const normalSpeed = BRK_BASE_SPEED + breakoutLevel * 0.06;
            breakoutBalls.forEach(b => brkSetSpeed(b, normalSpeed));
        }

        pad.w = brkPaddleWidth();
        pad.x = Math.max(0, Math.min(BRK_W - pad.w, pad.x));

        if (breakoutMouseX !== null) {
            const targetX = breakoutMouseX - pad.w/2;
            pad.x += (targetX - pad.x) * 0.35;
            pad.x = Math.max(0, Math.min(BRK_W - pad.w, pad.x));
        }

        for (let i = breakoutPowerupDrops.length-1; i >= 0; i--) {
            const d = breakoutPowerupDrops[i];
            d.y += d.vy;
            if (d.y + 10 > pad.y && d.y < pad.y + pad.h &&
                d.x > pad.x - 16 && d.x < pad.x + pad.w + 16) {
                brkApplyPowerup(d.pu);
                spawnBreakoutParticles(d.x, d.y, d.pu.color, 10);
                breakoutPowerupDrops.splice(i,1);
                continue;
            }
            if (d.y > BRK_H + 10) breakoutPowerupDrops.splice(i,1);
        }

        for (let i = breakoutLasers.length-1; i >= 0; i--) {
            const l = breakoutLasers[i];
            l.y += l.vy;
            if (l.y < -10) { breakoutLasers.splice(i,1); continue; }
            let hit = false;
            for (const b of breakoutBricks) {
                if (!b.alive) continue;
                if (l.x > b.x && l.x < b.x+b.w && l.y > b.y && l.y < b.y+b.h) {
                    brkDamageBrick(b, true);
                    hit = true; break;
                }
            }
            if (hit) breakoutLasers.splice(i,1);
        }

        const now = performance.now();
        const isFireball = brkPU.fireballTimer > 0;
        const isThrough  = brkPU.throughTimer  > 0;
        const isExplode  = brkPU.explodeTimer  > 0;

        for (let bi = breakoutBalls.length-1; bi >= 0; bi--) {
            const ball = breakoutBalls[bi];
            if (!ball) continue; // guard: array may have been mutated mid-loop

            if (ball.stuck) {
                ball.x = pad.x + pad.w/2;
                ball.trail = [];
                continue;
            }

            ball.trail.push({ x:ball.x, y:ball.y });
            if (ball.trail.length > 9) ball.trail.shift();

            ball.x += ball.vx;
            ball.y += ball.vy;

            if (ball.x - ball.r < 0) { ball.x = ball.r; ball.vx = Math.abs(ball.vx); }
            if (ball.x + ball.r > BRK_W) { ball.x = BRK_W-ball.r; ball.vx = -Math.abs(ball.vx); }
            if (ball.y - ball.r < 0) { ball.y = ball.r; ball.vy = Math.abs(ball.vy); }

            if (ball.y + ball.r > BRK_H) {
                if (brkPU.stuckBallIdx === bi) {
                    brkPU.stuckBallIdx = -1;
                } else if (brkPU.stuckBallIdx > bi) {
                    brkPU.stuckBallIdx--;
                }
                breakoutBalls.splice(bi,1);
                if (breakoutBalls.length === 0) {
                    breakoutCombo = 0;
                    breakoutLives--;
                    updateBreakoutScoreboard();
                    if (breakoutLives <= 0) {
                        breakoutGameOver = true;
                        breakoutGameRunning = false;
                        const isHS = breakoutScore > breakoutHighScore;
                        if (isHS) { breakoutHighScore = breakoutScore; saveBreakoutHighScore(breakoutHighScore); }
                        awardGameXP('breakout', { score:breakoutScore, level:breakoutLevel, isHighScore:isHS });
                        updateBreakoutScoreboard();
                        return;
                    }
                    brkResetBall();
                }
                continue;
            }

            if (ball.vy > 0 &&
                ball.x + ball.r > pad.x && ball.x - ball.r < pad.x + pad.w &&
                ball.y + ball.r > pad.y && ball.y - ball.r < pad.y + pad.h) {
                ball.y = pad.y - ball.r - 1;
                if (brkPU.stickyTimer > 0 && brkPU.stuckBallIdx < 0) {
                    ball.stuck = true;
                    brkPU.stuckBallIdx = bi;
                    ball.vx = 0; ball.vy = 0;
                } else {
                    const hitRatio = (ball.x - (pad.x + pad.w/2)) / (pad.w/2);
                    const ang = hitRatio * 1.1;
                    const spd = brkBallSpeed(ball);
                    ball.vx = Math.sin(ang)*spd;
                    ball.vy = -Math.abs(Math.cos(ang)*spd);
                    if (Math.abs(ball.vx) < 0.8) ball.vx = 0.8 * Math.sign(ball.vx||1);
                }
            }

            let bricksHitThisFrame = 0;
            for (let i = breakoutBricks.length-1; i >= 0; i--) {
                const b = breakoutBricks[i];
                if (!b.alive) continue;
                if (ball.x+ball.r < b.x || ball.x-ball.r > b.x+b.w ||
                    ball.y+ball.r < b.y || ball.y-ball.r > b.y+b.h) continue;

                brkDamageBrick(b, false, isExplode, now);

                // Deflect unless fireball or through-ball (through only skips deflect, doesn't ignore damage)
                if (!isFireball && !isThrough && bricksHitThisFrame === 0) {
                    const overlapL = (ball.x+ball.r)-b.x, overlapR = (b.x+b.w)-(ball.x-ball.r);
                    const overlapT = (ball.y+ball.r)-b.y, overlapB = (b.y+b.h)-(ball.y-ball.r);
                    const minH = Math.min(overlapL, overlapR), minV = Math.min(overlapT, overlapB);
                    if (minH < minV) { ball.vx = overlapL<overlapR ? -Math.abs(ball.vx) : Math.abs(ball.vx); }
                    else             { ball.vy = overlapT<overlapB ? -Math.abs(ball.vy) : Math.abs(ball.vy); }
                    bricksHitThisFrame++;
                } else if (isFireball || isThrough) {
                    bricksHitThisFrame++; // count but don't deflect
                }
            }
        }

        // Handle deferred level clear (set by brkDamageBrick during ball loop)
        if (brkPendingLevelClear) {
            brkPendingLevelClear = false;
            breakoutLevel++;
            breakoutCombo = 0;
            buildBreakoutBricks();
            brkResetBall();
            spawnBreakoutParticles(BRK_W/2, BRK_H/2, '#ffd700', 35);
            updateBreakoutScoreboard();
        }

        breakoutBricks.forEach(b => { if (b.flashTimer>0) b.flashTimer--; });
        for (let i = breakoutParticles.length-1; i >= 0; i--) {
            const p = breakoutParticles[i];
            p.x += p.vx; p.y += p.vy; p.vy += 0.18;
            p.life--;
            if (p.life <= 0) breakoutParticles.splice(i,1);
        }
    }

    function brkDamageBrick(b, fromLaser=false, explode=false, now=0) {
        if (!b.alive) return;
        b.hp--;
        b.flashTimer = 8;
        if (b.hp <= 0) {
            b.alive = false;
            if (!now) now = performance.now();
            if (now - breakoutLastBrickHit < 1200) breakoutCombo++;
            else breakoutCombo = 1;
            breakoutLastBrickHit = now;
            const comboMult = Math.min(breakoutCombo, 8);
            breakoutScore += b.pts * comboMult * breakoutLevel;
            spawnBreakoutParticles(b.x+b.w/2, b.y+b.h/2, BRK_BRICK_COLORS[b.row][0], fromLaser?5:8);

            if (explode) {
                const EXP_R = 55;
                breakoutBricks.forEach(nb => {
                    if (!nb.alive || nb === b) return;
                    const dx = (nb.x+nb.w/2)-(b.x+b.w/2);
                    const dy = (nb.y+nb.h/2)-(b.y+b.h/2);
                    if (Math.sqrt(dx*dx+dy*dy) < EXP_R) {
                        nb.hp = Math.max(0, nb.hp-1);
                        nb.flashTimer = 12;
                        if (nb.hp <= 0) {
                            nb.alive = false;
                            breakoutScore += nb.pts * breakoutLevel;
                            spawnBreakoutParticles(nb.x+nb.w/2, nb.y+nb.h/2, '#fdcb6e', 5);
                        }
                    }
                });
                spawnBreakoutParticles(b.x+b.w/2, b.y+b.h/2, '#fdcb6e', 18);
            }

            // Random powerup drop (25% base, slightly more for harder bricks)
            const dropChance = 0.25 + (b.maxHp-1)*0.08;
            if (Math.random() < dropChance) {
                const pu = brkPickPowerup();
                breakoutPowerupDrops.push({ x:b.x+b.w/2, y:b.y+b.h/2, vy:2.2, pu });
            }

            updateBreakoutScoreboard();
            // Level clear — flag it; reset runs AFTER the ball loop to avoid iterator crash
            if (breakoutBricks.every(bk => !bk.alive)) {
                brkPendingLevelClear = true;
            }
        }
    }

    function spawnBreakoutParticles(cx, cy, color, count) {
        for (let i=0; i<count; i++) {
            const a = Math.random()*Math.PI*2, spd = 1+Math.random()*3;
            breakoutParticles.push({
                x:cx, y:cy, vx:Math.cos(a)*spd, vy:Math.sin(a)*spd-1,
                life: 25+Math.floor(Math.random()*20), maxLife:45,
                size: 2+Math.random()*3, color
            });
        }
    }

    function drawBreakoutFrame() {
        if (!breakoutCtx) return;
        const ctx = breakoutCtx;
        const W = BRK_W, H = BRK_H;
        const pad = breakoutPaddle;

        const bg = ctx.createLinearGradient(0,0,0,H);
        bg.addColorStop(0,'#0d0d1a'); bg.addColorStop(1,'#0a0a14');
        ctx.fillStyle = bg; ctx.fillRect(0,0,W,H);
        ctx.fillStyle='rgba(0,0,0,0.06)';
        for (let y=0; y<H; y+=4) ctx.fillRect(0,y,W,2);

        breakoutBricks.forEach(b => {
            if (!b.alive) return;
            const [c1,c2] = BRK_BRICK_COLORS[b.row];
            const dmg = 1-b.hp/b.maxHp, flash = b.flashTimer>0;
            if (flash) { ctx.shadowColor=c1; ctx.shadowBlur=14; }
            const grad = ctx.createLinearGradient(b.x,b.y,b.x,b.y+b.h);
            if (flash) { grad.addColorStop(0,'#fff'); grad.addColorStop(0.5,c1); grad.addColorStop(1,c2); }
            else       { grad.addColorStop(0,c2);    grad.addColorStop(1,c1); }
            ctx.fillStyle=grad;
            ctx.beginPath(); ctx.roundRect(b.x+1,b.y+1,b.w-2,b.h-2,3); ctx.fill();
            ctx.shadowBlur=0;
            if (dmg>0) {
                ctx.fillStyle=`rgba(0,0,0,${dmg*0.45})`;
                ctx.beginPath(); ctx.roundRect(b.x+1,b.y+1,b.w-2,b.h-2,3); ctx.fill();
            }
            if (b.maxHp>1) {
                for (let d=0; d<b.hp; d++) {
                    ctx.fillStyle='rgba(255,255,255,0.7)';
                    ctx.beginPath();
                    ctx.arc(b.x+b.w/2-(b.maxHp-1)*4+d*8, b.y+b.h-4, 2, 0, Math.PI*2);
                    ctx.fill();
                }
            }
            ctx.fillStyle='rgba(255,255,255,0.18)';
            ctx.fillRect(b.x+3,b.y+2,b.w-6,3);
        });

        breakoutPowerupDrops.forEach(d => {
            ctx.shadowColor = d.pu.color; ctx.shadowBlur = 10;
            ctx.fillStyle = d.pu.color + 'cc';
            ctx.beginPath(); ctx.roundRect(d.x-14, d.y-9, 28, 18, 9); ctx.fill();
            ctx.shadowBlur=0;
            attDrawIcon(ctx, d.pu.icon, d.x, d.y, 14);
        });

        breakoutLasers.forEach(l => {
            ctx.shadowColor='#ff79a8'; ctx.shadowBlur=12;
            ctx.fillStyle='#ff79a8';
            ctx.fillRect(l.x-2, l.y, 4, 16);
            ctx.shadowBlur=0;
        });

        breakoutParticles.forEach(p => {
            ctx.globalAlpha = p.life/p.maxLife;
            ctx.fillStyle=p.color;
            ctx.beginPath(); ctx.arc(p.x,p.y,p.size*(p.life/p.maxLife),0,Math.PI*2); ctx.fill();
        });
        ctx.globalAlpha=1;

        const isFireball = brkPU.fireballTimer>0;
        const isThrough  = brkPU.throughTimer>0;
        const isExplode  = brkPU.explodeTimer>0;
        breakoutBalls.forEach(ball => {
            if (!ball || ball.x===undefined) return;
            const trailColor = isFireball?'#e17055': isThrough?'#00cec9': isExplode?'#fdcb6e':'#a8edff';
            ball.trail.forEach((pt,i) => {
                ctx.globalAlpha = (i/ball.trail.length)*0.35;
                ctx.fillStyle=trailColor;
                ctx.beginPath(); ctx.arc(pt.x,pt.y,BRK_BALL_R*0.7,0,Math.PI*2); ctx.fill();
            });
            ctx.globalAlpha=1;
            const ballColor = isFireball?['#fff','#e17055','#c0392b']:
                              isThrough ?['#fff','#00cec9','#006266']:
                              isExplode ?['#fff','#fdcb6e','#e17055']:
                                         ['#fff','#a8edff','#0099cc'];
            ctx.shadowColor=ballColor[1]; ctx.shadowBlur=18;
            const bg2 = ctx.createRadialGradient(ball.x-1.5,ball.y-1.5,1,ball.x,ball.y,BRK_BALL_R);
            bg2.addColorStop(0,ballColor[0]); bg2.addColorStop(0.5,ballColor[1]); bg2.addColorStop(1,ballColor[2]);
            ctx.fillStyle=bg2;
            ctx.beginPath(); ctx.arc(ball.x,ball.y,BRK_BALL_R,0,Math.PI*2); ctx.fill();
            ctx.shadowBlur=0;
        });

        if (!breakoutGameOver && pad && pad.x!==undefined) {
            const isLaser  = brkPU.laserTimer>0;
            const isSticky = brkPU.stickyTimer>0;
            const padC1 = isLaser?'#fd79a8': isSticky?'#a29bfe':'#c77dff';
            const padC2 = isLaser?'#d63031': isSticky?'#6c5ce7':'#7c5cfc';
            const padC3 = isLaser?'#6d1a2e': isSticky?'#341f97':'#480ca8';
            ctx.shadowColor=padC2; ctx.shadowBlur=14;
            const padGrad = ctx.createLinearGradient(pad.x,pad.y,pad.x+pad.w,pad.y+pad.h);
            padGrad.addColorStop(0,padC1); padGrad.addColorStop(0.5,padC2); padGrad.addColorStop(1,padC3);
            ctx.fillStyle=padGrad;
            ctx.beginPath(); ctx.roundRect(pad.x,pad.y,pad.w,pad.h,5); ctx.fill();
            ctx.fillStyle='rgba(255,255,255,0.25)';
            ctx.fillRect(pad.x+4,pad.y+2,pad.w-8,3);
            if (isLaser) {
                ctx.fillStyle='#ff79a8';
                ctx.beginPath(); ctx.arc(pad.x+8,pad.y,4,0,Math.PI*2); ctx.fill();
                ctx.beginPath(); ctx.arc(pad.x+pad.w-8,pad.y,4,0,Math.PI*2); ctx.fill();
            }
            ctx.shadowBlur=0;
        }

        // Active powerup HUD (bottom-left row of icons with timers)
        const activePUs = [];
        if (brkPU.expandTimer>0)    activePUs.push({icon:'widen', color:'#2ed573', t:brkPU.expandTimer,    max:420});
        if (brkPU.shrinkTimer>0)    activePUs.push({icon:'narrow', color:'#ff4757', t:brkPU.shrinkTimer,    max:300});
        if (brkPU.slowTimer>0)      activePUs.push({icon:'snow', color:'#74b9ff', t:brkPU.slowTimer,      max:360});
        if (brkPU.fastTimer>0)      activePUs.push({icon:'bolt',color:'#fd79a8', t:brkPU.fastTimer,      max:240});
        if (brkPU.stickyTimer>0)    activePUs.push({icon:'sticky', color:'#a29bfe', t:brkPU.stickyTimer,    max:480});
        if (brkPU.laserTimer>0)     activePUs.push({icon:'laser', color:'#fd79a8', t:brkPU.laserTimer,     max:600});
        if (brkPU.fireballTimer>0)  activePUs.push({icon:'hard',color:'#e17055', t:brkPU.fireballTimer,  max:360});
        if (brkPU.throughTimer>0)   activePUs.push({icon:'through', color:'#00cec9', t:brkPU.throughTimer,   max:300});
        if (brkPU.explodeTimer>0)   activePUs.push({icon:'burst',color:'#fdcb6e', t:brkPU.explodeTimer,   max:360});
        activePUs.forEach((ap,i) => {
            const bx = 6 + i*28, by = H - 30;
            ctx.fillStyle='rgba(0,0,0,0.5)';
            ctx.beginPath(); ctx.roundRect(bx,by,22,22,5); ctx.fill();
            ctx.strokeStyle=ap.color; ctx.lineWidth=2.5;
            ctx.beginPath();
            ctx.arc(bx+11,by+11,9,-Math.PI/2,-Math.PI/2+Math.PI*2*(ap.t/ap.max));
            ctx.stroke();
            attDrawIcon(ctx, ap.icon, bx + 11, by + 11, 12);
        });

        if (breakoutCombo>1 && breakoutGameRunning) {
            ctx.font=`bold ${12+Math.min(breakoutCombo,8)}px sans-serif`;
            ctx.fillStyle=`hsl(${50+breakoutCombo*10},100%,65%)`;
            ctx.textAlign='right';
            ctx.fillText(`${breakoutCombo}x COMBO!`,W-8,28);
        }

        if (!breakoutGameRunning && !breakoutGameOver) {
            ctx.fillStyle='rgba(0,0,0,0.5)'; ctx.fillRect(0,0,W,H);
            ctx.fillStyle='rgba(255,255,255,0.85)'; ctx.font='bold 16px sans-serif';
            ctx.textAlign='center';
            ctx.fillText('Click PLAY to start',W/2,H/2-12);
            ctx.font='11px sans-serif'; ctx.fillStyle='rgba(255,255,255,0.45)';
            ctx.fillText('Move mouse  •  Click to launch / fire laser',W/2,H/2+10);
        }

        if (breakoutGameOver) {
            ctx.fillStyle='rgba(0,0,0,0.75)'; ctx.fillRect(0,0,W,H);
            ctx.fillStyle='#ff4757'; ctx.font='bold 22px sans-serif';
            ctx.textAlign='center';
            ctx.fillText('GAME OVER',W/2,H/2-32);
            ctx.fillStyle='#fff'; ctx.font='14px sans-serif';
            ctx.fillText(`Score: ${breakoutScore}`,W/2,H/2-4);
            ctx.fillText(`Level: ${breakoutLevel}  Lives: 0`,W/2,H/2+18);
            ctx.fillStyle='rgba(255,255,255,0.55)';
            ctx.fillText(`Best: ${breakoutHighScore}`,W/2,H/2+40);
        }
    }

    function updateBreakoutScoreboard() {
        const lv = document.getElementById('breakout-level');
        const li = document.getElementById('breakout-lives');
        if (lv) lv.textContent = breakoutLevel;
        if (li) li.innerHTML = Array.from({ length: Math.max(0, breakoutLives) }, () => attIcon('heart')).join('');
        updateGameScoreBtn('breakout', breakoutScore, breakoutHighScore);
    }

    function handleBreakoutMouseMove(e) {
        // CSS pixels to the 368-wide backing store; tracked on window so leaving the canvas keeps control.
        const rect = breakoutCanvas.getBoundingClientRect();
        if (rect.width) breakoutMouseX = (e.clientX - rect.left) * BRK_W / rect.width;
    }
    function handleBreakoutTouchMove(e) {
        e.preventDefault();
        const rect = breakoutCanvas.getBoundingClientRect();
        if (rect.width) breakoutMouseX = (e.touches[0].clientX - rect.left) * BRK_W / rect.width;
    }

    // ═══ GAMES IN THEIR OWN FILES: WHAT STAYS HERE — made by tools/games.js from pool-dev/ and aim-dev/, do not edit here ═══
    // v names this very version of a file, so that no browser takes an older one for it; fit is what file and widget must agree on.
    const GAME_FILES = {
        pool: { file: 'ATCPool.js', v: '806ff91bcf8f', fit: '97ebf811' },
        aim: { file: 'ATCRange.js', v: '25845f0fa6ac', fit: 'ca673e00' }
    };

    // ═══════════════════════════════════════════════════════════════════
    // 8-BALL POOL — WHAT STAYS IN THE WIDGET
    // ═══════════════════════════════════════════════════════════════════
    // The game is a file of its own (ATCPool.js), there only while its panel is open. ⚙️'s cloths and the cues that
    // achievements earn are needed without it. Online play's connection (pool-net.js) stays too: Ludo and the range use it.

    const PG_FELTS = {
        green:     { felt: ['#2E8F70', '#1D6E55', '#114534'], cushion: '#185F4B', jaw: '#0F4234', nose: '#0E3B2F',
            light: { far: ['#2E8A69', '#1C6A51', '#155842', '#0E4130'], near: ['#4DB28C', '#2A8564', '#22765A', '#185E47'], shade: '#03110C' } },
        red:       { felt: ['#9C3E3B', '#7A2C2B', '#491719'], cushion: '#6B2626', jaw: '#4E1A1B', nose: '#451617' },
        blue:      { felt: ['#3272AB', '#245B8D', '#143659'], cushion: '#1F4F7D', jaw: '#163C5F', nose: '#133453' },
        lightgrey: { felt: ['#A3AEB8', '#86929D', '#59636D'], cushion: '#707C87', jaw: '#56606A', nose: '#4C565F' },
        purple:    pgFeltFrom('#7A55B5', '#2B1847'),
        teal:      pgFeltFrom('#2A9A98', '#0D4644'),
        charcoal:  pgFeltFrom('#50565F', '#1B1E23'),
    };
    // A cloth from two colours, the centre and the edge of its radial gradient: the cushions
    // sit between the middle and the edge, the jaws and noses darker still (as the presets).
    function pgFeltFrom(centre, edge) {
        const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
        const hex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
        const a = rgb(centre), b = rgb(edge), mix = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t), mid = mix(a, b, 0.5);
        return { felt: [hex(a), hex(mid), hex(b)], cushion: hex(mix(mid, b, 0.4)), jaw: hex(b.map(v => v * 0.94)), nose: hex(b.map(v => v * 0.85)) };
    }

    // You, as the leaderboard knows you: at the table, and to the others online.
    const poolMe = () => (typeof lbDisplayName === 'string' && lbDisplayName.trim() ? lbDisplayName.trim().slice(0, 16) : '');

    // Every cue: its id, its name and the achievement that earns it. The rest of them is PQ_SET (pool-verify.js holds the two together).
    const POOL_CUES = [
        ['standard', 'Standard'], ['tulipwood', 'Tulipwood', 'teamPlayer'], ['birdseye', 'Birdseye', 'gamer'], ['ember', 'Ember', 'streak7'], ['rosewood6', 'Rosewood Six', 'level25'],
        ['carbonfin', 'Carbon Fin', 'poolShark'], ['malachite', 'Malachite', 'calledIt'], ['centuryash', 'Century Ash', 'snookerCentury'], ['crown', 'Black Crown', 'snookerMaximum'], ['collector', 'Collector']
    ].map(([id, name, ach]) => ({ id, name, ach }));
    // The cue just unlocked: the table says so until it is equipped or dismissed.
    const poolNews = { cue: null };
    // From unlockAchievement (an achievement's id), or a fifth mastery (the cue's own): the cue it earns, or null.
    function poolCueUnlocked(key) {
        const q = POOL_CUES.find(c => c.id === key || c.ach === key);
        if (!q) return null;
        poolNews.cue = q.id;
        return q;
    }

    // ═══════════════════════════════════════════════════════════════════
    // 8-BALL POOL — ONLINE (LAN)
    // ═══════════════════════════════════════════════════════════════════
    // The client side of mp-server/: a lobby, challenges, and a room whose moves are relayed
    // between two portal tabs. The physics is deterministic (fixed 60 Hz steps, a seeded rack),
    // so a move is an input, not a table: the exact strike, a choice, a timeout. Both tabs
    // play every move through the same rules; the shooter's settled table is sent alongside,
    // and a tab that disagrees takes it (poolNetResync in pool-game.js).
    //
    //   poolNetConnect()          ⚙️'s server (wss://, port 7777 by default), with backoff, then gives up
    //   poolNetDisconnect()       and stay off
    //   poolNetChallenge(id, o)   { game, bestOf, reds, call, guides } → the server's `challenged` at the other end
    //   poolNetAnswer(id, yes)    an invite; yes starts the room (pool-game.js poolNetStart)
    //   poolNetMove(m)            a move in this room: numbered, kept until acked, resent on reconnect
    //   poolNetAim(a)             the live cue, throttled; the other tab draws it
    //   poolNetLeave()            out of the room
    //   poolNetFind(again)        the servers the gist lists, each asked if it is up (again: Refresh)
    //   poolNetSay(text)          a reaction or message (30 characters), shown on both tables for 4 s
    // Stays in the widget, whichever game is there: the engines hook in through poolNet.on (pool-game.js start and closed, ludo, range).
    // poolNet.transport is a test seam: (url, handlers) → { send, close }.

    const POOL_NET_PORT = 7777;
    const POOL_NET_BEAT_MS = 15000;
    // Retries before giving up: a server never reached gets 3, a lost one a minute, or a room's
    // whole hold (mp-server's holdMs). Each failed WebSocket logs an error the page cannot hide, so
    // a server that stays off filled the console (the user, 2026-10-13).
    const POOL_NET_FIRST_TRIES = 3, POOL_NET_LOST_MS = 60000, POOL_NET_HOLD_MS = 3 * 60 * 1000;
    const POOL_NET_AIM_MS = 100;
    const POOL_NET_ID_KEY = 'poolNetId', POOL_NET_SECRET_KEY = 'poolNetKey';
    const POOL_NET_SAY_MAX = 30, POOL_NET_SAY_MS = 4000, POOL_NET_SAY_GAP = 1200;

    const poolNet = {
        state: 'off',            // off | connecting | open | down
        url: '', ws: null, err: '', tries: 0, retryT: null, beat: null, wanted: false, everOpen: false, downAt: 0,
        id: '', key: '', lobby: [], invites: [], outgoing: null, note: '',
        room: null,              // { id, seed, game, bestOf, seat, names, ids, reds, rules: { call, guides } }
        known: 0,                // the room's last move seq this tab has seen or had acked
        out: [],                 // our moves not acked yet: { seq, m }
        inbox: [],               // moves to play, in order: { seq, m, seat, replay }
        peer: 'here', peerUntil: 0,
        aim: null, peerCue: '', aimSent: '', aimAt: 0,
        said: {}, sayAt: 0,     // each seat's last reaction { text, at }, and when we last sent one
        rev: 0,
        servers: null, finding: false, foundAt: 0, findErr: false,     // null: not looked yet; else [{ addr, name, at, state: checking | up | down, players }]
        registry: null, health: null,     // test seams: async () => the gist's view; async addr => its /health
        transport: null,
        plusProof: null,          // test seam: async () => this browser's Plus secret (else the host's plusProof)
        on: {},
        hold: false,             // Ludo's online game is on: keep trying as long as for a room
    };
    const poolNetBump = () => { poolNet.rev++; };
    const poolNetGame = g => (g === 'snooker' || g === 'nine' ? g : 'pool');

    // This browser's id and secret: made once, kept. The server binds the id to the secret,
    // so another tab cannot take your seat by claiming your id.
    function poolNetIdentity() {
        const N = poolNet;
        if (N.id && N.key) return;
        const rand = n => {
            const a = new Uint8Array(n);
            if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(a); else for (let i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 256);
            return Array.prototype.map.call(a, b => (b < 16 ? '0' : '') + b.toString(16)).join('');
        };
        try { N.id = localStorage.getItem(POOL_NET_ID_KEY) || ''; N.key = localStorage.getItem(POOL_NET_SECRET_KEY) || ''; } catch (_) {}
        if (!/^[\w-]{8,64}$/.test(N.id) || N.key.length < 16) {
            N.id = 'p-' + rand(8); N.key = rand(24);
            try { localStorage.setItem(POOL_NET_ID_KEY, N.id); localStorage.setItem(POOL_NET_SECRET_KEY, N.key); } catch (_) {}
        }
    }

    // ⚙️'s server: an address ("172.16.3.132", "pc-name:7777") or a full wss:// URL.
    function poolNetUrl(raw) {
        const s = String(raw || '').trim();
        if (!s) return '';
        if (/^wss?:\/\//i.test(s)) return s.replace(/\/+$/, '') + '/';
        const host = s.replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
        return 'wss://' + (/:\d+$/.test(host) ? host : host + ':' + POOL_NET_PORT) + '/';
    }
    // The page that accepts the server's certificate, for the "can't reach" note.
    const poolNetCertPage = () => poolNet.url.replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:');

    // Finding a server: the gist lists those that announced themselves (mp-server/announce.js), and
    // each is asked for /health. Looked up again every minute while the screen is open; one that did
    // not answer is asked again on Refresh or a new announcement (at), as each miss logs an error.
    // Joining is always a click.
    const POOL_NET_FIND_MS = 60000;
    const poolNetFind = async again => {
        const N = poolNet, now = Date.now(), read = N.registry || (typeof fetchRegistry === 'function' ? fetchRegistry : null);
        if (!read || N.finding || now - N.foundAt < (again ? 2000 : POOL_NET_FIND_MS)) return;
        N.finding = true; N.foundAt = now; poolNetBump();
        const reg = await Promise.resolve(read()).catch(() => null), had = N.servers || [];
        N.finding = false; N.findErr = !reg;
        if (reg) N.servers = (reg.servers || []).map(s => had.find(h => h.addr === s.addr && h.at === s.at) || { addr: s.addr, name: s.name, at: s.at, state: 'checking', players: 0 });
        poolNetBump();
        await Promise.all((N.servers || []).filter(s => again || s.state !== 'down').map(poolNetProbe));
    };
    const poolNetHealth = addr => fetch('https://' + addr + '/health', { cache: 'no-store', signal: AbortSignal.timeout(4000) }).then(r => r.json());
    const poolNetProbe = async s => {
        const h = await Promise.resolve().then(() => (poolNet.health || poolNetHealth)(s.addr)).catch(() => null);
        s.state = h && h.ok ? 'up' : 'down'; s.players = (h && +h.players) || 0;
        poolNetBump();
    };
    // Off to accept a certificate: ask again on the way back.
    const poolNetTrust = () => window.addEventListener('focus', () => poolNetFind(true), { once: true });
    const poolNetServerText = s => (s.state === 'up' ? (s.players ? s.players + ' online' : 'Nobody online yet') : s.state === 'down' ? 'No answer. If it is running, open it once to trust it' : 'Checking…');
    const poolNetFindText = n => (n.finding ? 'Looking for servers…' : n.findErr ? "Can't load the server list" : n.servers && n.servers.length ? 'Not listed? Enter its address' : 'No servers listed. Enter an address');

    function poolNetConnect(raw) {
        const N = poolNet;
        // A Connect (or the panel's auto-connect) starts a fresh round of retries.
        if (raw !== undefined) { N.url = poolNetUrl(raw); N.tries = 0; N.downAt = 0; }
        if (!N.url) { N.state = 'off'; N.err = 'Enter the server address'; poolNetBump(); return; }
        poolNetIdentity();
        N.wanted = true;
        clearTimeout(N.retryT); N.retryT = null;
        if (N.ws) { const old = N.ws; N.ws = null; try { old.close(); } catch (_) {} }
        N.state = 'connecting'; N.err = '';
        poolNetBump();
        let sock = null;
        const handlers = {
            open: () => {
                N.state = 'open'; N.tries = 0; N.downAt = 0; N.everOpen = true; N.err = '';
                // Online play is Plus: the hello carries this browser's Plus proof (its secret).
                const proof = N.plusProof || (typeof plusProof === 'function' ? plusProof : null);
                Promise.resolve(proof ? proof() : '').catch(() => '').then(plus =>
                    poolNetRaw({ t: 'hello', clientId: N.id, key: N.key, name: poolNetName(), build: 2, plus }));
                clearInterval(N.beat);
                N.beat = setInterval(() => poolNetRaw({ t: 'ping' }), POOL_NET_BEAT_MS);
                poolNetBump();
            },
            message: text => { let m = null; try { m = JSON.parse(text); } catch (_) {} if (m && typeof m.t === 'string') poolNetOnMsg(m); },
            close: () => {
                if (N.ws !== sock) return;
                N.ws = null; clearInterval(N.beat); N.beat = null;
                if (!N.wanted) { N.state = 'off'; poolNetLudoLost(); poolNetBump(); return; }
                N.state = 'down';
                if (!N.downAt) N.downAt = Date.now();
                if (!N.everOpen) N.err = "Can't reach the server. Open " + poolNetCertPage() + ' once and accept its certificate, then Connect';
                if (!N.everOpen ? N.tries >= POOL_NET_FIRST_TRIES : Date.now() - N.downAt > (N.room || N.hold ? POOL_NET_HOLD_MS : POOL_NET_LOST_MS)) {
                    // Give up: off, so the button offers Connect, with the reason. A room the server
                    // has dropped by now ends as its timeout would.
                    N.wanted = false; N.state = 'off';
                    if (N.everOpen) N.err = 'Lost the server. Connect to try again';
                    const r = N.room;
                    if (r) { poolNetEnd(); if (N.on.closed) N.on.closed({ reason: 'lost', room: r }); }
                    poolNetLudoLost();
                    poolNetBump();
                    return;
                }
                // Back off: 1, 2, 4, 8 s, then every 10 s.
                N.retryT = setTimeout(() => poolNetConnect(), Math.min(10000, 1000 * Math.pow(2, N.tries++)));
                poolNetBump();
            },
        };
        try { sock = N.transport ? N.transport(N.url, handlers) : poolNetSocket(N.url, handlers); }
        catch (e) { N.state = 'down'; N.err = 'Bad server address'; N.wanted = false; poolNetBump(); return; }
        N.ws = sock;
    }
    const poolNetLudoLost = () => { ['ludo', 'range'].forEach(k => { if (poolNet.on[k]) poolNet.on[k]({ a: 'closed', reason: 'lost' }); }); };
    function poolNetSocket(url, h) {
        const ws = new WebSocket(url);
        ws.onopen = h.open;
        ws.onmessage = e => h.message(e.data);
        ws.onclose = h.close;
        return { send: s => { if (ws.readyState === 1) ws.send(s); }, close: () => ws.close() };
    }
    function poolNetDisconnect() {
        const N = poolNet;
        N.wanted = false;
        clearTimeout(N.retryT); N.retryT = null;
        clearInterval(N.beat); N.beat = null;
        if (N.ws) { const ws = N.ws; N.ws = null; try { ws.close(); } catch (_) {} }
        N.state = 'off'; N.lobby = []; N.invites = []; N.outgoing = null;
        poolNetLudoLost();
        poolNetBump();
    }
    const poolNetRaw = msg => { if (poolNet.ws && poolNet.state === 'open') poolNet.ws.send(JSON.stringify(msg)); };
    // Your leaderboard name, else the one 2 Players knows you by.
    const poolNetName = () => (typeof poolMe === 'function' && poolMe()) || String(userPreferences.poolP1Name || '').trim().slice(0, 16) || 'Player';

    function poolNetOnMsg(m) {
        const N = poolNet, on = N.on;
        switch (m.t) {
        case 'welcome':
            // Our room ended while we were gone (the hold ran out): the engine hears it as closed.
            if (!m.room && N.room) { const r = N.room; poolNetEnd(); if (on.closed) on.closed({ reason: 'gone', room: r }); }
            // Moves still waiting for an ack go again; the server drops what it already has.
            N.out.forEach(o => poolNetRaw({ t: 'move', room: N.room && N.room.id, seq: o.seq, m: o.m }));
            break;
        case 'lobby':
            N.lobby = (m.players || []).filter(p => p.id !== N.id);
            // An invite from someone who left goes with them.
            N.invites = N.invites.filter(i => N.lobby.some(p => p.id === i.from));
            break;
        case 'challenged':
            N.invites = N.invites.filter(i => i.from !== m.from).concat([{ id: m.id, from: m.from, name: m.name, game: m.game, bestOf: m.bestOf, reds: m.reds, rules: poolNetRules(m), until: Date.now() + (m.expiresMs || 30000) }]);
            if (on.invite) on.invite(m);
            break;
        case 'challenge':
            if (m.state === 'sent') { const p = N.lobby.find(x => x.id === m.to); N.outgoing = { id: m.id, to: m.to, name: p ? p.name : '' }; N.note = ''; }
            else {
                const mine = N.outgoing && N.outgoing.id === m.id, who = mine ? N.outgoing.name : '';
                if (mine) N.outgoing = null;
                N.invites = N.invites.filter(i => i.id !== m.id);
                if (mine) N.note = m.state === 'declined' ? who + ' declined' : m.state === 'expired' ? who + " didn't answer" : m.state === 'unavailable' ? who + ' is busy' : '';
            }
            break;
        case 'start': {
            const again = !!(N.room && N.room.id === m.room);
            N.room = { id: m.room, seed: m.seed >>> 0, game: poolNetGame(m.game), bestOf: m.bestOf || 1, seat: m.seat === 2 ? 2 : 1, names: m.names || ['', ''], ids: m.ids || [], reds: [15, 10, 6].indexOf(m.reds) >= 0 ? m.reds : 15, rules: poolNetRules(m) };
            N.invites = []; N.outgoing = null; N.note = ''; N.peer = 'here'; N.aim = null;
            if (!again) { N.known = 0; N.out = []; N.inbox = []; }
            if (on.start) on.start(N.room, again);
            break;
        }
        case 'move':
            if (!N.room || m.seq <= N.known) break;
            N.known = m.seq;
            N.inbox.push({ seq: m.seq, m: m.m, seat: m.seat, replay: !!m.replay });
            break;
        case 'ack':
            N.out = N.out.filter(o => o.seq !== m.seq);
            if (m.seq > N.known) N.known = m.seq;
            break;
        case 'resync':
            // Our numbering ran ahead of the room's (a move crossed ours): renumber what is
            // still unsent from the room's count and send it again.
            N.known = Math.max(N.known, m.have || 0);
            N.out = N.out.filter(o => o.seq > (m.have || 0)).map((o, i) => ({ seq: N.known + 1 + i, m: o.m }));
            N.out.forEach(o => poolNetRaw({ t: 'move', room: N.room && N.room.id, seq: o.seq, m: o.m }));
            break;
        case 'aim':
            N.aim = { a: +m.aim || 0, p: +m.power || 0, tip: m.tip || null, at: Date.now() };
            if (m.tip && typeof m.tip.q === 'string') N.peerCue = m.tip.q;
            break;
        case 'say':
            if (N.room && (m.seat === 1 || m.seat === 2)) poolNetHeard(m.seat, m.text);
            break;
        case 'peer':
            N.peer = m.state === 'away' ? 'away' : 'here';
            N.peerUntil = N.peer === 'away' ? Date.now() + (m.holdMs || 180000) : 0;
            break;
        case 'closed': {
            const r = N.room;
            poolNetEnd();
            if (on.closed) on.closed({ reason: m.reason, by: m.by, room: r });
            break;
        }
        case 'ludo': if (on.ludo) on.ludo(m); break;     // ludo-net.js
        case 'range': if (on.range) on.range(m); return;    // range-net.js, 30 times a second
        case 'error':
            if (m.code === 'identity') { try { localStorage.removeItem(POOL_NET_ID_KEY); localStorage.removeItem(POOL_NET_SECRET_KEY); } catch (_) {} N.id = N.key = ''; poolNetConnect(); return; }
            if (m.code === 'replaced') { N.wanted = false; N.err = 'Online in another tab'; }
            else if (m.code === 'plus') { N.wanted = false; N.err = 'Online play is part of Plus. Click the face at the top to activate it.'; }
            else if (m.code === 'plus-check') { N.wanted = false; N.err = m.msg || "Can't check Plus right now. Try again in a minute."; }
            else N.note = m.msg || '';
            break;
        }
        poolNetBump();
    }
    function poolNetEnd() { const N = poolNet; N.room = null; N.out = []; N.inbox = []; N.known = 0; N.peer = 'here'; N.aim = null; N.said = {}; }

    // A challenge's table rules; a server from before them sends none: no calls, guidelines on.
    const poolNetRules = m => ({ call: m.call === true, guides: m.guides !== false });
    function poolNetChallenge(to, o) {
        o = o || {};
        poolNetRaw(Object.assign({ t: 'challenge', to, game: poolNetGame(o.game), bestOf: [1, 3, 5].indexOf(o.bestOf) >= 0 ? o.bestOf : 1,
            reds: [15, 10, 6].indexOf(o.reds) >= 0 ? o.reds : 15 }, poolNetRules(o)));
    }
    function poolNetCancel() { const N = poolNet; if (N.outgoing) poolNetRaw({ t: 'cancel', id: N.outgoing.id }); N.outgoing = null; poolNetBump(); }
    function poolNetAnswer(id, yes) {
        const N = poolNet;
        poolNetRaw({ t: 'answer', id, accept: !!yes });
        N.invites = N.invites.filter(i => i.id !== id);
        poolNetBump();
    }
    // A move in the room: played here at once, numbered after the last one this tab knows.
    function poolNetMove(m) {
        const N = poolNet;
        if (!N.room) return;
        const seq = Math.max(N.known, N.out.length ? N.out[N.out.length - 1].seq : 0) + 1;
        N.out.push({ seq, m });
        poolNetRaw({ t: 'move', room: N.room.id, seq, m });
    }
    // The live cue, while it is ours to play: only when it changed, at most every 100 ms.
    function poolNetAim(a) {
        const N = poolNet, now = Date.now();
        if (!N.room || now - N.aimAt < POOL_NET_AIM_MS) return;
        const tip = { x: a.tx, y: a.ty, cx: a.cx, cy: a.cy, q: a.q, ph: a.ph };
        const key = [a.a.toFixed(4), Math.round(a.p), a.tx, a.ty, a.cx, a.cy, a.q, a.ph].join();
        if (key === N.aimSent) return;
        N.aimSent = key; N.aimAt = now;
        poolNetRaw({ t: 'aim', room: N.room.id, aim: a.a, power: a.p, tip });
    }
    // Reactions: one line of up to 30 characters (an emoji counts as one), no control characters.
    const poolNetSayText = t => Array.from(String(t || '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim()).slice(0, POOL_NET_SAY_MAX).join('');
    function poolNetHeard(seat, text) {
        const t = poolNetSayText(text);
        if (!t) return;
        poolNet.said[seat] = { text: t, at: Date.now() };
        poolNetBump();
    }
    // Send one; shown on our own table at once. False if empty, not in a room, or too soon after the last.
    function poolNetSay(text) {
        const N = poolNet, t = poolNetSayText(text), now = Date.now();
        if (!t || !N.room || now - N.sayAt < POOL_NET_SAY_GAP) return false;
        N.sayAt = now;
        poolNetRaw({ t: 'say', room: N.room.id, text: t });
        poolNetHeard(N.room.seat, t);
        return true;
    }
    // What each seat is saying now (a bubble lasts 4 s): { 1: text | '', 2: text | '' }.
    const poolNetSaying = () => { const out = {}, now = Date.now(); [1, 2].forEach(s => { const w = poolNet.said[s]; out[s] = w && now - w.at < POOL_NET_SAY_MS ? w.text : ''; }); return out; };
    // Each frame of a room (pool's, or a game of Ludo) is filed once on this browser, a reload's replay included.
    function poolNetMarkAwarded(roomId, n) {
        let rec = null;
        try { rec = JSON.parse(localStorage.getItem('poolNetAwarded') || 'null'); } catch (_) {}
        if (!rec || rec.room !== roomId || !Array.isArray(rec.frames)) rec = { room: roomId, frames: [] };
        if (rec.frames.indexOf(n) >= 0) return false;
        rec.frames.push(n);
        try { localStorage.setItem('poolNetAwarded', JSON.stringify(rec)); } catch (_) {}
        return true;
    }
    function poolNetResult(frame, winner) { const N = poolNet; if (N.room) poolNetRaw({ t: 'result', room: N.room.id, frame, winner }); }
    function poolNetLeave() {
        const N = poolNet;
        if (N.room) poolNetRaw({ t: 'leave', room: N.room.id });
        poolNetEnd();
        poolNetBump();
    }

    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — WHAT STAYS IN THE WIDGET
    // ═══════════════════════════════════════════════════════════════════
    // The game is a file of its own (ATCRange.js), there only while its panel is open. The boards, the badges and the cloud
    // need this much of it always; its rules, the server's too, read it here as well.
    const RG_LIST = ['alley', 'loop', 'depot', 'line', 'long', 'draw'], RG_RANK = ['No medal', 'Bronze', 'Silver', 'Gold'];
    // Everything with a board: gold, silver, bronze. A course's in seconds, the draw's in ms, all others in points.
    const RG_PAR = { alley: [18, 26, 42], loop: [24, 36, 54], depot: [44, 62, 92], line: [3200, 1900, 900], long: [4200, 2300, 1000], draw: [520, 650, 850], horde: [40000, 15000, 5000], squad: [40000, 15000, 5000], teams: [50, 20, 5] };
    const RG_TIMED = ['alley', 'loop', 'depot', 'draw'], rgPts = id => !!RG_PAR[id] && !RG_TIMED.includes(id);    // rgPts: ranked by points, more is better
    const rgBeats = (id, v, old) => v > 0 && (!old || (rgPts(id) ? v > old : v < old));
    // The three courses were built anew, twice as large, on 2026-12-26: their times have boards of their own ('…Wide', letters only, as sync.yml wants), and a best from the small ones is not one here. wide: these bests know that.
    const RG_WIDE = ['alley', 'loop', 'depot'];
    function rgMine() { const q = lsJSON('rangeBests', null), B = q && typeof q === 'object' && !Array.isArray(q) ? q : {}; if (!B.wide) { RG_WIDE.forEach(k => { delete B[k]; if (B.splits) delete B.splits[k]; }); B.wide = 1; } return B; }
    // A result's medal: 3 gold, 2 silver, 1 bronze, 0. v: ms or points, as the board keeps it.
    function rgMedal(id, v) { const i = v > 0 ? RG_PAR[id].findIndex(p => (rgPts(id) ? v >= p : (id === 'draw' ? v : v / 1000) <= p)) : -1; return i < 0 ? 0 : 3 - i; }
    // ═══ END GAMES IN THEIR OWN FILES ═══

    // GAME SOUNDS: one context and one level for every game (⚙️ Game Sounds, or Off); nothing plays while the tab is hidden.
    // Browsers hold the context until a click, and every game starts on one. The table's and the range's sounds are in their
    // own files (pool-sound.js); the small ones here are tones and filtered noise.
    const SFX_LEVEL = { high: 1, medium: 0.6, low: 0.3, off: 0 };
    const sfxS = { ac: null, out: null, noise: null, live: [] };
    function sfxCtx() {
        const k = SFX_LEVEL[userPreferences.gameSound] ?? SFX_LEVEL.medium;
        if (!k || document.hidden) return null;
        try {
            if (!sfxS.ac) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; sfxS.ac = new AC(); sfxS.out = sfxS.ac.createGain(); sfxS.out.connect(sfxS.ac.destination); }
            if (sfxS.ac.state === 'suspended') sfxS.ac.resume();
            sfxS.out.gain.value = k;
            return sfxS.ac;
        } catch (_) { return null; }
    }
    // At most 10 voices: a break's burst of contacts plays its loudest, not every one.
    function sfxVoice(ac, ms) { const now = ac.currentTime; sfxS.live = sfxS.live.filter(t => t > now); if (sfxS.live.length >= 10) return false; sfxS.live.push(now + ms / 1000); return true; }
    // A tone: f Hz (gliding to f2), ms long, peak vol, starting at ms from now.
    function sfxTone(f, ms, type, vol, f2, at) {
        const ac = sfxCtx(); if (!ac || !sfxVoice(ac, ms + (at || 0))) return;
        const t = ac.currentTime + (at || 0) / 1000, e = t + ms / 1000, o = ac.createOscillator(), g = ac.createGain();
        o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, e);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, e);
        o.connect(g); g.connect(sfxS.out); o.start(t); o.stop(e + 0.02);
    }
    // A noise burst through a filter: a ball's click, a cushion's thud.
    function sfxNoise(ms, vol, type, freq, q, at) {
        const ac = sfxCtx(); if (!ac || !sfxVoice(ac, ms + (at || 0))) return;
        if (!sfxS.noise) { const n = ac.sampleRate, b = ac.createBuffer(1, n, n), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; sfxS.noise = b; }
        const t = ac.currentTime + (at || 0) / 1000, e = t + ms / 1000, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
        s.buffer = sfxS.noise; f.type = type; f.frequency.value = freq; f.Q.value = q || 1;
        g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, e);
        s.connect(f); f.connect(g); g.connect(sfxS.out); s.start(t, Math.random() * 0.5); s.stop(e + 0.02);
    }
    // k: how hard (0–1); where: { pan, far, at }, for the sounds that have a place.
    function sfxPlay(name, k, game, where) {
        if (gameMods[currentGame]?.sound(name, k, game, where)) return;
        k = Math.max(0, Math.min(1, k === undefined ? 1 : k));
        const arp = (fs, ms, gap, vol) => fs.forEach((f, i) => sfxTone(f, ms, 'triangle', vol, 0, i * gap));
        switch (name) {
            case 'dice': [0, 70, 150, 260, 400, 560].forEach((at, i) => sfxNoise(26, 0.26 - i * 0.03, 'bandpass', 1500 + (i % 3) * 420, 2.2, at)); break;
            case 'hop': sfxTone(430 + 210 * k, 60, 'triangle', 0.075); break;
            case 'capture': sfxTone(640, 210, 'square', 0.05, 170); sfxNoise(120, 0.2, 'lowpass', 720, 0.8, 30); break;
            case 'home': arp([784, 1047, 1319], 170, 75, 0.06); break;
        }
    }

    // SHARED MAXIMIZE-TO-MODAL HELPER (Pool, the range, Keystorm, Ludo)
    // The game brings its own Max layout: cfg.build(panel) fills an empty panel (plus cfg.panelClass),
    // cfg.unbuild() undoes it. The backdrop click and Escape close. Keyed by canvasId (any element id);
    // returns the new maximized state.
    const _gameMaxModals = {};

    function toggleGameMaxModal(cfg) {
        const canvas = document.getElementById(cfg.canvasId);
        if (!canvas) return false;
        const openState = _gameMaxModals[cfg.canvasId];

        if (!openState && cfg.build) {
            const overlay = document.createElement('div');
            overlay.id = cfg.canvasId + '-max-overlay';
            overlay.className = 'pool-modal-overlay';
            const panel = document.createElement('div');
            panel.className = 'pool-modal-panel' + (cfg.panelClass ? ' ' + cfg.panelClass : '');
            overlay.appendChild(panel);
            document.body.appendChild(overlay);
            cfg.build(panel);
            requestAnimationFrame(() => {
                overlay.classList.add('active');
                panel.classList.add('active');
            });
            overlay.addEventListener('click', function(e) {
                if (e.target === overlay) { if (cfg.onToggle) cfg.onToggle(); else toggleGameMaxModal(cfg); }
            });
            overlay._escHandler = function(e) {
                if (e.key === 'Escape') { if (cfg.onToggle) cfg.onToggle(); else toggleGameMaxModal(cfg); }
            };
            document.addEventListener('keydown', overlay._escHandler);
            _gameMaxModals[cfg.canvasId] = { overlay, unbuild: cfg.unbuild };
            return true;
        }

        const overlay = openState.overlay;
        if (openState.unbuild) openState.unbuild();
        if (overlay._escHandler) {
            document.removeEventListener('keydown', overlay._escHandler);
        }
        overlay.classList.remove('active');
        const panelEl = overlay.querySelector('.pool-modal-panel');
        if (panelEl) panelEl.classList.remove('active');
        setTimeout(() => {
            if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
        }, 300);

        delete _gameMaxModals[cfg.canvasId];
        return false;
    }

    // ═══ SNAKE ENGINE — generated from snake-dev/, do not edit here ═══
    // ═══════════════════════════════════════════════════════════════════
    // SNAKE GAME — CORE
    // ═══════════════════════════════════════════════════════════════════
    // 20×20 grid on a 368×368 canvas. Three modes share one engine and differ
    // only in edge rule and obstacle set; only snakeApplyRules() branches on
    // the mode name. The fixed-tick render loop lives in snake-ui.js.

    // ── State ──────────────────────────────────────────────────────────
    let snakeCanvas, snakeCtx;
    let snakeBody      = [{ x: 10, y: 10 }];
    let snakeFood      = { x: 15, y: 15 };
    let snakeBigFood   = null;      // { x, y, bornMs, ttlMs } — the timed golden bite
    let snakeDir       = { x: 0, y: 0 };
    let snakeDirQueue  = [];        // up to 2 buffered turns, see snakeQueueDir
    let snakeScore     = 0;
    let snakeHighScore = 0;         // best across all modes (the legacy key)
    let snakeAnimFrame = null;
    let snakeLastTickMs   = 0;
    let snakeLastRenderMs = 0;
    let snakeAccumulatorMs = 0;
    let snakePrevSnap  = [];        // segment positions before the last tick
    let snakeTickInterval = 300;
    let snakeGameRunning = false;
    let snakeGamePaused  = false;
    let snakeMoving      = false;   // set by the first arrow press of a run
    let snakeRestartTimer = null;   // cleared by every reset

    let snakePendingGrowth = 0;     // segments still owed — a golden bite owes 3
    let snakeBulges    = [];        // [{ pos, size }] swallowed lumps travelling tailward
    let snakeDying     = false;
    let snakeDeathT    = 0;
    let snakeDeathCell = null;      // where it went wrong, for the red flash
    let snakeSkinTime  = 0;         // seconds, drives the legendary hue flow
    let snakeBannerT   = 0;
    let snakeBannerText = '';
    let snakeBannerIcon = '';

    let snakeMode      = 'walled';
    let snakeStageIdx  = 0;
    let snakeStageEaten = 0;        // food eaten toward the current stage goal
    let snakeStagesCleared = 0;     // this run
    let snakeBigEaten  = 0;         // golden bites this run
    let snakeMaxLength = 1;         // longest the body got this run
    let snakeWrap      = { left: false, right: false, top: false, bottom: false };
    let snakeWalls     = new Set(); // "x,y" interior obstacles

    const snakeGridSize = 20;

    // ── Tuning ─────────────────────────────────────────────────────────
    // Four, not one: a single-segment start renders as a dot with a face on it.
    const SNAKE_START_LEN = 4;
    // Clear cells the spawn tries to leave ahead, so the first press is safe.
    const SNAKE_MIN_RUNWAY = 4;

    // Golden-bite lifetime is in MOVES, not seconds, so the window stays the
    // same distance as the snake speeds up.
    const SNAKE_BIG_FOOD_TICKS  = 45;
    const SNAKE_BIG_FOOD_CHANCE = 0.22;
    const SNAKE_BIG_FOOD_VALUE  = 3;   // points AND segments
    const SNAKE_BIG_MIN_GAP     = 3;   // normal foods between golden bites

    const SNAKE_DEATH_MS   = 1400;     // blink 0-900, fade 900-1400
    const SNAKE_BLINK_MS   = 900;
    const SNAKE_RESTART_MS = 1600;     // after the animation finishes
    const SNAKE_BANNER_MS  = 1300;

    // Bump whenever a scoring rule changes. Stamped into every synced record so
    // a reader can tell which ruleset a score was set under.
    const SNAKE_RULESET_VERSION = 2;

    let snakeFoodsSinceBig = 0;

    // ── Modes ──────────────────────────────────────────────────────────
    const SNAKE_MODES = ['endless', 'walled', 'levels'];
    const SNAKE_MODE_META = {
        endless: { icon: 'endless', label: 'Endless', desc: 'Edges wrap around' },
        walled:  { icon: 'walled',  label: 'Walled',  desc: 'Walls are lethal' },
        levels:  { icon: 'levels',  label: 'Levels',  desc: '12 designed stages' }
    };
    // A mode's icon and label as markup: the host's colour icon (attIcon), or the label alone in the
    // standalone harness, which has none.
    const snakeIco = id => typeof attIcon === 'function' ? attIcon(id) + ' ' : '';
    const snakeModeHtml = (meta, text) => snakeIco(meta.icon) + text;

    // 'all' | 'lr' | 'tb' | 'none' → which edges teleport rather than kill.
    function snakeWrapFlags(spec) {
        return {
            left:   spec === 'all' || spec === 'lr',
            right:  spec === 'all' || spec === 'lr',
            top:    spec === 'all' || spec === 'tb',
            bottom: spec === 'all' || spec === 'tb'
        };
    }

    // ── Stages ─────────────────────────────────────────────────────────
    // Authored as wall runs rather than ASCII grids:
    //   ['h', y, x0, x1]  horizontal run, inclusive
    //   ['v', x, y0, y1]  vertical run, inclusive
    // snake-verify.js flood-fills every stage to catch unwinnable layouts.
    const SNAKE_STAGES = [
        { name: 'Open Road', goal: 5,  wrap: 'all',  walls: [] },
        { name: 'The Gate',  goal: 6,  wrap: 'lr',   walls: [['v', 10, 0, 7], ['v', 10, 12, 19]] },
        { name: 'Crossroads', goal: 7, wrap: 'lr',   walls: [['h', 10, 1, 7], ['h', 10, 12, 18],
                                                             ['v', 10, 1, 7], ['v', 10, 12, 18]] },
        { name: 'Pillars',   goal: 7,  wrap: 'all',  walls: [['v', 5, 4, 8],  ['v', 14, 4, 8],
                                                             ['v', 5, 11, 15], ['v', 14, 11, 15]] },
        { name: 'Corridor',  goal: 8,  wrap: 'tb',   walls: [['h', 6, 1, 18], ['h', 13, 1, 18]] },
        { name: 'Chambers',  goal: 8,  wrap: 'none', walls: [['v', 9, 0, 7],  ['v', 9, 12, 19],
                                                             ['h', 9, 0, 7],  ['h', 9, 12, 19]] },
        { name: 'Zigzag',    goal: 9,  wrap: 'lr',   walls: [['h', 4, 0, 13], ['h', 9, 6, 19],
                                                             ['h', 14, 0, 13]] },
        { name: 'The Combs', goal: 9,  wrap: 'tb',   walls: [['v', 3, 0, 12], ['v', 8, 7, 19],
                                                             ['v', 13, 0, 12], ['v', 17, 7, 19]] },
        { name: 'Diamond',   goal: 10, wrap: 'all',  walls: [['h', 5, 7, 12], ['h', 14, 7, 12],
                                                             ['v', 6, 7, 12], ['v', 13, 7, 12]] },
        { name: 'The Lattice', goal: 10, wrap: 'lr', walls: [['h', 3, 2, 6],  ['h', 3, 13, 17],
                                                             ['h', 9, 2, 6],  ['h', 9, 13, 17],
                                                             ['h', 15, 2, 6], ['h', 15, 13, 17]] },
        { name: 'Bottleneck', goal: 11, wrap: 'tb',  walls: [['v', 6, 0, 8],  ['v', 6, 11, 19],
                                                             ['v', 13, 0, 8], ['v', 13, 11, 19]] },
        // The four gaps at x/y 9-10 are load-bearing: a closed box would seal an
        // unreachable pocket that food could spawn in.
        { name: 'The Vault', goal: 12, wrap: 'none', walls: [['h', 4, 4, 8],  ['h', 4, 11, 15],
                                                             ['h', 15, 4, 8], ['h', 15, 11, 15],
                                                             ['v', 4, 5, 8],  ['v', 4, 11, 14],
                                                             ['v', 15, 5, 8], ['v', 15, 11, 14],
                                                             ['h', 9, 8, 11], ['h', 10, 8, 11]] }
    ];

    const snakeKey = (x, y) => x + ',' + y;

    function snakeExpandWalls(runs) {
        const set = new Set();
        (runs || []).forEach(run => {
            const [kind, fixed, from, to] = run;
            const lo = Math.min(from, to), hi = Math.max(from, to);
            for (let i = lo; i <= hi; i++) {
                if (kind === 'h') set.add(snakeKey(i, fixed));
                else              set.add(snakeKey(fixed, i));
            }
        });
        return set;
    }

    // Is every free cell reachable from every other? A stage that fails this is
    // unwinnable the moment food spawns in the sealed-off pocket.
    function snakeFreeRegionConnected(walls, wrap) {
        const total = snakeGridSize * snakeGridSize - walls.size;
        if (total <= 0) return false;
        let start = null;
        for (let y = 0; y < snakeGridSize && !start; y++) {
            for (let x = 0; x < snakeGridSize; x++) {
                if (!walls.has(snakeKey(x, y))) { start = { x, y }; break; }
            }
        }
        const seen = new Set([snakeKey(start.x, start.y)]);
        const queue = [start];
        const dirs = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
        while (queue.length) {
            const cur = queue.shift();
            for (const d of dirs) {
                const step = snakeStepCell(cur, d, wrap, walls);
                if (!step.ok) continue;
                const k = snakeKey(step.x, step.y);
                if (seen.has(k)) continue;
                seen.add(k);
                queue.push({ x: step.x, y: step.y });
            }
        }
        return seen.size === total;
    }

    // ── The one place edges and obstacles are resolved ─────────────────
    // Bounds are exact: with a drawn wall, dying a cell late reads as broken.
    function snakeStepCell(from, dir, wrap, walls) {
        let x = from.x + dir.x, y = from.y + dir.y;
        const W = wrap || snakeWrap;
        if (x < 0)                { if (!W.left)   return { ok: false }; x = snakeGridSize - 1; }
        if (x >= snakeGridSize)   { if (!W.right)  return { ok: false }; x = 0; }
        if (y < 0)                { if (!W.top)    return { ok: false }; y = snakeGridSize - 1; }
        if (y >= snakeGridSize)   { if (!W.bottom) return { ok: false }; y = 0; }
        if ((walls || snakeWalls).has(snakeKey(x, y))) return { ok: false };
        return { ok: true, x, y };
    }

    function snakeApplyRules() {
        if (snakeMode === 'levels') {
            const stage = SNAKE_STAGES[snakeStageIdx] || SNAKE_STAGES[0];
            snakeWrap  = snakeWrapFlags(stage.wrap);
            snakeWalls = snakeExpandWalls(stage.walls);
        } else {
            snakeWrap  = snakeWrapFlags(snakeMode === 'endless' ? 'all' : 'none');
            snakeWalls = new Set();
        }
    }

    // Lay the starting body out behind the spawn cell, facing whichever way has
    // the most room. The facing also seeds snakeDir, so the 180° guard works
    // from the very first keypress.
    function snakeSpawnBody() {
        const head = snakeSpawnCell();
        const dirs = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
        let best = null;

        for (let i = 0; i < dirs.length; i++) {
            const d = dirs[i];

            // Trailing body, laid out opposite to the facing.
            const body = [head];
            const taken = new Set([snakeKey(head.x, head.y)]);
            let cur = head;
            for (let n = 1; n < SNAKE_START_LEN; n++) {
                const step = snakeStepCell(cur, { x: -d.x, y: -d.y });
                if (!step.ok || taken.has(snakeKey(step.x, step.y))) break;
                cur = { x: step.x, y: step.y };
                taken.add(snakeKey(cur.x, cur.y));
                body.push(cur);
            }

            // Clear cells straight ahead, so a Levels spawn is never
            // nose-to-wall with the first forward press fatal.
            let runway = 0, ahead = head;
            while (runway < SNAKE_MIN_RUNWAY) {
                const step = snakeStepCell(ahead, d);
                if (!step.ok || taken.has(snakeKey(step.x, step.y))) break;
                ahead = { x: step.x, y: step.y };
                taken.add(snakeKey(ahead.x, ahead.y));
                runway++;
            }

            // Runway outranks tail length: a short snake facing open space is
            // playable, a full-length one facing a brick is not.
            const score = runway * 100 + body.length;
            if (!best || score > best.score) best = { body, dir: d, runway, score };
        }
        return best;
    }

    // Nearest-to-centre free cell with the most free neighbours. A stage whose
    // centre is walled would otherwise spawn the snake inside a brick.
    function snakeSpawnCell() {
        const mid = (snakeGridSize - 1) / 2;
        let best = null, bestScore = -Infinity;
        for (let y = 0; y < snakeGridSize; y++) {
            for (let x = 0; x < snakeGridSize; x++) {
                if (snakeWalls.has(snakeKey(x, y))) continue;
                let room = 0;
                [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]
                    .forEach(d => { if (snakeStepCell({ x, y }, d).ok) room++; });
                const dist = Math.abs(x - mid) + Math.abs(y - mid);
                const score = room * 100 - dist;
                if (score > bestScore) { bestScore = score; best = { x, y }; }
            }
        }
        return best || { x: 0, y: 0 };
    }

    // ── Storage ────────────────────────────────────────────────────────
    // Per-mode reset flags. "Raise, never lower" makes one bad score immortal
    // (every client re-imports it from the gist), so bumping a mode's number
    // here wipes it locally and makes applyPlayerRecordToLocal refuse to
    // restore it.
    const SNAKE_RESET_FLAGS = { endless: 0, walled: 0, levels: 0 };

    function snakeResetFlagKey(mode) { return 'snakeReset_' + mode + '_' + SNAKE_RESET_FLAGS[mode]; }
    function snakeModeInvalidated(mode) {
        return SNAKE_RESET_FLAGS[mode] > 0 && !!localStorage.getItem(snakeResetFlagKey(mode));
    }

    function loadSnakeHighScore() {
        const saved = localStorage.getItem('snakeHighScore');
        return saved ? (parseInt(saved, 10) || 0) : 0;
    }
    function saveSnakeHighScore(score) {
        localStorage.setItem('snakeHighScore', String(score));
    }

    function snakeLoadHighScores() {
        let raw = null;
        try { raw = JSON.parse(localStorage.getItem('snakeHighScores') || 'null'); } catch (_) {}
        const out = { endless: 0, walled: 0, levels: 0 };
        if (raw && typeof raw === 'object') {
            SNAKE_MODES.forEach(m => { out[m] = parseInt(raw[m], 10) || 0; });
        } else {
            // First run on this build: the legacy score was set with lethal
            // edges, so it belongs to Walled.
            out.walled = loadSnakeHighScore();
        }
        SNAKE_MODES.forEach(m => { if (snakeModeInvalidated(m)) out[m] = 0; });
        return out;
    }

    function snakeSaveHighScores(scores) {
        localStorage.setItem('snakeHighScores', JSON.stringify(scores));
        // Keep the legacy key as the overall best: collectGameBests(),
        // revalidateAchievements() and the cloud restore still read it.
        const best = Math.max(scores.endless || 0, scores.walled || 0, scores.levels || 0);
        if (best > loadSnakeHighScore()) saveSnakeHighScore(best);
    }

    function snakeLoadLevelsBest() {
        return parseInt(localStorage.getItem('snakeLevelsBest') || '0', 10) || 0;
    }
    function snakeSaveLevelsBest(stage) {
        if (stage > snakeLoadLevelsBest()) localStorage.setItem('snakeLevelsBest', String(stage));
    }

    function snakeModeBest(mode) { return snakeLoadHighScores()[mode] || 0; }

    // Run once per load: creates snakeHighScores from the legacy key if absent,
    // and drops any mode whose reset flag has been bumped.
    function snakeMigrateStorage() {
        SNAKE_MODES.forEach(mode => {
            if (SNAKE_RESET_FLAGS[mode] > 0 && !localStorage.getItem(snakeResetFlagKey(mode))) {
                const scores = snakeLoadHighScores();
                scores[mode] = 0;
                localStorage.setItem('snakeHighScores', JSON.stringify(scores));
                localStorage.setItem(snakeResetFlagKey(mode), '1');
            }
        });
        if (!localStorage.getItem('snakeHighScores')) snakeSaveHighScores(snakeLoadHighScores());
        localStorage.setItem('snakeRulesetVer', String(SNAKE_RULESET_VERSION));
    }

    // ── Mode control ───────────────────────────────────────────────────
    function snakeSetMode(mode) {
        if (SNAKE_MODES.indexOf(mode) === -1) return snakeMode;
        snakeMode = mode;
        try {
            userPreferences.snakeMode = mode;
            savePreferences();
        } catch (_) {}
        snakeStageIdx = 0;
        resetSnakeGame();
        return snakeMode;
    }

    function cycleSnakeMode() {
        return snakeSetMode(SNAKE_MODES[(SNAKE_MODES.indexOf(snakeMode) + 1) % SNAKE_MODES.length]);
    }

    // ── Input ──────────────────────────────────────────────────────────
    // Up to two buffered turns, so a fast ↑ then ← inside one tick is not
    // dropped. Each is validated against the one before it, not the drawn
    // direction, so the snake still cannot reverse into itself.
    function snakeQueueDir(nd) {
        const prev = snakeDirQueue.length ? snakeDirQueue[snakeDirQueue.length - 1] : snakeDir;
        if (prev.x === nd.x && prev.y === nd.y) return;             // no-op
        if (prev.x === -nd.x && prev.y === -nd.y && (prev.x || prev.y)) return; // 180°
        if (snakeDirQueue.length >= 2) return;
        snakeDirQueue.push(nd);
    }

    function handleSnakeKeyPress(e) {
        if (!snakeGameRunning || snakeGamePaused || snakeDying) return;
        const key = e.key;
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].indexOf(key) === -1) return;
        e.preventDefault();

        const nd = key === 'ArrowUp'   ? { x: 0,  y: -1 }
                 : key === 'ArrowDown' ? { x: 0,  y: 1 }
                 : key === 'ArrowLeft' ? { x: -1, y: 0 }
                 :                       { x: 1,  y: 0 };

        // Starting the run is NOT queueing a turn: the queue's no-op guard would
        // swallow the forward key, leaving only turns (maybe fatal) to start.
        // A straight reversal is not a move, so it starts nothing.
        const reverse = nd.x === -snakeDir.x && nd.y === -snakeDir.y;
        if (!reverse) snakeMoving = true;
        snakeQueueDir(nd);
    }

    // rAF stalls in a hidden tab but not in a Picture-in-Picture document, so
    // pause explicitly.
    function handleSnakeVisibility() {
        if (document.hidden && snakeGameRunning && !snakeGamePaused) {
            snakeGamePaused = true;
            updateSnakePlayButton();
        }
    }

    // ── Speed ──────────────────────────────────────────────────────────
    function snakeGetInterval() {
        if (snakeMode === 'levels') {
            // Ramp per STAGE, not per food: per food on top of twelve stages of
            // score makes the late stages unplayable.
            return Math.max(80, 260 - snakeStageIdx * 14);
        }
        return Math.max(60, 300 - snakeScore * 8);
    }

    // ── Lifecycle ──────────────────────────────────────────────────────
    function startSnakeGame() {
        if (snakeGameRunning) return;
        snakeGameRunning = true;
        snakeGamePaused  = false;
        snakeDying = false;
        snakeDeathT = 0;
        hideSnakeGameOver();

        snakeTickInterval  = snakeGetInterval();
        snakeLastTickMs    = performance.now();
        snakeAccumulatorMs = 0;
        snakePrevSnap      = snakeBody.map(s => ({ ...s }));

        if (snakeAnimFrame) cancelAnimationFrame(snakeAnimFrame);
        snakeAnimFrame = requestAnimationFrame(snakeRenderLoop);
        updateSnakePlayButton();
    }

    function pauseSnakeGame() {
        if (snakeDying) return;
        snakeGamePaused = !snakeGamePaused;
        updateSnakePlayButton();
    }

    function resetSnakeGame() {
        // A pending restart would resurrect the loop on a hidden canvas.
        if (snakeRestartTimer) { clearTimeout(snakeRestartTimer); snakeRestartTimer = null; }

        // Levels restarts from stage 1: the run is the unit, so "clear all 12"
        // means one run. snakeLevelsBest keeps the furthest stage reached.
        snakeStageIdx = 0;
        snakeApplyRules();

        const spawn    = snakeSpawnBody();
        snakeBody      = spawn.body;
        snakeDir       = spawn.dir;
        snakeMoving    = false;      // facing set, but idle until the first key
        snakeDirQueue  = [];
        snakeScore     = 0;
        snakeStageEaten = 0;
        snakeStagesCleared = 0;
        snakeBigEaten  = 0;
        snakeMaxLength = snakeBody.length;
        snakePendingGrowth = 0;
        snakeFoodsSinceBig = 0;
        snakeBulges    = [];
        snakeBigFood   = null;
        snakeGameRunning = false;
        snakeGamePaused  = false;
        snakeDying     = false;
        snakeDeathT    = 0;
        snakeDeathCell = null;
        snakeBannerT   = 0;
        snakeTickInterval = snakeGetInterval();

        if (snakeAnimFrame) { cancelAnimationFrame(snakeAnimFrame); snakeAnimFrame = null; }
        snakePrevSnap = [];
        snakeLastTickMs = 0;
        snakeAccumulatorMs = 0;

        if (snakeCtx) snakeCtx.clearRect(0, 0, snakeCanvas.width, snakeCanvas.height);

        spawnFood();
        updateSnakeScoreDisplay();
        drawSnakeGame();
        hideSnakeGameOver();
        updateSnakePlayButton();
    }

    // ── Food ───────────────────────────────────────────────────────────
    // Enumerated rather than rejection-sampled: on a full board an empty list
    // is a won board, not an infinite loop that hangs the tab.
    function snakeFreeCells() {
        const taken = new Set(snakeBody.map(s => snakeKey(s.x, s.y)));
        if (snakeBigFood) taken.add(snakeKey(snakeBigFood.x, snakeBigFood.y));
        const cells = [];
        for (let y = 0; y < snakeGridSize; y++) {
            for (let x = 0; x < snakeGridSize; x++) {
                const k = snakeKey(x, y);
                if (snakeWalls.has(k) || taken.has(k)) continue;
                cells.push({ x, y });
            }
        }
        return cells;
    }

    // Returns false when the board was full: snakeBoardCleared has advanced the
    // stage or ended the run, so the caller's tick is over.
    function spawnFood() {
        const cells = snakeFreeCells();
        if (!cells.length) { snakeBoardCleared(); return false; }
        snakeFood = cells[Math.floor(Math.random() * cells.length)];
        return true;
    }

    function snakeMaybeSpawnBigFood() {
        if (snakeBigFood) return;
        if (snakeFoodsSinceBig < SNAKE_BIG_MIN_GAP) return;
        if (Math.random() > SNAKE_BIG_FOOD_CHANCE) return;
        const cells = snakeFreeCells().filter(c => !(c.x === snakeFood.x && c.y === snakeFood.y));
        if (!cells.length) return;
        const spot = cells[Math.floor(Math.random() * cells.length)];
        snakeBigFood = {
            x: spot.x,
            y: spot.y,
            bornMs: performance.now(),
            ttlMs: snakeTickInterval * SNAKE_BIG_FOOD_TICKS
        };
        snakeFoodsSinceBig = 0;
    }

    function snakeBigFoodRemaining(nowMs) {
        if (!snakeBigFood) return 0;
        return Math.max(0, 1 - (nowMs - snakeBigFood.bornMs) / snakeBigFood.ttlMs);
    }

    // Filling the board is a win, not a crash. In Levels it clears the stage;
    // anywhere else it ends the run with the score intact.
    function snakeBoardCleared() {
        if (snakeMode === 'levels') snakeAdvanceStage();
        else snakeGameOver('cleared');
    }

    // ── Stage progression ──────────────────────────────────────────────
    function snakeAdvanceStage() {
        snakeStagesCleared++;
        snakeSaveLevelsBest(snakeStageIdx + 1);

        if (snakeStageIdx >= SNAKE_STAGES.length - 1) {
            snakeBannerText = 'All ' + SNAKE_STAGES.length + ' stages cleared!';
            snakeBannerIcon = 'trophy';
            snakeBannerT = SNAKE_BANNER_MS;
            snakeGameOver('conquered');
            return;
        }

        snakeStageIdx++;
        snakeStageEaten = 0;
        snakeBannerText = 'Stage ' + (snakeStageIdx + 1) + ' — ' + SNAKE_STAGES[snakeStageIdx].name;
        snakeBannerIcon = 'levels';
        snakeBannerT = SNAKE_BANNER_MS;

        // New layout, fresh snake, score carries over.
        snakeApplyRules();
        const spawn   = snakeSpawnBody();
        snakeBody     = spawn.body;
        snakeDir      = spawn.dir;
        snakeMoving   = false;
        snakeDirQueue = [];
        snakePendingGrowth = 0;
        snakeBulges   = [];
        snakeBigFood  = null;
        snakePrevSnap = snakeBody.map(s => ({ ...s }));
        snakeTickInterval = snakeGetInterval();
        spawnFood();
        updateSnakeScoreDisplay();
    }

    // ── Logic tick ─────────────────────────────────────────────────────
    function snakeTick() {
        if (snakeGamePaused || snakeDying) return;

        snakePrevSnap = snakeBody.map(s => ({ ...s }));

        // snakeDir holds the spawn facing, so snakeMoving marks the start.
        if (snakeDirQueue.length) { snakeDir = snakeDirQueue.shift(); snakeMoving = true; }
        if (!snakeMoving) return;

        const step = snakeStepCell(snakeBody[0], snakeDir);
        if (!step.ok) {
            // Record where it ended for the death flash. The cell may be off the
            // board (a wall hit), which is fine — the renderer clamps it.
            snakeDeathCell = { x: snakeBody[0].x + snakeDir.x, y: snakeBody[0].y + snakeDir.y };
            snakeGameOver('wall');
            return;
        }
        const head = { x: step.x, y: step.y };

        const eatsFood = head.x === snakeFood.x && head.y === snakeFood.y;
        const eatsBig  = !!snakeBigFood && head.x === snakeBigFood.x && head.y === snakeBigFood.y;
        const willGrow = eatsFood || eatsBig || snakePendingGrowth > 0;

        // The tail vacates this tick unless growth is owed, so its cell is not a
        // collision: following your own tail is legal.
        const limit = willGrow ? snakeBody.length : snakeBody.length - 1;
        for (let i = 0; i < limit; i++) {
            if (snakeBody[i].x === head.x && snakeBody[i].y === head.y) {
                snakeDeathCell = { x: head.x, y: head.y };
                snakeGameOver('self');
                return;
            }
        }

        snakeBody.unshift(head);

        if (eatsBig) {
            snakeScore += SNAKE_BIG_FOOD_VALUE;
            snakePendingGrowth += SNAKE_BIG_FOOD_VALUE;
            snakeBulges.push({ pos: 0, size: 1 });
            snakeBigFood = null;
            snakeBigEaten++;
            snakeStageEaten++;
        } else if (eatsFood) {
            snakeScore += 1;
            snakePendingGrowth += 1;
            snakeBulges.push({ pos: 0, size: 0 });
            snakeFoodsSinceBig++;
            snakeStageEaten++;
            // A full board advances the stage (rebuilding the body) or ends the
            // run; falling through would pop the rebuilt body and empty it.
            if (!spawnFood()) return;
            snakeMaybeSpawnBigFood();
        }

        if (snakePendingGrowth > 0) snakePendingGrowth--;
        else snakeBody.pop();

        snakeMaxLength = Math.max(snakeMaxLength, snakeBody.length);

        // Lumps travel one segment per tick and fall off the tail.
        snakeBulges.forEach(b => { b.pos++; });
        snakeBulges = snakeBulges.filter(b => b.pos < snakeBody.length);

        if (eatsBig || eatsFood) {
            updateSnakeScoreDisplay();
            snakeTickInterval = snakeGetInterval();
            if (snakeMode === 'levels') {
                const stage = SNAKE_STAGES[snakeStageIdx];
                if (snakeStageEaten >= stage.goal) { snakeAdvanceStage(); return; }
            }
        }

        // A golden bite that ran out of time just vanishes.
        if (snakeBigFood && snakeBigFoodRemaining(performance.now()) <= 0) snakeBigFood = null;
    }

    // ── Death ──────────────────────────────────────────────────────────
    // Starts the death animation; scoring and XP happen in snakeFinalizeDeath
    // once it has played.
    function snakeGameOver(cause) {
        if (snakeDying) return;
        snakeDying  = true;
        snakeDeathT = 0;
        snakeGamePaused = false;
        snakeDirQueue = [];
        if (cause === 'cleared' || cause === 'conquered') snakeDeathCell = null;
        updateSnakePlayButton();
    }

    function snakeFinalizeDeath() {
        snakeDying = false;
        snakeGameRunning = false;
        if (snakeAnimFrame) { cancelAnimationFrame(snakeAnimFrame); snakeAnimFrame = null; }
        snakeAccumulatorMs = 0;

        // Compare BEFORE raising the stored best, and strictly: a tie is not a
        // new high score.
        const scores  = snakeLoadHighScores();
        const wasHigh = snakeScore > (scores[snakeMode] || 0);
        if (wasHigh) {
            scores[snakeMode] = snakeScore;
            snakeSaveHighScores(scores);
        }
        snakeHighScore = snakeModeBest(snakeMode);
        updateSnakeScoreDisplay();

        awardGameXP('snake', {
            score: snakeScore,
            isHighScore: wasHigh,
            mode: snakeMode,
            // Stages CLEARED, not reached: snakeLevelsBest is written only on a
            // clear, so revalidateAchievements can rebuild every badge granted.
            stagesCleared: snakeStagesCleared,
            bigEaten: snakeBigEaten,
            maxLength: snakeMaxLength,
            allStages: snakeStagesCleared >= SNAKE_STAGES.length
        });

        showSnakeGameOver();
        updateSnakePlayButton();

        snakeRestartTimer = setTimeout(() => {
            snakeRestartTimer = null;
            resetSnakeGame();
            startSnakeGame();
        }, SNAKE_RESTART_MS);
    }

    // ═══════════════════════════════════════════════════════════════════
    // SNAKE GAME — RENDER, SKINS, ANIMATION
    // ═══════════════════════════════════════════════════════════════════
    // Procedural Canvas 2D, no image assets. One loop (fixed logic tick,
    // accumulator, interpolation from snakePrevSnap, render capped by gameFps)
    // also drives the death animation, golden-bite timer and hue flow.

    const SNAKE_WALL_PX = 7;   // brick frame thickness, in canvas margin — NOT a grid cell

    let snakeSkinDelegationInit = false;

    // ── Skins ──────────────────────────────────────────────────────────
    // colors: [primary, secondary, pattern/shade]. The first two make the body
    // gradient; the third darkens toward the tail and draws the pattern.
    // Unlocks are a client-side honour system, deliberately NOT enforced. This
    // is not a security boundary; do not build one on top of it.
    const SNAKE_SKINS = {
        emerald: {
            name: 'Emerald Green', colors: ['#55efc4', '#00b894', '#0a6b52'],
            pattern: 'none',    glow: '#00e676', unlock: null
        },
        ruby: {
            name: 'Ruby Red',     colors: ['#ff9f9f', '#d63031', '#6b0f0f'],
            pattern: 'dots',    glow: '#ff4757', unlock: 'snakeEndless'
        },
        sapphire: {
            name: 'Sapphire Blue', colors: ['#74b9ff', '#0984e3', '#0a3d6b'],
            pattern: 'stripes', glow: '#3498db', unlock: 'snakeWalled'
        },
        gold: {
            name: 'Gold',         colors: ['#ffeaa7', '#fdcb6e', '#8a6410'],
            pattern: 'dots',    glow: '#ffd700', unlock: 'snakeGourmand'
        },
        prism: {
            name: 'Prism',        colors: null,
            pattern: 'stripes', glow: 'dynamic', unlock: 'snakeConqueror', legendary: true
        }
    };

    function snakeSkinUnlocked(id) {
        const skin = SNAKE_SKINS[id];
        if (!skin) return false;
        if (!skin.unlock) return true;
        try { return (userXP.achievements || []).indexOf(skin.unlock) !== -1; }
        catch (_) { return false; }
    }

    // Falls back to emerald when the saved skin is locked, e.g. after a cloud
    // restore where prefs arrive before the achievements that justify them.
    function snakeActiveSkinId() {
        let id = 'emerald';
        try { id = userPreferences.snakeSkin || 'emerald'; } catch (_) {}
        if (!SNAKE_SKINS[id] || !snakeSkinUnlocked(id)) return 'emerald';
        return id;
    }

    function snakeActiveSkin() { return SNAKE_SKINS[snakeActiveSkinId()]; }

    function snakeSetSkin(id) {
        if (!SNAKE_SKINS[id] || !snakeSkinUnlocked(id)) return;
        try { userPreferences.snakeSkin = id; savePreferences(); } catch (_) {}
        renderSnakeSkinTray();
        drawSnakeGame(1);
    }

    function snakeMixHex(a, b, t) {
        const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
        const ch = sh => {
            const va = (pa >> sh) & 255, vb = (pb >> sh) & 255;
            return Math.round(va + (vb - va) * t);
        };
        return 'rgb(' + ch(16) + ',' + ch(8) + ',' + ch(0) + ')';
    }

    // Legendary hue wave: hue offset by time and segment index, so a band
    // travels head to tail like the widget's gradientFlow keyframes.
    function snakeSegmentColors(skin, idx, total) {
        if (skin.legendary) {
            const h = ((snakeSkinTime * 60 - idx * 9) % 360 + 360) % 360;
            return [
                'hsl(' + h + ',90%,70%)',
                'hsl(' + ((h + 330) % 360) + ',85%,50%)',
                'hsl(' + ((h + 300) % 360) + ',75%,30%)'
            ];
        }
        const span = Math.max(14, total - 1);
        const t = Math.min(1, idx / span);
        return [
            snakeMixHex(skin.colors[0], skin.colors[2], t * 0.65),
            snakeMixHex(skin.colors[1], skin.colors[2], t * 0.75),
            skin.colors[2]
        ];
    }

    function snakeSkinGlow(skin) {
        if (!skin.legendary) return skin.glow;
        return 'hsl(' + (((snakeSkinTime * 60) % 360 + 360) % 360) + ',95%,60%)';
    }

    // Body thickness before taper and bulges. Slightly under a cell so the
    // grid still reads underneath.
    const snakeBodyRadius = m => m.cs * 0.42;
    // Wider than the body so the head reads as a head.
    const snakeHeadRadius = m => m.cs * 0.52;

    // Only the last few segments taper (a full-length taper reads as a worm),
    // ramped rather than stepped to avoid a visible staircase.
    const SNAKE_TAIL_SEGMENTS = 3;
    function snakeTaper(idx, total) {
        if (total <= 2) return 1;
        const fromTail = total - 1 - idx;
        if (fromTail >= SNAKE_TAIL_SEGMENTS) return 1;
        return 0.45 + 0.55 * (fromTail / SNAKE_TAIL_SEGMENTS);
    }

    // ── Board geometry ─────────────────────────────────────────────────
    // The brick frame lives in canvas MARGIN, not grid cells, so the playfield
    // stays 20×20 in every mode and scores stay comparable.
    function snakeBoardMetrics() {
        const W = snakeCanvas.width, H = snakeCanvas.height;
        const anySolid = !snakeWrap.left || !snakeWrap.right || !snakeWrap.top || !snakeWrap.bottom;
        const pad = anySolid ? SNAKE_WALL_PX : 0;
        const cs = (Math.min(W, H) - pad * 2) / snakeGridSize;
        return { W, H, pad, cs };
    }

    const snakeCellX = (gx, m) => m.pad + gx * m.cs;
    const snakeCellY = (gy, m) => m.pad + gy * m.cs;

    // ── Frame: bricks on lethal edges, a portal glow on wrapping ones ──
    function snakeDrawFrame(m) {
        const ctx = snakeCtx;
        if (!m.pad) { snakeDrawPortalEdges(m, ['left', 'right', 'top', 'bottom']); return; }

        const open = [];
        const edges = [
            { id: 'left',   x: 0,             y: 0,             w: m.pad,        h: m.H },
            { id: 'right',  x: m.W - m.pad,   y: 0,             w: m.pad,        h: m.H },
            { id: 'top',    x: 0,             y: 0,             w: m.W,          h: m.pad },
            { id: 'bottom', x: 0,             y: m.H - m.pad,   w: m.W,          h: m.pad }
        ];

        edges.forEach(e => {
            if (snakeWrap[e.id]) { open.push(e.id); return; }
            // Mortar bed, then staggered bricks.
            ctx.fillStyle = '#2b1a17';
            ctx.fillRect(e.x, e.y, e.w, e.h);
            const horizontal = e.w > e.h;
            const brick = m.cs * 0.72;
            ctx.fillStyle = '#7a3b2e';
            if (horizontal) {
                for (let i = 0; i * brick < e.w; i++) {
                    const off = (Math.floor(e.y) === 0 ? 0 : brick * 0.5);
                    ctx.fillRect(e.x + i * brick + off + 1, e.y + 1, brick - 2, e.h - 2);
                }
            } else {
                for (let i = 0; i * brick < e.h; i++) {
                    const off = (Math.floor(e.x) === 0 ? 0 : brick * 0.5);
                    ctx.fillRect(e.x + 1, e.y + i * brick + off + 1, e.w - 2, brick - 2);
                }
            }
            // Inner highlight so the frame reads as raised, not painted on.
            ctx.fillStyle = 'rgba(255,255,255,0.10)';
            if (horizontal) ctx.fillRect(e.x, Math.floor(e.y) === 0 ? e.h - 1 : e.y, e.w, 1);
            else            ctx.fillRect(Math.floor(e.x) === 0 ? e.w - 1 : e.x, e.y, 1, e.h);
        });

        if (open.length) snakeDrawPortalEdges(m, open);
    }

    // A wrapping edge gets a soft glow instead of bricks, so the rule is
    // readable from the board rather than only from the mode chip.
    function snakeDrawPortalEdges(m, ids) {
        const ctx = snakeCtx;
        const depth = Math.max(4, m.pad || 6);
        ids.forEach(id => {
            const vertical = id === 'left' || id === 'right';
            const x0 = id === 'right'  ? m.W - depth : 0;
            const y0 = id === 'bottom' ? m.H - depth : 0;
            const w = vertical ? depth : m.W;
            const h = vertical ? m.H : depth;
            const g = vertical
                ? ctx.createLinearGradient(x0, 0, x0 + w, 0)
                : ctx.createLinearGradient(0, y0, 0, y0 + h);
            const inward = (id === 'right' || id === 'bottom');
            g.addColorStop(inward ? 1 : 0, 'rgba(108,92,231,0.55)');
            g.addColorStop(inward ? 0 : 1, 'rgba(108,92,231,0)');
            ctx.fillStyle = g;
            ctx.fillRect(x0, y0, w, h);
        });
    }

    function snakeDrawWalls(m) {
        if (!snakeWalls.size) return;
        const ctx = snakeCtx;
        snakeWalls.forEach(key => {
            const parts = key.split(',');
            const px = snakeCellX(+parts[0], m), py = snakeCellY(+parts[1], m);
            ctx.fillStyle = '#3d2723';
            ctx.beginPath(); ctx.roundRect(px, py, m.cs, m.cs, 2); ctx.fill();
            ctx.fillStyle = '#7a3b2e';
            ctx.beginPath(); ctx.roundRect(px + 1.5, py + 1.5, m.cs - 3, m.cs - 3, 2); ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.10)';
            ctx.fillRect(px + 1.5, py + 1.5, m.cs - 3, 1.5);
        });
    }

    // ── Food ───────────────────────────────────────────────────────────
    function snakeDrawApple(cx, cy, r, glow) {
        const ctx = snakeCtx;
        ctx.shadowColor = glow; ctx.shadowBlur = 14;
        const fg = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, 1, cx, cy, r);
        fg.addColorStop(0, '#ff9f9f'); fg.addColorStop(0.5, '#e17055'); fg.addColorStop(1, '#c0392b');
        ctx.fillStyle = fg;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#55efc4'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx + 3, cy - r - 4); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath();
        ctx.ellipse(cx - r * 0.28, cy - r * 0.3, r * 0.28, r * 0.18, -0.6, 0, Math.PI * 2);
        ctx.fill();
    }

    // The depleting ring IS the timer, on the bite where the player is already
    // looking.
    function snakeDrawBigFood(m, nowMs) {
        if (!snakeBigFood) return;
        const ctx = snakeCtx;
        const left = snakeBigFoodRemaining(nowMs);
        const cx = snakeCellX(snakeBigFood.x, m) + m.cs / 2;
        const cy = snakeCellY(snakeBigFood.y, m) + m.cs / 2;
        const pulse = 1 + Math.sin(snakeSkinTime * 7) * 0.07;
        const r = (m.cs / 2 - 1.5) * pulse;

        ctx.shadowColor = '#ffd700'; ctx.shadowBlur = 18;
        const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.35, 1, cx, cy, r);
        g.addColorStop(0, '#fff6c8'); g.addColorStop(0.45, '#ffd700'); g.addColorStop(1, '#b8860b');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;

        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.ellipse(cx - r * 0.3, cy - r * 0.32, r * 0.3, r * 0.19, -0.6, 0, Math.PI * 2);
        ctx.fill();

        // Ring runs down clockwise from 12 o'clock and reddens as it empties.
        ctx.strokeStyle = left > 0.35 ? 'rgba(255,255,255,0.85)' : 'rgba(255,90,90,0.95)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, r + 2.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left);
        ctx.stroke();

        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.font = 'bold ' + Math.round(m.cs * 0.42) + 'px system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('3×', cx, cy + 0.5);
        ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
    }

    // ── Snake ──────────────────────────────────────────────────────────
    // How swollen segment `idx` is right now. Lumps advance one index per tick
    // and are interpolated by `t` so they glide rather than hop.
    function snakeBulgeScale(idx, t) {
        let extra = 0;
        for (let i = 0; i < snakeBulges.length; i++) {
            const b = snakeBulges[i];
            const d = Math.abs((b.pos + t) - idx);
            if (d < 1.6) extra = Math.max(extra, (1 - d / 1.6) * (b.size ? 0.45 : 0.28));
        }
        return 1 + extra;
    }

    // A wrapped segment is not lerped across the board (it would sweep over
    // the playfield); it snaps to the destination so the body follows it
    // through the portal.
    function snakeLerpSeg(prev, seg, t, m) {
        const dx = seg.x - prev.x, dy = seg.y - prev.y;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
            return { px: snakeCellX(seg.x, m), py: snakeCellY(seg.y, m) };
        }
        return {
            px: snakeCellX(prev.x + dx * t, m),
            py: snakeCellY(prev.y + dy * t, m)
        };
    }

    // Interpolated segment centres, split into runs wherever neighbours are not
    // grid-adjacent (a portal edge), or one stroke would bar across the board.
    function snakeCenters(m, t) {
        const eff = snakeDying ? 1 : t;
        return snakeBody.map((seg, idx) => {
            const prev = snakePrevSnap[idx] || seg;
            const p = snakeLerpSeg(prev, seg, eff, m);
            return { x: p.px + m.cs / 2, y: p.py + m.cs / 2, idx };
        });
    }

    function snakeRuns(centers) {
        if (!centers.length) return [];
        const runs = [];
        let cur = [centers[0]];
        for (let i = 1; i < centers.length; i++) {
            const a = snakeBody[i - 1], b = snakeBody[i];
            const adjacent = Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
            if (adjacent) cur.push(centers[i]);
            else { runs.push(cur); cur = [centers[i]]; }
        }
        runs.push(cur);
        return runs;
    }

    // Banding across the body rather than a per-cell motif: dots sit on the
    // spine and stripes run perpendicular to it.
    function snakeDrawBanding(runs, skin, radiusFor, total) {
        if (skin.pattern === 'none') return;
        const ctx = snakeCtx;
        ctx.save();
        ctx.globalAlpha = 0.5;
        ctx.lineCap = 'butt';
        runs.forEach(run => {
            run.forEach((pt, k) => {
                if (pt.idx === 0 || pt.idx % 2) return;   // skip the head, band alternately
                const r = radiusFor(pt.idx);
                if (r < 1.5) return;
                ctx.fillStyle = ctx.strokeStyle = snakeSegmentColors(skin, pt.idx, total)[2];
                if (skin.pattern === 'dots') {
                    ctx.beginPath(); ctx.arc(pt.x, pt.y, r * 0.44, 0, Math.PI * 2); ctx.fill();
                } else {
                    // Perpendicular to the local direction of travel, kept just
                    // inside the radius so it can't overhang on a corner.
                    const a = run[k - 1] || run[k + 1] || pt;
                    const b = run[k + 1] || run[k - 1] || pt;
                    let dx = b.x - a.x, dy = b.y - a.y;
                    const len = Math.hypot(dx, dy) || 1;
                    dx /= len; dy /= len;
                    ctx.lineWidth = r * 0.55;
                    ctx.beginPath();
                    ctx.moveTo(pt.x + dy * r * 0.82, pt.y - dx * r * 0.82);
                    ctx.lineTo(pt.x - dy * r * 0.82, pt.y + dx * r * 0.82);
                    ctx.stroke();
                }
            });
        });
        ctx.restore();
    }

    // Is the head about to bite something? Drives how far the jaws open, so the
    // mouth shuts exactly as the head arrives on the food.
    function snakeBiteOpen(t) {
        if (snakeDying || !snakeMoving) return 0;
        const step = snakeStepCell(snakeBody[0], snakeDir);
        if (!step.ok) return 0;
        const onFood = step.x === snakeFood.x && step.y === snakeFood.y;
        const onBig  = !!snakeBigFood && step.x === snakeBigFood.x && step.y === snakeBigFood.y;
        if (!onFood && !onBig) return 0;
        return Math.min(1, 0.35 + t * 0.65);
    }

    function snakeDrawHead(cx, cy, m, colors, skin, open, alpha) {
        const ctx = snakeCtx;
        const r = snakeHeadRadius(m);
        const gap = open * r * 0.42;   // beyond this the jaws read as two thin slabs

        ctx.save();
        ctx.translate(cx, cy);
        if (snakeDir.x || snakeDir.y) ctx.rotate(Math.atan2(snakeDir.y, snakeDir.x));

        // Tongue first so the head overlaps its root. It retracts as the jaws
        // open — a snake about to bite isn't tasting the air.
        if (open < 0.45) {
            const flick = 0.5 + 0.5 * Math.sin(snakeSkinTime * 8);
            const len = r * (0.5 + 0.6 * flick) * (1 - open / 0.45);
            if (len > 1) {
                ctx.strokeStyle = '#ff2e5b';
                ctx.lineWidth = Math.max(1.4, r * 0.19);
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(r * 0.55, 0);
                ctx.lineTo(r + len, 0);
                ctx.stroke();
                // Fork, drawn as its own pair so the join stays sharp.
                const fx = r + len, fl = Math.max(2.5, r * 0.42);
                ctx.beginPath();
                ctx.moveTo(fx, 0); ctx.lineTo(fx + fl, -fl * 0.85);
                ctx.moveTo(fx, 0); ctx.lineTo(fx + fl,  fl * 0.85);
                ctx.stroke();
            }
        }

        const hg = ctx.createLinearGradient(-r, -r, r, r);
        hg.addColorStop(0, colors[0]);
        hg.addColorStop(1, colors[1]);

        ctx.shadowColor = snakeSkinGlow(skin);
        ctx.shadowBlur = 9 * alpha;

        if (gap < 0.5) {
            // Closed: one rounded head; the large radius keeps it from reading square.
            ctx.fillStyle = hg;
            ctx.beginPath();
            ctx.roundRect(-r, -r, r * 2, r * 2, r * 0.78);
            ctx.fill();
            ctx.shadowBlur = 0;
        } else {
            ctx.shadowBlur = 0;
            // Mouth interior, drawn before the jaws so they frame it.
            ctx.fillStyle = '#5c1a2a';
            ctx.beginPath();
            ctx.moveTo(-r * 0.1, 0);
            ctx.lineTo(r * 1.05, -gap * 1.7);
            ctx.lineTo(r * 1.05,  gap * 1.7);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = hg;
            ctx.beginPath(); ctx.roundRect(-r, -r,  r * 2, r - gap, r * 0.62); ctx.fill();
            ctx.beginPath(); ctx.roundRect(-r, gap, r * 2, r - gap, r * 0.62); ctx.fill();
        }

        // One eye per jaw, mirrored about the travel axis, so they part with the
        // mouth instead of sliding across it.
        const ex = r * 0.28;
        const eyeY = r * 0.45 + gap * 0.55;
        const eyeR = Math.max(1.6, r * 0.24);
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(ex, -eyeY, eyeR, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(ex,  eyeY, eyeR, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#111';
        ctx.beginPath(); ctx.arc(ex + eyeR * 0.34, -eyeY, eyeR * 0.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(ex + eyeR * 0.34,  eyeY, eyeR * 0.5, 0, Math.PI * 2); ctx.fill();

        ctx.restore();
    }

    // Stroked as one continuous rounded path, not a square per cell, so turns
    // have no gaps and the snake reads as one creature at any length.
    function snakeDrawBody(m, t) {
        const ctx = snakeCtx;
        const skin = snakeActiveSkin();
        const total = snakeBody.length;
        if (!total) return;

        // Death: blink for 900ms, then fade. Both phases run off snakeDeathT,
        // which the render loop advances — no extra timer.
        let alpha = 1, visible = true;
        if (snakeDying) {
            if (snakeDeathT < SNAKE_BLINK_MS) {
                visible = Math.floor(snakeDeathT / 90) % 2 === 0;
            } else {
                alpha = Math.max(0, 1 - (snakeDeathT - SNAKE_BLINK_MS) / (SNAKE_DEATH_MS - SNAKE_BLINK_MS));
            }
        }
        if (!visible) return;

        const eff = snakeDying ? 1 : t;
        const centers = snakeCenters(m, t);
        const runs = snakeRuns(centers);
        const base = snakeBodyRadius(m);
        // Swallowed lumps swell the body radius itself.
        const radiusFor = idx => base * snakeTaper(idx, total) * snakeBulgeScale(idx, eff);

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';

        // Tail first so each headward segment paints over the last — that
        // overlap is what makes per-segment colour look like one gradient body.
        runs.forEach(run => {
            for (let k = run.length - 1; k >= 0; k--) {
                const pt = run[k];
                if (pt.idx === 0) continue;               // head drawn separately
                const colors = snakeSegmentColors(skin, pt.idx, total);
                const r = radiusFor(pt.idx);
                const next = run[k - 1];                  // toward the head
                // Link and joint share one colour, or every joint shows as a
                // darker bead.
                ctx.fillStyle = ctx.strokeStyle = colors[0];
                if (next) {
                    // Average the two ends' radii; one end's width steps the
                    // outline at every lump and along the taper.
                    ctx.lineWidth = r + radiusFor(next.idx);
                    ctx.beginPath();
                    ctx.moveTo(pt.x, pt.y);
                    ctx.lineTo(next.x, next.y);
                    ctx.stroke();
                }
                // The joint circle is what rounds the corner on a turn.
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
                ctx.fill();
            }
        });

        snakeDrawBanding(runs, skin, radiusFor, total);

        const head = centers[0];
        snakeDrawHead(head.x, head.y, m,
                      snakeSegmentColors(skin, 0, total), skin, snakeBiteOpen(t), alpha);

        ctx.restore();

        // Where it went wrong, flashing under the blink.
        if (snakeDying && snakeDeathCell && snakeDeathT < SNAKE_BLINK_MS) {
            const gx = Math.max(0, Math.min(snakeGridSize - 1, snakeDeathCell.x));
            const gy = Math.max(0, Math.min(snakeGridSize - 1, snakeDeathCell.y));
            ctx.save();
            ctx.globalAlpha = 0.55 * (1 - snakeDeathT / SNAKE_BLINK_MS);
            ctx.fillStyle = '#ff3b3b';
            ctx.beginPath();
            ctx.roundRect(snakeCellX(gx, m), snakeCellY(gy, m), m.cs, m.cs, 3);
            ctx.fill();
            ctx.restore();
        }
    }

    // ── Overlays ───────────────────────────────────────────────────────
    // An icon and its text centred on x: the host's attIconText, or the text alone standalone.
    const snakeIconText = (ctx, id, text, x, y, n) => typeof attIconText === 'function' && id ? attIconText(ctx, id, text, x, y, n) : ctx.fillText(text, x, y);
    function snakeDrawBanner(m) {
        if (snakeBannerT <= 0 || !snakeBannerText) return;
        const ctx = snakeCtx;
        const p = snakeBannerT / SNAKE_BANNER_MS;
        const ease = p > 0.8 ? (1 - p) / 0.2 : Math.min(1, p / 0.25);
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, ease));
        ctx.fillStyle = 'rgba(0,0,0,0.72)';
        ctx.beginPath(); ctx.roundRect(m.W * 0.08, m.H * 0.42, m.W * 0.84, m.H * 0.16, 10); ctx.fill();
        ctx.fillStyle = '#ffeaa7';
        ctx.font = 'bold 15px system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        snakeIconText(ctx, snakeBannerIcon, snakeBannerText, m.W / 2, m.H * 0.5, 18);
        ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
        ctx.restore();
    }

    function snakeDrawPaused(m) {
        if (!snakeGamePaused || snakeDying) return;
        const ctx = snakeCtx;
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(0, 0, m.W, m.H);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 20px system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        snakeIconText(ctx, 'pause', 'Paused', m.W / 2, m.H / 2 - 8, 22);
        ctx.font = '12px system-ui, sans-serif';
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.fillText('Press P or Play to resume', m.W / 2, m.H / 2 + 16);
        ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
        ctx.restore();
    }

    function snakeDrawProgressBar(m) {
        const ctx = snakeCtx;
        const y = m.H - 3;
        let frac, hue;
        if (snakeMode === 'levels') {
            const stage = SNAKE_STAGES[snakeStageIdx];
            frac = stage ? Math.min(1, snakeStageEaten / stage.goal) : 0;
            hue = 45;
        } else {
            frac = Math.min(1, snakeScore / 30);
            hue = 140 - frac * 80;
        }
        ctx.fillStyle = 'rgba(0,230,118,0.10)';
        ctx.fillRect(0, y, m.W, 3);
        ctx.fillStyle = 'hsl(' + hue + ',100%,55%)';
        ctx.fillRect(0, y, m.W * frac, 3);
    }

    // ── Frame ──────────────────────────────────────────────────────────
    function drawSnakeGame(t = 1) {
        if (!snakeCtx) return;
        const ctx = snakeCtx;
        const m = snakeBoardMetrics();
        const now = performance.now();

        ctx.fillStyle = '#0b1a12';
        ctx.fillRect(0, 0, m.W, m.H);

        ctx.strokeStyle = 'rgba(0,255,120,0.04)';
        ctx.lineWidth = 0.5;
        for (let i = 1; i < snakeGridSize; i++) {
            const gx = snakeCellX(i, m), gy = snakeCellY(i, m);
            ctx.beginPath(); ctx.moveTo(gx, m.pad); ctx.lineTo(gx, m.H - m.pad); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(m.pad, gy); ctx.lineTo(m.W - m.pad, gy); ctx.stroke();
        }

        snakeDrawFrame(m);
        snakeDrawWalls(m);

        snakeDrawApple(
            snakeCellX(snakeFood.x, m) + m.cs / 2,
            snakeCellY(snakeFood.y, m) + m.cs / 2,
            m.cs / 2 - 2,
            '#ff6b6b'
        );
        snakeDrawBigFood(m, now);
        snakeDrawBody(m, t);
        snakeDrawProgressBar(m);
        snakeDrawBanner(m);
        snakeDrawPaused(m);
    }

    // ── Loop ───────────────────────────────────────────────────────────
    function snakeRenderLoop(timestamp) {
        if (!snakeGameRunning) return;
        snakeAnimFrame = requestAnimationFrame(snakeRenderLoop);

        if (!snakeLastTickMs) snakeLastTickMs = timestamp;
        // Clamped: returning from a background tab would otherwise run hundreds
        // of ticks in one frame and kill the snake.
        const delta = Math.min(250, timestamp - snakeLastTickMs);
        snakeLastTickMs = timestamp;

        snakeSkinTime += delta / 1000;
        if (snakeBannerT > 0) snakeBannerT = Math.max(0, snakeBannerT - delta);

        if (snakeDying) {
            snakeDeathT += delta;
            if (snakeDeathT >= SNAKE_DEATH_MS) {
                drawSnakeGame(1);
                snakeFinalizeDeath();
                return;
            }
        } else if (!snakeGamePaused) {
            snakeAccumulatorMs += delta;
            while (snakeAccumulatorMs >= snakeTickInterval && snakeGameRunning && !snakeDying) {
                snakeTick();
                snakeAccumulatorMs -= snakeTickInterval;
            }
        }

        const renderElapsed = timestamp - snakeLastRenderMs;
        if (renderElapsed < getFrameInterval()) return;
        snakeLastRenderMs = timestamp - (renderElapsed % getFrameInterval());

        const t = snakeDying ? 1 : Math.min(1, snakeAccumulatorMs / snakeTickInterval);
        drawSnakeGame(t);
    }

    // ── Panel chrome ───────────────────────────────────────────────────
    function showSnakeGameOver() {
        const el = document.getElementById('snake-game-over');
        if (!el) return;
        el.classList.add('active');
        const score = el.querySelector('.final-score');
        if (score) score.textContent = snakeScore;
        const sub = el.querySelector('.snake-go-sub');
        if (sub) {
            sub.innerHTML = snakeMode === 'levels'
                ? 'Stage ' + (snakeStageIdx + 1) + '/' + SNAKE_STAGES.length +
                  ' · ' + snakeStagesCleared + ' cleared'
                : snakeModeHtml(SNAKE_MODE_META[snakeMode], SNAKE_MODE_META[snakeMode].label +
                  ' · best ' + snakeModeBest(snakeMode));
        }
    }

    function hideSnakeGameOver() {
        const el = document.getElementById('snake-game-over');
        if (el) el.classList.remove('active');
    }

    // Score and best live in the button that opens this mode's leaderboard.
    // The stage readout rides the mode chip, not the canvas, where it would sit
    // on the playfield; the mode name is already on the button below.
    function updateSnakeScoreDisplay() {
        const mode = document.getElementById('snake-mode-chip');
        const best = snakeModeBest(snakeMode);
        if (mode) {
            const meta = SNAKE_MODE_META[snakeMode];
            if (snakeMode === 'levels') {
                const stage = SNAKE_STAGES[snakeStageIdx];
                mode.innerHTML = snakeModeHtml(meta, 'Stage ' + (snakeStageIdx + 1) + '/' + SNAKE_STAGES.length);
                mode.title = stage
                    ? 'Stage ' + (snakeStageIdx + 1) + ' — ' + stage.name +
                      ' · ' + snakeStageEaten + '/' + stage.goal + ' eaten'
                    : meta.desc;
            } else {
                mode.innerHTML = snakeModeHtml(meta, meta.label);
                mode.title = meta.desc;
            }
        }

        if (typeof updateGameScoreBtn === 'function') {
            updateGameScoreBtn('snake', snakeScore, best);
        } else {
            // Standalone (headless / preview): no host helper to lean on.
            const score = document.getElementById('snake-current-score');
            const high  = document.getElementById('snake-high-score');
            if (score) score.textContent = snakeScore;
            if (high)  high.textContent  = best;
        }
    }

    // The in-game leaderboard overlay is generic and lives in the host;
    // gameLbMode() reads the mode straight off snakeMode.

    function updateSnakePlayButton() {
        const btn = document.getElementById('snake-play-btn');
        if (!btn) return;
        btn.innerHTML = (!snakeGameRunning || snakeGamePaused) ? snakeIco('play') + 'Play' : snakeIco('pause') + 'Pause';
    }

    function updateSnakeModeButton() {
        const btn = document.getElementById('snake-mode-btn');
        if (btn) {
            btn.innerHTML = snakeModeHtml(SNAKE_MODE_META[snakeMode], SNAKE_MODE_META[snakeMode].label);
            btn.title = SNAKE_MODE_META[snakeMode].desc;
        }
        updateSnakeScoreDisplay();
    }

    // ── Skin tray ──────────────────────────────────────────────────────
    // Swatches are pure CSS, so the tray costs no canvas work; the legendary
    // reuses the widget's gradientFlow keyframe.
    function snakeSwatchStyle(id) {
        const skin = SNAKE_SKINS[id];
        if (skin.legendary) {
            return 'background:linear-gradient(90deg,#ff5f6d,#ffc371,#47e5bc,#5b7cfa,#c56cf0,#ff5f6d);' +
                   'background-size:300% 100%;animation:gradientFlow 3s linear infinite;';
        }
        const base = 'background-image:' + (
            skin.pattern === 'dots'
                ? 'radial-gradient(' + skin.colors[2] + ' 22%, transparent 23%),' +
                  'radial-gradient(' + skin.colors[2] + ' 22%, transparent 23%),'
                : skin.pattern === 'stripes'
                    ? 'repeating-linear-gradient(115deg,' + skin.colors[2] + ' 0 4px, transparent 4px 11px),'
                    : ''
        ) + 'linear-gradient(135deg,' + skin.colors[0] + ',' + skin.colors[1] + ');';
        const extra = skin.pattern === 'dots'
            ? 'background-size:12px 12px,12px 12px,100% 100%;background-position:0 0,6px 6px,0 0;'
            : '';
        return base + extra;
    }

    function renderSnakeSkinTray() {
        const tray = document.getElementById('snake-skin-tray');
        if (!tray) return;
        const activeId = snakeActiveSkinId();
        tray.innerHTML =
            '<div class="snake-skin-title">' + snakeIco('f-skins') + 'Snake Skins</div>' +
            '<div class="snake-skin-grid">' +
            Object.keys(SNAKE_SKINS).map(id => {
                const skin = SNAKE_SKINS[id];
                const unlocked = snakeSkinUnlocked(id);
                const ach = skin.unlock && typeof ACHIEVEMENTS === 'object' ? ACHIEVEMENTS[skin.unlock] : null;
                const hint = unlocked
                    ? (skin.legendary ? 'Legendary' : 'Unlocked')
                    : (ach ? ach.name : 'Locked');
                return '<button class="snake-skin-card' +
                    (unlocked ? '' : ' locked') + (id === activeId ? ' active' : '') +
                    '" data-snake-skin="' + id + '"' + (unlocked ? '' : ' disabled') +
                    ' title="' + escapeHtml(skin.name + ' — ' + hint) + '">' +
                    '<span class="snake-skin-swatch" style="' + snakeSwatchStyle(id) + '">' +
                    (unlocked ? '' : snakeIco('lock')) + '</span>' +
                    '<span class="snake-skin-name">' + escapeHtml(skin.name) + '</span>' +
                    '<span class="snake-skin-hint">' + escapeHtml(hint) + '</span>' +
                    '</button>';
            }).join('') +
            '</div>';
    }

    function toggleSnakeSkinTray(force) {
        const tray = document.getElementById('snake-skin-tray');
        if (!tray) return;
        const show = (typeof force === 'boolean') ? force : tray.style.display === 'none' || !tray.style.display;
        // The tray and the leaderboard overlay share this corner of the panel.
        if (show) {
            renderSnakeSkinTray();
            if (typeof toggleGameLeaderboard === 'function') toggleGameLeaderboard('snake', false);
        }
        tray.style.display = show ? 'block' : 'none';
    }

    // ── Init ───────────────────────────────────────────────────────────
    function initSnakeGame() {
        snakeCanvas = document.getElementById('snake-canvas');
        if (!snakeCanvas) return;
        snakeCtx = snakeCanvas.getContext('2d');

        snakeMigrateStorage();
        try {
            if (SNAKE_MODES.indexOf(userPreferences.snakeMode) !== -1) snakeMode = userPreferences.snakeMode;
        } catch (_) {}

        snakeHighScore = snakeModeBest(snakeMode);

        // Delegated once — the tray is re-rendered on every open, so a listener
        // per card would leak one set per toggle.
        if (!snakeSkinDelegationInit) {
            snakeSkinDelegationInit = true;
            document.addEventListener('click', (e) => {
                const card = e.target.closest && e.target.closest('[data-snake-skin]');
                if (card && !card.disabled) snakeSetSkin(card.getAttribute('data-snake-skin'));
            });
        }

        document.addEventListener('keydown', handleSnakeKeyPress);
        document.addEventListener('visibilitychange', handleSnakeVisibility);

        updateSnakeModeButton();
        renderSnakeSkinTray();
        resetSnakeGame();
    }
    // ═══ END SNAKE ENGINE ═══


    // ═══ KEYSTORM ENGINE — generated from typist-dev/, do not edit here ═══
    // ═══ Keystorm core: text, typing model, metrics, ghost, weak keys, storage. No DOM ═══
    const KS_SECS = 60;
    const KS_TIERS = { easy: { name: 'Easy', mult: 1 }, normal: { name: 'Normal', mult: 1.15 }, hard: { name: 'Hard', mult: 1.3 } };
    const KS_MODES = { text: 'Text', code: 'Code' };
    // Words by frequency; Easy draws the first 200.
    const KS_WORDS = ('the be of and a to in he have it that for they with as not on she at by this we you do but from or which one would all will there say who make when can more if no man out ' +
        'other so what time up go about than into could state only new year some take come these know see use get like then first any work now may such give over think most even find day also after ' +
        'way many must look before great back through long where much should well people down own just because good each those feel seem how high too place little world very still nation hand old life ' +
        'tell write become here show house both between need mean call develop under last right move thing general school never same another begin while number part turn real leave might want point ' +
        'form off child few small since against ask late home interest large person end open public follow during present without again hold around possible head consider word program problem however ' +
        'lead system set order eye plan run keep face fact group play stand increase early course change help line ' +
        'city put close case force meet once water upon war build hear light unite live every country bring center let side try provide continue name certain power pay result question study woman member ' +
        'until far night always service away report something company week church toward start social room figure nature though young less enough almost read include president nothing yet better big boy ' +
        'cost business value second why clear expect family complete act sense mind experience art next near direct car law industry important girl food several matter usual rather per often kind among ' +
        'white reason action return foot care simple within love human along appear doctor believe speak active student month drive concern best door hope example inform body ever least probable ' +
        'understand reach effect different idea whole control condition field pass fall note special talk particular today measure walk teacher low hour type carry rate remain full street easy although ' +
        'record sit determine level local sure receive thus moment spirit train college religion perhaps music grow free cause serve age book board recent sound office cut step class true history position ' +
        'above strong friend necessary add court deal tax support party whether either land material happen education death agree arm mother across quite anything town past view society manage answer break ' +
        'organize half fire lose money stop actual already effort wait department able political learn voice air together shall cover common subject draw short wife treat limit road letter color behind ' +
        'produce send term total university rise century success minute remember purpose test fight watch situation south ago difference stage father table rest bear entire market prepare explain offer plant ' +
        'charge ground west picture hard front lie modern dark surface rule regard dance peace observe future wrong morning ready private produce paper story job period energy design minute clean answer ' +
        'island visit square music shape nearly river garden window simple bright happy bridge travel sudden pretty flower winter summer spring autumn hungry quiet gentle animal letter middle number planet ' +
        'chance silver golden yellow purple orange coffee dinner breakfast kitchen pocket button basket bottle castle forest valley desert ocean harbor rocket engine signal machine puzzle riddle secret ' +
        'promise journey moment memory reason season shadow thunder blanket candle ladder marble mirror needle pencil pepper rabbit saddle tunnel velvet wagon whistle yellow zipper ticket travel trophy ' +
        'office meeting project report schedule budget client update review contract deadline invoice payment balance account claim patient doctor nurse clinic record billing coding insurance policy ' +
        'approve submit reject resolve process manage assign request respond confirm deliver improve measure average simple sample signal steady strong quick brown jumps lazy fox over').split(' ');
    const KS_QUOTES = [
        'Well done is better than well said.', 'An investment in knowledge pays the best interest.', 'Energy and persistence conquer all things.',
        'Whatever you are, be a good one.', 'Knowing is not enough; we must apply. Willing is not enough; we must do.',
        'We are what we repeatedly do. Excellence, then, is not an act, but a habit.', 'Nothing in life is to be feared, it is only to be understood.',
        'He who has a why to live can bear almost any how.', 'The journey of a thousand miles begins with one step.',
        'It does not matter how slowly you go, as long as you do not stop.', 'Do what you can, with what you have, where you are.',
        'In the middle of difficulty lies opportunity.', 'Tell me and I forget; teach me and I remember; involve me and I learn.',
        'The only thing we have to fear is fear itself.', 'Lost time is never found again.', 'Little strokes fell great oaks.',
        'Light from the Sun needs about 8 minutes and 20 seconds to reach Earth.', 'The first commercial typewriter, sold in 1874, already used the QWERTY layout.',
        'Water boils at 100 degrees Celsius, or 212 degrees Fahrenheit, at sea level.', 'There are 86,400 seconds in a day and 604,800 in a week.',
        'Mount Everest stands 8,849 metres above sea level.', 'A marathon covers 42.195 kilometres, roughly 26.2 miles.',
        'The human heart beats about 100,000 times each day.', 'Sound travels at roughly 343 metres per second through dry air.',
        'Honey found in ancient tombs, over 3,000 years old, was still edible.', 'A full-size keyboard has 104 keys; touch typists rest 8 fingers on the home row.',
        'Quality is not an act; it is a habit, built one keystroke at a time.', 'Measure twice, cut once: haste rarely saves the 5 minutes it promises.'
    ];
    // Menu text per mode and tier: what it is, how long a run lasts. Text Easy/Normal are timed; passages are finished.
    const KS_DESC = { text: { easy: ['200 common words', '60 s'], normal: ['1k words, capitals, commas', '60 s'], hard: ['Real quotes, numbers', 'finish 3 quotes'] },
        code: { easy: ['Interview one-liners', 'finish all 4'], normal: ['Classic warm-ups', 'finish the program'], hard: ['Interview algorithms', 'finish the program'] } };
    // Code: [note, src] short interview problems. Easy = one-liners, Normal = classic warm-ups, Hard = algorithms (lines <= 34 cols, 2-space indents, single spaces).
    const KS_CODE = {
        easy: [
            ['Reverse a string', "const reverse = s =>\n  [...s].reverse().join('');"], ['Same string backwards?', "const isPalindrome = s =>\n  s === [...s].reverse().join('');"], ['Sum an array', 'const sum = a =>\n  a.reduce((x, y) => x + y, 0);'], ['Largest number in an array', 'const max = a => Math.max(...a);'],
            ['Drop duplicate values', 'const unique = a =>\n  [...new Set(a)];'], ['Is a number even?', 'const isEven = n => n % 2 === 0;'], ['Factorial, recursively', 'const fact = n =>\n  n <= 1 ? 1 : n * fact(n - 1);'], ['Count how often x appears', 'const countOf = (a, x) =>\n  a.filter(y => y === x).length;'],
            ['Last item of an array', 'const last = a => a[a.length - 1];'], ['Is a letter a vowel?', "const isVowel = c =>\n  'aeiou'.includes(c);"], ['Keep only the even numbers', 'const evens = a =>\n  a.filter(n => n % 2 === 0);'], ['Square every number', 'const squares = a =>\n  a.map(x => x * x);'],
            ['Capitalize the first letter', 'const capitalize = w =>\n  w[0].toUpperCase() + w.slice(1);'], ['Does an array repeat a value?', 'const hasDupes = a =>\n  new Set(a).size !== a.length;'], ['A number in binary', 'const toBinary = n =>\n  n.toString(2);'], ['The numbers 0 to n - 1', 'const range = n =>\n  [...Array(n).keys()];'],
            ['Is n a power of two? (bit trick)', 'const isPow2 = n =>\n  n > 0 && (n & (n - 1)) === 0;'], ['Count the words in a sentence', "const wordCount = s =>\n  s.trim().split(' ').length;"], ['Swap two values', 'const swap = ([a, b]) => [b, a];'], ['Flatten nested arrays', 'const flat = a =>\n  a.flat(Infinity);']],
        normal: [
            ['Palindrome check by reversing', "function isPalindrome(s) {\n  const r = s.split('').reverse();\n  return s === r.join('');\n}"],
            ['Factorial with a base case', 'function factorial(n) {\n  if (n <= 1) return 1;\n  return n * factorial(n - 1);\n}'],
            ['FizzBuzz from 1 to 15', "for (let i = 1; i <= 15; i++) {\n  let out = '';\n  if (i % 3 === 0) out += 'Fizz';\n  if (i % 5 === 0) out += 'Buzz';\n  console.log(out || i);\n}"],
            ['Count vowels with a regex', 'function countVowels(s) {\n  const m = s.match(/[aeiou]/gi);\n  return m ? m.length : 0;\n}'],
            ['Find the largest number', 'function largest(nums) {\n  let max = nums[0];\n  for (const n of nums) {\n    if (n > max) max = n;\n  }\n  return max;\n}'],
            ['Reverse the order of words', "function reverseWords(s) {\n  const w = s.split(' ');\n  return w.reverse().join(' ');\n}"],
            ['Missing number in 1..n', 'function missing(a, n) {\n  let s = n * (n + 1) / 2;\n  for (const x of a) s -= x;\n  return s;\n}'],
            ['Add up the digits of n', 'function digitSum(n) {\n  let s = 0;\n  while (n > 0) {\n    s += n % 10;\n    n = Math.floor(n / 10);\n  }\n  return s;\n}'],
            ['Are two words anagrams?', "const sorted = s =>\n  [...s].sort().join('');\nconst isAnagram = (a, b) =>\n  sorted(a) === sorted(b);"],
            ['Greatest common divisor', 'function gcd(a, b) {\n  while (b !== 0) {\n    [a, b] = [b, a % b];\n  }\n  return a;\n}'],
            ['Nth Fibonacci, iteratively', 'function fib(n) {\n  let a = 0, b = 1;\n  for (let i = 0; i < n; i++) {\n    [a, b] = [b, a + b];\n  }\n  return a;\n}'],
            ['Is a year a leap year?', 'function isLeapYear(y) {\n  if (y % 400 === 0) return true;\n  if (y % 100 === 0) return false;\n  return y % 4 === 0;\n}'],
            ['Average of an array', 'function average(nums) {\n  let s = 0;\n  for (const n of nums) s += n;\n  return s / nums.length;\n}'],
            ['Is n prime? (trial division)', 'function isPrime(n) {\n  if (n < 2) return false;\n  let i = 2;\n  while (i * i <= n) {\n    if (n % i === 0) return false;\n    i++;\n  }\n  return true;\n}']],
        hard: [
            ['Two sum: indices adding to t', 'function twoSum(a, t) {\n  const seen = new Map();\n  let i = 0;\n  for (const n of a) {\n    if (seen.has(t - n)) {\n      return [seen.get(t - n), i];\n    }\n    seen.set(n, i++);\n  }\n  return null;\n}'],
            ['Binary search a sorted array', 'function search(a, x) {\n  let lo = 0, hi = a.length - 1;\n  while (lo <= hi) {\n    const mid = (lo + hi) >> 1;\n    if (a[mid] === x) return mid;\n    if (a[mid] < x) lo = mid + 1;\n    else hi = mid - 1;\n  }\n  return -1;\n}'],
            ['Bubble sort, in place', 'function bubbleSort(a) {\n  let n = a.length;\n  while (n > 1) {\n    for (let i = 1; i < n; i++) {\n      if (a[i - 1] > a[i]) {\n        const t = a[i];\n        a[i] = a[i - 1];\n        a[i - 1] = t;\n      }\n    }\n    n--;\n  }\n  return a;\n}'],
            ['Max subarray sum (Kadane)', 'function maxSubarray(a) {\n  let best = a[0], cur = 0;\n  for (const x of a) {\n    cur = Math.max(x, cur + x);\n    best = Math.max(best, cur);\n  }\n  return best;\n}'],
            ['Are the brackets balanced?', "function balanced(s) {\n  let depth = 0;\n  for (const c of s) {\n    if (c === '(') depth++;\n    if (c === ')') depth--;\n    if (depth < 0) return false;\n  }\n  return depth === 0;\n}"],
            ['First character seen only once', 'function firstUnique(s) {\n  const n = {};\n  for (const c of s) {\n    n[c] = (n[c] || 0) + 1;\n  }\n  for (const c of s) {\n    if (n[c] === 1) return c;\n  }\n  return null;\n}'],
            ['Merge two sorted arrays', 'function merge(a, b) {\n  const out = [];\n  while (a.length && b.length) {\n    out.push(a[0] < b[0]\n      ? a.shift() : b.shift());\n  }\n  return [...out, ...a, ...b];\n}'],
            ['Fibonacci with memoization', 'function fib(n, memo = {}) {\n  if (n < 2) return n;\n  if (memo[n]) return memo[n];\n  memo[n] = fib(n - 1, memo) +\n    fib(n - 2, memo);\n  return memo[n];\n}'],
            ['Best profit from one trade', 'function maxProfit(prices) {\n  let low = Infinity, max = 0;\n  for (const p of prices) {\n    low = Math.min(low, p);\n    max = Math.max(max, p - low);\n  }\n  return max;\n}'],
            ['Deep-flatten nested arrays', 'function flatten(arr) {\n  const out = [];\n  for (const x of arr) {\n    if (Array.isArray(x)) {\n      out.push(...flatten(x));\n    } else out.push(x);\n  }\n  return out;\n}'],
            ['Split an array into chunks', 'function chunk(a, n) {\n  const out = [];\n  for (let i = 0; i < a.length;) {\n    out.push(a.slice(i, i += n));\n  }\n  return out;\n}'],
            ['Rotate an array right by k', 'function rotate(a, k) {\n  k %= a.length;\n  return [\n    ...a.slice(-k),\n    ...a.slice(0, -k)\n  ];\n}'],
            ['Debounce: wait for a quiet gap', 'const debounce = (fn, ms) => {\n  let t;\n  return (...a) => {\n    clearTimeout(t);\n    t = setTimeout(fn, ms, ...a);\n  };\n};'],
            ['Group items by a key', 'function groupBy(a, fn) {\n  const out = {};\n  for (const x of a) {\n    const k = fn(x);\n    (out[k] ||= []).push(x);\n  }\n  return out;\n}']]
    };

    function ksRng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
    const ksPick = (a, r) => a[Math.floor(r() * a.length)];
    const ksCodeWords = (src, n) => src.split('\n').flatMap(line => { const s = line.trimStart(), ind = (line.length - s.length) / 2, ws = s.split(' '); return ws.map((t, i) => ({ t, ind, nl: i === ws.length - 1, n })); });

    // Drill weight: words holding the target keys, more of them weighs more.
    function ksDrillPool(keys) { const pool = []; KS_WORDS.forEach(w => { const n = w.split('').filter(c => keys.includes(c)).length; for (let i = 0; i < n * n; i++) pool.push(w); }); return pool.length ? pool : KS_WORDS; }

    // Appends at least n words to the run's text.
    function ksFill(run, n) {
        const r = run.rng, W = run.W, end = W.length + n;
        while (W.length < end) {
            if (run.drill) { W.push({ t: ksPick(run.pool || (run.pool = ksDrillPool(run.drill)), r), ind: 0, nl: false }); continue; }
            if (run.mode === 'code') { const P = KS_CODE[run.tier]; if (!run.bag || !run.bag.length) { run.bag = P.map((x, i) => [r(), i]).sort((x, y) => x[0] - y[0]).map(x => x[1]); if (!W.length && run.p != null) { run.bag.splice(run.bag.indexOf(run.p), 1); run.bag.push(run.p); } } const i = run.bag.pop(); W.push(...ksCodeWords(P[i][1], i)); continue; }
            if (run.tier === 'easy') { W.push({ t: KS_WORDS[Math.floor(r() * 200)], ind: 0, nl: false }); continue; }
            // A passage's quotes step 11 apart (coprime with the count), so none repeats.
            if (run.tier === 'hard') { const k = run.q = (run.q || 0) + 1; (run.p != null ? KS_QUOTES[(run.p + (k - 1) * 11) % KS_QUOTES.length] : ksPick(KS_QUOTES, r)).split(' ').forEach(t => W.push({ t, ind: 0, nl: false })); continue; }
            const len = 6 + Math.floor(r() * 7);
            for (let i = 0; i < len; i++) {
                let t = ksPick(KS_WORDS, r);
                if (i === 0) t = t[0].toUpperCase() + t.slice(1);
                if (i === len - 1) t += '.'; else if (i > 1 && r() < 0.12) t += ',';
                W.push({ t, ind: 0, nl: false });
            }
        }
    }

    // Passages: each tier has a fixed set of texts, and each one keeps its own ghost.
    const ksPassages = (mode, tier) => mode === 'code' ? KS_CODE[tier].length : tier === 'hard' ? KS_QUOTES.length : 24;
    const ksGhostKey = run => run.mode + '|' + run.tier + '|' + run.p;

    function ksNewRun(mode, tier, opts) {
        opts = opts || {};
        const p = opts.p != null ? opts.p : null;
        const run = { mode, tier, p, drill: opts.drill || null, rng: ksRng(p != null ? p * 7919 + 17 : opts.seed != null ? opts.seed : Date.now()), W: [], inp: [''], cur: 0, keys: 0, good: 0,
            t0: 0, el: 0, lastAt: 0, net: [0], raw: [0], errs: [0], rawN: 0, errN: 0, ks: {} };
        // Passages end when typed (end = word count): Code (Easy deals 4), Text Hard (3 quotes), drills (40 words). The rest is a 60 s stream.
        const units = run.drill ? 40 : mode === 'code' ? (tier === 'easy' ? 4 : 1) : tier === 'hard' ? 3 : 0;
        if (!units) ksFill(run, 120);
        else { for (let i = 0; i < units; i++) ksFill(run, 1); run.end = run.W.length; run.chars = run.W.reduce((n, w) => n + w.t.length + 1, -1); }
        return run;
    }
    const ksDone = run => !!run.end && (run.cur >= run.end || run.cur === run.end - 1 && run.inp[run.cur] === run.W[run.cur].t);

    // One keystroke: a character, ' ', 'Enter' or 'Backspace' ('Clear' wipes the word). Returns the words to redraw, or null.
    function ksKey(run, key, now) {
        if (run.end && run.cur >= run.end) return null;
        const w = run.cur, W = run.W[w], inp = run.inp[w], sep = W.nl ? 'Enter' : ' ';
        if (key === 'Backspace' || key === 'Clear') {
            if (inp) { run.inp[w] = key === 'Clear' ? '' : inp.slice(0, -1); return [w]; }
            if (w > 0 && !run.W[w - 1].nl && run.inp[w - 1] !== run.W[w - 1].t) { run.cur--; return [w - 1, w]; }
            return null;
        }
        if (key === 'Enter' && sep !== 'Enter') return null;
        const dt = run.lastAt ? now - run.lastAt : 0;
        run.lastAt = now;
        if (key === sep) {
            if (!inp) return null;
            run.keys++; run.rawN++;
            if (inp === W.t) run.good++; else run.errN++;
            run.cur++;
            if (run.inp.length <= run.cur) run.inp.push('');
            if (!run.end && run.W.length - run.cur < 60) ksFill(run, 60);
            return [w, w + 1];
        }
        if (key.length !== 1 || inp.length >= W.t.length + 8) return null;
        const want = W.t[inp.length], ok = key === want;
        run.keys++; run.rawN++;
        if (ok) run.good++; else run.errN++;
        if (want) { const s = run.ks[want] || (run.ks[want] = [0, 0, 0]); if (ok) { s[0]++; if (dt > 0 && dt < 2000) s[2] += dt; } else s[1]++; }
        run.inp[w] = inp + key;
        return [w];
    }

    // Characters typed right: finished correct words with their separator, plus a clean prefix of the current word.
    function ksNetChars(run) {
        let n = 0;
        for (let i = 0; i < run.cur; i++) if (run.inp[i] === run.W[i].t) n += run.W[i].t.length + 1;
        const c = run.inp[run.cur] || '';
        if (c && run.W[run.cur].t.startsWith(c)) n += c.length;
        return n;
    }
    const ksWpm = (chars, ms) => ms > 0 ? chars / 5 / (ms / 60000) : 0;
    const ksAcc = run => run.keys ? run.good / run.keys : 1;
    const ksScore = (wpm, acc, tier) => Math.round(wpm * acc * acc * 10 * KS_TIERS[tier].mult);
    // Seconds stamp the cumulative net and raw characters, and that second's errors.
    function ksSample(run, sec) { while (run.net.length <= sec) { run.net.push(ksNetChars(run)); run.raw.push(run.rawN); run.errs.push(run.errN - run.errs.reduce((a, b) => a + b, 0)); } }
    // The ghost: a best run's net characters per second, read at t ms.
    function ksGhostAt(curve, ms) { if (!curve || !curve.length) return 0; const s = ms / 1000, i = Math.floor(s); if (i >= curve.length - 1) return curve[curve.length - 1]; return curve[i] + (curve[i + 1] - curve[i]) * (s - i); }

    // Per word: how each displayed character shows. o ok, b wrong (shows the wanted letter), x extra, m missed, '' not yet.
    function ksWordState(run, w) {
        const t = run.W[w].t, inp = run.inp[w] || '', past = w < run.cur, out = [];
        for (let i = 0; i < Math.max(t.length, inp.length); i++) {
            if (i >= t.length) out.push([inp[i] === ' ' ? '·' : inp[i], 'x']);
            else if (i < inp.length) out.push([t[i], inp[i] === t[i] ? 'o' : 'b']);
            else out.push([t[i], past ? 'm' : '']);
        }
        return out;
    }

    function ksSummary(run) {
        let ok = 0, bad = 0, extra = 0, miss = 0;
        for (let w = 0; w <= run.cur && w < run.W.length; w++) ksWordState(run, w).forEach(c => { if (c[1] === 'o') ok++; else if (c[1] === 'b') bad++; else if (c[1] === 'x') extra++; else if (c[1] === 'm') miss++; });
        // A passage counts its own time; consistency skips its last, partial second.
        const ms = run.end ? Math.max(1, run.el) : KS_SECS * 1000, wpm = ksWpm(ksNetChars(run), ms), acc = ksAcc(run), full = run.raw.slice(0, Math.floor(ms / 1000) + 1);
        const per = full.slice(1).map((v, i) => (v - full[i]) * 12), mean = per.reduce((a, b) => a + b, 0) / (per.length || 1);
        const sd = Math.sqrt(per.reduce((a, b) => a + (b - mean) * (b - mean), 0) / (per.length || 1));
        return { wpm: Math.round(wpm), raw: Math.round(ksWpm(run.rawN, ms)), acc: Math.round(acc * 100), cons: mean ? Math.max(0, Math.min(100, Math.round(100 - sd / mean * 100))) : 0,
            score: ksScore(wpm, acc, run.tier), chars: [ok, bad, extra, miss], keys: run.keys, curve: run.net.slice(), errs: run.errs.slice(), ms: Math.round(ms) };
    }

    // Line breaks: code keeps its own lines; text wraps greedily at cpl characters (target widths).
    function ksWrap(W, cpl, from) {
        const starts = [from || 0];
        let col = 0;
        for (let i = from || 0; i < W.length; i++) {
            const len = W[i].t.length + (col ? 1 : W[i].ind * 2);
            if (col && col + len > cpl) { starts.push(i); col = W[i].ind * 2 + W[i].t.length; } else col += len;
            if (W[i].nl && i + 1 < W.length) { starts.push(i + 1); col = 0; }
        }
        return starts;
    }

    // ── Storage: prefs, bests, per-passage ghosts, key stats ──
    const ksBestKey = (mode, tier) => mode + '|' + tier;
    function ksLoad() {
        const d = lsJSON('keystorm', null) || {};
        const st = { v: 2, mode: KS_MODES[d.mode] ? d.mode : 'text', tier: KS_TIERS[d.tier] ? d.tier : 'normal', gh: d.gh !== false, bests: d.bests || {}, gs: d.gs || {}, keys: d.keys || {}, runs: d.runs || 0 };
        // Dropped: old per-tier ghosts (raced any text), and v1 passage ghosts (cut off at 60 s, before passages had an end).
        if (d.v !== 2 && d.gs) Object.keys(st.gs).forEach(k => { if (/^(code|text\|hard)\|/.test(k)) delete st.gs[k]; });
        if (d.curves || d.v !== 2 && d.gs) ksSave(st);
        return st;
    }
    function ksSave(st) { try { localStorage.setItem('keystorm', JSON.stringify(st)); } catch (_) {} }
    // Records a finished run; key stats fade 10% a run so the heatmap follows recent play.
    function ksRecord(st, run, sm) {
        Object.keys(st.keys).forEach(k => { st.keys[k] = st.keys[k].map(v => Math.round(v * 0.9 * 10) / 10); });
        Object.keys(run.ks).forEach(k => { const a = st.keys[k] || [0, 0, 0], b = run.ks[k]; st.keys[k] = [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; });
        st.runs++;
        const key = ksBestKey(run.mode, run.tier), prev = (st.bests[key] || {}).score || 0, valid = !run.drill && sm.keys >= 10 && sm.wpm <= 250;
        const isBest = valid && sm.score > prev;
        if (isBest) st.bests[key] = { score: sm.score, wpm: sm.wpm, acc: sm.acc };
        const g = st.gs[ksGhostKey(run)];
        if (valid && run.p != null && (!g || sm.score > g[0])) st.gs[ksGhostKey(run)] = [sm.score, sm.curve, sm.ms];
        ksSave(st);
        return { prev, isBest, valid };
    }
    // Weakest letters by miss rate, with enough presses to judge.
    function ksWeak(st, n) {
        return Object.keys(st.keys).filter(k => /^[a-z]$/.test(k) && st.keys[k][0] + st.keys[k][1] >= 15)
            .map(k => { const s = st.keys[k]; return { k, rate: s[1] / (s[0] + s[1]), ms: s[0] ? Math.round(s[2] / s[0]) : 0 }; })
            .sort((a, b) => b.rate - a.rate).slice(0, n || 3).filter(x => x.rate > 0);
    }
    const ksMissRate = (st, k) => { const s = st.keys[k]; return s && s[0] + s[1] ? s[1] / (s[0] + s[1]) : 0; };

    // ═══ Keystorm UI: panel, input, caret and ghost, HUD, results, weak keys, Max ═══
    const KS_I = {
        kb: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
        ghost: '<path d="M5 21V11a7 7 0 0 1 14 0v10l-2.3-1.6L14.3 21 12 19.4 9.7 21l-2.4-1.6Z"/><circle cx="9.5" cy="11" r="1"/><circle cx="14.5" cy="11" r="1"/>',
        max: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', exit: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
        trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0ZM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7"/>',
        restart: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', chev: '<path d="m6 9 6 6 6-6"/>'
    };
    const ksSvg = (k, cls) => `<svg class="ks-i${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true">${KS_I[k]}</svg>`;
    const ksEsc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const KS_TOK = ['panel', 'border', 'inner', 'inner-b', 'track', 'text', 'muted', 'accent', 'on-accent', 'ink', 'ok', 'danger', 'display'];
    const KS_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
    const ksS = { root: null, el: null, st: null, run: null, phase: 'ready', paused: false, raf: 0, cw: 10, lh: 36, cpl: 30, rows: 3, top: 0, starts: [0], wEls: {}, cum: [], tabAt: 0, res: null, max: false, lastSec: 0, menu: false, sheet: false, note: -1, gms: null };
    const ksQ = s => ksS.el.querySelector(s);
    const ksNum = (el, v) => { if (el && el._v !== v) { el._v = v; el.style.setProperty('--n', Math.abs(v)); el.classList.toggle('is-neg', v < 0); } };

    // ── Build ─────────────────────────────────────────────────────────
    function ksBuild(root) {
        const h = document.createElement('div'), tile = (k, l) => `<div class="ks-tile t-${k}"><span class="l">${l}</span><span class="v"><b class="ks-n"></b><u></u></span><i class="ks-bar"><i></i></i></div>`;
        h.className = 'ks'; h.dataset.layout = 'compact';
        h.innerHTML =
            // Compact: one chip opens the menu, and the HUD takes the chip's row during a run. Max: the full row.
            `<div class="ks-top"><span class="ks-brand"><i>${ksSvg('kb')}</i><b>Keystorm</b></span>` +
            `<button type="button" class="ks-pick" data-act="menu" aria-label="Mode and difficulty">${ksSvg('kb')}<span class="ks-pick-t"><b></b><i></i></span>${ksSvg('chev', 'is-chev')}</button>` +
            `<div class="ks-seg" role="group" aria-label="Mode"><button type="button" data-act="mode:text">Text</button><button type="button" data-act="mode:code">Code</button></div>` +
            `<div class="ks-tiers" role="group" aria-label="Difficulty">${Object.keys(KS_TIERS).map(t => `<button type="button" data-act="tier:${t}">${KS_TIERS[t].name}</button>`).join('')}</div>` +
            `<span class="ks-prac"><b>Practice</b><span>Drilling <em class="ks-dk"></em> · no records saved</span></span>` +
            `<span class="ks-rt"><button type="button" class="ks-b ks-gh" data-act="ghost">${ksSvg('ghost')}Ghost</button><button type="button" class="ks-b ks-xd" data-act="undrill">Exit drill</button>` +
            `<span class="ks-best">${ksSvg('trophy')}<b></b><i>best</i></span><button type="button" class="ks-b ks-mx" data-act="max" aria-label="Max view" title="Max view">${ksSvg('max', 'is-in')}${ksSvg('exit', 'is-out')}<span>Exit</span></button></span></div>` +
            `<div class="ks-hud">${tile('time', 'Time') + tile('wpm', 'WPM') + tile('acc', 'Accuracy') + tile('gh', 'Ghost')}</div>` +
            `<div class="ks-box"><div class="ks-info"></div><div class="ks-txt"></div>` +
            `<div class="ks-focus"><button type="button" class="ks-b is-p" data-act="focus">${ksSvg('kb')}Click to focus</button><span></span></div>` +
            `</div>` +
            `<div class="ks-res"></div><div class="ks-keys" role="dialog" aria-label="Weak keys"></div><div class="ks-menu" role="dialog" aria-label="Mode and difficulty"></div>` +
            `<div class="ks-foot"><span class="ks-fl"></span><span class="ks-gl">${ksSvg('ghost')}<b class="ks-n"></b> wpm <i class="a">ahead of</i><i class="z">behind</i> your ghost</span><span><kbd>Esc</kbd>restart</span></div>` +
            // The input sits on the panel, not in the text box, so results keep Esc and Tab+Enter.
            `<textarea class="ks-in" aria-label="Type the text shown" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"></textarea>`;
        root.innerHTML = ''; root.appendChild(h);
        ksS.root = root; ksS.el = h; ksS.inp = ksQ('.ks-in'); ksS.txt = ksQ('.ks-txt'); ksS.info = ksQ('.ks-info');
        ksS.n = { time: ksQ('.t-time .ks-n'), bar: ksQ('.t-time .ks-bar i'), wpm: ksQ('.t-wpm .ks-n'), acc: ksQ('.t-acc .ks-n'), gh: ksQ('.t-gh .ks-n'), gl: ksQ('.ks-gl .ks-n') };
        h.addEventListener('click', ksOnClick);
        const i = ksS.inp;
        i.addEventListener('keydown', ksOnKey);
        i.addEventListener('focus', () => ksFocus(true)); i.addEventListener('blur', () => ksFocus(false));
        ['paste', 'drop', 'cut'].forEach(ev => i.addEventListener(ev, e => e.preventDefault()));
        i.addEventListener('input', () => { i.value = ''; });
        ksQ('.ks-box').addEventListener('mousedown', e => { if (!e.target.closest('button')) { e.preventDefault(); i.focus({ preventScroll: true }); } });
        if (window.ResizeObserver) new ResizeObserver(() => ksMeasure() && ksRender()).observe(ksQ('.ks-box'));
        if (document.fonts) document.fonts.addEventListener('loadingdone', () => ksMeasure() && ksRender());
    }

    // ── Lifecycle ─────────────────────────────────────────────────────
    function initKeystorm() {
        const root = document.getElementById('typist-root'); if (!root) return;
        if (!ksS.st) ksS.st = ksLoad();
        if (!ksS.el || !root.contains(ksS.el)) { if (!ksS.max) ksBuild(root); }
        if (!ksS.run) ksNew();
        ksSync(); ksMeasure(); ksRender();
        ksS.inp.focus({ preventScroll: true });
    }
    // Leaving the panel: Max closes and a run in progress is dropped (no XP).
    function ksDetach() {
        if (ksS.max) ksToggleMax();
        if (ksS.menu) ksMenu(false);
        if (ksS.raf) cancelAnimationFrame(ksS.raf); ksS.raf = 0;
        if (ksS.phase === 'run') ksNew();
    }
    // same: replay the last passage (race its ghost); otherwise a random one, never the last.
    function ksNew(drill, same) {
        const st = ksS.st, o = ksS.run, n = ksPassages(st.mode, st.tier), last = o && !o.drill && o.mode === st.mode && o.tier === st.tier ? o.p : -1;
        let p = same && last >= 0 ? last : Math.floor(Math.random() * (last >= 0 ? n - 1 : n)); if (!same && last >= 0 && p >= last) p++;
        ksS.run = drill ? ksNewRun('text', 'normal', { drill }) : ksNewRun(st.mode, st.tier, { p });
        ksS.phase = 'ready'; ksS.paused = false; ksS.top = 0; ksS.lastSec = 0; ksS.res = null; ksS.cum = [];
        const g = !drill && st.gh && st.gs[ksGhostKey(ksS.run)]; ksS.curve = g ? g[1] : null; ksS.gms = g ? g[2] : null;
        if (ksS.raf) cancelAnimationFrame(ksS.raf); ksS.raf = 0;
        if (ksS.el) { ksQ('.ks-res').innerHTML = ''; ksSheet(false); ksSync(); ksMeasure(); ksRender(); ksHud(0); }
    }
    const ksRestart = () => { ksNew(ksS.run && ksS.run.drill); ksS.inp.focus({ preventScroll: true }); };

    // Classes, labels and the best: everything that only changes with the state.
    function ksSync() {
        const S = ksS, st = S.st, run = S.run, h = S.el; if (!h) return;
        const drill = !!run.drill, code = run.mode === 'code', dk = drill ? run.drill.join(' · ') : '';
        h.classList.toggle('is-run', S.phase === 'run'); h.classList.toggle('is-done', S.phase === 'done'); h.classList.toggle('is-fin', !!run.end);
        h.classList.toggle('is-drill', drill); h.classList.toggle('is-code', code); h.classList.toggle('is-gh', !!S.curve); h.classList.toggle('is-menu', S.menu);
        if (S.menu) ksQ('.ks-menu').innerHTML = ksMenuHtml();
        h.querySelectorAll('[data-act^="mode:"]').forEach(b => b.setAttribute('aria-pressed', b.dataset.act === 'mode:' + st.mode));
        h.querySelectorAll('[data-act^="tier:"]').forEach(b => b.setAttribute('aria-pressed', b.dataset.act === 'tier:' + st.tier));
        h.querySelectorAll('[data-act="ghost"]').forEach(b => b.setAttribute('aria-pressed', st.gh));
        ksQ('.ks-dk').textContent = dk;
        const b = st.bests[ksBestKey(st.mode, st.tier)];
        ksQ('.ks-best b').textContent = b ? b.score.toLocaleString('en-US') : '—';
        ksQ('.ks-pick b').textContent = drill ? 'Drill · ' + dk : KS_MODES[st.mode] + ' · ' + KS_TIERS[st.tier].name;
        ksQ('.ks-pick i').textContent = drill ? '40 words · practice, no records' : KS_DESC[st.mode][st.tier][1] + (st.gh ? S.curve ? ' · ghost ready' : ' · no ghost on this text yet' : '');
        ksQ('.ks-fl').innerHTML = (code ? '<kbd>Enter</kbd>new line <kbd>Space</kbd>' : '<kbd>Space</kbd>') + 'next word';
        ksInfo(true); ksSyncScoreBtn();
    }
    // The line above the text: code names its snippet (changes once per snippet); text says how to move on.
    function ksInfo(force) {
        const S = ksS, run = S.run, el = S.info; if (!el) return;
        if (run.mode === 'code') { const n = run.W[Math.min(run.cur, run.W.length - 1)].n; if (force || n !== S.note) { S.note = n; el.textContent = '// ' + KS_CODE[run.tier][n][0]; } return; }
        if (force) el.textContent = (run.drill ? 'Drilling ' + run.drill.join(' · ') : run.end ? 'Finish 3 quotes' : '60 s') + ' · Space for the next word, not Enter';
    }
    // Compact menu: mode, difficulty (with what it is and how long it lasts), ghost, practice.
    function ksMenuHtml() {
        const st = ksS.st, w = ksWeak(st).map(x => x.k).join(' · '), row = (act, b, d, cls) => `<button type="button" class="ks-opt${cls || ''}" data-act="${act}"><i></i><span><b>${b}</b><em>${d}</em></span></button>`;
        return `<div class="ks-kh"><div><b>Keystorm</b><span>Pick what to type</span></div><button type="button" class="ks-b" data-act="menu:0" aria-label="Close">${ksSvg('x')}</button></div>` +
            `<div class="ks-seg" role="group" aria-label="Mode"><button type="button" data-act="mode:text">Text</button><button type="button" data-act="mode:code">Code</button></div>` +
            `<div class="ks-opts" role="group" aria-label="Difficulty">${Object.keys(KS_TIERS).map(t => row('tier:' + t, KS_TIERS[t].name, KS_DESC[st.mode][t].join(' · '))).join('')}</div>` +
            row('ghost', 'Ghost race', 'Race your best run on the same text', ' is-tg') +
            `<div class="ks-btns"><button type="button" class="ks-b" data-act="keys">${ksSvg('kb')}Weak keys</button><button type="button" class="ks-b is-p" data-act="drill"${w ? '' : ' disabled'}>${w ? 'Drill ' + w : 'Drill'}</button></div>`;
    }
    function ksMenu(on) { ksS.menu = on; if (!on) ksQ('.ks-menu').innerHTML = ''; ksSync(); }
    function ksSyncScoreBtn() {
        const S = ksS; if (!S.st || typeof updateGameScoreBtn !== 'function') return;
        const b = S.st.bests[ksBestKey(S.st.mode, S.st.tier)];
        updateGameScoreBtn('typist', S.res && S.res.valid ? S.res.score : null, b ? b.score : null);
    }
    const ksLbMode = () => ksS.st ? ksS.st.tier : 'normal';
    const ksLbDim = () => ksS.st ? ksS.st.mode : 'text';

    // ── Text window: measured once per layout, redrawn when the current word leaves its line ──
    function ksMeasure() {
        const S = ksS, t = S.txt; if (!t || !t.offsetWidth) return false;
        const p = document.createElement('span'); p.className = 'ks-probe'; p.textContent = '0123456789'.repeat(10); t.appendChild(p);
        const cw = p.offsetWidth / 100, lh = parseFloat(getComputedStyle(t).lineHeight) || 36; p.remove();
        // Rows fill the box: text 3–7, code at least 5 (most programs show whole).
        const n = Math.floor(t.clientHeight / lh), rows = S.run && S.run.mode === 'code' ? Math.max(5, n) : Math.max(3, Math.min(7, n));
        const cpl = Math.max(12, Math.floor(t.clientWidth / cw) - 1), ch = cpl !== S.cpl || Math.abs(cw - S.cw) > 0.01 || lh !== S.lh || rows !== S.rows;
        S.cw = cw; S.lh = lh; S.cpl = cpl; S.rows = rows;
        return ch;
    }
    const ksRows = () => ksS.rows;
    // Lines kept above the caret: text scrolls early; code stays put until 2 lines from the bottom.
    const ksKeep = () => ksS.run.mode === 'code' ? Math.max(2, ksS.rows - 3) : 1;
    function ksLineOf(w) { const s = ksS.starts; let lo = 0, hi = s.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (s[m] <= w) lo = m; else hi = m - 1; } return lo; }
    function ksRender() {
        const S = ksS, run = S.run, t = S.txt; if (!t || !run) return;
        S.starts = ksWrap(run.W, S.cpl);
        const rows = ksRows(), cur = ksLineOf(run.cur), keep = ksKeep();
        S.top = Math.max(0, Math.min(S.top, cur), cur - keep);
        let html = '';
        S.wEls = {};
        for (let l = S.top; l < S.top + rows && l < S.starts.length; l++) {
            const a = S.starts[l], b = l + 1 < S.starts.length ? S.starts[l + 1] : run.W.length;
            html += '<div class="ks-l">' + '<span class="ks-ind"></span>'.repeat(run.W[a].ind);
            for (let w = a; w < b; w++) html += (w > a ? ' ' : '') + `<span class="ks-w" data-w="${w}">` + ksWordState(run, w).map(c => `<i class="${c[1]}">${ksEsc(c[0])}</i>`).join('') + '</span>';
            html += (run.W[b - 1].nl ? '<span class="ks-nl">↵</span>' : '') + '</div>';
        }
        t.innerHTML = html + '<i class="ks-car"></i><i class="ks-gc"><b>PB</b></i>';
        t.querySelectorAll('.ks-w').forEach(e => { S.wEls[e.dataset.w] = e; });
        S.car = t.querySelector('.ks-car'); S.gc = t.querySelector('.ks-gc'); S.gcAt = null;
        ksCaret(); ksGhost();
    }
    // A word's letters: classes change, extras come and go.
    function ksPaint(w) {
        const el = ksS.wEls[w]; if (!el) return;
        const st = ksWordState(ksS.run, w);
        while (el.children.length > st.length) el.lastChild.remove();
        st.forEach((c, i) => {
            let e = el.children[i];
            if (!e) { e = document.createElement('i'); el.appendChild(e); }
            if (e.className !== c[1]) e.className = c[1];
            if (c[1] === 'x' && e.textContent !== c[0]) e.textContent = c[0];
        });
    }
    // Column of a word's first letter on its line: displayed widths (extras push the rest along).
    function ksCol(w) {
        const run = ksS.run, a = ksS.starts[ksLineOf(w)];
        let c = run.W[a].ind * 2;
        for (let i = a; i < w; i++) c += Math.max(run.W[i].t.length, (run.inp[i] || '').length) + 1;
        return c;
    }
    // x from the letter itself when it is drawn (a measured width drifts over a long word if the font settles late); else col × width.
    const ksXY = (row, col, w, k) => { const c = ksS.wEls[w] && ksS.wEls[w].children, n = c ? c.length : 0, x = !n ? col * ksS.cw : k < n ? c[k].offsetLeft : c[n - 1].offsetLeft + c[n - 1].offsetWidth; return `translate(${x.toFixed(1)}px,${(row * ksS.lh).toFixed(1)}px)`; };
    function ksCaret() {
        const S = ksS, run = S.run; if (!S.car) return;
        S.car.style.transform = ksXY(ksLineOf(run.cur) - S.top, ksCol(run.cur) + (run.inp[run.cur] || '').length, run.cur, (run.inp[run.cur] || '').length);
    }
    // The ghost reads its best run's characters at this moment and walks the same text.
    function ksGhost() {
        const S = ksS, run = S.run, gc = S.gc; if (!gc) return;
        if (!S.curve) { gc.style.opacity = '0'; return; }
        const W = run.W, cum = S.cum;
        while (cum.length <= W.length) cum.push(cum.length ? cum[cum.length - 1] + W[cum.length - 1].t.length + 1 : 0);
        const g = ksGhostAt(S.curve, S.phase === 'run' ? run.el : 0);
        let lo = 0, hi = W.length - 1;
        while (lo < hi) { const m = (lo + hi + 1) >> 1; if (cum[m] <= g) lo = m; else hi = m - 1; }
        const row = ksLineOf(lo) - S.top, at = row < 0 || row >= ksRows() ? null : ksXY(row, ksCol(lo) + Math.min(W[lo].t.length, Math.floor(g - cum[lo])), lo, Math.min(W[lo].t.length, Math.floor(g - cum[lo])));
        if (at === S.gcAt) return;
        S.gcAt = at; gc.style.opacity = at ? '' : '0'; if (at) gc.style.transform = at;
    }

    // ── Input ─────────────────────────────────────────────────────────
    function ksOnKey(e) {
        const S = ksS, now = performance.now(), k = e.key;
        if (!e.isTrusted || e.isComposing || e.altKey || e.metaKey) return;
        // A sheet over the text takes Esc and swallows typing, so no run starts behind it.
        if (S.menu || S.sheet) { if (k === 'Escape') { e.stopPropagation(); if (S.menu) ksMenu(false); else ksSheet(false); } if (k.length === 1 || k === 'Enter' || k === 'Backspace' || k === 'Escape') e.preventDefault(); return; }
        if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); ksRestart(); return; }
        if (k === 'Tab') { e.preventDefault(); S.tabAt = now; return; }
        if (k === 'Enter' && now - S.tabAt < 1000) { e.preventDefault(); S.tabAt = 0; ksRestart(); return; }
        if (e.ctrlKey && k !== 'Backspace') return;
        if (k.length !== 1 && k !== 'Enter' && k !== 'Backspace') return;
        e.preventDefault();
        if (S.phase === 'done' || S.paused) return;
        if (S.phase === 'ready') { if (k === 'Backspace' || k === 'Enter') return; S.phase = 'run'; S.run.t0 = now; S.run.lastAt = now; ksSync(); S.raf = requestAnimationFrame(ksLoop); }
        const run = S.run, ch = ksKey(run, e.ctrlKey ? 'Clear' : k, now);
        if (!ch) return;
        if (ksDone(run)) { run.el = now - run.t0; ksFinish(); return; }
        const cur = ksLineOf(run.cur);
        if (cur - S.top > ksKeep() || cur < S.top || run.W.length > S.starts[S.starts.length - 1] + 40) ksRender();
        else { ch.forEach(ksPaint); ksCaret(); }
        ksNum(S.n.acc, Math.round(ksAcc(run) * 100));
        if (run.mode === 'code') ksInfo();
    }
    // Focus: blurring a live run pauses the clock; focusing again resumes it.
    function ksFocus(on) {
        const S = ksS; if (!S.el) return;
        const now = performance.now(), live = S.phase === 'run';
        S.el.classList.toggle('is-blur', !on && S.phase !== 'done');
        if (!on) ksQ('.ks-focus span').textContent = (live ? 'Paused at ' + ksClock(S.run.end ? now - S.run.t0 : KS_SECS * 1000 - (now - S.run.t0)) + ' · k' : 'K') + 'eys reach the game only while it has focus';
        if (!live) return;
        if (!on && !S.paused) { S.paused = true; S.run.el = now - S.run.t0; if (S.raf) cancelAnimationFrame(S.raf); S.raf = 0; }
        if (on && S.paused) { S.paused = false; S.run.t0 = now - S.run.el; S.raf = requestAnimationFrame(ksLoop); }
    }
    const ksClock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

    function ksOnClick(e) {
        const b = e.target.closest('[data-act]'); if (!b) return;
        const S = ksS, st = S.st, [act, arg] = b.dataset.act.split(':');
        // In the menu: a tier is the last pick, so it closes it; mode and ghost keep it open.
        if (act === 'mode' || act === 'tier') { st[act] = arg; ksSave(st); ksNew(); if (act === 'tier' && S.menu) ksMenu(false); }
        else if (act === 'ghost') { st.gh = !st.gh; ksSave(st); ksNew(); }
        else if (act === 'menu') ksMenu(!arg && !S.menu);
        else if (act === 'restart') ksNew(S.res && S.res.drill);
        else if (act === 'again') ksNew(null, true);
        else if (act === 'undrill') ksNew();
        else if (act === 'drill') { const w = ksWeak(st).map(x => x.k); if (w.length) { if (S.menu) ksMenu(false); ksNew(w); } }
        else if (act === 'keys') { if (S.menu) ksMenu(false); ksSheet(true); }
        else if (act === 'back') ksSheet(false);
        else if (act === 'max') { ksToggleMax(); return; }
        if (S.inp) S.inp.focus({ preventScroll: true });   // keeps Esc working, sheets included
    }

    // ── Clock and HUD: live numbers are custom properties (counters), never text ──
    function ksLoop(ts) {
        const S = ksS, run = S.run; S.raf = 0;
        if (S.phase !== 'run' || S.paused) return;
        run.el = ts - run.t0;
        const sec = run.end ? Math.floor(run.el / 1000) : Math.min(KS_SECS, Math.floor(run.el / 1000));
        if (sec > S.lastSec) { S.lastSec = sec; ksSample(run, sec); ksHud(sec); }
        if (!run.end && run.el >= KS_SECS * 1000) { ksFinish(); return; }
        ksGhost();
        S.raf = requestAnimationFrame(ksLoop);
    }
    function ksHud(sec) {
        // A passage's clock counts up and its bar shows how much is typed; the 60 s stream counts down.
        const S = ksS, run = S.run, left = run.end ? sec : KS_SECS - sec, N = S.n, tm = N.time, net = run.net[sec] || 0;
        tm.style.setProperty('--m', Math.floor(left / 60)); tm.style.setProperty('--s', left % 60);
        N.bar.style.transform = `scaleX(${Math.min(1, run.end ? net / run.chars : sec / KS_SECS).toFixed(3)})`;
        const wpm = sec ? Math.round(ksWpm(net, sec * 1000)) : 0;
        ksNum(N.wpm, wpm); ksNum(N.acc, Math.round(ksAcc(run) * 100));
        S.el.classList.toggle('is-live', sec > 0);
        if (S.curve && sec) {
            const d = Math.round(ksWpm(net - ksGhostAt(S.curve, sec * 1000), sec * 1000));
            ksNum(N.gh, d); ksNum(N.gl, d);
            S.el.classList.toggle('is-behind', d < 0);
        }
    }

    // ── Results ───────────────────────────────────────────────────────
    function ksXp(fn) { const x0 = typeof userXP === 'object' && userXP ? userXP.totalXP || 0 : 0; try { fn(); } catch (_) {} return Math.max(0, (typeof userXP === 'object' && userXP ? userXP.totalXP || 0 : 0) - x0); }
    function ksFinish() {
        const S = ksS, run = S.run, st = S.st;
        if (S.raf) cancelAnimationFrame(S.raf); S.raf = 0;
        ksSample(run, run.end ? Math.ceil(run.el / 1000) : KS_SECS);
        const sm = ksSummary(run), rec = ksRecord(st, run, sm), gw = S.curve && !run.end ? Math.round(ksWpm(S.curve[KS_SECS] || 0, KS_SECS * 1000)) : null;
        const xp = rec.valid ? ksXp(() => awardGameXP('typist', { score: sm.score, wpm: sm.wpm, accuracy: sm.acc, tier: run.tier, mode: run.mode, isHighScore: rec.isBest })) : 0;
        S.res = Object.assign({ drill: run.drill, mode: run.mode, tier: run.tier, fin: !!run.end, xp, ghostW: gw, ghostMs: S.curve && run.end ? S.gms : null, ghostC: S.curve }, sm, rec);
        S.phase = 'done'; S.el.classList.remove('is-blur');
        if (typeof sfxTone === 'function') sfxTone(rec.isBest ? 1320 : 740, 220, 'triangle', 0.07);
        ksQ('.ks-res').innerHTML = ksResHtml(S.res);
        ksSync();
    }
    function ksChart(r, W, H, cls) {
        const N = Math.max(1, r.curve.length - 1, r.ghostC ? r.ghostC.length - 1 : 0), X = i => (W * 0.06 + i * (W * 0.94 - 4) / N).toFixed(1), wp = (c, i) => i ? ksWpm(c, i * 1000) : 0;
        const ys = r.curve.map(wp).slice(1), gs = r.ghostC ? r.ghostC.map(wp).slice(1) : [], hi = Math.min(300, Math.max(60, ...ys.slice(2), ...gs.slice(2)) * 1.1), lo = Math.min(...ys.slice(4), ...gs.slice(4), hi) * 0.8;
        const Y = v => (H - 6 - (Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo) * (H - 14)).toFixed(1), line = a => a.map((v, i) => X(i + 1) + ',' + Y(v)).join(' ');
        const g = [Math.ceil(lo / 20) * 20, Math.floor(hi / 20) * 20].filter((v, i, a) => v > lo && v < hi && a.indexOf(v) === i);
        return `<svg class="${cls}" viewBox="0 0 ${W} ${H}" role="img" aria-label="WPM each second, ending at ${r.wpm}">` +
            g.map(v => `<line x1="0" x2="${W}" y1="${Y(v)}" y2="${Y(v)}"/><text x="0" y="${Y(v) - 3}">${v}</text>`).join('') +
            (gs.length ? `<polyline class="g" points="${line(gs)}"/>` : '') + `<polyline class="y" points="${line(ys)}"/>` +
            r.errs.slice(1).map((n, i) => n ? `<circle cx="${X(i + 1)}" cy="${Y(ys[i])}" r="3.5"/>` : '').join('') + '</svg>';
    }
    function ksHeat(big) {
        const st = ksS.st, weak = ksWeak(st).map(x => x.k);
        return `<div class="ks-kb${big ? ' is-big' : ''}" role="img" aria-label="Keyboard heatmap${weak.length ? ': ' + weak.join(', ') + ' are missed most' : ''}">` +
            KS_ROWS.map((r, i) => `<div style="padding-left:${i * (big ? 16 : 10) + (i > 1 ? 12 : 0)}px">` + r.split('').map(k =>
                `<span class="${weak.includes(k) ? 'is-w' : ''}" style="--h:${Math.min(45, Math.round(ksMissRate(st, k) * 340))}%">${k}</span>`).join('') + '</div>').join('') + '</div>';
    }
    function ksResHtml(r) {
        const fmt = n => n.toLocaleString('en-US'), weak = ksWeak(ksS.st), wk = weak.map(x => x.k).join(' · ');
        const gd = r.ghostMs != null ? (r.ms - r.ghostMs) / 1000 : 0, gs = Math.abs(gd).toFixed(1);
        const gv = r.ghostMs != null ? gd <= 0 ? `<span class="is-ok">${ksSvg('ghost')}Finished ${gs} s ahead of your ghost</span>` : `<span class="is-bad">${ksSvg('ghost')}Ghost finished ${gs} s sooner</span>`
            : r.ghostW === null ? '' : r.wpm >= r.ghostW ? `<span class="is-ok">${ksSvg('ghost')}Beat your ghost by +${r.wpm - r.ghostW} wpm</span>` : `<span class="is-bad">${ksSvg('ghost')}Ghost won by ${r.ghostW - r.wpm} wpm</span>`;
        const tag = r.drill ? '<span class="ks-nb">Practice</span>' : !r.valid ? '<span class="ks-nb is-bad">Not saved</span>' : r.isBest ? '<span class="ks-nb is-ok">New best</span>' : '';
        const delta = r.drill || !r.valid ? '' : r.prev ? `<em class="${r.score >= r.prev ? 'is-ok' : ''}">${r.score >= r.prev ? '+' : '−'}${fmt(Math.abs(r.score - r.prev))} vs your best</em>` : '<em>First best set</em>';
        return `<div class="ks-rl"><div class="ks-rh"><span class="ks-chip">${r.drill ? 'Drill' : KS_MODES[r.mode] + ' · ' + KS_TIERS[r.tier].name} · ${r.fin ? (r.ms / 1000).toFixed(1) : KS_SECS} s</span>${tag}</div>` +
            `<div class="ks-score"><b>${fmt(r.score)}</b><i>pts</i>${delta}</div>` +
            `<div class="ks-t4">${[['WPM', r.wpm, 1], ['Accuracy', r.acc + '%'], ['Raw', r.raw], ['Consistency', r.cons + '%']].map(t => `<div${t[2] ? ' class="is-ink"' : ''}><span>${t[0]}</span><b>${t[1]}</b></div>`).join('')}</div>` +
            `<div class="ks-chars"><b>${r.chars[0]}</b> correct · <b>${r.chars[1]}</b> wrong · <b>${r.chars[2]}</b> extra · <b>${r.chars[3]}</b> missed</div>` +
            `<div class="ks-gv">${gv}${r.xp ? `<span class="ks-xp">+${r.xp} XP</span>` : ''}</div>` +
            `<div class="ks-btns"><button type="button" class="ks-b is-p" data-act="restart">${ksSvg('restart')}Restart</button>${r.drill ? '' : `<button type="button" class="ks-b" data-act="again">${ksSvg('ghost')}Same text</button>`}` +
            `<button type="button" class="ks-b is-cmp" data-act="keys">${ksSvg('kb')}Weak keys</button><button type="button" class="ks-b is-mx" data-act="drill"${weak.length ? '' : ' disabled'}>${weak.length ? 'Drill ' + wk : 'Drill: play more first'}</button></div></div>` +
            `<div class="ks-rr"><div class="ks-card ks-chart"><div class="ks-lg"><b>WPM each second</b><span class="y">You</span>${r.ghostC ? '<span class="g">Ghost</span>' : ''}<span class="e">Error</span></div>${ksChart(r, 346, 96, 'c-s')}${ksChart(r, 674, 220, 'c-m')}</div>` +
            `<div class="ks-card ks-heat"><div class="ks-lg"><b>Weak keys</b><span class="n">Miss rate per key, recent runs count most${wk ? ' · ' + wk + ' missed most' : ''}</span></div>${ksHeat(true)}</div></div>`;
    }
    // Compact: the weak-keys sheet over the results.
    function ksSheet(on) {
        const S = ksS, box = ksQ('.ks-keys'); S.el.classList.toggle('is-sheet', on); S.sheet = on;
        if (!on) { box.innerHTML = ''; return; }
        const weak = ksWeak(S.st);
        box.innerHTML = `<div class="ks-kh"><div><b>Weak keys</b><span>Miss rate per key, recent runs count most</span></div><button type="button" class="ks-b" data-act="back" aria-label="Close">${ksSvg('x')}</button></div>` + ksHeat(false) +
            `<div class="ks-leg">Miss rate <span>0%</span>${[0, 3, 6, 9, 12].map(p => `<i style="--h:${Math.round(p * 3.4)}%"></i>`).join('')}<span>12%+</span></div>` +
            (weak.length ? '<div class="ks-wl"><span class="ks-cap">Weakest three</span>' + weak.map(x => `<div><kbd>${x.k}</kbd><b>${Math.round(x.rate * 100)}% missed</b><i>${x.ms} ms avg</i></div>`).join('') + '</div>'
                : '<p class="ks-cap">Play a few runs to find your weak keys.</p>') +
            `<div class="ks-btns"><button type="button" class="ks-b is-p" data-act="drill"${weak.length ? '' : ' disabled'}>Drill ${weak.map(x => x.k).join(' · ')}</button><button type="button" class="ks-b" data-act="back">Back</button></div>`;
    }

    // ── Max: 1280 × 800, scaled to fit; the panel moves in whole and copies the widget's theme tokens ──
    function ksOnThemeChange() { ksSyncMaxTheme(); if (ksS.el && ksMeasure()) ksRender(); }
    function ksSyncMaxTheme() {
        const f = ksS.maxFrame, src = document.getElementById('total-time-summary'); if (!f || !src) return;
        const cs = getComputedStyle(src);
        KS_TOK.forEach(k => f.style.setProperty('--att-' + k, cs.getPropertyValue('--att-' + k)));
        f.classList.toggle('retro-theme', src.classList.contains('retro-theme'));
    }
    function ksFitMax() {
        const S = ksS; if (!S.maxFrame) return;
        const k = Math.min(1, (window.innerWidth - 32) / 1280, (window.innerHeight - 32) / 800);
        S.maxPanel.style.width = Math.round(1280 * k) + 'px'; S.maxPanel.style.height = Math.round(800 * k) + 'px';
        S.maxFrame.style.transform = 'scale(' + k + ')';
    }
    // The host's overlay fades in (0.3 s), and focus cannot land in a hidden element: retry until it sticks.
    function ksLayout(max) { const S = ksS, f = (n) => { S.inp.focus({ preventScroll: true }); if (document.activeElement !== S.inp && n < 12) setTimeout(f, 50, n + 1); }; if (S.menu) ksMenu(false); S.el.dataset.layout = max ? 'max' : 'compact'; S.max = max; ksMeasure(); ksRender(); f(0); }
    function ksBuildMax(panel) {
        const S = ksS;
        S.maxPanel = panel; S.maxFrame = document.createElement('div'); S.maxFrame.className = 'ks-max-frame';
        panel.appendChild(S.maxFrame); S.maxFrame.appendChild(S.el);
        ksSyncMaxTheme(); ksFitMax(); window.addEventListener('resize', ksFitMax); ksLayout(true);
    }
    function ksUnbuildMax() {
        const S = ksS;
        window.removeEventListener('resize', ksFitMax);
        if (S.root) S.root.appendChild(S.el);
        S.maxFrame = null; S.maxPanel = null; ksLayout(false);
    }
    function ksToggleMax() {
        if (!ksS.el || typeof toggleGameMaxModal !== 'function') return;
        ksS.max = toggleGameMaxModal({ canvasId: 'typist-root', title: 'Keystorm', panelClass: 'ks-max-panel', build: ksBuildMax, unbuild: ksUnbuildMax, onToggle: ksToggleMax });
    }
    // ═══ END KEYSTORM ENGINE ═══

    function initTetrisGame() {
        tetrisCanvas = document.getElementById('tetris-canvas');
        if (!tetrisCanvas) return;
        tetrisCtx = tetrisCanvas.getContext('2d');
        tetrisHighScore = loadTetrisHighScore();
        resetTetrisGame();
        document.addEventListener('keydown', handleTetrisKey);
    }

    function handleTetrisKey(e) {
        if (currentGame !== 'tetris' || !tetrisGameRunning || tetrisGameOver) return;
        switch (e.key) {
            case 'ArrowLeft':  e.preventDefault(); moveTetris(-1, 0); break;
            case 'ArrowRight': e.preventDefault(); moveTetris(1, 0); break;
            case 'ArrowDown':  e.preventDefault(); moveTetris(0, 1); break;
            case 'ArrowUp':    e.preventDefault(); rotateTetris(); break;
            case ' ':          e.preventDefault(); hardDropTetris(); break;
        }
    }

    function resetTetrisGame() {
        tetrisBoard = Array.from({ length: TETRIS_ROWS }, () => Array(TETRIS_COLS).fill(0));
        tetrisScore = 0;
        tetrisLines = 0;
        tetrisLevel = 1;
        tetrisGameRunning = false;
        tetrisGameOver = false;
        tetrisCurrentPiece = null;
        tetrisNextPiece = null;
        tetrisBag = []; // reset the 7-bag so each new game starts fresh
        if (tetrisAnimFrame) { cancelAnimationFrame(tetrisAnimFrame); tetrisAnimFrame = null; }
        updateTetrisScoreDisplay();
        if (tetrisCtx) drawTetrisFrame();
    }

    function startTetrisGame() {
        resetTetrisGame();
        tetrisNextPiece = spawnTetrisPiece();
        tetrisCurrentPiece = spawnTetrisPiece();
        tetrisGameRunning = true;
        tetrisLastDrop = performance.now();
        tetrisLastFrameMs = 0;
        tetrisLoop();
    }

    // 7-bag randomizer (modern Tetris standard): every 7 pieces holds exactly one of each shape,
    // so no long S/Z or I droughts. Plain Math.random() could deal 8+ S/Z with no possible opening.
    function spawnTetrisPiece() {
        if (tetrisBag.length === 0) {
            tetrisBag = [0, 1, 2, 3, 4, 5, 6];
            for (let i = tetrisBag.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [tetrisBag[i], tetrisBag[j]] = [tetrisBag[j], tetrisBag[i]];
            }
        }
        const p = TETRIS_PIECES[tetrisBag.pop()];
        return {
            shape: p.shape.map(r => [...r]),
            color: p.color,
            x: Math.floor((TETRIS_COLS - p.shape[0].length) / 2),
            y: 0
        };
    }

    function tetrisLoop(now) {
        if (!tetrisGameRunning) return;
        tetrisAnimFrame = requestAnimationFrame(tetrisLoop);
        if (!now) return; // first manual call has no timestamp

        // Timestamp-based drop interval, so frame-rate independent: 20 ms faster a level, floor 300 ms (level 31).
        const dropInterval = Math.max(300, 900 - (tetrisLevel - 1) * 20);
        if (now - tetrisLastDrop >= dropInterval) {
            if (!moveTetris(0, 1)) lockTetrisPiece();
            tetrisLastDrop = now;
        }

        // Render: capped by FPS setting
        const renderElapsed = now - tetrisLastFrameMs;
        if (renderElapsed < getFrameInterval()) return;
        tetrisLastFrameMs = now - (renderElapsed % getFrameInterval());
        drawTetrisFrame();
    }

    function moveTetris(dx, dy) {
        tetrisCurrentPiece.x += dx;
        tetrisCurrentPiece.y += dy;
        if (tetrisCollides()) {
            tetrisCurrentPiece.x -= dx;
            tetrisCurrentPiece.y -= dy;
            return false;
        }
        return true;
    }

    function rotateTetris() {
        const orig = tetrisCurrentPiece.shape;
        const rows = orig.length, cols = orig[0].length;
        const rotated = Array.from({ length: cols }, (_, c) => Array.from({ length: rows }, (_, r) => orig[rows - 1 - r][c]));
        const origShape = tetrisCurrentPiece.shape;
        tetrisCurrentPiece.shape = rotated;
        // Wall kick: try offsets
        const kicks = [0, -1, 1, -2, 2];
        for (const kick of kicks) {
            tetrisCurrentPiece.x += kick;
            if (!tetrisCollides()) return;
            tetrisCurrentPiece.x -= kick;
        }
        tetrisCurrentPiece.shape = origShape; // revert if all kicks fail
    }

    function hardDropTetris() {
        while (moveTetris(0, 1)) {}
        lockTetrisPiece();
    }

    function tetrisCollides() {
        const { shape, x, y } = tetrisCurrentPiece;
        for (let r = 0; r < shape.length; r++) {
            for (let c = 0; c < shape[r].length; c++) {
                if (!shape[r][c]) continue;
                const nx = x + c, ny = y + r;
                if (nx < 0 || nx >= TETRIS_COLS || ny >= TETRIS_ROWS) return true;
                if (ny >= 0 && tetrisBoard[ny][nx]) return true;
            }
        }
        return false;
    }

    function lockTetrisPiece() {
        const { shape, x, y, color } = tetrisCurrentPiece;
        for (let r = 0; r < shape.length; r++) {
            for (let c = 0; c < shape[r].length; c++) {
                if (!shape[r][c]) continue;
                const ny = y + r;
                if (ny < 0) { endTetrisGame(); return; }
                tetrisBoard[ny][x + c] = color;
            }
        }
        clearTetrisLines();
        tetrisCurrentPiece = tetrisNextPiece;
        tetrisNextPiece = spawnTetrisPiece();
        if (tetrisCollides()) { endTetrisGame(); return; }
        updateTetrisScoreDisplay();
    }

    function clearTetrisLines() {
        let cleared = 0;
        for (let r = TETRIS_ROWS - 1; r >= 0; r--) {
            if (tetrisBoard[r].every(c => c)) {
                tetrisBoard.splice(r, 1);
                tetrisBoard.unshift(Array(TETRIS_COLS).fill(0));
                cleared++;
                r++; // recheck same row index
            }
        }
        if (cleared > 0) {
            const pts = [0, 100, 300, 500, 800];
            tetrisScore += (pts[cleared] || 800) * tetrisLevel;
            tetrisLines += cleared;
            tetrisLevel = Math.floor(tetrisLines / 10) + 1;
        }
    }

    function endTetrisGame() {
        tetrisGameRunning = false;
        tetrisGameOver = true;
        if (tetrisAnimFrame) { cancelAnimationFrame(tetrisAnimFrame); tetrisAnimFrame = null; }
        const isHighScore = tetrisScore > tetrisHighScore;
        if (isHighScore) { tetrisHighScore = tetrisScore; saveTetrisHighScore(tetrisHighScore); }
        awardGameXP('tetris', { score: tetrisScore, lines: tetrisLines, level: tetrisLevel, isHighScore });
        updateTetrisScoreDisplay();
        drawTetrisFrame();
    }

    function drawTetrisFrame() {
        if (!tetrisCtx || !tetrisCanvas) return;
        const ctx = tetrisCtx;
        const cw = tetrisCanvas.width, ch = tetrisCanvas.height;
        const boardW = TETRIS_COLS * TETRIS_CELL; // 180px
        const boardH = TETRIS_ROWS * TETRIS_CELL; // 360px
        const offX = Math.floor((cw - boardW) / 2); // 94px — centers horizontally
        const offY = Math.floor((ch - boardH) / 2); // 4px — centers vertically

        ctx.fillStyle = '#0a0a1a';
        ctx.fillRect(0, 0, cw, ch);

        // Side gutter purple neon gradient glow
        const leftGrad = ctx.createLinearGradient(0, 0, offX, 0);
        leftGrad.addColorStop(0, 'rgba(124,58,237,0)');
        leftGrad.addColorStop(1, 'rgba(124,58,237,0.22)');
        ctx.fillStyle = leftGrad;
        ctx.fillRect(0, 0, offX, ch);

        const rightGrad = ctx.createLinearGradient(offX + boardW, 0, cw, 0);
        rightGrad.addColorStop(0, 'rgba(124,58,237,0.22)');
        rightGrad.addColorStop(1, 'rgba(124,58,237,0)');
        ctx.fillStyle = rightGrad;
        ctx.fillRect(offX + boardW, 0, cw - (offX + boardW), ch);

        ctx.save();
        ctx.shadowColor = '#7c3aed';
        ctx.shadowBlur = 20;
        ctx.strokeStyle = 'rgba(167,139,250,0.7)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(offX - 1, offY - 1, boardW + 2, boardH + 2);
        ctx.restore();

        // Grid lines (board area only)
        ctx.strokeStyle = 'rgba(255,255,255,0.05)';
        ctx.lineWidth = 0.5;
        for (let c = 0; c <= TETRIS_COLS; c++) {
            ctx.beginPath();
            ctx.moveTo(offX + c * TETRIS_CELL, offY);
            ctx.lineTo(offX + c * TETRIS_CELL, offY + boardH);
            ctx.stroke();
        }
        for (let r = 0; r <= TETRIS_ROWS; r++) {
            ctx.beginPath();
            ctx.moveTo(offX, offY + r * TETRIS_CELL);
            ctx.lineTo(offX + boardW, offY + r * TETRIS_CELL);
            ctx.stroke();
        }

        for (let r = 0; r < TETRIS_ROWS; r++) {
            for (let c = 0; c < TETRIS_COLS; c++) {
                if (tetrisBoard[r][c]) drawTetrisCell(ctx, offX, offY, c, r, tetrisBoard[r][c]);
            }
        }

        // Ghost piece: tinted fill + inner glow ring + 2px border stroke
        if (tetrisCurrentPiece && tetrisGameRunning) {
            const ghost = { ...tetrisCurrentPiece, shape: tetrisCurrentPiece.shape.map(row => [...row]) };
            while (true) {
                ghost.y++;
                const saved = tetrisCurrentPiece;
                tetrisCurrentPiece = ghost;
                const collided = tetrisCollides();
                tetrisCurrentPiece = saved;
                if (collided) { ghost.y--; break; }
            }
            const { shape, x, y, color } = ghost;
            for (let r = 0; r < shape.length; r++) {
                for (let c2 = 0; c2 < shape[r].length; c2++) {
                    if (!shape[r][c2]) continue;
                    const px = offX + (x + c2) * TETRIS_CELL + 1;
                    const py = offY + (y + r)  * TETRIS_CELL + 1;
                    const cs = TETRIS_CELL - 2;
                    // Layer 1 — piece-color tinted fill at ~16% opacity
                    ctx.fillStyle = color + '29';
                    ctx.fillRect(px, py, cs, cs);
                    // Layer 2 — inner glow ring at ~33% opacity (2px edges)
                    ctx.fillStyle = color + '54';
                    ctx.fillRect(px,          py,          cs, 2);
                    ctx.fillRect(px,          py + cs - 2, cs, 2);
                    ctx.fillRect(px,          py,          2,  cs);
                    ctx.fillRect(px + cs - 2, py,          2,  cs);
                    // Layer 3 — full-brightness colored border stroke
                    ctx.save();
                    ctx.strokeStyle = color;
                    ctx.lineWidth = 1.5;
                    ctx.strokeRect(px + 0.75, py + 0.75, cs - 1.5, cs - 1.5);
                    ctx.restore();
                }
            }
        }

        if (tetrisCurrentPiece) {
            const { shape, x, y, color } = tetrisCurrentPiece;
            for (let r = 0; r < shape.length; r++) {
                for (let c = 0; c < shape[r].length; c++) {
                    if (!shape[r][c]) continue;
                    drawTetrisCell(ctx, offX, offY, x + c, y + r, color);
                }
            }
        }

        // Next-piece preview (right gutter)
        if (tetrisNextPiece && tetrisGameRunning) {
            const gutterX = offX + boardW;        // 274
            const gutterW = cw - gutterX;          // 94
            const previewCell = 14;                // smaller than board cell (18)
            const previewW = 4 * previewCell;      // 56 (fits 4-wide I piece)
            const previewH = 4 * previewCell;      // 56
            const boxPad = 8;
            const boxX = gutterX + Math.floor((gutterW - previewW - boxPad * 2) / 2);
            const boxY = offY + 20;

            ctx.fillStyle = 'rgba(167,139,250,0.85)';
            ctx.font = 'bold 10px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('NEXT', boxX + (previewW + boxPad * 2) / 2, boxY - 6);

            ctx.fillStyle = 'rgba(20,15,40,0.7)';
            ctx.fillRect(boxX, boxY, previewW + boxPad * 2, previewH + boxPad * 2);
            ctx.save();
            ctx.shadowColor = '#7c3aed';
            ctx.shadowBlur = 8;
            ctx.strokeStyle = 'rgba(167,139,250,0.5)';
            ctx.lineWidth = 1;
            ctx.strokeRect(boxX, boxY, previewW + boxPad * 2, previewH + boxPad * 2);
            ctx.restore();

            const { shape, color } = tetrisNextPiece;
            const pieceW = shape[0].length * previewCell;
            const pieceH = shape.length * previewCell;
            const pieceOffX = boxX + boxPad + Math.floor((previewW - pieceW) / 2);
            const pieceOffY = boxY + boxPad + Math.floor((previewH - pieceH) / 2);
            for (let r = 0; r < shape.length; r++) {
                for (let c = 0; c < shape[r].length; c++) {
                    if (!shape[r][c]) continue;
                    const px = pieceOffX + c * previewCell;
                    const py = pieceOffY + r * previewCell;
                    const grad = ctx.createLinearGradient(px, py, px + previewCell, py + previewCell);
                    grad.addColorStop(0, color);
                    grad.addColorStop(1, shadeColor(color, -40));
                    ctx.fillStyle = grad;
                    ctx.fillRect(px + 1, py + 1, previewCell - 2, previewCell - 2);
                    ctx.fillStyle = 'rgba(255,255,255,0.3)';
                    ctx.fillRect(px + 2, py + 2, previewCell - 8, 2);
                }
            }
        }

        if (!tetrisGameRunning && !tetrisGameOver) {
            ctx.fillStyle = 'rgba(0,0,0,0.55)';
            ctx.fillRect(offX, offY, boardW, boardH);
            ctx.fillStyle = 'rgba(255,255,255,0.85)';
            ctx.font = 'bold 15px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('Click PLAY to start', cw / 2, ch / 2 - 10);
            ctx.font = '11px sans-serif';
            ctx.fillStyle = 'rgba(255,255,255,0.45)';
            ctx.fillText('← → Move  ↑ Rotate  ↓ Drop', cw / 2, ch / 2 + 12);
            ctx.fillText('Space = Hard Drop', cw / 2, ch / 2 + 28);
        }

        if (tetrisGameOver) {
            ctx.fillStyle = 'rgba(0,0,0,0.75)';
            ctx.fillRect(offX, offY, boardW, boardH);
            ctx.fillStyle = '#f55';
            ctx.font = 'bold 22px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('GAME OVER', cw / 2, ch / 2 - 30);
            ctx.fillStyle = '#fff';
            ctx.font = '14px sans-serif';
            ctx.fillText('Score: ' + tetrisScore, cw / 2, ch / 2);
            ctx.fillText('Lines: ' + tetrisLines + '  Lvl: ' + tetrisLevel, cw / 2, ch / 2 + 20);
            ctx.fillStyle = 'rgba(255,255,255,0.55)';
            ctx.fillText('Best: ' + tetrisHighScore, cw / 2, ch / 2 + 42);
        }
    }

    function drawTetrisCell(ctx, offX, offY, c, r, color) {
        const x = offX + c * TETRIS_CELL;
        const y = offY + r * TETRIS_CELL;
        const grad = ctx.createLinearGradient(x, y, x + TETRIS_CELL, y + TETRIS_CELL);
        grad.addColorStop(0, color);
        grad.addColorStop(1, shadeColor(color, -40));
        ctx.fillStyle = grad;
        ctx.fillRect(x + 1, y + 1, TETRIS_CELL - 2, TETRIS_CELL - 2);
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.fillRect(x + 2, y + 2, TETRIS_CELL - 8, 3);
    }

    function shadeColor(hex, amt) {
        const num = parseInt(hex.replace('#', ''), 16);
        const r = Math.min(255, Math.max(0, (num >> 16) + amt));
        const g = Math.min(255, Math.max(0, ((num >> 8) & 0xff) + amt));
        const b = Math.min(255, Math.max(0, (num & 0xff) + amt));
        return '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
    }

    function updateTetrisScoreDisplay() {
        const ls = document.getElementById('tetris-lines');
        const lv = document.getElementById('tetris-level');
        if (ls) ls.textContent = tetrisLines;
        if (lv) lv.textContent = tetrisLevel;
        updateGameScoreBtn('tetris', tetrisScore, tetrisHighScore);
    }

    function initPrayerCounter() {
        prayerCount = loadPrayerCount();
        updatePrayerDisplay();
    }

    function prayerIncrement() {
        if (prayerCount >= 999999) return;
        prayerCount++;
        savePrayerCount(prayerCount);
        updatePrayerDisplay();
        const btn = document.querySelector('.prayer-plus-btn');
        if (btn) {
            btn.classList.add('prayer-tap-flash');
            setTimeout(() => btn.classList.remove('prayer-tap-flash'), 150);
        }

        if (xpSystemReady && prayerCount >= 1000 && !userXP.achievements.includes('meditative')) {
            unlockAchievement('meditative');
        }
    }

    function prayerReset() {
        if (!confirm('Reset prayer counter to 0?')) return;
        prayerCount = 0;
        savePrayerCount(0);
        updatePrayerDisplay();
    }

    function updatePrayerDisplay() {
        const el = document.getElementById('prayer-count-display');
        if (el) el.textContent = String(prayerCount).padStart(6, '0');
        const hdr = document.getElementById('prayer-hdr-count');
        if (hdr) hdr.textContent = prayerCount;
    }

    // ═══ LUDO ENGINE — generated from ludo-dev/, do not edit here ═══
    // ═══════════════════════════════════════════════════════════════════
    // LUDO GAME (ludo-core: rules, ludo-ui: canvas, ludo-net: online tables and the menu)
    // ═══════════════════════════════════════════════════════════════════
    // 15×15 grid, 20px cells → a 300×300 board inside a 344×416 canvas, leaving 58px HUD strips top and bottom

    const LUDO_GRID       = 15;
    const LUDO_CELL       = 20;
    const LUDO_BOARD      = LUDO_GRID * LUDO_CELL;            // 300
    const LUDO_STRIP_H    = 58;                               // HUD strip, top and bottom
    const LUDO_CANVAS_W   = 344;
    const LUDO_CANVAS_H   = LUDO_BOARD + LUDO_STRIP_H * 2;    // 404
    const LUDO_BOARD_X    = (LUDO_CANVAS_W - LUDO_BOARD) / 2; // 34
    const LUDO_BOARD_Y    = LUDO_STRIP_H;

    const LUDO_TURN_CLOCK   = 20;    // seconds per turn
    const LUDO_DICE_MS      = 700;   // dice tumble
    const LUDO_HOP_MS       = 95;    // per square hopped
    const LUDO_AUTOPLAY_MS  = 420;   // pause before auto-playing a forced move
    const LUDO_PASS_MS      = 850;   // "no moves" banner dwell
    const LUDO_CPU_THINK_MS = 520;   // CPU hesitation, so it reads as deliberate

    // The 52-square shared ring, clockwise from Blue's start. 4→5, 17→18, 30→31 and 43→44 are diagonal steps.
    const LUDO_RING = (() => {
        const seg = (r0, c0, r1, c1) => {
            const dr = Math.sign(r1 - r0), dc = Math.sign(c1 - c0);
            const n  = Math.max(Math.abs(r1 - r0), Math.abs(c1 - c0));
            const out = [];
            for (let i = 0; i <= n; i++) out.push({ r: r0 + dr * i, c: c0 + dc * i });
            return out;
        };
        return [
            ...seg( 6,  1,  6,  5),   //  0–4   Blue start, right along the left arm
            ...seg( 5,  6,  0,  6),   //  5–10  up the top arm's left column
            ...seg( 0,  7,  0,  7),   //  11    Red's gate
            ...seg( 0,  8,  5,  8),   //  12–17 down the top arm's right column
            ...seg( 6,  9,  6, 14),   //  18–23 right along the right arm's top row
            ...seg( 7, 14,  7, 14),   //  24    Green's gate
            ...seg( 8, 14,  8,  9),   //  25–30 left along the right arm's bottom row
            ...seg( 9,  8, 14,  8),   //  31–36 down the bottom arm's right column
            ...seg(14,  7, 14,  7),   //  37    Yellow's gate
            ...seg(14,  6,  9,  6),   //  38–43 up the bottom arm's left column
            ...seg( 8,  5,  8,  0),   //  44–49 left along the left arm's bottom row
            ...seg( 7,  0,  7,  0),   //  50    Blue's gate
            ...seg( 6,  0,  6,  0),   //  51    last square before Blue's start
        ];
    })();

    // Turn order is clockwise; starts are 13 apart, so every colour walks 51 shared squares.
    const LUDO_COLORS = [
        {
            key: 'blue',  label: 'Blue',  hex: '#3a7fe0', deep: '#1d4f9f', lite: '#a9c9f7',
            startIndex: 0,
            quad:      { r0:  0, c0:  0, r1:  6, c1:  6 },
            basePanel: { r0:  1, c0:  1, r1:  5, c1:  5 },
            baseSlots: [{ r: 2, c: 2 }, { r: 2, c: 4 }, { r: 4, c: 2 }, { r: 4, c: 4 }],
            homeCol:   [{ r: 7, c: 1 }, { r: 7, c: 2 }, { r: 7, c: 3 }, { r: 7, c: 4 }, { r: 7, c: 5 }],
            apex:      [{ r: 6, c: 6 }, { r: 9, c: 6 }],   // left triangle
        },
        {
            key: 'red',   label: 'Red',   hex: '#e54b42', deep: '#a12a26', lite: '#f7b4ae',
            startIndex: 13,
            quad:      { r0:  0, c0:  9, r1:  6, c1: 15 },
            basePanel: { r0:  1, c0: 10, r1:  5, c1: 14 },
            baseSlots: [{ r: 2, c: 11 }, { r: 2, c: 13 }, { r: 4, c: 11 }, { r: 4, c: 13 }],
            homeCol:   [{ r: 1, c: 7 }, { r: 2, c: 7 }, { r: 3, c: 7 }, { r: 4, c: 7 }, { r: 5, c: 7 }],
            apex:      [{ r: 6, c: 6 }, { r: 6, c: 9 }],   // top triangle
        },
        {
            key: 'green', label: 'Green', hex: '#36a566', deep: '#1b6b3d', lite: '#a5dcbb',
            startIndex: 26,
            quad:      { r0:  9, c0:  9, r1: 15, c1: 15 },
            basePanel: { r0: 10, c0: 10, r1: 14, c1: 14 },
            baseSlots: [{ r: 11, c: 11 }, { r: 11, c: 13 }, { r: 13, c: 11 }, { r: 13, c: 13 }],
            homeCol:   [{ r: 7, c: 13 }, { r: 7, c: 12 }, { r: 7, c: 11 }, { r: 7, c: 10 }, { r: 7, c: 9 }],
            apex:      [{ r: 6, c: 9 }, { r: 9, c: 9 }],   // right triangle
        },
        {
            key: 'yellow', label: 'Yellow', hex: '#f3b92f', deep: '#b57b0c', lite: '#fbe2a0',
            startIndex: 39,
            quad:      { r0:  9, c0:  0, r1: 15, c1:  6 },
            basePanel: { r0: 10, c0:  1, r1: 14, c1:  5 },
            baseSlots: [{ r: 11, c: 2 }, { r: 11, c: 4 }, { r: 13, c: 2 }, { r: 13, c: 4 }],
            homeCol:   [{ r: 13, c: 7 }, { r: 12, c: 7 }, { r: 11, c: 7 }, { r: 10, c: 7 }, { r: 9, c: 7 }],
            apex:      [{ r: 9, c: 6 }, { r: 9, c: 9 }],   // bottom triangle
        },
    ];

    // 4 start squares + 4 ★ squares, each 8 past a start. No capture here.
    const LUDO_SAFE_RING = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

    // ringIndex → colour index, for the four coloured start squares.
    const LUDO_START_OWNER = (() => {
        const m = {};
        LUDO_COLORS.forEach((col, ci) => { m[col.startIndex] = ci; });
        return m;
    })();

    const LUDO_HOME_STEP = 56;   // 51 ring squares (0–50) + 5 home column (51–55) + centre

    // Dice accumulate before anything moves: a 6 buys another roll, up to three values to spend.
    const LUDO_MAX_DICE = 3;

    // ── State ──────────────────────────────────────────────────────────
    let ludoActive    = [0, 2];   // colour indices in play; default 2P diagonal
    let ludoTokens    = [];       // [{ ci, i, step, inBase, home }]
    let ludoTurn      = 0;        // index into ludoActive
    let ludoMessage   = '';
    let ludoCpuTier   = 'normal';
    let ludoMode      = 'cpu2';   // cpu2–4 | pvp2–4 | net
    let ludoRoom      = null;     // the online game being played (ludo-net.js)
    let ludoDebugRing = false;    // harness-only: overlay ring indices

    let ludoRoll       = 0;       // 0 = not rolled yet this turn
    let ludoSixStreak  = 0;       // consecutive 6s by the player to move
    let ludoGameOver   = false;
    let ludoPlacements = [];      // colour indices, in finishing order
    let ludoStats      = {};      // ci -> { captures, lost }

    // This turn's faces, and the last turn's (the HUD's dimmed dice).
    let ludoTurnRolls  = [];      // faces rolled so far this turn
    let ludoRecap      = null;    // { ci, faces } from the last completed turn

    // Values not yet spent, and whether a capture or a token home has earned a fresh sequence.
    let ludoPool       = [];
    let ludoTurnEarned = false;

    function ludoResetTokens() {
        ludoTokens = [];
        ludoStats  = {};
        ludoActive.forEach(ci => {
            ludoStats[ci] = { captures: 0, lost: 0 };
            for (let i = 0; i < 4; i++) {
                ludoTokens.push({ ci, i, step: -1, inBase: true, home: false });
            }
        });
        ludoRoll       = 0;
        ludoSixStreak  = 0;
        ludoGameOver   = false;
        ludoPlacements = [];
        ludoTurnRolls  = [];
        ludoRecap      = null;
        ludoPool       = [];
        ludoTurnEarned = false;
    }

    // ── Rules ──────────────────────────────────────────────────────────
    // ⚙️'s toggles, live mid-match; online, the host's rules for everyone.
    function ludoRules() {
        if (ludoRoom) return ludoRoom.rules;
        const P = (typeof userPreferences === 'object' && userPreferences) ? userPreferences : {};
        return {
            blocks:      P.ludoBlocks      !== false,
            // On: a block also seals the track. Off: hop over it, never land on it.
            blockPassing: P.ludoBlockPassing !== false,
            threeSixes:  P.ludoThreeSixes  !== false,
            exactHome:   P.ludoExactHome   !== false,
            freeRelease: P.ludoFreeRelease === true,
        };
    }

    function ludoRollDice() {
        return 1 + Math.floor(Math.random() * 6);
    }

    // Ring squares holding 2+ tokens of one other colour. Safe squares never block: a refilled start would wall the track.
    function ludoBlockRings(forCi) {
        const per = {};
        ludoTokens.forEach(t => {
            if (t.inBase || t.home || t.ci === forCi) return;
            const ri = ludoStepToRing(t.ci, t.step);
            if (ri < 0 || LUDO_SAFE_RING.has(ri)) return;
            const k = t.ci + ':' + ri;
            per[k] = (per[k] || 0) + 1;
        });
        const blocked = new Set();
        Object.keys(per).forEach(k => {
            if (per[k] >= 2) blocked.add(parseInt(k.split(':')[1], 10));
        });
        return blocked;
    }

    // Opponent tokens on the square `ci` lands on; none on a safe square or in a home column.
    function ludoCaptures(ci, to) {
        if (to > 50) return [];
        const ri = ludoStepToRing(ci, to);
        if (LUDO_SAFE_RING.has(ri)) return [];
        return ludoTokens.filter(t =>
            t.ci !== ci && !t.inBase && !t.home && ludoStepToRing(t.ci, t.step) === ri);
    }

    // Every move `ci` may legally make with `roll`. { token, from, to, release, captures, finishes }
    function ludoLegalMoves(ci, roll) {
        if (!roll) return [];
        const R = ludoRules();
        const blocked = R.blocks ? ludoBlockRings(ci) : new Set();
        const moves = [];

        ludoTokens.forEach(t => {
            if (t.ci !== ci || t.home) return;

            let to;
            if (t.inBase) {
                if (roll !== 6 && !R.freeRelease) return;
                to = 0;
            } else {
                to = t.step + roll;
                if (to > LUDO_HOME_STEP) {
                    if (R.exactHome) return;    // must land exactly on 56
                    to = LUDO_HOME_STEP;        // otherwise an overshoot still finishes
                }
                // A block bars passage too, unless jumping is allowed.
                if (R.blockPassing) {
                    for (let s = t.step + 1; s <= Math.min(to, 50); s++) {
                        if (blocked.has(ludoStepToRing(ci, s))) return;
                    }
                }
            }
            if (to <= 50 && blocked.has(ludoStepToRing(ci, to))) return;

            moves.push({
                token: t, from: t.inBase ? -1 : t.step, to,
                release:  !!t.inBase,
                captures: to === LUDO_HOME_STEP ? [] : ludoCaptures(ci, to),
                finishes: to === LUDO_HOME_STEP,
            });
        });
        return moves;
    }

    // Commits a move and returns what it earned. Does not advance the turn.
    function ludoApplyMove(move) {
        const t  = move.token;
        const ci = t.ci;

        t.inBase = false;
        t.step   = move.to;
        t.home   = move.to === LUDO_HOME_STEP;

        const caps = move.captures || [];
        caps.forEach(o => {
            o.inBase = true; o.step = -1; o.home = false;
            if (ludoStats[o.ci]) ludoStats[o.ci].lost++;
        });
        if (ludoStats[ci]) ludoStats[ci].captures += caps.length;

        // Record finishing order the first time a colour gets all four home.
        if (t.home && ludoTokensHome(ci) === 4 && ludoPlacements.indexOf(ci) === -1) {
            ludoPlacements.push(ci);
        }
        if (move.value) ludoConsumeValue(move.value);
        return { captured: caps.length, finished: t.home };
    }

    const ludoTokensHome = ci => ludoTokens.filter(t => t.ci === ci && t.home).length;

    // ── Dice pool ──────────────────────────────────────────────────────
    // Every legal (token, value) pair across the distinct unspent values.
    function ludoPoolMoves(ci) {
        const seen = {}, out = [];
        ludoPool.forEach(v => {
            if (seen[v]) return;
            seen[v] = true;
            ludoLegalMoves(ci, v).forEach(m => { m.value = v; out.push(m); });
        });
        return out;
    }

    // The unspent values this token could use (the die popover).
    function ludoValuesForToken(ci, token) {
        const out = [];
        ludoPoolMoves(ci).forEach(m => {
            if (m.token === token && out.indexOf(m.value) === -1) out.push(m.value);
        });
        return out.sort((a, b) => a - b);
    }

    function ludoConsumeValue(v) {
        const i = ludoPool.indexOf(v);
        if (i !== -1) ludoPool.splice(i, 1);
    }

    // Only a capture or a token reaching home buys a fresh sequence.
    function ludoEarnsAnotherRoll(result) {
        return !!(result && (result.captured > 0 || result.finished));
    }

    function ludoAdvanceTurn() {
        if (ludoActive.length && ludoTurnRolls.length) {
            ludoRecap = { ci: ludoActive[ludoTurn], faces: ludoTurnRolls.slice() };
        }
        ludoTurnRolls  = [];
        ludoPool       = [];
        ludoTurnEarned = false;

        ludoSixStreak = 0;
        ludoRoll = 0;
        if (ludoActive.length === 0) return;
        let guard = 0;
        do {
            ludoTurn = (ludoTurn + 1) % ludoActive.length;
        } while (ludoTokensHome(ludoActive[ludoTurn]) === 4 && ++guard < ludoActive.length);
    }

    // Over once only one player still has tokens to bring home.
    function ludoCheckGameOver() {
        const unfinished = ludoActive.filter(ci => ludoTokensHome(ci) < 4);
        if (ludoPlacements.length === 0) return false;
        return unfinished.length <= 1;
    }

    // ── Turn flow ──────────────────────────────────────────────────────
    // No animation here, so it runs headlessly: ludoRegisterRoll as the die settles, ludoFinishMove after the hop.

    // Banks the face → { rollAgain } a 6 · { voided } three sixes · { passed } nothing playable · { moves }.
    function ludoRegisterRoll(ci, roll) {
        const R = ludoRules();
        const done = (extra) => Object.assign(
            { voided: false, rollAgain: false, passed: false, moves: [] }, extra);

        ludoRoll = roll;
        ludoTurnRolls.push(roll);
        ludoSixStreak = roll === 6 ? ludoSixStreak + 1 : 0;

        // Three 6s in a row forfeit the whole sequence.
        if (R.threeSixes && ludoSixStreak >= 3) {
            ludoPool = [];
            ludoRoll = 0;
            ludoAdvanceTurn();
            return done({ voided: true });
        }

        ludoPool.push(roll);

        // A 6 buys another die rather than forcing an immediate move.
        if (roll === 6 && ludoPool.length < LUDO_MAX_DICE) {
            return done({ rollAgain: true });
        }

        const moves = ludoPoolMoves(ci);
        if (moves.length === 0) {
            ludoPool = [];
            ludoRoll = 0;
            ludoAdvanceTurn();
            return done({ passed: true });
        }
        return done({ moves });
    }

    // After a move: keep spending, a fresh sequence, or hand over.
    function ludoFinishMove(result) {
        if (ludoEarnsAnotherRoll(result)) ludoTurnEarned = true;

        if (ludoCheckGameOver()) {
            ludoGameOver = true;
            ludoPool = [];
            ludoRoll = 0;
            return { gameOver: true, continueTurn: false, extraRoll: false, moves: [] };
        }

        const moves = ludoPool.length ? ludoPoolMoves(ludoActive[ludoTurn]) : [];
        if (moves.length) {
            return { gameOver: false, continueTurn: true, extraRoll: false, moves };
        }

        // Pool spent, or whatever is left of it is unplayable.
        ludoPool = [];
        ludoRoll = 0;
        if (ludoTurnEarned) {
            ludoTurnEarned = false;
            ludoSixStreak  = 0;      // a captured-into sequence starts clean
            return { gameOver: false, continueTurn: false, extraRoll: true, moves: [] };
        }
        ludoAdvanceTurn();
        return { gameOver: false, continueTurn: false, extraRoll: false, moves: [] };
    }

    // ── Modes ──────────────────────────────────────────────────────────
    // <kind><players>: vs CPUs or sharing the screen. 2P is the diagonal pair, so neither starts closer.
    const LUDO_MODES = ['cpu2', 'cpu3', 'cpu4', 'pvp2', 'pvp3', 'pvp4'];
    const LUDO_MODE_COLORS = {};
    LUDO_MODES.forEach(m => { LUDO_MODE_COLORS[m] = { 2: [0, 2], 3: [0, 1, 2], 4: [0, 1, 2, 3] }[m[3]]; });
    const LUDO_MODE_LABEL = {
        cpu2: 'Vs CPU', cpu3: 'Vs 2 CPUs', cpu4: 'Vs 3 CPUs', pvp2: '2 Players', pvp3: '3 Players', pvp4: '4 Players', net: 'Online',
    };

    // Against CPUs the human is Blue.
    const LUDO_HUMAN_CI = 0;
    const ludoVsCPU = () => ludoMode.slice(0, 3) === 'cpu';
    const ludoIsCPUSeat = ci => ludoVsCPU() && ci !== LUDO_HUMAN_CI;

    function ludoSetMode(m) {
        if (LUDO_MODE_COLORS[m] === undefined) return;
        ludoMode   = m;
        ludoActive = LUDO_MODE_COLORS[m].slice();
        ludoTurn   = 0;
        ludoResetTokens();
    }

    // ── CPU ────────────────────────────────────────────────────────────
    // ⚙️ pins a tier; 'adaptive' follows the win rate. Locked at match start (ludoCpuTier).
    const LUDO_TIERS = ['easy', 'normal', 'hard'];
    function ludoDifficultyTier(rec) {
        const P = (typeof userPreferences === 'object' && userPreferences) ? userPreferences : {};
        if (LUDO_TIERS.indexOf(P.ludoDifficulty) !== -1) return P.ludoDifficulty;
        const wins = (rec && rec.wins) || 0, losses = (rec && rec.losses) || 0;
        const games = wins + losses;
        if (games < 5) return 'normal';        // too small a sample to judge
        const rate = wins / games;
        if (rate < 0.40) return 'easy';
        if (rate <= 0.65) return 'normal';
        return 'hard';
    }

    // Is ring square `ri` within one roll of an opponent that could still reach it?
    function ludoUnderThreat(ci, ri) {
        return ludoTokens.some(t => {
            if (t.ci === ci || t.inBase || t.home) return false;
            const ori = ludoStepToRing(t.ci, t.step);
            if (ori < 0) return false;
            const gap = (ri - ori + 52) % 52;
            if (gap < 1 || gap > 6) return false;
            return t.step + gap <= 50;
        });
    }

    function ludoScoreMove(ci, move, tier) {
        let s = 0;
        if (move.captures.length) s += 120 * move.captures.length;
        if (move.finishes)        s += 100;
        if (move.release)         s += 30;
        s += 0.4 * move.to;                       // general forward progress

        if (move.to <= 50) {
            const ri = ludoStepToRing(ci, move.to);
            if (LUDO_SAFE_RING.has(ri)) s += 45;
            const pairsUp = ludoTokens.some(t =>
                t.ci === ci && t !== move.token && !t.inBase && !t.home &&
                ludoStepToRing(t.ci, t.step) === ri);
            if (pairsUp) s += 35;                 // forms a block

            // Only 'hard' sees danger.
            if (tier === 'hard' && !LUDO_SAFE_RING.has(ri) && ludoUnderThreat(ci, ri)) {
                s -= 60;
            }
        }
        return s;
    }

    function ludoAIChooseMove(ci, moves, tier) {
        if (!moves || moves.length === 0) return null;
        if (moves.length === 1) return moves[0];
        if (tier === 'easy' && Math.random() < 0.70) {
            return moves[Math.floor(Math.random() * moves.length)];
        }
        let best = moves[0], bestScore = -Infinity;
        moves.forEach(m => {
            const s = ludoScoreMove(ci, m, tier);
            if (s > bestScore) { bestScore = s; best = m; }
        });
        return best;
    }

    // Finishers in order, then the rest by tokens home, then distance.
    function ludoStandings() {
        const rest = ludoActive
            .filter(ci => ludoPlacements.indexOf(ci) === -1)
            .map(ci => ({
                ci,
                home:  ludoTokensHome(ci),
                steps: ludoTokens.filter(t => t.ci === ci)
                                 .reduce((n, t) => n + Math.max(0, t.step), 0),
            }))
            .sort((a, b) => b.home - a.home || b.steps - a.steps)
            .map(x => x.ci);
        return ludoPlacements.concat(rest);
    }

    // ── Step → board cell ──────────────────────────────────────────────

    // Returns null at step 56 (the centre), which occupies no single cell.
    function ludoStepToCell(ci, step) {
        const col = LUDO_COLORS[ci];
        if (step < 0)   return null;                                   // still in base
        if (step <= 50) return LUDO_RING[(col.startIndex + step) % 52];
        if (step <= 55) return col.homeCol[step - 51];
        return null;                                                   // home
    }

    // step → ring index, or -1 off the shared ring (base, home column, home).
    function ludoStepToRing(ci, step) {
        if (step < 0 || step > 50) return -1;
        return (LUDO_COLORS[ci].startIndex + step) % 52;
    }

    // ═══════════════════════════════════════════════════════════════════
    // LUDO — presentation and interaction
    // ═══════════════════════════════════════════════════════════════════
    // Canvas-drawn, in fixed 344 × 416 space: a 58px strip of player chips and the dice, the
    // 300px board, another strip. Chips and dice sit on their quadrant's side (ludoSeat).

    // ── Board rotation ─────────────────────────────────────────────────
    // Quarter-turns, counter-clockwise. Coordinates rotate (ludoPointXY), never the model or the
    // canvas, so rules and glyphs are untouched. Online, your colour always sits bottom-left.
    function ludoRotation() {
        if (ludoRoom) return (ludoMe() + 1) % 4;
        const P = (typeof userPreferences === 'object' && userPreferences) ? userPreferences : {};
        const n = parseInt(P.ludoRotation, 10);
        return Number.isFinite(n) ? ((n % 4) + 4) % 4 : 0;
    }

    // Grid-line coordinates in [0, LUDO_GRID]: corners, cell centres (x.5) and base slots alike.
    function ludoRotateGrid(gr, gc) {
        const G = LUDO_GRID;
        switch (ludoRotation()) {
            case 1:  return { r: G - gc, c: gr };        // 90° CCW
            case 2:  return { r: G - gr, c: G - gc };    // 180°
            case 3:  return { r: gc,     c: G - gr };    // 90° CW
            default: return { r: gr,     c: gc };
        }
    }

    // The HUD slot a colour's chip belongs in, from where its quadrant ended up.
    function ludoSeat(ci) {
        const q = LUDO_COLORS[ci].quad;
        const p = ludoRotateGrid((q.r0 + q.r1) / 2, (q.c0 + q.c1) / 2);
        return { strip: p.r < LUDO_GRID / 2 ? 'top' : 'bottom', side: p.c < LUDO_GRID / 2 ? 'left' : 'right' };
    }

    // ── Interaction state ──────────────────────────────────────────────
    let ludoPhase      = 'idle';   // idle | awaitRoll | rolling | awaitMove | moving | over
    let ludoAnimFrame  = null;
    let ludoLastFrame  = 0;
    let ludoDiceFace   = 1;
    let ludoDiceTo     = 0;        // the face this tumble lands on
    let ludoDiceTurns  = [2, 2];   // and its turns about each axis
    let ludoDiceSpin   = 0;        // ms left of the tumble
    let ludoTurnLeft   = LUDO_TURN_CLOCK;
    let ludoLegal      = [];       // legal moves for the current roll
    let ludoHop        = null;     // { move, path, idx, t }
    let ludoPulse      = 0;        // drives markers, glows and the dice bob
    let ludoBanner     = null;     // { text, ttl, tone }
    let ludoPending    = null;     // { ms, fn } — loop-driven timer, see ludoAfter
    let ludoRenderPos  = new Map();// token -> drawn position, for hit-testing
    let ludoPopover    = null;     // { token } — which die to spend on that token
    let ludoAwarded    = false;    // endLudoGame idempotency guard
    let ludoStarted    = false;
    let ludoCanvasEl   = null;
    let ludoFx         = [];       // particles
    let ludoFly        = new Map();// captured token → { x, y, t } on its way back to base
    let ludoInk        = '255,255,255';   // the theme's text colour

    // Loop-driven, so cancelling the frame stops every timer too.
    function ludoAfter(ms, fn) { ludoPending = { ms, fn }; }
    function ludoClearPending() { ludoPending = null; }

    // ── Pixel geometry ─────────────────────────────────────────────────
    function ludoPointXY(r, c) {
        const p = ludoRotateGrid(r, c);
        return { x: LUDO_BOARD_X + p.c * LUDO_CELL, y: LUDO_BOARD_Y + p.r * LUDO_CELL };
    }
    function ludoCellCenter(r, c) {
        return ludoPointXY(r + 0.5, c + 0.5);
    }

    // The rect spanning grid lines [r0,r1] × [c0,c1], from both rotated corners.
    function ludoRectXY(r0, c0, r1, c1) {
        const a = ludoPointXY(r0, c0), b = ludoPointXY(r1, c1);
        return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
    }

    // Where token `i` of colour `ci` sits at any step, base (-1) and centre (56) included.
    function ludoPosForStep(ci, i, step) {
        const col = LUDO_COLORS[ci], mid = ludoPointXY(7.5, 7.5);
        if (step >= LUDO_HOME_STEP) {
            // A row across the wide end of its own triangle.
            const a = ludoPointXY((col.apex[0].r + col.apex[1].r) / 2, (col.apex[0].c + col.apex[1].c) / 2);
            const dx = (a.x - mid.x) / 30, dy = (a.y - mid.y) / 30, off = (i - 1.5) * 9;
            return { x: mid.x + dx * 21 - dy * off, y: mid.y + dy * 21 + dx * off };
        }
        if (step < 0) return ludoPointXY(col.baseSlots[i].r, col.baseSlots[i].c);
        const cell = ludoStepToCell(ci, step);
        return cell ? ludoCellCenter(cell.r, cell.c) : mid;
    }

    function ludoTokenXY(t) {
        return ludoPosForStep(t.ci, t.i, t.home ? LUDO_HOME_STEP : (t.inBase ? -1 : t.step));
    }

    // ── Colour ─────────────────────────────────────────────────────────
    function ludoMix(a, b, k) {
        const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), A = p(a), B = p(b);
        return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join('');
    }
    const ludoIsActive = ci => ludoActive.indexOf(ci) !== -1;
    const ludoCurrentCi = () => ludoActive[ludoTurn];
    // A colour's tones; a seat nobody plays fades into the board.
    function ludoTone(ci) {
        const c = LUDO_COLORS[ci], f = (h, k) => ludoMix(h, '#ddd3c0', k);
        return ludoIsActive(ci) ? c : { hex: f(c.hex, 0.78), deep: f(c.deep, 0.72), lite: f(c.lite, 0.7) };
    }

    function ludoRoundRect(ctx, x, y, w, h, r) {
        const k = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + k, y);
        ctx.arcTo(x + w, y,     x + w, y + h, k);
        ctx.arcTo(x + w, y + h, x,     y + h, k);
        ctx.arcTo(x,     y + h, x,     y,     k);
        ctx.arcTo(x,     y,     x + w, y,     k);
        ctx.closePath();
    }
    function ludoBox(ctx, x, y, w, h, r, fill) { ctx.fillStyle = fill; ludoRoundRect(ctx, x, y, w, h, r); ctx.fill(); }
    function ludoDot(ctx, x, y, r, fill) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); }
    function ludoFade(ctx, x0, y0, x1, y1, stops) {
        const g = ctx.createLinearGradient(x0, y0, x1, y1);
        stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
        return g;
    }

    // Tokens sharing a square spread apart; the last of them carries the count.
    function ludoComputeLayout() {
        const groups = new Map();
        ludoTokens.forEach(t => {
            const p = ludoTokenXY(t);
            const k = Math.round(p.x) + ':' + Math.round(p.y);
            if (!groups.has(k)) groups.set(k, []);
            groups.get(k).push({ t, p });
        });
        const pos = new Map();
        groups.forEach(list => {
            const n = list.length, spread = Math.min(7, 14 / n);
            list.forEach((entry, idx) => {
                const off = (idx - (n - 1) / 2) * spread;
                pos.set(entry.t, { x: entry.p.x + off, y: entry.p.y, scale: entry.t.home ? 0.6 : n > 1 ? 0.84 : 1, stack: n, idx });
            });
        });
        return pos;
    }

    // ── Board ──────────────────────────────────────────────────────────
    const LUDO_IVORY = '#f5eee0', LUDO_IVORY_EDGE = '#cbbd9f', LUDO_PAPER = '#fffdf8';

    // A raised tile: its edge shows along the bottom.
    function ludoDrawCell(ctx, r, c, fill, edge) {
        const q = ludoRectXY(r, c, r + 1, c + 1);
        ludoBox(ctx, q.x + 0.8, q.y + 0.8, q.w - 1.6, q.h - 1.6, 4, edge);
        ludoBox(ctx, q.x + 0.8, q.y + 0.8, q.w - 1.6, q.h - 3.2, 4, fill);
    }

    function ludoDrawStar(ctx, r, c, colour) {
        const p = ludoCellCenter(r, c), R = LUDO_CELL * 0.34;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
            const rad = i % 2 ? R * 0.46 : R, a = -Math.PI / 2 + i * Math.PI / 5;
            ctx[i ? 'lineTo' : 'moveTo'](p.x + Math.cos(a) * rad, p.y - 0.8 + Math.sin(a) * rad);
        }
        ctx.closePath();
        ctx.fillStyle = colour;
        ctx.fill();
    }

    // Each start square's arrow, its heading taken from the drawn squares so it turns with the board.
    function ludoDrawStartArrow(ctx, ci) {
        const at = LUDO_COLORS[ci].startIndex, cur = LUDO_RING[at], next = LUDO_RING[(at + 1) % 52];
        const p = ludoCellCenter(cur.r, cur.c), n = ludoCellCenter(next.r, next.c), L = LUDO_CELL * 0.28;
        ctx.save();
        ctx.translate(p.x, p.y - 0.8);
        ctx.rotate(Math.atan2(n.y - p.y, n.x - p.x));
        ctx.beginPath();
        ctx.moveTo(L, 0); ctx.lineTo(-L * 0.65, -L * 0.85); ctx.lineTo(-L * 0.2, 0); ctx.lineTo(-L * 0.65, L * 0.85);
        ctx.closePath();
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.restore();
    }

    // The still board, painted once per size, rotation and set of colours, then copied each frame.
    const ludoCache = { key: '', cv: null };
    function ludoDrawBoard(ctx) {
        const w = ludoCanvasEl ? ludoCanvasEl.width : 0;
        if (!w || typeof document === 'undefined' || !document.createElement) ludoPaintBoard(ctx);
        else {
            const key = [w, ludoRotation(), ludoActive.join('')].join('|');
            if (ludoCache.key !== key) {
                const cv = document.createElement('canvas'), s = w / LUDO_CANVAS_W;
                cv.width = w; cv.height = Math.round(LUDO_CANVAS_H * s);
                const g = cv.getContext('2d');
                g.setTransform(s, 0, 0, s, 0, 0);
                ludoPaintBoard(g);
                ludoCache.key = key; ludoCache.cv = cv;
            }
            ctx.drawImage(ludoCache.cv, 0, 0, LUDO_CANVAS_W, LUDO_CANVAS_H);
        }
        if (!ludoDebugRing) return;
        ctx.font = '8px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#c2185b';
        LUDO_RING.forEach((cell, idx) => { const p = ludoCellCenter(cell.r, cell.c); ctx.fillText(String(idx), p.x, p.y); });
    }

    function ludoPaintBoard(ctx) {
        const X = LUDO_BOARD_X, Y = LUDO_BOARD_Y, B = LUDO_BOARD, P = 8;
        // The slab and its recessed tray.
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.34)'; ctx.shadowBlur = 9; ctx.shadowOffsetY = 3;
        ludoBox(ctx, X - P, Y - P + 2, B + P * 2, B + P * 2, 18, LUDO_IVORY_EDGE);
        ctx.restore();
        ludoBox(ctx, X - P, Y - P, B + P * 2, B + P * 2, 18, LUDO_IVORY);
        ludoBox(ctx, X - 1.5, Y - 1.5, B + 3, B + 3, 13, '#d9ccb1');

        LUDO_COLORS.forEach((col, ci) => {
            const T = ludoTone(ci), q = ludoRectXY(col.quad.r0, col.quad.c0, col.quad.r1, col.quad.c1);
            const b = ludoRectXY(col.basePanel.r0, col.basePanel.c0, col.basePanel.r1, col.basePanel.c1);
            ludoBox(ctx, q.x + 0.8, q.y + 0.8, q.w - 1.6, q.h - 1.6, 12, T.deep);
            ludoBox(ctx, q.x + 0.8, q.y + 0.8, q.w - 1.6, q.h - 4.2, 12, ludoFade(ctx, 0, q.y, 0, q.y + q.h, [ludoMix(T.hex, '#ffffff', 0.1), T.hex, ludoMix(T.hex, T.deep, 0.25)]));
            // The yard is cut in: shaded along its top edge.
            ludoBox(ctx, b.x - 1, b.y - 2, b.w + 2, b.h + 3, 17, ludoMix(T.hex, T.deep, 0.75));
            ludoBox(ctx, b.x - 1, b.y + 0.5, b.w + 2, b.h + 1.5, 16, LUDO_PAPER);
            col.baseSlots.forEach(s => {
                const p = ludoPointXY(s.r, s.c);
                ludoDot(ctx, p.x, p.y, 11.5, ludoMix(T.lite, T.hex, 0.45));
                ludoDot(ctx, p.x, p.y + 1, 10.5, T.lite);
            });
            col.homeCol.forEach(cell => ludoDrawCell(ctx, cell.r, cell.c, T.hex, T.deep));
        });

        LUDO_RING.forEach((cell, idx) => {
            const owner = LUDO_START_OWNER[idx], T = owner === undefined ? null : ludoTone(owner);
            ludoDrawCell(ctx, cell.r, cell.c, T ? T.hex : LUDO_PAPER, T ? T.deep : LUDO_IVORY_EDGE);
        });
        LUDO_SAFE_RING.forEach(idx => {
            if (LUDO_START_OWNER[idx] === undefined) ludoDrawStar(ctx, LUDO_RING[idx].r, LUDO_RING[idx].c, '#b9a47a');
        });
        LUDO_COLORS.forEach((col, ci) => ludoDrawStartArrow(ctx, ci));

        // The centre: four triangles, each darkening toward the middle.
        const mid = ludoPointXY(7.5, 7.5), cr = ludoRectXY(6, 6, 9, 9);
        ludoBox(ctx, cr.x + 0.4, cr.y + 0.4, cr.w - 0.8, cr.h - 0.8, 3, LUDO_PAPER);
        LUDO_COLORS.forEach((col, ci) => {
            const T = ludoTone(ci), pt = v => { const p = ludoPointXY(v.r, v.c); return { x: p.x + (mid.x - p.x) * 0.055, y: p.y + (mid.y - p.y) * 0.055 }; };
            const a = pt(col.apex[0]), b = pt(col.apex[1]);
            ctx.beginPath();
            ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(mid.x, mid.y);
            ctx.closePath();
            ctx.fillStyle = ludoFade(ctx, (a.x + b.x) / 2, (a.y + b.y) / 2, mid.x, mid.y, [T.hex, ludoMix(T.hex, T.deep, 0.7)]);
            ctx.fill();
            ctx.strokeStyle = LUDO_PAPER; ctx.lineWidth = 1.4;
            ctx.stroke();
        });
    }

    // The yard of the player to move breathes a pale outline.
    function ludoDrawTurnGlow(ctx) {
        if (!ludoStarted || ludoPhase === 'over') return;
        const q = LUDO_COLORS[ludoCurrentCi()].quad, r = ludoRectXY(q.r0, q.c0, q.r1, q.c1);
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.62 + Math.sin(ludoPulse * 4) * 0.28).toFixed(3) + ')';
        ctx.lineWidth = 2.4;
        ludoRoundRect(ctx, r.x + 3.6, r.y + 3.6, r.w - 7.2, r.h - 8.6, 9.5);
        ctx.stroke();
    }

    // ── Tokens ─────────────────────────────────────────────────────────
    // A pawn standing on (x, y): R is its foot's half-width, `lift` how far it is off the board.
    function ludoDrawPawn(ctx, x, y, R, T, lift) {
        const up = lift || 0, k = Math.max(0.5, 1 - up / 40);
        ctx.beginPath();
        ctx.ellipse(x + up * 0.12, y + R * 0.7, R * 1.02 * k, R * 0.4 * k, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(48,34,12,' + (0.32 * k).toFixed(3) + ')';
        ctx.fill();
        y -= up;
        const body = () => {
            ctx.beginPath();
            ctx.moveTo(x - R * 0.86, y + R * 0.52);
            ctx.quadraticCurveTo(x - R * 0.3, y + R * 0.12, x - R * 0.27, y - R * 0.5);
            ctx.lineTo(x + R * 0.27, y - R * 0.5);
            ctx.quadraticCurveTo(x + R * 0.3, y + R * 0.12, x + R * 0.86, y + R * 0.52);
            ctx.quadraticCurveTo(x, y + R * 1.22, x - R * 0.86, y + R * 0.52);
            ctx.closePath();
        };
        const head = () => { ctx.beginPath(); ctx.arc(x, y - R * 0.86, R * 0.56, 0, Math.PI * 2); };
        // A white rim keeps it clear of its own colour's squares.
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.4, R * 0.3); ctx.lineJoin = 'round';
        body(); ctx.stroke(); head(); ctx.stroke();
        body(); ctx.fillStyle = ludoFade(ctx, x - R * 0.8, 0, x + R * 0.8, 0, [ludoMix(T.hex, T.lite, 0.45), T.hex, T.deep]); ctx.fill();
        ctx.beginPath(); ctx.ellipse(x, y - R * 0.42, R * 0.44, R * 0.15, 0, 0, Math.PI * 2);
        ctx.fillStyle = T.deep; ctx.fill();
        const g = ctx.createRadialGradient(x - R * 0.2, y - R * 1.06, R * 0.06, x, y - R * 0.86, R * 0.6);
        g.addColorStop(0, T.lite); g.addColorStop(0.45, T.hex); g.addColorStop(1, T.deep);
        head(); ctx.fillStyle = g; ctx.fill();
        ctx.beginPath(); ctx.ellipse(x - R * 0.2, y - R * 1.08, R * 0.15, R * 0.1, -0.6, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fill();
    }

    function ludoDrawToken(ctx, x, y, ci, opt) {
        const o = opt || {}, T = ludoTone(ci), R = LUDO_CELL * 0.39 * (o.scale || 1);
        ctx.save();
        if (o.ghost) {
            // Where a move lands: a dashed ring in the mover's colour.
            ludoDot(ctx, x, y - 0.8, R, 'rgba(255,255,255,0.7)');
            ctx.setLineDash([3.5, 2.5]);
            ctx.lineWidth = 1.8; ctx.strokeStyle = T.deep; ctx.stroke();
            ctx.setLineDash([]);
            ludoDot(ctx, x, y - 0.8, R * 0.34, T.hex);
            ctx.restore();
            return;
        }
        if (o.glow) {
            const g = 1.28 + Math.sin(ludoPulse * 5) * 0.12;
            ctx.beginPath(); ctx.ellipse(x, y + R * 0.55, R * g, R * g * 0.56, 0, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(255,196,41,0.55)'; ctx.fill();
            ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.3; ctx.stroke();
        }
        ludoDrawPawn(ctx, x, y, R, T, o.lift);
        if (o.stack > 1) {
            ludoDot(ctx, x + R * 0.95, y - R * 1.2, 4.6, '#ffffff');
            ludoDot(ctx, x + R * 0.95, y - R * 1.2, 3.9, '#2a2536');
            ctx.font = 'bold 6.5px system-ui, sans-serif';
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillStyle = '#ffffff';
            ctx.fillText(String(o.stack), x + R * 0.95, y - R * 1.2 + 0.4);
        }
        ctx.restore();
    }

    // ── Die-choice popover ─────────────────────────────────────────────
    // Which die to spend on the tapped token. The draw and the hit-test share this layout.
    const LUDO_POP_D   = 22;
    const LUDO_POP_GAP = 5;
    const LUDO_POP_PAD = 5;

    function ludoPopoverLayout() {
        if (!ludoPopover) return null;
        const values = ludoValuesForToken(ludoPopover.token.ci, ludoPopover.token);
        if (values.length < 2) return null;

        const n = values.length;
        const w = n * LUDO_POP_D + (n - 1) * LUDO_POP_GAP + LUDO_POP_PAD * 2;
        const h = LUDO_POP_D + LUDO_POP_PAD * 2;
        const p = ludoRenderPos.get(ludoPopover.token) || ludoTokenXY(ludoPopover.token);

        let y = p.y - LUDO_CELL - h;
        if (y < LUDO_BOARD_Y + 2) y = p.y + LUDO_CELL * 0.7;   // flip below near the top edge
        const x = Math.max(LUDO_BOARD_X + 2,
                  Math.min(p.x - w / 2, LUDO_BOARD_X + LUDO_BOARD - w - 2));

        return {
            x, y, w, h, values,
            cells: values.map((v, i) => ({
                value: v,
                x: x + LUDO_POP_PAD + i * (LUDO_POP_D + LUDO_POP_GAP) + LUDO_POP_D / 2,
                y: y + LUDO_POP_PAD + LUDO_POP_D / 2,
            })),
        };
    }

    function ludoDrawPopover(ctx) {
        const L = ludoPopoverLayout();
        if (!L) return;
        const anchor = ludoRenderPos.get(ludoPopover.token) || ludoTokenXY(ludoPopover.token);
        const below = L.y > anchor.y, ty = below ? L.y : L.y + L.h, tx = Math.max(L.x + 8, Math.min(anchor.x, L.x + L.w - 8));
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 8;
        ludoBox(ctx, L.x, L.y, L.w, L.h, 9, '#2a2536');
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.moveTo(tx - 5, ty); ctx.lineTo(tx + 5, ty); ctx.lineTo(tx, ty + (below ? -5 : 5));
        ctx.closePath();
        ctx.fill();
        L.cells.forEach(c => ludoDrawMiniDie(ctx, c.x, c.y, LUDO_POP_D, c.value, true));
        ctx.restore();
    }

    // Bouncing chevron over a token that can move.
    function ludoDrawMarker(ctx, x, y) {
        const yy = y - LUDO_CELL * 1.02 + Math.sin(ludoPulse * 6) * 1.8;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(x - 4.6, yy - 4); ctx.lineTo(x + 4.6, yy - 4); ctx.lineTo(x, yy + 2.6);
        ctx.closePath();
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#2a2536'; ctx.lineWidth = 2.4; ctx.stroke();
        ctx.fillStyle = '#ffc429'; ctx.fill();
        ctx.restore();
    }

    function ludoDrawTokens(ctx) {
        ludoRenderPos = ludoComputeLayout();
        const mine = ludoMine(ludoCurrentCi());

        // Destinations, while the choice is narrow: one value left, or a token already picked.
        if (ludoPhase === 'awaitMove') {
            const distinct = ludoPool.filter((v, i) => ludoPool.indexOf(v) === i).length;
            const ghosts = ludoPopover
                ? ludoLegal.filter(m => m.token === ludoPopover.token)
                : (distinct <= 1 && mine ? ludoLegal : []);
            ghosts.forEach(m => {
                const p = ludoPosForStep(m.token.ci, m.token.i, m.to);
                ludoDrawToken(ctx, p.x, p.y, m.token.ci, { ghost: true, scale: m.finishes ? 0.6 : 0.95 });
            });
        }

        // Back to front, so a pawn's head covers the square behind it.
        const hopTok = ludoHop && ludoHop.move.token;
        const can = t => ludoPhase === 'awaitMove' && ludoLegal.some(m => m.token === t);
        ludoTokens.filter(t => t !== hopTok && !ludoFly.has(t))
            .sort((a, b) => ludoRenderPos.get(a).y - ludoRenderPos.get(b).y)
            .forEach(t => {
                const p = ludoRenderPos.get(t);
                ludoDrawToken(ctx, p.x, p.y, t.ci, { scale: p.scale, stack: p.idx === p.stack - 1 ? p.stack : 1, glow: can(t) });
            });
        ludoFly.forEach((f, t) => {
            const p = ludoRenderPos.get(t), k = f.t / LUDO_FLY_MS, e = k * k * (3 - 2 * k);
            ludoDrawToken(ctx, f.x + (p.x - f.x) * e, f.y + (p.y - f.y) * e, t.ci, { lift: Math.sin(k * Math.PI) * 30 });
        });
        if (hopTok) {
            const p = ludoHopXY();
            ludoDrawToken(ctx, p.x, p.y, hopTok.ci, { scale: 1.08, lift: p.lift });
        }
        if (ludoPhase === 'awaitMove' && mine) {
            ludoTokens.filter(can).forEach(t => { const p = ludoRenderPos.get(t); ludoDrawMarker(ctx, p.x, p.y); });
        }
    }

    // Position mid-hop; `lift` is its height over the square.
    function ludoHopXY() {
        const h  = ludoHop, t = h.move.token;
        const fromStep = h.idx === 0 ? (h.move.release ? -1 : h.move.from) : h.path[h.idx - 1];
        const a = ludoPosForStep(t.ci, t.i, fromStep), b = ludoPosForStep(t.ci, t.i, h.path[h.idx]);
        const k = Math.min(1, h.t / LUDO_HOP_MS);
        return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, lift: Math.sin(k * Math.PI) * 8 };
    }

    // ── Effects ────────────────────────────────────────────────────────
    const LUDO_FLY_MS = 460;
    // No particles for reduced motion, or while an online game catches up.
    const ludoCalm = () => ludoNet.ff || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
    function ludoSfx(name, k) { if (typeof sfxPlay === 'function' && !ludoNet.ff) sfxPlay(name, k); }

    function ludoBurst(x, y, cols, n, pow) {
        if (ludoCalm()) return;
        for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2, v = pow * (0.35 + Math.random() * 0.65);
            ludoFx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - pow * 0.5, t: 0, ttl: 480 + Math.random() * 380, c: cols[i % cols.length], r: 1.3 + Math.random() * 1.7 });
        }
    }
    function ludoConfetti(cols) {
        if (ludoCalm()) return;
        for (let i = 0; i < 70; i++) {
            ludoFx.push({ x: LUDO_BOARD_X + Math.random() * LUDO_BOARD, y: LUDO_BOARD_Y - Math.random() * 90, vx: (Math.random() - 0.5) * 30, vy: 40 + Math.random() * 60,
                t: 0, ttl: 2600 + Math.random() * 900, c: cols[i % cols.length], r: 2 + Math.random() * 1.6, sq: Math.random() * 6 });
        }
    }
    function ludoStepFx(dt) {
        ludoFly.forEach((f, t) => { f.t += dt; if (f.t >= LUDO_FLY_MS) ludoFly.delete(t); });
        if (!ludoFx.length) return;
        const s = dt / 1000;
        ludoFx = ludoFx.filter(p => { p.t += dt; p.vy += (p.sq ? 26 : 210) * s; p.x += p.vx * s; p.y += p.vy * s; return p.t < p.ttl; });
    }
    function ludoDrawFx(ctx) {
        if (!ludoFx.length) return;
        ctx.save();
        ludoFx.forEach(p => {
            ctx.globalAlpha = Math.min(1, (p.ttl - p.t) / 260);
            if (p.sq) { ctx.fillStyle = p.c; const w = p.r * 2 * Math.abs(Math.cos(p.t / 130 + p.sq)); ctx.fillRect(p.x - w / 2, p.y - p.r, w, p.r * 1.7); }
            else ludoDot(ctx, p.x, p.y, p.r, p.c);
        });
        ctx.restore();
    }

    // ── Dice ───────────────────────────────────────────────────────────
    const LUDO_PIPS = {
        1: [[0, 0]],
        2: [[-1, -1], [1, 1]],
        3: [[-1, -1], [0, 0], [1, 1]],
        4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
        5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
        6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
    };
    // Each face's normal and its two in-plane axes (y down, z toward you); opposite faces add up to 7.
    const LUDO_CUBE = {
        1: [[0, 0, 1], [1, 0, 0], [0, 1, 0]],  6: [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
        2: [[0, -1, 0], [1, 0, 0], [0, 0, 1]], 5: [[0, 1, 0], [1, 0, 0], [0, 0, -1]],
        3: [[1, 0, 0], [0, 0, -1], [0, 1, 0]], 4: [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
    };
    // The turn about x and y that brings each face to the front.
    const LUDO_FACE_ROT = { 1: [0, 0], 6: [0, Math.PI], 2: [-Math.PI / 2, 0], 5: [Math.PI / 2, 0], 3: [0, -Math.PI / 2], 4: [0, Math.PI / 2] };
    const LUDO_DICE_TILT = [-0.27, -0.23];     // at rest it leans a little, so its top and one side show

    function ludoDrawPips(ctx, face, h, k) {
        (LUDO_PIPS[face] || []).forEach(p => ludoDot(ctx, p[0] * h * 0.52, p[1] * h * 0.52, h * k, '#2a2536'));
    }

    // A real cube: `spin` runs 1 → 0 through the tumble and ends exactly on the face.
    function ludoDrawDice(ctx, cx, cy, size, face, opts) {
        const o = opts || {}, k = o.spin || 0, e = k * k;
        const h = size / 2 * (o.glow ? 1 + Math.sin(ludoPulse * 4) * 0.05 : 1), rest = LUDO_FACE_ROT[face] || LUDO_FACE_ROT[1];
        const lift = Math.abs(Math.sin(k * Math.PI * 2.5)) * k * 12;
        const ax = rest[0] + e * ludoDiceTurns[0] * Math.PI * 2, ay = rest[1] + e * ludoDiceTurns[1] * Math.PI * 2;
        const rx = (v, a) => [v[0], v[1] * Math.cos(a) - v[2] * Math.sin(a), v[1] * Math.sin(a) + v[2] * Math.cos(a)];
        const ry = (v, a) => [v[0] * Math.cos(a) + v[2] * Math.sin(a), v[1], v[2] * Math.cos(a) - v[0] * Math.sin(a)];
        const turn = v => rx(ry(rx(ry(v, ay), ax), LUDO_DICE_TILT[1]), LUDO_DICE_TILT[0]);

        ctx.beginPath();
        ctx.ellipse(cx, cy + h * 1.12, h * (1.1 - lift * 0.03), h * 0.3, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0,0,0,' + (0.26 - lift * 0.012).toFixed(3) + ')';
        ctx.fill();
        cy -= lift;
        [1, 2, 3, 4, 5, 6].forEach(f => {
            const [n, u, v] = LUDO_CUBE[f].map(turn);
            if (n[2] < 0.03) return;
            // Lit from above, slightly left.
            const lit = Math.max(0, Math.min(1, 0.42 + n[2] * 0.4 - n[1] * 0.34 - n[0] * 0.12)), s = h * 0.92;
            ctx.save();
            ctx.transform(u[0], u[1], v[0], v[1], cx + n[0] * s, cy + n[1] * s);
            ludoBox(ctx, -s, -s, s * 2, s * 2, s * 0.16, ludoMix('#b9ad97', '#ffffff', lit * 0.75));
            ludoBox(ctx, -s * 0.96, -s * 0.96, s * 1.92, s * 1.92, s * 0.42, ludoMix('#cfc4ae', '#ffffff', lit));
            ludoDrawPips(ctx, f, s, f === 1 ? 0.27 : 0.19);
            ctx.restore();
        });
    }

    // The turn clock: a ring that runs down around the dice.
    function ludoDrawTurnRing(ctx, cx, cy, radius) {
        const frac = Math.max(0, ludoTurnLeft / LUDO_TURN_CLOCK), low = frac < 0.25;
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(' + ludoInk + ',0.14)';
        ctx.lineWidth = 2.6;
        ctx.stroke();
        if (ludoStarted) {
            ctx.beginPath();
            ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
            ctx.strokeStyle = low ? '#e5484d' : LUDO_COLORS[ludoCurrentCi()].hex;
            ctx.lineCap = 'round';
            ctx.stroke();
        }
        ctx.restore();
    }

    // ── HUD ────────────────────────────────────────────────────────────
    // 88 wide, so three recap dice fit between a chip and the dice's ring (centre ± 19).
    const LUDO_CHIP_W    = 88;
    const LUDO_CHIP_H    = 38;
    const LUDO_CHIP_PAD  = 6;
    const LUDO_RECAP_GAP = 6;
    const ludoChipX = side =>
        side === 'left' ? LUDO_CHIP_PAD : LUDO_CANVAS_W - LUDO_CHIP_W - LUDO_CHIP_PAD;

    // A seat's name: online the player's, else the CPU or the colour.
    function ludoName(ci, short) {
        if (ludoRoom) { const s = ludoRoom.seats[ludoActive.indexOf(ci)]; return s ? s.name : ''; }
        return !ludoIsCPUSeat(ci) ? LUDO_COLORS[ci].label : short || ludoActive.length < 3 ? 'CPU' : LUDO_COLORS[ci].label + ' CPU';
    }
    function ludoFit(ctx, text, w) {
        if (ctx.measureText(text).width <= w) return text;
        const a = Array.from(text);
        while (a.length > 1 && ctx.measureText(a.join('') + '…').width > w) a.pop();
        return a.join('') + '…';
    }

    // A chip's: the whole name, else the first word of it (a size down if need be), else cut.
    function ludoFitName(ctx, name, w) {
        const first = name.split(' ')[0];
        if (ctx.measureText(first).width > w) ctx.font = '600 10px system-ui, sans-serif';
        return ctx.measureText(name).width > w && ctx.measureText(first).width <= w ? first : ludoFit(ctx, name, w);
    }

    function ludoDrawChip(ctx, ci, x, y, isCurrent) {
        const col  = LUDO_COLORS[ci], home = ludoTokensHome(ci), cy = y + LUDO_CHIP_H / 2;
        const seat = ludoRoom ? ludoRoom.seats[ludoActive.indexOf(ci)] : null, gone = seat && seat.state === 'away';
        ludoBox(ctx, x, y, LUDO_CHIP_W, LUDO_CHIP_H, 12, 'rgba(' + ludoInk + (isCurrent ? ',0.12)' : ',0.05)'));
        if (isCurrent) {
            ctx.strokeStyle = col.hex; ctx.lineWidth = 1.8;
            ludoRoundRect(ctx, x + 0.9, y + 0.9, LUDO_CHIP_W - 1.8, LUDO_CHIP_H - 1.8, 11);
            ctx.stroke();
        }
        ludoDrawPawn(ctx, x + 14, cy + 3.5, 8, col);

        ctx.font = (isCurrent ? 'bold ' : '600 ') + '11px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = 'rgba(' + ludoInk + (isCurrent ? ',1)' : ',0.72)');
        const name = ludoFitName(ctx, ludoName(ci, true), LUDO_CHIP_W - 31), tag = seat ? '' : ludoIsCPUSeat(ci) ? ludoCpuTier : '';
        ctx.fillText(name, x + 27, cy - 1.5);
        if (tag) {
            const nameW = ctx.measureText(name).width;
            ctx.font = '8px system-ui, sans-serif';
            ctx.fillStyle = 'rgba(' + ludoInk + ',0.6)';
            ctx.fillText(ludoFit(ctx, tag, LUDO_CHIP_W - 36 - nameW), x + 27 + nameW + 4, cy - 1.5);
        }
        if (gone) {
            ctx.font = '8.5px system-ui, sans-serif';
            ctx.fillStyle = 'rgba(' + ludoInk + ',0.7)';
            ctx.fillText(ludoFit(ctx, 'reconnecting…', LUDO_CHIP_W - 32), x + 27, cy + 11);
            return;
        }
        for (let k = 0; k < 4; k++) ludoDot(ctx, x + 30.5 + k * 9, cy + 8.5, 3.1, k < home ? col.hex : 'rgba(' + ludoInk + ',0.2)');
    }

    // The unspent pool (bright), and the recap (dimmed).
    function ludoDrawMiniDie(ctx, cx, cy, size, face, bright) {
        const half = size / 2;
        ctx.save();
        ctx.globalAlpha = bright ? 1 : 0.7;
        ludoBox(ctx, cx - half, cy - half, size, size, size * 0.26, bright ? '#c9bda6' : '#aba493');
        ludoBox(ctx, cx - half, cy - half, size, size - 1.2, size * 0.26, bright ? '#ffffff' : '#e3dccd');
        if (bright) { ctx.strokeStyle = '#ffc429'; ctx.lineWidth = 1.4; ludoRoundRect(ctx, cx - half, cy - half, size, size, size * 0.26); ctx.stroke(); }
        ctx.translate(cx, cy - 0.5);
        ludoDrawPips(ctx, face, half, 0.22);
        ctx.restore();
    }

    // A row of small dice beside a seat's chip.
    function ludoDrawDiceRow(ctx, ci, strip, faces, bright) {
        const seat = ludoSeat(ci);
        if (seat.strip !== strip) return;
        const D = faces.length <= 3 ? 15 : 11, GAP = 2, w = faces.length * D + (faces.length - 1) * GAP;   // <= 50
        const cy = (strip === 'top' ? 0 : LUDO_CANVAS_H - LUDO_STRIP_H) + LUDO_STRIP_H / 2;
        const x0 = seat.side === 'left'
            ? ludoChipX('left') + LUDO_CHIP_W + LUDO_RECAP_GAP
            : ludoChipX('right') - LUDO_RECAP_GAP - w;
        faces.forEach((f, k) => ludoDrawMiniDie(ctx, x0 + k * (D + GAP) + D / 2, cy, D, f, bright));
    }

    function ludoDrawHud(ctx) {
        const cur = ludoCurrentCi(), over = ludoPhase === 'over', curStrip = over ? null : ludoSeat(cur).strip;
        ['top', 'bottom'].forEach(strip => {
            const y0 = strip === 'top' ? 0 : LUDO_CANVAS_H - LUDO_STRIP_H;
            ludoActive.forEach(ci => {
                const seat = ludoSeat(ci);
                if (seat.strip === strip) ludoDrawChip(ctx, ci, ludoChipX(seat.side), y0 + (LUDO_STRIP_H - LUDO_CHIP_H) / 2, ci === cur && !over);
            });
            if (ludoRecap && ludoRecap.faces.length && ludoIsActive(ludoRecap.ci)) ludoDrawDiceRow(ctx, ludoRecap.ci, strip, ludoRecap.faces.slice(-4), false);
            if (ludoStarted && !over && ludoPool.length) ludoDrawDiceRow(ctx, cur, strip, ludoPool, true);
            if (strip === curStrip) {
                const cx = LUDO_CANVAS_W / 2, cy = y0 + LUDO_STRIP_H / 2;
                ludoDrawTurnRing(ctx, cx, cy, 18.5);
                ludoDrawDice(ctx, cx, cy, 21, ludoPhase === 'rolling' ? ludoDiceTo : ludoDiceFace, {
                    glow: ludoPhase === 'awaitRoll' && ludoMine(cur),
                    spin: ludoPhase === 'rolling' ? ludoDiceSpin / LUDO_DICE_MS : 0,
                });
            }
        });
        // Online: what each player just said, by their chip.
        ludoActive.forEach(ci => {
            const said = ludoRoom && ludoNet.said[ci];
            if (!said || Date.now() - said.at > 4000) return;
            const seat = ludoSeat(ci), top = seat.strip === 'top';
            ctx.font = '600 12px system-ui, sans-serif';
            const text = ludoFit(ctx, said.text, LUDO_CANVAS_W / 2 - 32), w = ctx.measureText(text).width + 18, x = seat.side === 'left' ? 10 : LUDO_CANVAS_W - 10 - w, y = top ? LUDO_STRIP_H - 6 : LUDO_CANVAS_H - LUDO_STRIP_H - 18;
            ctx.save();
            ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 6;
            ludoBox(ctx, x, y, w, 24, 12, '#ffffff');
            ctx.restore();
            ctx.fillStyle = '#2a2536'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(text, x + w / 2, y + 12.5);
        });
    }

    function ludoDrawBanner(ctx) {
        if (!ludoBanner) return;
        ctx.save();
        ctx.globalAlpha = Math.min(1, ludoBanner.ttl / 260);
        ctx.font = 'bold 13px system-ui, sans-serif';
        const text = ludoFit(ctx, ludoBanner.text, LUDO_CANVAS_W - 60), w = ctx.measureText(text).width + 32, x = (LUDO_CANVAS_W - w) / 2, y = LUDO_CANVAS_H / 2 - 17;
        ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 2;
        ludoBox(ctx, x, y, w, 34, 17, ludoBanner.tone === 'bad' ? '#a12a26' : ludoBanner.tone === 'good' ? '#1b6b3d' : '#2a2536');
        ctx.shadowColor = 'transparent';
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, LUDO_CANVAS_W / 2, y + 17.5);
        ctx.restore();
    }

    // A card over the dimmed board: the start screen and the standings.
    function ludoCard(ctx, w, h) {
        const x = (LUDO_CANVAS_W - w) / 2, y = LUDO_BOARD_Y + (LUDO_BOARD - h) / 2;
        ludoBox(ctx, LUDO_BOARD_X - 8, LUDO_BOARD_Y - 8, LUDO_BOARD + 16, LUDO_BOARD + 18, 18, 'rgba(28,23,40,0.55)');
        ludoBox(ctx, x, y + 2, w, h, 16, LUDO_IVORY_EDGE);
        ludoBox(ctx, x, y, w, h, 16, LUDO_PAPER);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        return { x, y };
    }

    function ludoDrawIdle(ctx) {
        if (ludoStarted) return;
        ctx.save();
        const { y } = ludoCard(ctx, 184, 92), cx = LUDO_CANVAS_W / 2;
        LUDO_COLORS.forEach((c, i) => { if (ludoIsActive(i)) ludoDrawPawn(ctx, cx + (ludoActive.indexOf(i) - (ludoActive.length - 1) / 2) * 24, y + 27, 8.5, c); });
        ctx.fillStyle = '#2a2536';
        ctx.font = 'bold 15px system-ui, sans-serif';
        ctx.fillText(LUDO_MODE_LABEL[ludoMode], cx, y + 52);
        ctx.font = '11.5px system-ui, sans-serif';
        ctx.fillStyle = '#6b6353';
        ctx.fillText('Tap the board to play', cx, y + 72);
        ctx.restore();
    }

    function ludoDrawGameOver(ctx) {
        if (ludoPhase !== 'over') return;
        const order = ludoStandings(), w = 212, h = 72 + order.length * 24;
        ctx.save();
        const { x, y } = ludoCard(ctx, w, h);
        ctx.font = 'bold 15px system-ui, sans-serif';
        ctx.fillStyle = '#2a2536';
        ludoIconText(ctx, 'trophy', ludoFit(ctx, ludoName(order[0]), 120) + ' wins', x + w / 2, y + 24, 18);
        order.forEach((ci, k) => {
            const ry = y + 53 + k * 24;
            if (ludoMine(ci) && (ludoRoom || ludoVsCPU())) ludoBox(ctx, x + 10, ry - 11, w - 20, 22, 8, LUDO_IVORY);
            ludoDrawPawn(ctx, x + 40, ry + 2.5, 6.5, LUDO_COLORS[ci]);
            ctx.font = '600 11.5px system-ui, sans-serif';
            ctx.textAlign = 'left';
            ctx.fillStyle = '#6b6353';
            ctx.fillText(String(k + 1), x + 19, ry);
            ctx.fillStyle = '#2a2536';
            const at = ludoTokensHome(ci) + '/4 home';
            ctx.fillText(ludoFit(ctx, ludoName(ci), w - 80 - ctx.measureText(at).width), x + 54, ry);
            ctx.textAlign = 'right';
            ctx.fillStyle = '#6b6353';
            ctx.fillText(at, x + w - 18, ry);
        });
        ctx.textAlign = 'center';
        ctx.font = '11.5px system-ui, sans-serif';
        ctx.fillStyle = '#6b6353';
        ctx.fillText(ludoFit(ctx, ludoNetAgainText() || 'Tap to play again', w - 28), x + w / 2, y + h - 17);
        ctx.restore();
    }

    function ludoRender() {
        const canvas = ludoCanvasEl || document.getElementById('ludo-canvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');

        // Drawn in 344×416 space; the backing store (2×, or 4× in Max) sets the scale.
        const s = (canvas.width || LUDO_CANVAS_W) / LUDO_CANVAS_W;
        ctx.setTransform(s, 0, 0, s, 0, 0);

        ctx.clearRect(0, 0, LUDO_CANVAS_W, LUDO_CANVAS_H);
        ludoDrawBoard(ctx);
        ludoDrawTurnGlow(ctx);
        ludoDrawTokens(ctx);
        ludoDrawPopover(ctx);
        ludoDrawHud(ctx);
        ludoDrawIdle(ctx);
        ludoDrawGameOver(ctx);
        ludoDrawFx(ctx);
        ludoDrawBanner(ctx);
    }

    // ── Turn orchestration ─────────────────────────────────────────────
    function ludoSay(text, tone, ms) {
        ludoBanner = { text, tone: tone || 'info', ttl: ms || 900 };
    }

    // Starts a turn, or a follow-up roll after a 6 or a capture.
    function ludoBeginTurn() {
        if (ludoPhase === 'over') return;
        ludoPhase    = 'awaitRoll';
        ludoTurnLeft = LUDO_TURN_CLOCK;
        ludoLegal    = [];
        ludoHop      = null;
        ludoPopover  = null;
        updateLudoScoreboard();
        if (ludoIsCPUSeat(ludoCurrentCi())) ludoAfter(LUDO_CPU_THINK_MS, () => ludoDoRoll());
    }

    // The CPU spends the pool greedily; a player's only option is played for them (online, on every tab).
    function ludoAwaitMove(moves) {
        ludoLegal   = moves;
        ludoPhase   = 'awaitMove';
        ludoPopover = null;

        const ci = ludoCurrentCi();
        if (ludoIsCPUSeat(ci)) {
            ludoAfter(LUDO_CPU_THINK_MS, () => {
                const m = ludoAIChooseMove(ci, ludoLegal, ludoCpuTier);
                if (m) ludoPlayMove(m);
            });
        } else if (ludoLegal.length === 1) {
            ludoAfter(LUDO_AUTOPLAY_MS, () => {
                if (ludoPhase === 'awaitMove' && ludoLegal.length === 1) ludoPlayMove(ludoLegal[0]);
            });
        }
    }

    // `face`: online, the server's roll.
    function ludoDoRoll(face) {
        if (ludoPhase !== 'awaitRoll') return;
        ludoDiceTo = face || ludoRollDice();
        ludoDiceTurns = [1, 2].map(() => (Math.random() < 0.5 ? -1 : 1) * (1 + Math.floor(Math.random() * 2)));
        ludoSfx('dice');
        ludoRecap = null;                 // last turn's dice clear as the new roll starts
        ludoPhase = 'rolling';
        ludoDiceSpin = LUDO_DICE_MS;
    }

    function ludoSettleRoll() {
        const ci = ludoCurrentCi();
        ludoDiceFace = ludoDiceTo || ludoRollDice();
        ludoDiceTo = 0;
        if (!ludoRoom) ludoLogRoll(ci, ludoDiceFace);          // audit trail; see ludoDiceStats
        const res = ludoRegisterRoll(ci, ludoDiceFace);

        if (res.voided) {
            ludoSfx('foul');
            ludoSay('Three sixes — turn lost', 'bad', LUDO_PASS_MS);
            ludoAfter(LUDO_PASS_MS, ludoBeginTurn);
            return;
        }
        // A 6 banks a die and hands the dice straight back.
        if (res.rollAgain) {
            ludoSay('Six — roll again', 'good', 700);
            ludoBeginTurn();
            return;
        }
        if (res.passed) {
            const stuck = ludoTokens.filter(t => t.ci === ci).every(t => t.inBase || t.home);
            // The turn has already passed, so its faces are in the recap.
            const faces = (ludoRecap && ludoRecap.ci === ci && ludoRecap.faces.length)
                ? ludoRecap.faces : [ludoDiceFace];
            const rolled = faces.slice(-LUDO_MAX_DICE).join(', ');
            ludoSay(stuck && ludoDiceFace !== 6
                ? `Rolled ${rolled} — need a 6`
                : `Rolled ${rolled} — no moves`, 'info', LUDO_PASS_MS);
            ludoAfter(LUDO_PASS_MS, ludoBeginTurn);
            return;
        }
        ludoAwaitMove(res.moves);
    }

    function ludoPlayMove(move) {
        if (ludoPhase !== 'awaitMove') return;
        ludoClearPending();
        const path = [];
        if (move.release) path.push(0);
        else for (let s = move.from + 1; s <= move.to; s++) path.push(s);

        ludoPhase   = 'moving';
        ludoLegal   = [];
        ludoPopover = null;
        ludoHop     = { move, path, idx: 0, t: 0 };
    }

    function ludoCompleteMove() {
        const move = ludoHop.move;
        ludoHop = null;

        const at     = ludoPosForStep(move.token.ci, move.token.i, move.to), T = LUDO_COLORS[move.token.ci];
        const taken  = move.captures.map(t => ({ t, p: ludoRenderPos.get(t) || ludoTokenXY(t) }));
        const result = ludoApplyMove(move);        // also spends move.value
        const after  = ludoFinishMove(result);
        if (result.captured) {
            if (!ludoCalm()) taken.forEach(c => ludoFly.set(c.t, { x: c.p.x, y: c.p.y, t: 0 }));
            ludoBurst(at.x, at.y, [T.hex, T.lite, LUDO_COLORS[taken[0].t.ci].hex, '#ffffff'], 20, 95);
            ludoSfx('capture');
        } else if (result.finished) { ludoBurst(at.x, at.y, [T.hex, T.lite, '#ffc429'], 24, 80); ludoSfx('home'); }

        if (after.gameOver) {
            ludoPhase = 'over';
            ludoOverAt = Date.now();
            ludoConfetti([0, 1, 2, 3].map(i => LUDO_COLORS[i].hex));
            endLudoGame();
            updateLudoScoreboard();
            return;
        }
        if (result.captured)      ludoSay(after.extraRoll ? 'Captured — roll again' : 'Captured!', 'good', 850);
        else if (result.finished) ludoSay(after.extraRoll ? 'Home — roll again' : 'Home!', 'good', 850);

        // Still holding dice: keep spending without re-rolling.
        if (after.continueTurn) { ludoAwaitMove(after.moves); updateLudoScoreboard(); return; }
        ludoBeginTurn();
    }

    // Clock expiry: roll for them, or play the scorer's pick.
    function ludoTimeout() {
        if (ludoPhase === 'awaitRoll') { ludoSay('Time — rolling', 'info', 700); ludoDoRoll(); return; }
        if (ludoPhase === 'awaitMove') {
            const m = ludoAIChooseMove(ludoCurrentCi(), ludoLegal, 'normal');
            ludoSay('Time — auto-move', 'info', 700);
            if (m) ludoPlayMove(m);
        }
    }

    // ── Loop ───────────────────────────────────────────────────────────
    function ludoUpdate(dt) {
        ludoPulse += dt / 1000;
        ludoStepFx(dt);

        if (ludoBanner) {
            ludoBanner.ttl -= dt;
            if (ludoBanner.ttl <= 0) ludoBanner = null;
        }
        if (ludoPending) {
            ludoPending.ms -= dt;
            if (ludoPending.ms <= 0) {
                const fn = ludoPending.fn;
                ludoPending = null;
                fn();
            }
        }
        if (ludoDiceSpin > 0) {
            ludoDiceSpin -= dt;
            if (ludoDiceSpin <= 0) { ludoDiceSpin = 0; ludoSettleRoll(); }
        }
        if (ludoHop) {
            ludoHop.t += dt;
            while (ludoHop && ludoHop.t >= LUDO_HOP_MS) {
                ludoHop.t -= LUDO_HOP_MS;
                ludoHop.idx++;
                ludoSfx('hop', ludoHop.idx / ludoHop.path.length);
                if (ludoHop.idx >= ludoHop.path.length) { ludoCompleteMove(); break; }
            }
        }
        if (ludoRoom) ludoNetTick(dt);
        if ((ludoPhase === 'awaitRoll' || ludoPhase === 'awaitMove') && ludoStarted) {
            ludoTurnLeft -= dt / 1000;
            if (ludoTurnLeft <= 0) {
                if (ludoRoom) ludoTurnLeft = 0;          // ludoNetTick acts on it
                else { ludoTurnLeft = LUDO_TURN_CLOCK; ludoTimeout(); }
            }
        }
    }

    // Full rate only while something moves: 30 fps for the glow and the clock, a slow tick when still.
    function ludoLoop(now) {
        ludoAnimFrame = requestAnimationFrame(ludoLoop);
        const moving = ludoHop || ludoDiceSpin > 0 || ludoFx.length || ludoFly.size || ludoBanner;
        const interval = moving ? ((typeof getFrameInterval === 'function') ? getFrameInterval() : 1000 / 60) : !ludoStarted || ludoPhase === 'over' ? 300 : 32;
        const elapsed = now - ludoLastFrame;
        if (elapsed < interval) return;
        ludoLastFrame = now;
        if (Date.now() - ludoInkAt > 2000) ludoReadInk();      // a theme change
        if (ludoRoom) ludoNetCatchUp();
        ludoUpdate(Math.min(elapsed, 100));
        ludoRender();
        ludoMenuSync();
    }

    // ── Input ──────────────────────────────────────────────────────────
    // Scaled: the canvas is laid out at width:100%.
    function ludoEventXY(e) {
        const canvas = ludoCanvasEl || document.getElementById('ludo-canvas');
        if (!canvas) return null;
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        const src = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || e;
        return {
            x: (src.clientX - rect.left) * (LUDO_CANVAS_W / rect.width),
            y: (src.clientY - rect.top)  * (LUDO_CANVAS_H / rect.height),
        };
    }

    function ludoDiceHit(p) {
        if (ludoPhase === 'over') return false;
        const seat = ludoSeat(ludoCurrentCi());
        const cy = seat.strip === 'top'
            ? LUDO_STRIP_H / 2
            : LUDO_CANVAS_H - LUDO_STRIP_H / 2;
        return Math.abs(p.x - LUDO_CANVAS_W / 2) <= 22 && Math.abs(p.y - cy) <= 22;
    }

    const ludoChoose = m => { if (ludoRoom) ludoNetSend('move', { i: m.token.i, v: m.value }); else ludoPlayMove(m); };

    function handleLudoPointerDown(e) {
        const p = ludoEventXY(e);
        if (!p) return;
        if (!ludoStarted || ludoPhase === 'over') {
            // The card's tap; a moment's pause so the winning move's tap cannot restart it.
            if (e.preventDefault) e.preventDefault();
            if (!ludoStarted || Date.now() - ludoOverAt > 900) startLudoGame();
            return;
        }
        const ci = ludoCurrentCi();
        if (!ludoMine(ci)) return;                   // hands off during another seat's turn

        if (ludoPhase === 'awaitRoll' && ludoDiceHit(p)) {
            if (e.preventDefault) e.preventDefault();
            if (ludoRoom) { ludoNetSend('roll'); return; }
            ludoClearPending();
            ludoDoRoll();
            return;
        }
        // Online, an only move plays itself on every tab.
        if (ludoPhase !== 'awaitMove' || (ludoRoom && ludoLegal.length < 2)) return;

        // An open popover owns the next tap: either it picks a die, or it closes.
        if (ludoPopover) {
            const L = ludoPopoverLayout();
            const r = LUDO_POP_D / 2 + 3;
            const hit = L && L.cells.filter(c =>
                Math.abs(p.x - c.x) <= r && Math.abs(p.y - c.y) <= r)[0];
            const token = ludoPopover.token;
            ludoPopover = null;
            if (hit) {
                const m = ludoLegal.filter(x => x.token === token && x.value === hit.value)[0];
                if (m) { if (e.preventDefault) e.preventDefault(); ludoChoose(m); }
                return;
            }
            // fall through — a tap outside dismisses, and may select another token
        }

        // Nearest movable token within a cell's reach wins, so near-misses still register.
        let best = null, bestD = 15 * 15;
        ludoLegal.forEach(m => {
            const rp = ludoRenderPos.get(m.token);
            if (!rp) return;
            const d = (rp.x - p.x) * (rp.x - p.x) + (rp.y - p.y) * (rp.y - p.y);
            if (d < bestD) { bestD = d; best = m.token; }
        });
        if (!best) return;
        if (e.preventDefault) e.preventDefault();

        // One playable die for this token → just move. More than one → ask.
        const values = ludoValuesForToken(best.ci, best);
        if (values.length <= 1) {
            const m = ludoLegal.filter(x => x.token === best)[0];
            if (m) ludoChoose(m);
        } else {
            ludoPopover = { token: best };
        }
    }

    // ── Host panel glue ────────────────────────────────────────────────
    // The header's scoreboard. Called at state changes only: it writes to the DOM.
    const LUDO_TIER_ICON = { easy: 'easy', normal: 'normal', hard: 'hard' };
    // The host's colour icons (attIcon / attIconText); the standalone harness has none and shows text.
    const ludoIco = id => typeof attIcon === 'function' ? attIcon(id) + ' ' : '';
    function ludoIconText(ctx, id, text, x, y, n) {
        if (typeof attIconText === 'function') attIconText(ctx, id, text, x, y, n); else ctx.fillText(text, x, y);
    }

    let ludoInkAt = 0;
    function ludoReadInk() {
        ludoInkAt = Date.now();
        const rgb = ludoCanvasEl && typeof getComputedStyle === 'function' ? /(\d+)[, ]+(\d+)[, ]+(\d+)/.exec(getComputedStyle(ludoCanvasEl).color || '') : null;
        if (rgb) ludoInk = rgb.slice(1, 4).join();
    }
    function updateLudoScoreboard() {
        const set = (id, html) => { const el = document.getElementById(id); if (el) el.innerHTML = html; return el; };
        ludoReadInk();
        set('ludo-mode-btn', ludoIco('swap') + LUDO_MODE_LABEL[ludoMode]);
        const tier = LUDO_TIER_ICON[ludoCpuTier] ? ludoCpuTier : 'normal', tierEl = set('ludo-tier-label', ludoIco(LUDO_TIER_ICON[tier]) + tier);
        if (tierEl) tierEl.style.display = ludoVsCPU() ? '' : 'none';
        set('ludo-home-label', ludoIco('home') + ludoTokensHome(ludoMe()) + '/4');
        const turnEl = document.getElementById('ludo-turn-label');
        if (!turnEl) return;
        const cut = ci => { const a = Array.from(ludoName(ci)); return a.length > 10 ? a.slice(0, 9).join('') + '…' : a.join(''); };
        turnEl.textContent = ludoPhase === 'over' ? cut(ludoStandings()[0]) + ' wins!' : !ludoStarted ? 'Press Play'
            : ludoMine(ludoCurrentCi()) && (ludoRoom || ludoVsCPU()) ? 'Your turn' : 'Turn: ' + cut(ludoCurrentCi());
    }

    // ⛶ Max: the whole panel (board, menu, buttons) moves into the host's modal, theme tokens and all.
    let ludoMaximized = false, ludoOverAt = 0;
    const LUDO_SCALE = 2, LUDO_MAX_SCALE = 4;
    function ludoSizeCanvas(k) { if (ludoCanvasEl) { ludoCanvasEl.width = LUDO_CANVAS_W * k; ludoCanvasEl.height = LUDO_CANVAS_H * k; } }
    function toggleLudoMaximize() {
        const root = document.getElementById('ludo-root');
        if (typeof toggleGameMaxModal !== 'function' || !root) return;
        ludoMaximized = toggleGameMaxModal({
            canvasId: 'ludo-root', title: 'Ludo', panelClass: 'ludo-max', onToggle: toggleLudoMaximize,
            build: panel => {
                const cs = getComputedStyle(root), hold = document.createElement('div');
                panel.style.fontFamily = cs.fontFamily;
                ['panel', 'border', 'text', 'muted', 'accent', 'on-accent', 'ink', 'inner', 'inner-b', 'danger'].forEach(k => panel.style.setProperty('--att-' + k, cs.getPropertyValue('--att-' + k)));
                hold.id = 'ludo-hold'; hold.style.height = root.offsetHeight + 'px';
                root.parentNode.insertBefore(hold, root);
                panel.appendChild(root);
                ludoSizeCanvas(LUDO_MAX_SCALE);
            },
            unbuild: () => {
                const hold = document.getElementById('ludo-hold');
                if (hold) { hold.parentNode.insertBefore(root, hold); hold.parentNode.removeChild(hold); }
                ludoSizeCanvas(LUDO_SCALE);
            },
        });
        const btn = document.getElementById('ludo-max-btn');
        if (btn) btn.textContent = ludoMaximized ? '✕ Close' : '⛶ Max';
        updateLudoScoreboard();
        ludoRender();
    }

    // ── Dice audit log ─────────────────────────────────────────────────
    // Every settled offline roll per colour, so the die can be audited from real play.
    function ludoLogRoll(ci, face) {
        try {
            const log = JSON.parse(localStorage.getItem('ludoDiceLog') || '{}');
            if (!log[ci]) log[ci] = [0, 0, 0, 0, 0, 0, 0];
            log[ci][face]++;
            localStorage.setItem('ludoDiceLog', JSON.stringify(log));
        } catch (err) { /* quota or private mode — auditing is strictly optional */ }
    }

    // One row per colour: its rolls, and each face as a percentage.
    function ludoDiceStats() {
        let log = {};
        try { log = JSON.parse(localStorage.getItem('ludoDiceLog') || '{}'); } catch (err) { /* ignore */ }
        const out = {};
        Object.keys(log).forEach(ci => {
            const row = log[ci];
            const n = row.reduce((a, b) => a + b, 0);
            if (!n) return;
            const col = LUDO_COLORS[ci];
            const p = f => (100 * row[f] / n).toFixed(1) + '%';
            out[(col ? col.label : 'seat ' + ci) + (ludoIsCPUSeat(Number(ci)) ? ' (CPU)' : '')] = {
                rolls: n,
                '1': p(1), '2': p(2), '3': p(3), '4': p(4), '5': p(5), '6': p(6),
            };
        });
        return out;
    }

    // One line of six rates, for ⚙️.
    function ludoDiceSummary() {
        let log = {};
        try { log = JSON.parse(localStorage.getItem('ludoDiceLog') || '{}'); } catch (err) { /* ignore */ }
        const parts = Object.keys(log).map(ci => {
            const row = log[ci] || [];
            const n = row.reduce((a, b) => a + b, 0);
            if (!n) return null;
            const col = LUDO_COLORS[ci];
            const who = Number(ci) === LUDO_HUMAN_CI ? 'you' : (col ? col.label.toLowerCase() : 'seat ' + ci);
            return `${who} ${(100 * row[6] / n).toFixed(1)}% (${n})`;
        }).filter(Boolean);
        return parts.length ? parts.join(' · ') : 'no rolls recorded yet';
    }

    function ludoDiceReset() {
        try { localStorage.removeItem('ludoDiceLog'); } catch (err) { /* ignore */ }
        return 'dice log cleared';
    }

    // ── Lifecycle ──────────────────────────────────────────────────────
    function ludoLoadWins() {
        try { return parseInt(localStorage.getItem('ludoGamesWon') || '0', 10) || 0; }
        catch (err) { return 0; }
    }
    function ludoSaveWins(n) {
        try { localStorage.setItem('ludoGamesWon', String(n)); } catch (err) { /* quota */ }
    }
    function ludoLoadRecord() {
        try {
            return JSON.parse(localStorage.getItem('ludoRecord') || 'null') || { wins: 0, losses: 0 };
        } catch (err) { return { wins: 0, losses: 0 }; }
    }
    function ludoSaveRecord(rec) {
        try { localStorage.setItem('ludoRecord', JSON.stringify(rec)); } catch (err) { /* quota */ }
    }

    // Wins by the tier locked at match start. Never seeded from ludoGamesWon: older wins have no known tier.
    function ludoLoadWinsByTier() {
        const out = { easy: 0, normal: 0, hard: 0 };
        try {
            const raw = JSON.parse(localStorage.getItem('ludoWinsByTier') || 'null');
            if (raw && typeof raw === 'object') {
                LUDO_TIERS.forEach(t => { out[t] = parseInt(raw[t], 10) || 0; });
            }
        } catch (err) { /* corrupt storage reads as no wins, never as a throw */ }
        return out;
    }
    function ludoSaveWinsByTier(byTier) {
        try { localStorage.setItem('ludoWinsByTier', JSON.stringify(byTier)); }
        catch (err) { /* quota */ }
    }
    function ludoRecordTierWin(tier) {
        if (LUDO_TIERS.indexOf(tier) === -1) return;
        const byTier = ludoLoadWinsByTier();
        byTier[tier]++;
        ludoSaveWinsByTier(byTier);
    }
    // Online games won and lost: { wins, losses }.
    function ludoLoadNetRecord() {
        try { return JSON.parse(localStorage.getItem('ludoNetRecord') || 'null') || { wins: 0, losses: 0 }; }
        catch (err) { return { wins: 0, losses: 0 }; }
    }
    function ludoTierWins(tier) { return (tier === 'online' ? ludoLoadNetRecord().wins : ludoLoadWinsByTier()[tier]) || 0; }

    // Pays once (ludoAwarded; online, also once across a reload: ludoNetOnce).
    function endLudoGame() {
        if (ludoAwarded) return;
        ludoAwarded = true;
        ludoGameOver = true;

        const order   = ludoStandings();
        const me      = ludoMe();
        const place   = order.indexOf(me);
        const vsCPU   = ludoVsCPU(), online = !!ludoRoom;
        const home    = ludoTokensHome(me);
        const caps    = (ludoStats[me] && ludoStats[me].captures) || 0;
        const lost    = (ludoStats[me] && ludoStats[me].lost) || 0;
        const won     = place === 0;
        const bigBoard = ludoActive.length >= 3;

        if (online) {
            ludoNetVerdict();
            if (!ludoNetOnce()) return 0;
            const rec = ludoLoadNetRecord();
            rec[won ? 'wins' : 'losses']++;
            try { localStorage.setItem('ludoNetRecord', JSON.stringify(rec)); } catch (err) { /* quota */ }
        }
        if (online || vsCPU) ludoSfx(won ? 'win' : 'lose'); else ludoSfx('win');
        if (vsCPU) {
            const rec = ludoLoadRecord();
            if (won) {
                rec.wins++;
                ludoSaveWins(ludoLoadWins() + 1);
                ludoRecordTierWin(ludoCpuTier);
            }
            else rec.losses++;
            ludoSaveRecord(rec);
        }

        let xp;
        if (!vsCPU && !online) {
            xp = 20;                                    // hot-seat: nothing to beat
        } else {
            const mult = online ? 1 : { easy: 0.6, normal: 1.0, hard: 1.35 }[ludoCpuTier] || 1;
            xp = (won ? 90 : place === 1 && bigBoard ? 40 : 15)
               + Math.min(32, home * 8)
               + Math.min(18, caps * 3);
            xp = Math.round(xp * mult * (bigBoard ? 1.15 : 1));
        }
        xp = Math.max(0, Math.min(300, xp));

        if (typeof awardGameXP === 'function') {
            awardGameXP('ludo', {
                won, placement: place + 1, players: ludoActive.length,
                tokensHome: home, captures: caps, tokensLost: lost,
                tier: ludoCpuTier, vsCPU, online, xp,
                gamesWon: ludoLoadWins(),
            });
        }
        if (typeof refreshGameScoreBtn === 'function') refreshGameScoreBtn('ludo');
        return xp;
    }

    function initLudoGame() {
        ludoCanvasEl = document.getElementById('ludo-canvas');
        if (!ludoCanvasEl) return;
        ludoSizeCanvas(LUDO_SCALE);
        ludoCanvasEl.addEventListener('mousedown', handleLudoPointerDown);
        ludoCanvasEl.addEventListener('touchstart', handleLudoPointerDown, { passive: false });
        ludoMenuBind();
        ludoNetInit();
        // An online game kept running while another panel was up.
        if (!ludoRoom) {
            const P = typeof userPreferences === 'object' && userPreferences ? userPreferences : {};
            ludoSetMode(LUDO_MODE_COLORS[P.ludoLastMode] && ludoMode === 'cpu2' ? P.ludoLastMode : ludoMode);
            ludoCpuTier = ludoDifficultyTier(ludoLoadRecord());
            ludoStarted = false;
            ludoPhase   = 'idle';
        }
        updateLudoScoreboard();
        if (!ludoAnimFrame) { ludoLastFrame = 0; ludoAnimFrame = requestAnimationFrame(ludoLoop); }
    }

    // The board cleared, whatever the mode.
    function ludoClearBoard() {
        ludoClearPending();
        ludoResetTokens();
        ludoStarted  = false;
        ludoAwarded  = false;
        ludoPhase    = 'idle';
        ludoTurn     = 0;
        ludoFx       = [];
        ludoFly.clear();
        ludoDiceTo   = 0;
        ludoHop      = null;
        ludoLegal    = [];
        ludoBanner   = null;
        ludoDiceSpin = 0;
        ludoDiceFace = 1;
        ludoTurnLeft = LUDO_TURN_CLOCK;
        ludoPopover  = null;
    }

    // Reset and Escape leave an online game alone; its way out is the menu.
    function resetLudoGame() {
        if (ludoRoom && !ludoRoom.closed) { ludoMenuOpen(true); return; }
        if (ludoRoom) { ludoRoom = null; ludoSetMode('cpu2'); }
        ludoClearBoard();
        ludoCpuTier = ludoDifficultyTier(ludoLoadRecord());
        updateLudoScoreboard();
        ludoRender();
    }

    function startLudoGame() {
        if (ludoRoom && !ludoRoom.closed) { ludoNetAgain(); return; }
        ludoMenuOpen(false);
        // A finished match resets first, so ▶ Play cannot pay it again.
        if (ludoGameOver || ludoPhase === 'over' || ludoAwarded) resetLudoGame();
        if (ludoStarted && ludoPhase !== 'idle') return;
        ludoResetTokens();
        ludoAwarded = false;
        ludoCpuTier = ludoDifficultyTier(ludoLoadRecord());
        ludoStarted = true;
        ludoTurn    = 0;
        ludoBeginTurn();
    }

    function cleanupLudoGame() {
        // Max first: it holds the panel.
        if (ludoMaximized) toggleLudoMaximize();
        if (ludoAnimFrame) { cancelAnimationFrame(ludoAnimFrame); ludoAnimFrame = null; }
        if (!ludoRoom) ludoClearPending();                 // an online game goes on from where it is
        if (ludoCanvasEl) {
            ludoCanvasEl.removeEventListener('mousedown', handleLudoPointerDown);
            ludoCanvasEl.removeEventListener('touchstart', handleLudoPointerDown);
        }
        ludoCanvasEl = null;
        ludoPopover  = null;
    }

    // ═══════════════════════════════════════════════════════════════════
    // LUDO — online tables and the game menu
    // ═══════════════════════════════════════════════════════════════════
    // Over Pool's connection (poolNet) to mp-server/ludo.js. The server rolls the dice and keeps one
    // ordered log per game; every tab, the player's own included, moves only by playing that log
    // through ludo-core's rules. An entry that is not legal where it lands is skipped by all alike.

    const ludoNet = {
        tables: null,            // open tables: [{ id, host, size, names, rules }]; null: not told yet
        table: null,             // ours, waiting or playing: { id, n, live, size, host, you, seats, rules }
        log: [], at: 0,          // this game's entries { s, m }, and how many are played here
        sent: -1, wait: 0,       // the log length our last input was for; ms with nothing to play
        said: {}, note: '', rev: 0,
        ff: false,               // catching up: no sound, no particles
    };
    const ludoMe = () => (ludoRoom ? ludoActive[ludoRoom.you] : LUDO_HUMAN_CI);
    const ludoMine = ci => (ludoRoom ? ci === ludoMe() : !ludoIsCPUSeat(ci));
    const ludoNetUp = () => typeof poolNet === 'object' && poolNet.state === 'open';
    const ludoNetRaw = (a, m) => { if (ludoNetUp()) poolNetRaw(Object.assign({ t: 'ludo', a }, m)); };
    // Filed once per browser, a reload's replay included.
    const ludoNetOnce = () => typeof poolNetMarkAwarded !== 'function' || poolNetMarkAwarded('ludo-' + ludoRoom.id, ludoRoom.n);

    function ludoNetInit() {
        if (typeof poolNet !== 'object') return;
        poolNet.on.ludo = ludoNetOn;
        if (ludoNetUp()) ludoNetRaw('sync');
        else if (userPreferences.poolNetAuto && userPreferences.poolNetServer && poolNet.state === 'off' && !poolNet.wanted) poolNetConnect(userPreferences.poolNetServer);
    }

    function ludoNetOn(m) {
        const N = ludoNet, T = N.table;
        N.rev++;
        switch (m.a) {
        case 'tables': {
            N.tables = m.list || [];
            if (T && m.you !== T.id) ludoNetClosed('gone');
            const btn = document.getElementById('ludo-mode-btn');
            if (btn && btn.classList) btn.classList.toggle('has-table', !N.table && N.tables.length > 0);
            break;
        }
        case 'table': {
            const fresh = m.live && !(ludoRoom && !ludoRoom.closed && ludoRoom.id === m.id && ludoRoom.n === m.n);
            N.table = m; N.sent = -1; N.note = '';
            if (!m.live) break;
            poolNet.hold = true;
            ludoRoom = m; N.log = m.log || [];
            if (fresh) ludoNetBegin(); else updateLudoScoreboard();
            break;
        }
        case 'seats':
            if (T) { T.seats = m.seats; T.host = m.host; updateLudoScoreboard(); }
            break;
        case 'log':
            if (T && m.i === N.log.length) N.log.push({ s: m.s, m: m.m });
            break;
        case 'say':
            if (T && T.live) N.said[ludoActive[m.s]] = { text: m.text, at: Date.now() };
            break;
        case 'closed': ludoNetClosed(m.reason); break;
        case 'note': N.note = m.msg || ''; break;
        }
        ludoMenuSync();
    }

    function ludoNetBegin() {
        const N = ludoNet;
        ludoMode = 'net';
        ludoActive = LUDO_MODE_COLORS['pvp' + ludoRoom.size].slice();
        ludoClearBoard();
        N.at = 0; N.wait = 0; N.said = {};
        ludoStarted = true;
        ludoMenuOpen(false);
        ludoBeginTurn();
        if (!N.log.length) ludoSay(ludoMine(ludoCurrentCi()) ? 'You start' : ludoName(ludoCurrentCi()) + ' starts', 'info', 1400);
    }

    // The table is over: everyone else left (a live game is ours), or the server lost it.
    function ludoNetClosed(reason) {
        const N = ludoNet, live = ludoRoom && ludoStarted && ludoPhase !== 'over';
        N.table = null; N.said = {};
        if (typeof poolNet === 'object') poolNet.hold = false;
        if (!ludoRoom) return;
        ludoRoom.closed = true;
        if (!live) return;
        if (reason === 'left') {
            const me = ludoMe();
            if (ludoPlacements.indexOf(me) < 0) ludoPlacements.push(me);     // behind anyone already home
            const first = ludoPlacements[0] === me;
            ludoClearPending(); ludoHop = null; ludoDiceSpin = 0; ludoPopover = null;
            ludoPhase = 'over'; ludoOverAt = Date.now();
            endLudoGame();
            updateLudoScoreboard();
            ludoSay('Everyone else left' + (first ? ' — you win' : ''), first ? 'good' : 'info', 2200);
        } else {
            resetLudoGame();
            ludoSay('The online game ended', 'info', 2200);
        }
    }

    // Leaving a live game loses it, unless your pieces are all home: then your place stands.
    function ludoNetLeave() {
        const live = ludoRoom && !ludoRoom.closed && ludoPhase !== 'over';
        if (live && ludoPlacements.indexOf(ludoMe()) >= 0) endLudoGame();
        ludoNetRaw('leave');
        if (live && !ludoAwarded && ludoNetOnce()) {
            const rec = ludoLoadNetRecord();
            rec.losses++;
            try { localStorage.setItem('ludoNetRecord', JSON.stringify(rec)); } catch (err) { /* quota */ }
        }
        ludoNet.table = null;
        if (typeof poolNet === 'object') poolNet.hold = false;
        if (ludoRoom) { ludoRoom.closed = true; resetLudoGame(); }
    }
    function ludoNetAgain() {
        if (ludoPhase !== 'over') return;
        if (ludoRoom.you === ludoRoom.host) ludoNetRaw('again');
    }
    const ludoNetAgainText = () => (!ludoRoom || ludoRoom.closed ? '' : ludoRoom.you === ludoRoom.host ? 'Tap for a rematch' : 'Waiting for ' + ludoRoom.seats[ludoRoom.host].name);

    // An input for the game as it stands here; one per state, and only once the log is played out.
    function ludoNetSend(a, m) {
        const N = ludoNet;
        if (N.at < N.log.length || N.sent === N.log.length) return;
        N.sent = N.log.length;
        ludoNetRaw(a, Object.assign({ n: ludoRoom.n, have: N.log.length }, m));
    }

    // One entry, once the board is still.
    function ludoNetPlay(e) {
        const m = e.m || {};
        if (ludoActive[e.s] !== ludoCurrentCi()) return;
        if (ludoPhase === 'awaitRoll') { if (m.k !== 'm') ludoDoRoll(m.v); return; }
        const pick = m.k === 'm' ? ludoLegal.filter(x => x.token.i === m.i && x.value === m.v)[0]
            : m.k === 'a' ? ludoAIChooseMove(ludoCurrentCi(), ludoLegal, 'normal') : null;
        if (pick) ludoPlayMove(pick);
    }
    function ludoNetTick(dt) {
        const N = ludoNet, R = ludoRoom;
        if (R.closed || !ludoStarted) return;
        // An only move plays itself (ludoAwaitMove), so nothing in the log is waiting on it.
        if (ludoPhase !== 'awaitRoll' && !(ludoPhase === 'awaitMove' && ludoLegal.length > 1)) return;
        if (N.at < N.log.length) { N.wait = 0; ludoTurnLeft = LUDO_TURN_CLOCK; ludoNetPlay(N.log[N.at++]); return; }
        if (N.ff) return;
        N.wait += dt;
        const mine = ludoTurn === R.you, seat = R.seats[ludoTurn];
        if (N.wait < (mine ? LUDO_TURN_CLOCK * 1000 : seat && seat.state === 'here' ? LUDO_TURN_CLOCK * 1000 + 4000 : seat && seat.state === 'away' ? 8000 : 950)) return;
        N.wait -= 1200;                                    // asked again until the log moves
        N.sent = -1;
        if (!mine) { ludoNetSend('auto', { s: ludoTurn }); N.sent = -1; }
        else if (ludoPhase === 'awaitRoll') ludoNetSend('roll');
        else { const m = ludoAIChooseMove(ludoCurrentCi(), ludoLegal, 'normal'); if (m) ludoNetSend('move', { i: m.token.i, v: m.value }); }
    }
    // Back from a reload, a hidden tab or another panel: play the backlog at once.
    function ludoNetCatchUp() {
        const N = ludoNet;
        if (N.log.length - N.at < 5) return;
        N.ff = true;
        try { for (let i = 0; i < 200000 && N.at < N.log.length && ludoPhase !== 'over' && ludoStarted; i++) ludoUpdate(80); } finally { N.ff = false; }
        ludoBanner = null;
        updateLudoScoreboard();
    }
    // Told to the server once per game, so the host can deal the next.
    function ludoNetVerdict() { if (ludoRoom && !ludoRoom.closed) ludoNetRaw('over', { n: ludoRoom.n, win: ludoActive.indexOf(ludoStandings()[0]) }); }

    // ── Menu ───────────────────────────────────────────────────────────
    // A sheet over the board: who you play, how many, and the online tables.
    const ludoMenu = { open: false, tab: 'cpu', n: 2, host: 4, rev: '', html: '' };
    const LUDO_REACTIONS = ['👍', '😂', '😮', '😤', '🔥', 'GG'];
    const ludoEsc = s => String(s === undefined ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

    function ludoMenuOpen(on) {
        const M = ludoMenu, live = ludoRoom && !ludoRoom.closed;
        if (on && !M.open) { M.tab = live || ludoNet.table ? 'net' : ludoMode.slice(0, 3); M.n = ludoMode === 'net' ? 2 : ludoActive.length; }
        M.open = !!on; M.rev = '';
        ludoMenuSync();
    }
    // Redrawn only when something it shows changed, never under a half-typed address.
    function ludoMenuSync() {
        const M = ludoMenu, box = document.getElementById('ludo-sheet'), react = document.getElementById('ludo-react');
        if (react) react.style.display = ludoRoom && !ludoRoom.closed ? '' : 'none';
        if (!box) return;
        box.style.display = M.open ? '' : 'none';
        if (ludoCanvasEl && ludoCanvasEl.style) ludoCanvasEl.style.visibility = M.open ? 'hidden' : '';     // see-through themes
        if (!M.open) return;
        if (M.tab === 'net' && !ludoNet.table && typeof poolNetFind === 'function' && (poolNet.state === 'off' || poolNet.state === 'down')) poolNetFind();
        const rev = [ludoNet.rev, typeof poolNet === 'object' ? poolNet.rev : 0, M.tab, M.n, M.host, ludoPhase === 'over', ludoPlacements.length].join();
        if (rev === M.rev) return;
        const at = document.activeElement, had = at && box.contains && box.contains(at) ? at : null;
        if (had && had.tagName === 'INPUT') return;
        M.rev = rev;
        const html = ludoMenuHTML(), key = had && had.getAttribute('data-l');
        if (html === M.html) return;
        box.innerHTML = M.html = html;
        if (key) { const el = [...box.querySelectorAll('[data-l]')].find(b => b.getAttribute('data-l') === key); if (el) el.focus(); }
    }

    function ludoRulesText(r) {
        const out = [!r.blocks && 'no blocks', r.blocks && !r.blockPassing && 'hop over blocks', !r.threeSixes && 'three 6s allowed', !r.exactHome && 'no exact roll home', r.freeRelease && 'leave base on any roll'].filter(Boolean);
        return out.length ? out.join(', ') : 'standard rules';
    }
    function ludoMenuHTML() {
        const M = ludoMenu, T = ludoNet.table;
        const btn = (act, label, cls) => '<button type="button" class="snake-btn' + (cls ? ' ' + cls : '') + '" data-l="' + ludoEsc(act) + '">' + label + '</button>';
        const seg = (label, act, cur, opts) => '<div class="ludo-row is-line">' + (act === 'tab' ? '' : '<span class="ludo-label">' + label + '</span>') + '<div class="ludo-seg" role="radiogroup" aria-label="' + label + '">' + opts.map(o =>
            '<button type="button" role="radio" aria-checked="' + (o[0] === cur) + '" data-l="' + act + ':' + o[0] + '">' + o[1] + '</button>').join('') + '</div></div>';
        const sub = t => '<p class="ludo-sub">' + t + '</p>';
        const seats = [[2, '2'], [3, '3'], [4, '4']];
        let h = '<div class="ludo-sheet-head"><b>Ludo</b><button type="button" class="ludo-x" data-l="close" aria-label="Close">✕</button></div>' +
            (T ? '' : seg('Play', 'tab', M.tab, [['cpu', 'Vs CPU'], ['pvp', 'One screen'], ['net', 'Online']]));
        if (T || M.tab === 'net') return h + ludoNetHTML(btn, seg, sub, seats);
        h += seg('Players', 'n', M.n, seats);
        if (M.tab === 'cpu') h += seg('CPU', 'tier', (userPreferences.ludoDifficulty || 'adaptive'), [['adaptive', 'Auto'], ['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']]);
        return h + sub(M.tab === 'cpu' ? 'You are Blue. Wins count on the board of the level you beat.' : 'Pass the mouse: each colour plays from this screen.') + btn('go', 'Start game', 'is-primary');
    }
    function ludoNetHTML(btn, seg, sub, seats) {
        const M = ludoMenu, N = ludoNet, T = N.table, P = typeof poolNet === 'object' ? poolNet : { state: 'off' };
        const note = N.note ? '<p class="ludo-sub is-hot" role="status">' + ludoEsc(N.note) + '</p>' : '';
        const who = T && T.seats.map((s, i) => '<li><i style="background:' + LUDO_COLORS[LUDO_MODE_COLORS['pvp' + T.size][i]].hex + '"></i>' + ludoEsc(s.name) + (i === T.you ? ' <small>you</small>' : i === T.host ? ' <small>host</small>' : '') +
            (s.state === 'away' ? ' <small>reconnecting</small>' : s.state === 'cpu' && s.name !== 'CPU' ? ' <small>left, CPU plays</small>' : '') + '</li>').join('');
        if (T && T.live) return '<ul class="ludo-seats">' + who + '</ul>' + sub(ludoPhase === 'over' || ludoPlacements.indexOf(ludoMe()) >= 0 ? 'You have finished this game, so your result is safe.' : 'If you leave, you lose this game and the CPU plays your pieces.') + btn('leave', 'Leave game', 'is-hot');
        if (T) {
            const free = T.size - T.seats.length, host = T.you === T.host;
            return '<ul class="ludo-seats">' + who + '<li class="is-free">' + free + ' seat' + (free > 1 ? 's' : '') + ' open</li></ul>' +
                sub('Starts when the table is full. Colours are drawn at random; ' + ludoRulesText(T.rules) + '.') +
                (host && T.seats.length > 1 ? btn('begin', 'Start now, CPUs fill in', 'is-primary') : '') + btn('leave', 'Leave table');
        }
        if (P.state !== 'open') {
            const busy = P.state === 'connecting' || (P.state === 'down' && P.wanted);
            const found = busy || typeof poolNetFind !== 'function' ? '' : '<ul class="ludo-tables">' + (P.servers || []).map(s => '<li><span><b>' + ludoEsc(s.name) + '</b><small>' + poolNetServerText(s) + '</small></span>' +
                (s.state === 'down' ? '<a class="snake-btn" data-l="trust" href="https://' + ludoEsc(s.addr) + '/" target="_blank" rel="noopener">Open</a>' : s.state === 'up' ? btn('srv:' + s.addr, 'Join', 'is-primary') : '') + '</li>').join('') +
                '<li><span><small role="status">' + poolNetFindText(P) + '</small></span>' + btn('find', 'Refresh') + '</li></ul>';
            return '<div class="ludo-row is-line"><input type="text" id="ludo-server" aria-label="Server address" autocomplete="off" spellcheck="false" placeholder="Server address" value="' + ludoEsc(userPreferences.poolNetServer || '') + '">' + (busy ? btn('off', 'Cancel') : btn('connect', 'Connect', 'is-primary')) + '</div>' +
                (P.err ? '<p class="ludo-sub is-hot" role="status">' + ludoEsc(P.err).replace(/https:\/\/[^\s&<]+/, u => '<a href="' + u + '" target="_blank" rel="noopener">' + u + '</a>') + '</p>' : busy ? sub('Connecting…') : (P.servers || []).length ? '' : sub('Play colleagues on the office network. It is the same server as online Pool.')) + found;
        }
        if (!N.tables) return sub('Looking for tables. If nothing appears, the server needs the latest version.') + btn('off', 'Disconnect');
        return note + (N.tables.length ? '<ul class="ludo-tables">' + N.tables.map(t => '<li><span><b>' + ludoEsc(t.host) + '</b><small>' + t.names.length + ' of ' + t.size + ' seated, ' + ludoRulesText(t.rules) + '</small></span>' + btn('join:' + t.id, 'Join', 'is-primary') + '</li>').join('') + '</ul>'
            : sub('No open tables. ' + (P.lobby.length ? P.lobby.length + ' colleague' + (P.lobby.length > 1 ? 's' : '') + ' online.' : 'Nobody else is online yet.'))) +
            seg('Seats', 'host', M.host, seats) + btn('open', 'Open a table', N.tables.length ? '' : 'is-primary') + btn('off', 'Disconnect');
    }

    function ludoMenuAct(act) {
        const M = ludoMenu, i = act.indexOf(':'), a = i < 0 ? act : act.slice(0, i), v = i < 0 ? '' : act.slice(i + 1);
        const save = () => { if (typeof savePreferences === 'function') savePreferences(); };
        switch (a) {
        case 'close': ludoMenuOpen(false); return;
        case 'tab': M.tab = v; break;
        case 'n': M.n = +v; break;
        case 'host': M.host = +v; break;
        case 'tier': userPreferences.ludoDifficulty = v; M.rev = ''; save(); break;
        case 'go':
            userPreferences.ludoLastMode = M.tab + M.n; save();
            ludoRoom = null;
            ludoSetMode(M.tab + M.n);
            resetLudoGame();
            startLudoGame();
            return;
        case 'connect': {
            const el = document.getElementById('ludo-server');
            userPreferences.poolNetServer = String((el && el.value) || '').trim(); userPreferences.poolNetAuto = true; save();
            if (el) el.blur();
            poolNetConnect(userPreferences.poolNetServer);
            break;
        }
        case 'srv': userPreferences.poolNetServer = v; userPreferences.poolNetAuto = true; save(); poolNetConnect(v); break;
        case 'find': poolNetFind(true); break;
        case 'trust': poolNetTrust(); return;
        case 'off': userPreferences.poolNetAuto = false; save(); ludoNet.tables = null; poolNetDisconnect(); break;
        case 'open': ludoNetRaw('host', { size: M.host, rules: ludoRules() }); break;
        case 'join': ludoNetRaw('join', { id: v }); break;
        case 'begin': ludoNetRaw('begin'); break;
        case 'leave': ludoNetLeave(); M.tab = 'net'; M.rev = ''; break;
        case 'say': ludoNetRaw('say', { text: v }); return;
        }
        ludoMenuSync();
    }
    // One listener on the panel, bound once: the sheet's buttons and the reactions.
    function ludoMenuBind() {
        const root = document.getElementById('ludo-root'), react = document.getElementById('ludo-react');
        if (!root || !root.addEventListener || root.ludoBound) return;
        root.ludoBound = true;
        if (react) react.innerHTML = LUDO_REACTIONS.map(t => '<button type="button" data-l="say:' + t + '" aria-label="Send ' + t + '">' + t + '</button>').join('');
        root.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-l]'); if (b) ludoMenuAct(b.getAttribute('data-l')); });
        root.addEventListener('keydown', e => {
            if (!ludoMenu.open) return;
            if (e.key === 'Enter' && e.target.id === 'ludo-server') ludoMenuAct('connect');
            else if (e.key === 'Escape') ludoMenuOpen(false);
            e.stopPropagation();                           // the panel's shortcuts stay out of the menu
        });
    }
    // ═══ END LUDO ENGINE ═══

    // GAME SWITCHING SYSTEM (ludo-dev/integration-verify.js anchors on this line)
    function switchToGame(gameKey) {
        if (currentGame === gameKey) return;

        cleanupCurrentGame();

        currentGame = gameKey;

        initCurrentGame();

        updateGameSwitcher();
        updateGameControls();
    }

    function cleanupCurrentGame() {
        // The leaderboard overlay is shared across panels, so it has to close
        // on any switch or it would hang over the next game's board.
        if (gameLbOpen) toggleGameLeaderboard(gameLbOpen, false);
        switch (currentGame) {
            case 'snake':
                // Death is a 1.4s animation and the run commits only at its end, in snakeFinalizeDeath.
                // Tearing the loop down inside that window discards the run — mode high score and XP both —
                // and a backgrounded tab widens it, since rAF stops. Commit first, then tear down;
                // snakeFinalizeDeath cancels the frame and arms the restart timer the next lines clear.
                if (snakeDying) { try { snakeFinalizeDeath(); } catch (_) {} }
                if (snakeGameRunning) {
                    snakeGameRunning = false;
                    snakeGamePaused = false;
                    snakeDying = false;
                    if (snakeAnimFrame) { cancelAnimationFrame(snakeAnimFrame); snakeAnimFrame = null; }
                    snakeAccumulatorMs = 0;
                }
                if (snakeRestartTimer) { clearTimeout(snakeRestartTimer); snakeRestartTimer = null; }
                document.removeEventListener('keydown', handleSnakeKeyPress);
                document.removeEventListener('visibilitychange', handleSnakeVisibility);
                toggleSnakeSkinTray(false);
                break;

            case 'aim':
            case 'pool':
                gameLeave(currentGame);
                break;

            case 'typist':
                ksDetach();
                break;

            case 'tetris':
                if (tetrisAnimFrame) { cancelAnimationFrame(tetrisAnimFrame); tetrisAnimFrame = null; }
                tetrisGameRunning = false;
                document.removeEventListener('keydown', handleTetrisKey);
                break;
            case 'breakout':
                if (breakoutAnimFrame) { cancelAnimationFrame(breakoutAnimFrame); breakoutAnimFrame = null; }
                breakoutGameRunning = false;
                if (breakoutCanvas) {
                    window.removeEventListener('mousemove', handleBreakoutMouseMove);
                    breakoutCanvas.removeEventListener('touchmove', handleBreakoutTouchMove);
                    breakoutCanvas.removeEventListener('click', brkHandleClick);
                }
                break;
            case 'ludo':
                // cleanupLudoGame cancels ludoAnimFrame, drains the pending loop-timer, detaches both pointer
                // listeners and closes the Max modal. Ludo schedules off the animation loop so one call stops all.
                cleanupLudoGame();
                break;
            case 'prayer':
                break;
        }
    }

    // Each panel: the element it shows (and how), its stats box if it has one, its title, and what
    // starts it. Its controls row and scoreboard are '<key>-controls' and '<key>-scoreboard'.
    const GAME_PANELS = {
        snake: { el: 'snake-canvas', icon: 'g-snake', title: 'Snake', start: () => initSnakeGame() },
        // The shooting range (aim-dev/) and pool are files of their own, and build their own panels.
        aim: { el: 'aim-root', noControls: true, icon: 'g-aim', title: 'Shooting Range', start: () => gameOpen('aim'), shown: () => gameMods.aim?.score() },
        // Keystorm (typist-dev/) builds its own panel; Esc and Tab+Enter restart inside it.
        typist: { el: 'typist-root', noControls: true, icon: 'g-typist', title: 'Keystorm', start: () => initKeystorm(), shown: () => ksSyncScoreBtn() },
        tetris: { el: 'tetris-canvas', icon: 'g-tetris', title: 'Tetris', start: () => initTetrisGame() },
        breakout: { el: 'breakout-canvas', icon: 'g-breakout', title: 'Breakout', start: () => {
            initBreakoutGame();
            if (breakoutCanvas) {
                window.addEventListener('mousemove', handleBreakoutMouseMove);
                breakoutCanvas.addEventListener('touchmove', handleBreakoutTouchMove, { passive: false });
            }
        } },
        // Pool has no controls row (its panel has its own footer), and its title is the switch
        // between 8-Ball Pool and Snooker once the game is there. initLudoGame builds Ludo's panel once,
        // binds its own input and starts the loop.
        pool: { el: 'pool-root', noControls: true, icon: 'g-pool', title: () => ({ snooker: 'Snooker', nine: '9-Ball', quick: 'Quick Fire' }[userPreferences.poolVariant] || '8-Ball Pool'), start: () => gameOpen('pool') },
        ludo: { el: 'ludo-root', show: 'flex', icon: 'g-ludo', title: 'Ludo', start: () => initLudoGame(), shown: () => { updateLudoScoreboard(); refreshGameScoreBtn('ludo'); } },
        prayer: { el: 'prayer-panel', show: 'flex', icon: 'g-tasbih', title: 'Prayer Counter', start: () => initPrayerCounter() }
    };
    const showById = (id, display) => { const el = document.getElementById(id); if (el) el.style.display = display; };
    const gameTitle = key => { const t = GAME_PANELS[key].title; return typeof t === 'function' ? t() : t; };

    // GAMES IN THEIR OWN FILES (GAME_FILES above): fetched when their panel first opens. When another game takes it, a game stands
    // still but stays: you come back to the very moment you left, at once and without a connection. (Unloading it saved 2 to 4 MB, and cost a second on a slow PC.)
    // A file runs inside this scope and answers with all that may be called of it:
    //   start() · stop() · live() · theme() · now() · score() · sound(); pool also pref() · title() · cues()
    const gameMods = {}, gameGets = {};                      // here; on their way
    const gameRun = code => eval(code);                      // direct, so the game sees this scope
    // Where this widget came from: its other files lie beside it (a branch's beside the branch's, shell-dev/serve.js's beside its own).
    let atcFrom = '';
    function atcDir() {
        if (!atcFrom) try { atcFrom = performance.getEntriesByType('resource').map(e => (/^((?:https:\/\/raw\.githubusercontent\.com\/script-handler\/Custom-Scripts|http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?)\/(?:[^?#]*\/)?)AttendanceTimeCheckerPlus\.js/.exec(e.name) || [])[1]).filter(Boolean).pop() || ''; } catch (_) {}
        return atcFrom || 'https://raw.githubusercontent.com/script-handler/Custom-Scripts/refs/heads/main/';
    }
    atcDir();
    // Its text, whole and made for this widget. The address holds the version, so the browser's own cache serves it again (not after a failure: fresh).
    function gameFetch(key, fresh) {
        const F = GAME_FILES[key];
        return gameGets[key] || (gameGets[key] = fetch(atcDir() + F.file + '?v=' + F.v, { cache: fresh ? 'reload' : 'default', signal: AbortSignal.timeout(60000) }).then(r => (r.ok ? r.text() : Promise.reject(r.status))).then(code => {
            if (!/\n\/\/ end of ATC game file\s*$/.test(code)) throw 'not whole';
            if (!code.startsWith('// ATC game file · ' + key + ' · fit ' + F.fit + ' ')) throw 'other version';
            return code;
        }).finally(() => { delete gameGets[key]; }));
    }
    async function gameOpen(key, fresh) {
        try {
            if (!gameMods[key]) {
                gameSay(key, 'Loading ' + gameTitle(key) + '…');
                const code = await gameFetch(key, fresh);
                if (currentGame !== key) return;
                if (!gameMods[key]) { gameMods[key] = gameRun(code); gameStyle(key, gameMods[key].css); }
            }
            gameStart(key);
        } catch (e) {
            console.warn('ATC ' + GAME_FILES[key].file + ':', e);
            try { gameLeave(key); } catch (_) {}
            delete gameMods[key]; gameStyle(key, '');
            if (currentGame !== key) return;
            if (e === 'other version') gameSay(key, 'ATC has been updated', 'Reload the page to play ' + gameTitle(key) + '.', 'Reload', () => location.reload());
            else gameSay(key, 'Couldn’t load ' + gameTitle(key), 'Check your connection, then try again.', 'Try again', () => { if (currentGame === key) gameOpen(key, true); });
        }
    }
    // Not while the panel is off the page (another portal page is open): the tick tries again.
    function gameStart(key) {
        const g = gameMods[key];
        if (!g || g.on || currentGame !== key || !document.getElementById(GAME_PANELS[key].el)) return;
        g.on = true; g.start();
    }
    function gameLeave(key) {
        const g = gameMods[key];
        if (!g || !g.on) return;
        g.on = false; g.stop();
    }
    // Each second: a panel that is back on the page starts its game. By gameOpen, which catches what a game throws: the widget's clock runs on this tick.
    function gameTick() { const g = gameMods[currentGame]; if (g && !g.on) gameOpen(currentGame); }
    // The panel until its game is there, or when it cannot come: a line, and what to do about it.
    function gameSay(key, text, note, act, go) {
        const g = GAME_PANELS[key], root = document.getElementById(g.el);
        if (!root) return;
        root.innerHTML = `<div class="game-wait${act ? ' is-stuck' : ''}" data-game="${key}" role="status">${attIcon(g.icon, '40px')}<b>${escapeHtml(text)}</b>${act ? `<span>${escapeHtml(note)}</span><button type="button" class="snake-btn is-primary">${act}</button>` : '<i></i>'}</div>`;
        if (act) root.querySelector('button').onclick = go;
    }
    // Its theme goes right behind the widget's own rules, ahead of Just Business's and the shell's.
    function gameStyle(key, css) {
        document.getElementById('atc-game-' + key)?.remove();
        if (css) document.getElementById('attendance-modern-styles').after(Object.assign(document.createElement('style'), { id: 'atc-game-' + key, textContent: css }));
        bizStyles();
    }

    function initCurrentGame() {
        for (const k in GAME_PANELS) showById(GAME_PANELS[k].el, 'none');
        const g = GAME_PANELS[currentGame];
        if (!g) return;
        showById(g.el, g.show || 'block');
        g.start();
    }

    function updateGameSwitcher() {
        for (const k in GAME_PANELS) {
            const btn = document.getElementById('game-switch-' + k);
            if (btn) btn.classList.toggle('active', currentGame === k);
        }
    }

    function updateGameControls() {
        for (const k in GAME_PANELS) [k + '-controls', k + '-scoreboard', GAME_PANELS[k].stats].forEach(id => id && showById(id, 'none'));
        const g = GAME_PANELS[currentGame];
        if (!g) return;
        if (!g.noControls) showById(currentGame + '-controls', 'flex');
        showById(currentGame + '-scoreboard', 'flex');
        if (g.stats) showById(g.stats, 'block');
        if (g.shown) g.shown();
    }

    function initXPSystem() {
        userXP = loadUserXP();
        xpSystemReady = true; // Must be set AFTER loadUserXP() so awardXP never runs on default values

        // Repair a pre-existing level/totalXP mismatch before first render, so accounts damaged by a
        // restore or the old checkLevelUp bug self-correct on load.
        if (reconcileLevelState('startup check')) saveUserXP(userXP);

        updateXPDisplay();

        // The cloud copy is folded in by initLeaderboard's first fetch (cloudReconcile), wiped or not.
        // If the clientId itself was lost, run window.atcRestoreByClientId('their-original-id') once to re-bind.
        try { loadLeaderboardProfile(); } catch (_) {}
        try { revalidateAchievements(); } catch (_) {}
    }

    function calculateXPForNextLevel(level) {
        // Exponential growth (Lee Sheldon method): XP needed = level^1.5 * 120
        return Math.floor(Math.pow(level, 1.5) * 120);
    }

    // Level state is DERIVED, never independently stored. totalXP is the only authoritative
    // number; level and currentXP are its projection onto the level curve:
    //     totalXP === sum(calculateXPForNextLevel(l) for l in 1..level-1) + currentXP
    // Cloud restore, admin rollback and restore-under-another-clientId each write all three
    // fields independently, so recomputing on load and after every restore makes them self-heal.
    function deriveLevelFromTotalXP(totalXP) {
        let level = 1;
        let remaining = Math.max(0, Math.floor(Number(totalXP) || 0));
        let need = calculateXPForNextLevel(level);
        let guard = 0;

        while (remaining >= need && guard++ < LEVEL_LOOP_GUARD) {
            remaining -= need;
            level++;
            need = calculateXPForNextLevel(level);
        }
        return { level, currentXP: remaining };
    }

    // Repair userXP.level / userXP.currentXP when they disagree with totalXP. True if repaired.
    // Never touches totalXP — re-slices what the user already has, creating no XP.
    function reconcileLevelState() { // callers pass a label ('cloud restore', 'startup check') that snake-verify greps for
        const derived = deriveLevelFromTotalXP(userXP.totalXP);
        const storedLevel = userXP.level || 1;
        const storedCurrent = (typeof userXP.currentXP === 'number') ? userXP.currentXP : 0;

        if (derived.level === storedLevel && derived.currentXP === storedCurrent) return false;
        userXP.level = derived.level;
        userXP.currentXP = derived.currentXP;

        // Only surface a toast when the visible level actually moved — a
        // currentXP-only correction isn't worth interrupting anyone for.
        if (derived.level !== storedLevel) {
            showXPNotification(`Level corrected to ${derived.level} (${userXP.totalXP.toLocaleString()} total XP)`, 'achievement', 'u-settings');
        }
        return true;
    }

    // hoursWorked: on the rows of the attendance day `day` (a Date; calculateTotalTime's, so the two
    // never straddle 5 AM). Without one, the day now.
    function awardXP(hoursWorked, day) {
        // Guard: must not run before initXPSystem() has loaded localStorage, or the ~100ms window
        // before the setTimeout fires saves default userXP over real progress.
        if (!xpSystemReady) return;

        const today = (day || attendanceDay()).toDateString();
        const currentHour = Math.floor(hoursWorked);

        // Calculate and update streak. hoursWorked is passed through so a day with
        // no real hours logged can't advance the streak.
        calculateStreak(hoursWorked, today);

        const e = dayEntry(today, hoursWorked);
        if (currentHour > e.h) {
            const hoursToAward = currentHour - e.h;
            const xpGained = hoursToAward * XP_PER_HOUR;

            userXP.currentXP += xpGained;
            userXP.totalXP += xpGained;
            e.h = currentHour;
            showXPNotification(`+${xpGained} XP for ${hoursToAward} hour(s)!`, 'hourly');

            // Award streak bonus — once per day, and only for a day with real hours, so it can wait
            // for the day's first real hour and still fire exactly once.
            if (userXP.consecutiveDays > 1 && !e.b) {
                e.b = true;
                userXP.lastStreakBonusDate = today;
                const streakMultiplier = Math.min(userXP.consecutiveDays, STREAK_BONUS_MAX_DAYS);
                const streakBonus = STREAK_BONUS * streakMultiplier;
                userXP.currentXP += streakBonus;
                userXP.totalXP += streakBonus;
                const capNote = userXP.consecutiveDays > STREAK_BONUS_MAX_DAYS ? ` (max ${STREAK_BONUS_MAX_DAYS}-day rate)` : '';
                showXPNotification(`${userXP.consecutiveDays}-Day Streak! +${streakBonus} Bonus XP!${capNote}`, 'streak', 'hard');
            }

            checkLevelUp();
        }
        // Milestones on real hours every call: an 8.5h target reaches its last one at 8.5h, between whole-hour ticks.
        const mN = e.m.length; if (isFinite(hoursWorked)) checkMilestones(hoursWorked * 8 / achShiftH(), e); if (e.m.length > mN) checkLevelUp();
        // The one-day fields mirror today's entry: the Work Rewards display and the cloud record read them.
        userXP.todayKey = today; userXP.todayHours = e.h; userXP.lastHourTracked = e.h; userXP.milestonesReached = e.m;

        // Evaluated on every call, not only on hour boundaries, so the exact-shift Badge of Balance
        // window is still caught when it falls between integer-hour ticks.
        checkAchievements(hoursWorked, today);

        saveUserXP(userXP);
        updateXPDisplay();
    }

    function calculateStreak(hoursWorked, today) {
        const dayOfWeek = new Date(today).getDay();

        // Weekends are inert: they neither advance nor reset a streak. The skipped-work-day scan below
        // looks strictly between the two dates, so it returns 0 for Fri-Sat, Sat-Sun and Sun-Mon alike.
        if (dayOfWeek === 0 || dayOfWeek === 6) return;

        // A day only counts once real hours are on the clock. Without this, merely
        // loading the portal was enough to claim the day.
        const hours = (typeof hoursWorked === 'number' && isFinite(hoursWorked)) ? hoursWorked : (userXP.todayHours || 0);
        if (hours < STREAK_MIN_HOURS) return;

        if (!userXP.lastAttendanceDate) {
            // First time the widget sees this user — start a streak of 1. totalWorkDays is NOT incremented
            // here; it ticks only once a full shift completes (see checkAchievements).
            userXP.consecutiveDays = 1;
            raiseLongestStreak();
            userXP.lastAttendanceDate = today;
            return;
        }

        const lastDate = new Date(userXP.lastAttendanceDate);
        const currentDate = new Date(today);
        const diffTime = currentDate - lastDate;
        const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

        // The same day, or one that went back: no change (a negative gap used to count as consecutive).
        if (diffDays <= 0) {
            return;
        }

        // Count how many actual work days (Mon–Fri) are strictly between lastDate and currentDate.
        // If zero, the two days are consecutive work days (possibly bridging a weekend).
        let skippedWorkDays = 0;
        const cursor = new Date(lastDate);
        cursor.setDate(cursor.getDate() + 1);
        while (cursor < currentDate) {
            const dow = cursor.getDay();
            const ex = dow === 0 || dow === 6 || (ATC.excused ? ATC.excused(cursor.toDateString()) : gamesOpen() ? null : false);
            if (ex === null && Date.now() - (streakWaitT || (streakWaitT = Date.now())) < 120000) return; // leave data loading: retry next tick, 2 min at most
            if (!ex) skippedWorkDays++;
            cursor.setDate(cursor.getDate() + 1);
        }

        if (skippedWorkDays === 0) {
            // Consecutive work day (weekend gap is forgiven); every 5 in a row banks a freeze (max 2)
            userXP.consecutiveDays++;
            if (userXP.consecutiveDays % 5 === 0 && (userXP.streakFreezes || 0) < 2) { userXP.streakFreezes = (userXP.streakFreezes || 0) + 1; showXPNotification('Streak freeze earned: a missed day won\'t break your streak', 'milestone', 'f-ach'); }
        } else if (skippedWorkDays <= (userXP.streakFreezes || 0)) {
            userXP.streakFreezes -= skippedWorkDays; userXP.consecutiveDays++; showXPNotification(`Streak freeze used: your ${userXP.consecutiveDays}-day streak lives on`, 'milestone', 'f-ach');
        } else {
            // Missed at least one real work day — streak resets.
            // Flag the reset so 'comeback' achievement can fire once a new streak rebuilds.
            userXP.consecutiveDays = 1;
            userXP.hadStreakReset = true;
        }

        // Raised on every path, not only inside the increment branch: the two places that set
        // consecutiveDays to 1 (first sighting, and a reset) would otherwise leave longestStreak behind.
        raiseLongestStreak();

        userXP.lastAttendanceDate = today;
    }

    // longestStreak is a high-water mark of consecutiveDays, so it can never be
    // the smaller of the two.
    function raiseLongestStreak() {
        const cur = userXP.consecutiveDays || 0;
        if (cur > (userXP.longestStreak || 0)) userXP.longestStreak = cur;
    }

    // Every milestone the day has passed and not been paid, once each: the day's entry (e) keeps
    // them, so first opening the portal 3 hours in still pays the 2-hour one.
    function checkMilestones(currentHour, e) {
        Object.keys(MILESTONE_BONUSES).map(Number).filter(h => h <= currentHour && !e.m.includes(h)).forEach(h => {
            const milestone = MILESTONE_BONUSES[h];
            userXP.currentXP += milestone.xp;
            userXP.totalXP += milestone.xp;
            e.m.push(h);
            showXPNotification(`${milestone.label}! +${milestone.xp} Bonus XP!`, 'milestone', 'f-ach');
        });
    }

    // hoursWorked is a float (e.g. 7.42) on the attendance day `today`. Shift-completion checks use
    // it, not the paid whole hours, so achievements never fire early on partial work. Without them
    // (after a game), the day now and the hours paid on it.
    function checkAchievements(hoursWorked, today) {
        today = today || attendanceDay().toDateString();
        if (typeof hoursWorked !== 'number') hoursWorked = (userXP.dayLog && userXP.dayLog[today] ? userXP.dayLog[today].h : 0);
        if (userPreferences.shiftDuration === 'auto' && gamesOpen() && !ATC.target?.() && Date.now() - (achWaitT || (achWaitT = Date.now())) < 120000) return; // portal target loading: not on the 8h fallback
        const shiftHours = achShiftH();
        const shiftCompletedToday = hoursWorked >= shiftHours;
        const e = dayEntry(today, hoursWorked);

        // Once per attendance day: bump totalWorkDays on a completed shift. SINGLE source of truth
        // for shift completed — used by Day One / Full Week / Month Done / Centurion.
        if (shiftCompletedToday && !e.s) {
            e.s = true;
            userXP.lastShiftCompletedDate = today;
            userXP.totalWorkDays = (userXP.totalWorkDays || 0) + 1;
        }

        const x = userXP, days = x.totalWorkDays || 0, streak = x.consecutiveDays || 0, games = x.gameSessions || 0;
        // Levels are read when reached: an unlock above pays XP, which can level up.
        const lv = n => () => userXP.level >= n;
        unlockWhen({
            firstDay: shiftCompletedToday, week1: days >= 5, workdays20: days >= 20, centurion: days >= 100,
            // Badge of Balance: within shift…shift+5min, on the float hours, so it can't fire at an
            // hour tick before the shift ends.
            onTime: hoursWorked >= shiftHours && hoursWorked <= shiftHours + (5 / 60),
            overtimeHero: hoursWorked >= shiftHours + 2, marathon: hoursWorked >= 10,
            streak7: streak >= 7, streak30: streak >= 30, comeback: x.hadStreakReset && streak >= 3,
            level10: lv(10), level25: lv(25), level50: lv(50), level100: lv(100),
            gamer: games >= 50, gamer50: games >= 100
        });
    }

    // Unlocks each achievement whose condition holds (a function is asked when its turn comes);
    // unlockAchievement skips one already held.
    function unlockWhen(conds, silent) {
        for (const id in conds) if (typeof conds[id] === 'function' ? conds[id]() : conds[id]) unlockAchievement(id, silent);
    }

    // Re-check all data-verifiable achievements against current stats. Called on load and after
    // restore, so badges lost during a wipe are re-awarded when the data supports them.
    function revalidateAchievements() {
        // Silent: this only restores badges; their XP was paid when they were first unlocked.
        const x = userXP, days = x.totalWorkDays || 0, lvl = x.level || 1, games = x.gameSessions || 0;
        const bestStreak = Math.max(x.consecutiveDays || 0, x.longestStreak || 0);
        const snake = lsJSON('snakeHighScores', {}), stage = lsInt('snakeLevelsBest');
        const snookerHigh = Math.min(155, lsInt('snookerHighBreak'));
        const range = rgMine(), medals = RG_LIST.map(m => rgMedal(m, range[m]));
        const ksB = (lsJSON('keystorm', {}) || {}).bests || {}, ksHit = (t, w) => ['text', 'code'].some(m => { const b = ksB[m + '|' + t]; return !!b && b.wpm >= w && b.acc >= 95; });
        // Only what localStorage can prove. Per-run and per-match facts (snakeGourmand, snakeLong,
        // tetrisMaster, brickBuster, ludoFlawless, ludoHunter) are granted live, in checkGameAchievements.
        unlockWhen({
            firstDay: days >= 1, week1: days >= 5, workdays20: days >= 20, centurion: days >= 100,
            streak7: bestStreak >= 7, streak30: bestStreak >= 30,
            level10: lvl >= 10, level25: lvl >= 25, level50: lvl >= 50, level100: lvl >= 100,
            gamer: games >= 50, gamer50: games >= 100,
            snakeCharmer: lsInt('snakeHighScore') >= 40,
            snakeEndless: (snake.endless || 0) >= 40, snakeWalled: (snake.walled || 0) >= 40,
            snakeCampaign: stage >= 6, snakeConqueror: stage >= 12,
            flapMaster: lsInt('flappyHighScore') >= 50, typistFast: ksHit('normal', 60) || ksHit('hard', 60), typistBlaze: ksHit('hard', 100), poolShark: lsInt('poolGamesWon') >= 100,
            // Pro wins are filed by tier and snooker's best break is kept, so these survive a wipe.
            calledIt: (parseInt(lsJSON('poolWinsByTier', {}).pro, 10) || 0) >= 1,
            snookerCentury: snookerHigh >= 100, snookerMaximum: snookerHigh >= 147,
            ludoChamp: lsInt('ludoGamesWon') >= 100,
            rangeAlley: medals[0] === 3, rangeClean: !!range.clean, rangeLong: !!range.far, rangeDraw: rgMedal('draw', range.draw) === 3, rangeMedals: medals.every(m => m > 0), rangeMaster: medals.every(m => m === 3),
            hordeOut: !!range.out, hordeLate: !!range.late, hordeChain: !!range.chain, hordeMedic: !!range.medic, teamUnder: !!range.under,
            teamPlayer: lbRegistered, picturePerfect: !!localStorage.getItem('customImageURL'),
            meditative: lsInt('prayerCount') >= 1000
        }, true);
        saveUserXP(userXP);
    }

    // Per-game performance achievements — called from awardGameXP after a session ends.
    function checkGameAchievements(gameType, performance) {
        const p = performance || {}, score = p.score || 0;
        const conds = {
            snake: {
                snakeCharmer: score >= 40, snakeEndless: p.mode === 'endless' && score >= 40, snakeWalled: p.mode === 'walled' && score >= 40,
                // Per-run facts with no localStorage trace: granted live only, never backfilled.
                snakeGourmand: (p.bigEaten || 0) >= 10, snakeLong: (p.maxLength || 0) >= 60,
                // Stages cleared, not the stage reached: the backfill reads snakeLevelsBest, written
                // only on a clear, so gating on the stage died on would pay XP it could never rebuild.
                snakeCampaign: (p.stagesCleared || 0) >= 6, snakeConqueror: !!p.allStages
            },
            typist: { typistFast: p.tier !== 'easy' && (p.wpm || 0) >= 60 && (p.accuracy || 0) >= 95, typistBlaze: p.tier === 'hard' && (p.wpm || 0) >= 100 && (p.accuracy || 0) >= 95 },
            tetris: { tetrisMaster: (p.lines || 0) >= 50 },
            aim: { rangeAlley: p.mode === 'alley' && p.medal === 3, rangeClean: p.mode === 'depot' && p.clean, rangeLine: p.mode === 'line' && p.value >= 1900 && p.accuracy >= 90, rangeLong: p.mode === 'long' && !!p.far, rangeDraw: p.mode === 'draw' && p.medal === 3,
                   rangeMedals: (p.medals || [0]).every(m => m > 0), rangeMaster: (p.medals || [0]).every(m => m === 3), hordeOut: !!p.won && p.mode !== 'teams', hordeLate: (p.wave || 0) >= 15, hordeChain: (p.blast || 0) >= 6, hordeMedic: (p.helped || 0) >= 5, teamUnder: !!p.under },
            breakout: { brickBuster: (p.level || 0) >= 30 },
            // Pro is the one tier that cannot be farmed: it calls every shot, both seats.
            pool: { poolShark: lsInt('poolGamesWon') >= 100, calledIt: p.vsCPU && p.won && p.tier === 'pro' },
            // Breaks against the CPU only (2 Players' would be this account's whichever seat made
            // them). Its own entry, so a Pro snooker win never reaches pool's Called It.
            snooker: p.vsCPU && { snookerCentury: (p.highBreak || 0) >= 100, snookerMaximum: (p.highBreak || 0) >= 147 },
            // CPU only: hot-seat wins cost nothing to farm.
            ludo: p.vsCPU && { ludoChamp: (p.gamesWon || 0) >= 100, ludoFlawless: p.won && (p.tokensLost || 0) === 0, ludoHunter: (p.captures || 0) >= 5 }
        }[gameType];
        if (conds) unlockWhen(conds);
    }

    const ACHIEVEMENT_XP = {
        firstDay: 50, week1: 100, workdays20: 200, centurion: 500,
        onTime: 75, marathon: 150, overtimeHero: 120,
        streak7: 100, streak30: 300, comeback: 80,
        // Leveling (smaller — you already gained XP to reach the level)
        level10: 50, level25: 100, level50: 200, level100: 500,
        gamer: 100, gamer50: 200,
        snakeCharmer: 80, flapMaster: 100, typistFast: 100, typistBlaze: 200, tetrisMaster: 120,
        snakeEndless: 80, snakeWalled: 90, snakeGourmand: 100,
        snakeCampaign: 110, snakeConqueror: 200, snakeLong: 90,
        sharpshooter: 100, lightning: 120, aimSprinter: 120, aimSurvivor: 100, aimGiantSlayer: 150, aimCampaigner: 200,
        rangeAlley: 100, rangeClean: 120, rangeLine: 120, rangeLong: 120, rangeDraw: 150, rangeMedals: 100, rangeMaster: 250, hordeOut: 200, hordeLate: 250, hordeChain: 120, hordeMedic: 150, teamUnder: 200, brickBuster: 100, poolShark: 150, calledIt: 120,
        snookerCentury: 150, snookerMaximum: 300,
        ludoChamp: 150, ludoFlawless: 120, ludoHunter: 80,
        curator: 40, picturePerfect: 40, meditative: 200, teamPlayer: 60
    };

    // The medallion (POOL_V2_PLAN.md, Achievement icons). The tier is the ring, set by the XP the
    // achievement pays, never the glyph; its colours are the .ach-t-* tokens of each theme.
    const ACH_TIERS = ['legendary', 'epic', 'rare', 'common'];
    const ACH_TIER_NAME = { legendary: 'Legendary', epic: 'Epic', rare: 'Rare', common: 'Common' };
    const achTier = k => { const x = ACHIEVEMENT_XP[k] || 50; return x >= 500 ? 'legendary' : x >= 200 ? 'epic' : x >= 100 ? 'rare' : 'common'; };
    // Keys still in ACHIEVEMENTS, rarest first, each tier in ACHIEVEMENTS' order.
    const achRarestFirst = keys => Object.keys(ACHIEVEMENTS).filter(k => keys.indexOf(k) >= 0).sort((a, b) => ACH_TIERS.indexOf(achTier(a)) - ACH_TIERS.indexOf(achTier(b)));
    const ACH_LOCK_D = 'M7.5 11V8a4.5 4.5 0 0 1 9 0v3M6.5 11h11a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-7A1.5 1.5 0 0 1 6.5 11z';
    const ACH_CHECK_D = 'M5 12.5l4.5 4.5L19 7.5';
    // The UI's own mark (modal header, leaderboard badge): a sparkle, so no UI icon reads as an achievement.
    const ACH_SPARKLE_D = 'M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z';
    let achModalFilter = 'all', achModalOpener = null;
    // draw: the toast's reveal traces the stroke; pathLength 1 makes that one length for every glyph.
    const achSvg = (d, n, w, draw) => '<svg width="' + n + '" height="' + n + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (w || 1.8) +
        '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"' + (draw ? ' pathLength="1" class="ach-draw"' : '') + '></path></svg>';
    // Ring, glyph and lock badge scale with the disc as AchMedalSpec gives them (20 to 64 px).
    function achMedal(k, size, locked, draw) {
        const tier = achTier(k);
        const w = locked ? 1 : { common: [1, 1, 1.5], rare: [1, 1.5, 2], epic: [1.5, 2, 3], legendary: [1.5, 2, 3] }[tier][size <= 24 ? 0 : size >= 56 ? 2 : 1];
        const glyph = size <= 20 ? 14 : size <= 24 ? 16 : Math.round(size * 0.55);
        let lock = '';
        if (locked) {
            const b = Math.max(10, Math.round(size * 0.38)), off = -Math.round(size * 0.06) - w;
            lock = '<span class="ach-md-lock" style="width:' + b + 'px;height:' + b + 'px;right:' + off + 'px;bottom:' + off + 'px">' +
                achSvg(ACH_LOCK_D, Math.max(7, Math.round(b * 0.62)), 2.4) + '</span>';
        }
        return '<span class="ach-md ach-t-' + (locked ? 'locked' : tier) + '" style="width:' + size + 'px;height:' + size + 'px;border-width:' + w + 'px">' +
            achSvg(ACHIEVEMENTS[k].d, glyph, 0, draw) + lock + '</span>';
    }

    function unlockAchievement(achievementKey, silent) {
        if (userXP.achievements.includes(achievementKey)) return; // already unlocked
        userXP.achievements.push(achievementKey);

        // Award XP for the achievement (skip if silent — e.g. during revalidation of old data)
        const xpReward = ACHIEVEMENT_XP[achievementKey] || 50;
        if (!silent) {
            userXP.currentXP += xpReward;
            userXP.totalXP += xpReward;
            syncNote(l => { l.ach[achievementKey] = xpReward; });
            checkLevelUp();
            showAchievementToast(achievementKey, xpReward);
            // The cue it earns (pool-cues.js), noticed here and on the table.
            const cue = poolCueUnlocked(achievementKey);
            if (cue) gameMods.pool?.cues();
            if (cue) showXPNotification(`New cue · ${cue.name}`, 'achievement', 'g-pool');
        } else {
            // Silent mode: still show notification but no XP (already-earned achievements restored)
            showAchievementToast(achievementKey, 0);
        }

        saveUserXP(userXP);
        updateXPDisplay();
    }

    function openAchievementsModal() {
        let overlay = document.getElementById('achievements-modal-overlay');
        let modal = document.getElementById('achievements-modal');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'achievements-modal-overlay';
            overlay.className = 'achievements-modal-overlay';
            overlay.onclick = closeAchievementsModal;
            document.body.appendChild(overlay);
        }
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'achievements-modal';
            modal.className = 'achievements-modal ach-ui';
            modal.setAttribute('role', 'dialog');
            modal.setAttribute('aria-modal', 'true');
            modal.setAttribute('aria-label', 'Achievements');
            modal.onkeydown = e => { if (e.key === 'Escape') { closeAchievementsModal(); e.stopPropagation(); } }; // not on to the game-reset hotkey
            document.body.appendChild(modal);
        }

        // AchModal: every achievement, locked ones too, as a goal with its glyph and padlock.
        const keys = Object.keys(ACHIEVEMENTS).filter(k => achOn(k, userXP.achievements)), has = k => userXP.achievements.includes(k);
        const earned = keys.filter(has).length;
        const draw = () => {
            const f = achModalFilter;
            const tab = (id, label, n) => '<button type="button" class="ach-tab" data-ach-filter="' + id + '" aria-pressed="' + (f === id) + '">' + label + '<span>' + n + '</span></button>';
            const cards = keys.filter(k => f === 'all' || (f === 'earned') === has(k)).map(k => {
                const a = ACHIEVEMENTS[k], on = has(k), tier = achTier(k);
                return '<div class="ach-card' + (on ? '' : ' locked') + '" role="listitem" aria-label="' + a.name + (on ? ', ' + ACH_TIER_NAME[tier] + ', earned. ' : ', locked. ') + a.desc + '">' +
                    achMedal(k, 40, !on) + '<span class="ach-card-body"><span class="ach-card-name">' + a.name + '</span><span class="ach-card-desc">' + a.desc + '</span>' +
                    '<span class="ach-card-tier ach-t-' + tier + '">' + ACH_TIER_NAME[tier] + '</span></span>' +
                    (on ? '<span class="ach-card-status">' + achSvg(ACH_CHECK_D, 16, 2.4) + '</span>' : '') + '</div>';
            }).join('');
            modal.innerHTML =
                '<div class="achievements-modal-header"><div class="achievements-modal-heading">' + achSvg(ACH_SPARKLE_D, 22) +
                '<div><div class="achievements-modal-title">Achievements</div><div class="achievements-modal-subtitle">' + earned + ' of ' + keys.length + ' unlocked</div></div></div>' +
                '<button type="button" class="achievements-modal-close" aria-label="Close achievements">' + achSvg('M6 6l12 12M18 6L6 18', 16, 2) + '</button></div>' +
                '<div class="ach-tabs" role="group" aria-label="Filter">' + tab('all', 'All', keys.length) + tab('earned', 'Earned', earned) + tab('locked', 'Locked', keys.length - earned) + '</div>' +
                '<div class="achievements-modal-grid" role="list" aria-label="Achievements, ' + f + '">' +
                (cards || '<span class="achievements-modal-subtitle">' + (f === 'earned' ? 'None earned yet.' : 'Every achievement is earned.') + '</span>') + '</div>';
            modal.querySelector('.achievements-modal-close').onclick = closeAchievementsModal;
            modal.querySelectorAll('.ach-tab').forEach(b => {
                b.onclick = () => { achModalFilter = b.dataset.achFilter; draw(); modal.querySelector('[data-ach-filter="' + achModalFilter + '"]').focus(); };
            });
        };
        draw();

        if (!modal.classList.contains('active')) achModalOpener = document.activeElement;
        requestAnimationFrame(() => {
            overlay.classList.add('active');
            modal.classList.add('active');
            modal.querySelector('.achievements-modal-close').focus();
        });
    }

    function closeAchievementsModal() {
        const overlay = document.getElementById('achievements-modal-overlay');
        const modal = document.getElementById('achievements-modal');
        if (overlay) overlay.classList.remove('active');
        if (modal) modal.classList.remove('active');
        if (achModalOpener && achModalOpener.isConnected) achModalOpener.focus();
        achModalOpener = null;
    }

    window.openAchievementsModal = openAchievementsModal;
    window.closeAchievementsModal = closeAchievementsModal;

    function checkLevelUp() {
        // xpNeeded MUST be recomputed on every iteration — the requirement grows with level. Captured
        // as a const before the loop, one large award grants several levels at the cheapest price and
        // desyncs level/currentXP from totalXP.
        let xpNeeded = calculateXPForNextLevel(userXP.level);
        let guard = 0;

        while (userXP.currentXP >= xpNeeded && guard++ < LEVEL_LOOP_GUARD) {
            userXP.currentXP -= xpNeeded;
            userXP.level++;

            showXPNotification(`Level Up! You're now Level ${userXP.level} · ${levelTitle(userXP.level)}!`, 'levelup', 'party');

            xpNeeded = calculateXPForNextLevel(userXP.level);
        }
    }

    // Today's tasks: pays the ones that are done, and draws them. Done is what the count says; ds.done only keeps one from being paid twice.
    function showTasks($) {
        const tk = todayTasks(), ds = lsJSON('atcDaily', {});
        if (ds.day !== tk.day || !Array.isArray(ds.done)) Object.assign(ds, { day: tk.day, base: tk.map(t => t[3] ? 0 : t[2]()), done: [0, 0, 0] });
        const pr = tk.map((t, i) => t[3] && ds.done[i] ? t[0] : Math.min(t[0], Math.max(0, t[2]() - ds.base[i]))), dn = tk.map((t, i) => pr[i] >= t[0]);
        tk.forEach((t, i) => { if (pr[i] < t[0] || ds.done[i]) return; ds.done[i] = 1; localStorage.setItem('atcDaily', JSON.stringify(ds)); // saved first: never paid twice
            userXP.currentXP += TASK_XP[i]; userXP.totalXP += TASK_XP[i]; checkLevelUp(); saveUserXP(userXP); showXPNotification(`Task done: ${t[1]}! +${TASK_XP[i]} XP`, 'milestone', 'f-ach'); });
        if (localStorage.getItem('atcDaily') !== JSON.stringify(ds)) localStorage.setItem('atcDaily', JSON.stringify(ds));
        const tb = $('xp-daily'), tp = $('xp-tasks'), tkk = tk.day + pr;
        if (tb && tb.dataset.k !== tkk) { tb.dataset.k = tkk; tb.innerHTML = `<span>Today's tasks</span><span class="xp-tasks-dots">${dn.map(d => `<i${d ? ' class="on"' : ''}></i>`).join('')}</span><b>${dn.filter(Boolean).length}/3</b>`;
            if (tp) tp.innerHTML = `<div class="xp-tasks-h"><div><b>Today's tasks</b><span>New every day · up to 1,000 XP</span></div><button type="button" popovertarget="xp-tasks" popovertargetaction="hide" aria-label="Close">✕</button></div>`
                + tk.map((t, i) => `<div class="xp-task${dn[i] ? ' is-done' : ''}"><div><b>${t[1]}</b><span>${['Easy', 'Medium', 'Hard'][i]} · +${TASK_XP[i]} XP</span></div><div class="xp-task-bar" role="progressbar" aria-label="${t[1]}" aria-valuemin="0" aria-valuemax="${t[0]}" aria-valuenow="${pr[i]}"><i style="width:${pr[i] / t[0] * 100}%"></i></div><small>${dn[i] ? 'Done ✓' : pr[i] + ' / ' + t[0]}</small></div>`).join(''); }
    }
    // Work Rewards. Called every tick through awardXP(), so each value is written only when it changed.
    function updateXPDisplay() {
        const $ = id => document.getElementById(id), put = (id, v, p = 'textContent') => { const el = $(id); if (el && el[p] !== String(v)) el[p] = v; };
        const xpNeeded = calculateXPForNextLevel(userXP.level);
        put('xp-level', userXP.level);
        put('xp-current', userXP.currentXP);
        // What is left to the next level, as the artboard reads: "3351 XP · 11548 XP to next level".
        put('xp-needed', Math.max(0, xpNeeded - userXP.currentXP));
        const fill = $('xp-progress-fill'), w = (userXP.currentXP / xpNeeded * 100) + '%';
        if (fill && fill.style.width !== w) fill.style.width = w;
        const bar = $('xp-progress-bar');
        if (bar && bar.getAttribute('aria-valuenow') !== String(userXP.currentXP)) { bar.setAttribute('aria-valuemax', xpNeeded); bar.setAttribute('aria-valuenow', userXP.currentXP); }
        put('xp-total', userXP.totalXP);
        put('xp-today-hours', userXP.todayHours);
        put('xp-streak', userXP.consecutiveDays);
        put('xp-longest-streak', userXP.longestStreak);

        // The earned row (AchEarned): 36 px medallions, rarest first, then View all. Any of them opens
        // the modal. Rebuilt only when what is earned changes.
        const box = $('xp-achievements'), earned = achRarestFirst(userXP.achievements), total = Object.keys(ACHIEVEMENTS).filter(k => achOn(k, userXP.achievements)).length;
        if (box && box.dataset.k !== earned.join()) {
            box.dataset.k = earned.join();
            box.innerHTML =
                '<div class="xp-ach-head"><span>Achievements</span><span class="xp-ach-count">' + earned.length + ' of ' + total + ' earned</span></div>' +
                '<div class="xp-ach-row" aria-label="Earned achievements">' +
                (earned.length ? earned.map(k => {
                    const a = ACHIEVEMENTS[k], tier = ACH_TIER_NAME[achTier(k)];
                    return '<button type="button" class="xp-ach-btn" title="' + a.name + ' · ' + tier + '" aria-label="' + a.name + ', ' + tier + ', earned">' + achMedal(k, 36) + '</button>';
                }).join('') : '<span class="xp-achievements-empty">No achievements yet. Finish a full shift for Day One.</span>') +
                '<button type="button" class="xp-achievements-view-all">View all<span>' + earned.length + '/' + total + '</span></button></div>';
            box.querySelectorAll('button').forEach(b => { b.onclick = () => openAchievementsModal(); });
        }

        if (!tkIn) showTasks($);
        const ms = $('xp-next-milestone');
        if (ms) {
            const f = achShiftH() / 8, next = [2, 4, 6, 8].find(h => h * f > userXP.todayHours);
            // "6-Hour Almost There" reads as "6-Hour · Almost There".
            if (next) put('xp-next-milestone', `${Math.ceil(next * f - userXP.todayHours)}h to ${MILESTONE_BONUSES[next].label.replace(' ', ' · ')}`);
            const d = next ? 'flex' : 'none';
            if (ms.style.display !== d) ms.style.display = d;
        }
    }

    // Toasts stack top right, each 10 px below the lowest one still showing: from the top each was
    // given, since one still sliding in has a transform its box would carry.
    const xpToastTop = () => Array.prototype.reduce.call(document.querySelectorAll('.xp-milestone-notification, .ach-toast'),
        (top, n) => Math.max(top, (parseFloat(n.style.top) || 20) + n.offsetHeight + 10), 20);

    function showXPNotification(message, type = 'hourly', icon = 'f-xp') {
        const notification = document.createElement('div');
        notification.className = `xp-milestone-notification xp-notif-${type}`;
        notification.innerHTML = attIcon(icon) + ' ' + escapeHtml(message);
        notification.style.top = `${xpToastTop()}px`;
        document.body.appendChild(notification);

        setTimeout(() => {
            notification.remove();
        }, 3000);
    }

    // AchToast: the medallion's one-time reveal (560 ms), held 4 s, then a 180 ms fade.
    // xp 0 is a restore: the achievement was already earned, so it pays nothing and shows no chip.
    function showAchievementToast(k, xp) {
        const a = ACHIEVEMENTS[k];
        if (!a) return;
        const t = document.createElement('div'), tier = achTier(k), label = xp ? 'Achievement Unlocked' : 'Achievement Restored';
        t.className = 'ach-toast ach-ui';
        t.setAttribute('role', 'status');
        t.setAttribute('aria-live', 'polite');
        t.setAttribute('aria-label', label + ' · ' + a.name + (xp ? ' · +' + xp + ' XP' : ''));
        t.innerHTML = achMedal(k, 40, false, true) +
            '<span class="ach-toast-text"><span class="ach-toast-label ach-t-' + tier + '">' + label + '</span>' +
            '<span class="ach-toast-name">' + a.name + '</span><span class="ach-toast-desc">' + a.desc + '</span></span>' +
            (xp ? '<span class="ach-toast-chip">+' + xp + ' XP</span>' : '');
        t.style.top = xpToastTop() + 'px';
        document.body.appendChild(t);
        setTimeout(() => t.classList.add('is-out'), 4000);
        setTimeout(() => t.remove(), 4180);
    }

    // The XP of the first step a score reaches (each [threshold, xp], best first), else floor.
    // below: lower is better (reaction times).
    const xpTier = (v, steps, floor, below) => { for (const [t, xp] of steps) if (below ? v < t : v >= t) return xp; return floor; };

    function awardGameXP(gameType, performance) {
        let xpGained = 0;
        let message = '';

        switch (gameType) {
            case 'snake': {
                const snakeScoreVal = performance.score || 0;
                xpGained = xpTier(snakeScoreVal, [[20, 60], [15, 45], [10, 30], [5, 18], [1, 8]], 2);
                // Levels pays for progress as well as score: scoring alone would pay a long Endless run more
                // than clearing the twelve authored stages.
                const snakeStages = performance.stagesCleared || 0;
                if (snakeStages > 0) xpGained += Math.min(snakeStages * 10, 60);
                if (performance.isHighScore) xpGained += 15;
                // Ceiling well inside AC_MAX_XP_PER_GAME (300), so neither the
                // client gate nor the server budget in sync.yml needs to move.
                xpGained = Math.max(0, Math.min(150, xpGained));

                const snakeModeLabel = (typeof SNAKE_MODE_META === 'object' &&
                                        SNAKE_MODE_META[performance.mode])
                    ? SNAKE_MODE_META[performance.mode].label : 'Snake';
                const snakeExtra = snakeStages > 0 ? `, ${snakeStages} stage${snakeStages > 1 ? 's' : ''}` : '';
                message = `+${xpGained} XP (${snakeModeLabel}: ${snakeScoreVal} pts${snakeExtra}${performance.isHighScore ? ' · New Record!' : ''})`;
                break;
            }

            case 'typist': {
                const ksScoreVal = performance.score || 0;
                xpGained = xpTier(ksScoreVal, [[1500, 90], [1100, 70], [800, 50], [500, 32], [250, 18]], 8);
                if (performance.isHighScore) xpGained += 20;
                xpGained = Math.min(150, xpGained);
                message = `+${xpGained} XP (Keystorm: ${performance.wpm || 0} wpm · ${performance.accuracy || 0}%${performance.isHighScore ? ' · New Record!' : ''})`;
                break;
            }

            case 'tetris': {
                const tetrisLinesVal = performance.lines || 0;
                const tetrisLevelVal = performance.level || 1;
                xpGained = xpTier(tetrisLinesVal, [[40, 100], [20, 65], [10, 40], [4, 20], [1, 10]], 3);
                xpGained += Math.min(tetrisLevelVal * 5, 25); // Level bonus
                if (performance.isHighScore) xpGained += 25;
                message = `+${xpGained} XP (Tetris: ${tetrisLinesVal} lines, Lvl ${tetrisLevelVal}${performance.isHighScore ? ' · New Record!' : ''})`;
                break;
            }

            case 'aim': {
                // The shooting range pays by the medal, the longer courses a little more; without one, by what was hit.
                const p = performance;
                // A shift is ten minutes, not one: paid by the wave, and for getting out.
                if (p.mode === 'horde' || p.mode === 'squad') { xpGained = Math.min(40, 8 * (p.helped || 0)) + Math.min(200, 10 * Math.max(0, (p.wave || 1) - 1)) + Math.min(10, p.hits || 0) + (p.won ? 50 : 0) + (p.isHighScore && p.hits ? 20 : 0); message = `+${xpGained} XP (${p.name}: wave ${p.wave}, ${p.text}${p.won ? ' · Got out' : ''}${p.isHighScore ? ' · New best!' : ''})`; break; }
                // Red against blue: for kills and the win, and only when it counted.
                if (p.mode === 'teams') { xpGained = p.fair ? Math.min(60, 4 * (p.kills || 0)) + (p.won ? 40 : 10) : 0; message = xpGained ? `+${xpGained} XP (${p.name}: ${p.kills || 0} kills${p.won ? ' · Won' : ''})` : ''; break; }
                xpGained = (p.medal ? [0, 35, 60, 90][p.medal] : Math.min(15, p.hits || 0)) + (p.medal ? { loop: 8, long: 10, depot: 15 }[p.mode] || 0 : 0) + (p.isHighScore && p.hits ? 20 : 0);
                message = `+${xpGained} XP (${p.name}: ${p.text}${p.medal ? ' · ' + RG_RANK[p.medal] : ''}${p.isHighScore ? ' · New best!' : ''})`;
                break;
            }

            case 'breakout': {
                const brkScore = performance.score || 0;
                const brkLevel = performance.level || 1;
                xpGained = xpTier(brkScore, [[1500, 120], [800, 85], [400, 55], [200, 35], [100, 25]], 12);
                xpGained += Math.min(brkLevel * 8, 50); // level bonus
                if (performance.isHighScore) xpGained += 30;
                message = `+${xpGained} XP (Breakout: ${brkScore} pts, Lvl ${brkLevel}${performance.isHighScore ? ' · New Record!' : ''})`;
                break;
            }

            case 'pool':
            case 'snooker':
            case 'nineball':
            case 'quickfire': {
                // Computed in pool-game.js (the CPU's tier, 2 Players, a tournament match; snooker's reds
                // and break bonus), where the headless XP tests pin it; re-clamped here as Ludo's is.
                xpGained = Math.max(0, Math.min(AC_MAX_XP_PER_GAME, Math.round(performance.xp || 0)));
                const snk = gameType === 'snooker', p = performance;
                const tier = { easy: 'Easy', normal: 'Normal', hard: 'Hard', pro: 'Pro' }[p.tier] || '';
                const brk = snk && p.vsCPU && (p.highBreak || 0) >= 50 ? `, a ${p.highBreak} break` : '';
                const vs = p.opponent ? ` vs ${p.opponent}` : '';
                const what = gameType === 'quickfire' ? `${p.score || 0} pts${p.isHighScore ? ' · New best!' : ''}` : p.tour ? (p.won ? `${p.round} won!` : `${p.round}, good game`)
                    : p.online ? (p.won ? `won online${vs}${p.forfeit ? ' (forfeit)' : ''}!` : `good game${vs}`)
                    : p.vsCPU ? (p.won ? `beat the ${tier} CPU${brk}!` : `good ${snk ? 'frame' : 'game'} vs the ${tier} CPU${brk}`)
                    : p.won ? 'Player 1 wins' : 'good game';
                message = `+${xpGained} XP (${{ snooker: 'Snooker', nineball: '9-Ball', quickfire: 'Quick Fire' }[gameType] || 'Pool'}: ${what})`;
                break;
            }

            case 'ludo': {
                // The award is computed in endLudoGame (placement, tokens home, captures, tier, board size),
                // where the headless XP tests pin it. Re-clamped here because AC_MAX_XP_PER_GAME is the host's
                // contract with the sync anti-cheat budget, and this is the last point before it lands.
                xpGained = Math.max(0, Math.min(AC_MAX_XP_PER_GAME, Math.round(performance.xp || 0)));
                const ludoSeats = performance.players || 2;
                if (performance.online) message = `+${xpGained} XP (Ludo: ${performance.won ? 'won online' : 'good game online, ' + performance.tokensHome + '/4 home'})`;
                else if (!performance.vsCPU) {
                    message = `+${xpGained} XP (Ludo: ${ludoSeats}P hot-seat)`;
                } else if (performance.won) {
                    message = `+${xpGained} XP (Ludo: beat the ${performance.tier} CPU!)`;
                } else {
                    message = `+${xpGained} XP (Ludo: ${performance.tokensHome}/4 home vs ${performance.tier} CPU)`;
                }
                break;
            }
        }

        if (xpGained > 0) {
            userXP.currentXP += xpGained;
            userXP.totalXP += xpGained;
            userXP.gameSessions = (userXP.gameSessions || 0) + 1;
            syncNote(l => { l.xp += xpGained; l.sessions++; });

            checkLevelUp();

            checkAchievements();
            checkGameAchievements(gameType, performance);

            saveUserXP(userXP);
            // A finished match may have moved a career win count that no
            // per-frame scoreboard function redraws.
            refreshGameScoreBtn(gameType);
            updateXPDisplay();
            showXPNotification(message, 'game', LB_BOARDS[gameType] ? LB_BOARDS[gameType].icon : 'f-xp');
            // Every game writes its record to localStorage before calling this, so this is the one point
            // that knows a personal best just landed and has the storage to prove it. Without it a record
            // reached the gist only if the player happened to press the refresh button.
            if (performance && performance.isHighScore) queueScoreSync();
        }
    }

    // IMAGE BOX — the image fills the card; everything else lives in a menu opened by
    // right-clicking the image or its hover kebab. Every handler is delegated from document,
    // because renderFullContent() can rebuild the right panel and drop per-node listeners.
    // DESK CARD (design: Desk card · image and quote, one menu): the right column's last card. A picture,
    // a quote over it or on its own, and one menu for both, from the kebab or a right-click.
    const DESK_D = {
        image: 'M4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11A1.5 1.5 0 0 1 4.5 5zM3 15.5l5-5 4 4 2.5-2.5 6.5 6.5M15.5 10a1.5 1.5 0 1 0 0-3a1.5 1.5 0 0 0 0 3z',
        link: 'M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1',
        fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
        trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3',
        edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
        quote: 'M4.5 18c2.4-.6 4-2.6 4-5.2V7H4v5.5h4.5M14.5 18c2.4-.6 4-2.6 4-5.2V7H14v5.5h4.5'
    };
    const DESK_KEBAB = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><circle cx="5" cy="12" r="0.6"/><circle cx="12" cy="12" r="0.6"/><circle cx="19" cy="12" r="0.6"/></svg>';
    const DESK_HTML = `
                <section class="desk" aria-label="Desk card: your image and quote">
                    <div class="desk-body"></div>
                    <input type="file" accept="image/*" class="desk-file" hidden tabindex="-1" aria-hidden="true">
                    <div class="desk-menu" role="menu" aria-label="Desk options" hidden></div>
                    <div class="desk-toast" role="status" hidden><span></span><button type="button" data-desk="undo">Undo</button></div>
                </section>`;
    let deskQuoteIdx = 0, deskMenu = false, deskEditing = false, deskUndo = null, deskToastTimer = 0, deskBound = false;
    const deskEl = () => document.querySelector('#total-time-summary .desk');
    const deskHasImg = () => imageBoxReady && !!imageBoxSrc && !imageBoxFailed;
    const deskQuote = () => quotesArray[Math.min(deskQuoteIdx, quotesArray.length - 1)] || null;
    const deskAttr = v => escapeHtml(v).replace(/"/g, '&quot;');
    function deskSaveIdx() { localStorage.setItem('deskQuote', JSON.stringify({ i: deskQuoteIdx })); }

    // Every DESK_QUOTE_MS the quote fades out (DESK_FADE_MS) and the next fades in, without pausing.
    // The editor replaces the quote while it is open, so a quote is never moved on mid-edit.
    const DESK_QUOTE_MS = 10000, DESK_FADE_MS = 450;
    function deskNextQuote() {
        const el = deskEl(), fig = el && el.querySelector('.desk-q');
        if (!fig || quotesArray.length < 2 || document.documentElement.classList.contains('atc-playing')) return;
        fig.classList.add('is-fading');
        setTimeout(() => {
            deskQuoteIdx = (deskQuoteIdx + 1) % quotesArray.length;
            deskSaveIdx();
            const q = deskQuote();
            if (!fig.isConnected || !q) return;
            fig.querySelector('blockquote').textContent = q.text;
            fig.querySelector('figcaption').textContent = '— ' + q.author;
            fig.classList.remove('is-fading');
        }, DESK_FADE_MS);
    }

    function initDesk() {
        // The quotes cycle on their own (deskNextQuote); a reload picks up where they were.
        quotesArray = loadQuotes();
        deskQuoteIdx = (lsJSON('deskQuote', { i: 0 }).i || 0) % Math.max(1, quotesArray.length);
        currentImageURL = loadImageURL();
        currentImageFit = loadImageFit();
        initDeskEvents();
        if (currentImageURL === IMAGE_BOX_IDB_REF) {
            loadImageBlob().then((blob) => {
                // A new image may have landed while this was reading.
                if (currentImageURL !== IMAGE_BOX_IDB_REF || imageBoxBlob) return;
                if (blob) { imageBoxBlob = blob; setImageBoxSrc(URL.createObjectURL(blob)); }
                else { currentImageURL = ''; saveImageURL(''); }
            }).catch(() => { imageBoxFailed = true; }).then(() => { imageBoxReady = true; renderDesk(); });
        } else {
            setImageBoxSrc(currentImageURL);
            imageBoxReady = true;
        }
        renderDesk();
    }

    function renderDesk() {
        const el = deskEl();
        if (!el) return;
        const body = el.querySelector('.desk-body'), img = deskHasImg(), q = deskQuote();
        el.classList.toggle('has-img', img);
        if (deskEditing) {
            const e = deskEditing === 'edit' && q, title = e ? 'Edit quote' : 'Add a quote';
            body.innerHTML = `<form class="desk-edit" aria-label="${title}"><b>${title}</b>
                <label for="desk-q-text">Quote</label><textarea id="desk-q-text" rows="4" placeholder="Type the line that keeps you going">${e ? escapeHtml(q.text) : ''}</textarea>
                <label for="desk-q-author">Said by</label><input id="desk-q-author" type="text" maxlength="60" placeholder="Optional" value="${e ? deskAttr(q.author) : ''}">
                <div><button type="button" class="desk-ghost" data-desk="cancel">Cancel</button><button type="submit" class="desk-primary">Save quote</button></div></form>`;
            body.querySelector('textarea').focus();
            return;
        }
        const quote = q ? `<figure class="desk-q">${achSvg(DESK_D.quote, 18)}<blockquote>${escapeHtml(q.text)}</blockquote><figcaption>— ${escapeHtml(q.author)}</figcaption></figure>` : '';
        body.innerHTML = img || q
            ? (img ? `<img class="desk-img" alt="Your desk image" draggable="false" style="object-fit: ${currentImageFit}">` + (q ? '<span class="desk-scrim"></span>' : '') : '<span class="desk-qbg"></span>') + quote +
              `<button type="button" class="desk-kebab" data-desk="kebab" aria-label="Desk options: image and quote" aria-haspopup="menu" aria-expanded="${deskMenu}">${DESK_KEBAB}</button>` +
              (img && !q && localStorage.getItem('imageBoxHintSeen') !== '1' ? '<span class="desk-hint">Right-click for options</span>' : '')
            : `<div class="desk-empty"><b>${imageBoxFailed ? 'That image didn’t load' : 'Make this corner yours'}</b><span>A picture, a line that keeps you going, or both.</span>
               <div><button type="button" class="desk-primary" data-desk="browse">${achSvg(DESK_D.image, 16)}Add image</button><button type="button" class="desk-ghost" data-desk="edit">${achSvg(DESK_D.quote, 16)}Add quote</button></div>
               <button type="button" class="desk-link" data-desk="${imageBoxFailed ? 'remove-img">Remove the broken image' : 'link">or paste an image link'}</button></div>`;
        const im = body.querySelector('.desk-img');
        if (!im) return;
        im.addEventListener('error', () => { if (!im.isConnected) return; imageBoxFailed = true; closeDeskMenu(); renderDesk(); });
        im.src = imageBoxSrc;
    }

    // x, y: the menu's corner inside the card; none puts it under the kebab.
    function openDeskMenu(x, y) {
        const el = deskEl(), menu = el && el.querySelector('.desk-menu');
        if (!menu || deskEditing) return;
        const img = deskHasImg(), q = deskQuote();
        const mi = (act, d, label, danger) => `<button type="button" class="desk-mi${danger ? ' is-danger' : ''}" role="menuitem" data-desk="${act}">${achSvg(d, 16)}<span>${label}</span></button>`;
        menu.innerHTML = '<span class="desk-ml">Image</span>' + mi('browse', DESK_D.image, (img ? 'Replace' : 'Add') + ' image…') + mi('link', DESK_D.link, 'Use an image link…') +
            (img ? mi('fit', DESK_D.fit, currentImageFit === 'cover' ? 'Fit whole image' : 'Fill the card') : '') + (currentImageURL ? mi('remove-img', DESK_D.trash, 'Remove image', 1) : '') +
            '<span class="desk-sep"></span><span class="desk-ml">Quote' + (quotesArray.length > 1 ? ` · ${Math.min(deskQuoteIdx, quotesArray.length - 1) + 1} of ${quotesArray.length}` : '') + '</span>' +
            mi('edit', DESK_D.edit, q ? 'Edit quote…' : 'Add quote…') + (q ? mi('add', DESK_D.quote, 'Add another quote…') + mi('remove-quote', DESK_D.trash, 'Remove quote', 1) : '');
        menu.hidden = false;
        const W = el.clientWidth, H = el.clientHeight, w = menu.offsetWidth, h = menu.offsetHeight, top = Math.min(y === undefined ? 58 : y, H - h - 8);
        menu.style.left = Math.max(8, Math.min(x === undefined ? W - w - 10 : x, W - w - 8)) + 'px';
        menu.style.top = (h + 16 > H ? top : Math.max(8, top)) + 'px';   // taller than the card: it overhangs upwards
        localStorage.setItem('imageBoxHintSeen', '1');
        el.querySelector('.desk-hint')?.remove();
        deskMenu = true;
        el.querySelector('.desk-kebab')?.setAttribute('aria-expanded', 'true');
        menu.querySelector('button').focus({ preventScroll: true });
    }

    function closeDeskMenu(focus) {
        const el = deskEl(), menu = el && el.querySelector('.desk-menu');
        if (!menu || menu.hidden) return;
        menu.hidden = true;
        deskMenu = false;
        const k = el.querySelector('.desk-kebab');
        if (k) { k.setAttribute('aria-expanded', 'false'); if (focus) k.focus({ preventScroll: true }); }
    }

    // A line at the card's foot for five seconds, with Undo when there is something to undo.
    function deskToast(text, undo) {
        clearTimeout(deskToastTimer);
        deskUndo = undo || null;
        const t = deskEl() && deskEl().querySelector('.desk-toast');
        if (!t) return;
        t.hidden = !text;
        if (!text) return;
        t.firstElementChild.textContent = text;
        t.lastElementChild.hidden = !undo;
        deskToastTimer = setTimeout(() => deskToast(null), 5000);
    }

    function deskSaveQuote(form) {
        const text = form.querySelector('textarea').value.trim(), author = form.querySelector('input').value.trim() || 'You', q = deskQuote();
        const add = deskEditing !== 'edit' || !q;
        deskEditing = false;
        if (text && add) {
            quotesArray.push({ text, author });
            deskQuoteIdx = quotesArray.length - 1;
            if (xpSystemReady && !userXP.achievements.includes('curator')) unlockAchievement('curator');
        } else if (text) Object.assign(q, { text, author });
        if (text) { saveQuotes(quotesArray); deskSaveIdx(); }
        renderDesk();
    }

    function deskRemoveQuote() {
        const i = Math.min(deskQuoteIdx, quotesArray.length - 1), q = quotesArray.splice(i, 1)[0];
        deskQuoteIdx = Math.max(0, Math.min(i, quotesArray.length - 1));
        saveQuotes(quotesArray); deskSaveIdx(); renderDesk();
        deskToast('Quote removed', () => { quotesArray.splice(i, 0, q); deskQuoteIdx = i; saveQuotes(quotesArray); deskSaveIdx(); renderDesk(); });
    }

    function setImageBoxSrc(src) {
        if (imageBoxSrc.startsWith('blob:')) URL.revokeObjectURL(imageBoxSrc);
        imageBoxSrc = src || '';
        imageBoxFailed = false;
    }

    // ref is what localStorage keeps: a link, or IMAGE_BOX_IDB_REF with blob already stored.
    function applyImage(ref, blob) {
        if (ref !== IMAGE_BOX_IDB_REF && currentImageURL === IMAGE_BOX_IDB_REF) clearImageBlob().catch(() => {});
        currentImageURL = ref;
        saveImageURL(ref);
        imageBoxBlob = blob || null;
        setImageBoxSrc(blob ? URL.createObjectURL(blob) : ref);
        imageBoxReady = true;
        deskToast(null);
        closeDeskMenu();
        renderDesk();
        if (xpSystemReady && !userXP.achievements.includes('picturePerfect')) unlockAchievement('picturePerfect');
    }

    function setImageFromFile(file) {
        if (!file || !/^image\//.test(file.type)) { deskToast('That file isn’t an image'); return; }
        saveImageBlob(file).then(() => applyImage(IMAGE_BOX_IDB_REF, file)).catch(() => deskToast('Couldn’t save that image'));
    }

    function changeImage() {
        closeDeskMenu();
        const newURL = prompt('Paste an image link:', currentImageURL === IMAGE_BOX_IDB_REF ? '' : currentImageURL);
        if (newURL !== null && newURL.trim() !== '') applyImage(newURL.trim(), null);
    }

    function removeImage() {
        if (!currentImageURL) return;
        const undo = { ref: currentImageURL, blob: imageBoxBlob };
        if (currentImageURL === IMAGE_BOX_IDB_REF) clearImageBlob().catch(() => {});
        currentImageURL = '';
        saveImageURL('');
        imageBoxBlob = null;
        setImageBoxSrc('');
        closeDeskMenu();
        renderDesk();
        deskToast('Image removed', () => undo.blob
            ? saveImageBlob(undo.blob).then(() => applyImage(IMAGE_BOX_IDB_REF, undo.blob)).catch(() => deskToast('Couldn’t restore the image'))
            : applyImage(undo.ref, null));
    }

    function toggleImageFit() {
        currentImageFit = currentImageFit === 'cover' ? 'contain' : 'cover';
        saveImageFit(currentImageFit);
        renderDesk();
    }

    function handleImageBoxDrop(dt) {
        if (!dt) return;
        const file = Array.from(dt.files || []).find(f => /^image\//.test(f.type));
        if (file) { setImageFromFile(file); return; }
        // An image dragged out of another tab arrives as its link, not a file.
        const link = (dt.getData('text/uri-list') || dt.getData('text/plain') || '')
            .split(/\r?\n/).map(l => l.trim()).find(l => /^https?:\/\//i.test(l));
        if (link) applyImage(link, null);
        else if (dt.files && dt.files.length) deskToast('That file isn’t an image');
    }

    function initDeskEvents() {
        if (deskBound) return;
        deskBound = true;
        setInterval(deskNextQuote, DESK_QUOTE_MS);
        const inDesk = t => t && t.closest && t.closest('#total-time-summary .desk');
        const ACT = {
            kebab: () => deskMenu ? closeDeskMenu(true) : openDeskMenu(),
            browse: () => deskEl().querySelector('.desk-file').click(),
            link: changeImage, fit: toggleImageFit, 'remove-img': removeImage, 'remove-quote': deskRemoveQuote,
            undo: () => { const u = deskUndo; deskToast(null); if (u) u(); },
            edit: () => { deskEditing = deskQuote() ? 'edit' : 'add'; renderDesk(); },
            add: () => { deskEditing = 'add'; renderDesk(); },
            cancel: () => { deskEditing = false; renderDesk(); }
        };
        document.addEventListener('click', (e) => {
            const act = inDesk(e.target) && e.target.closest('[data-desk]'), a = act && act.dataset.desk;
            if (deskMenu && a !== 'kebab' && !(inDesk(e.target) && e.target.closest('.desk-menu') && !a)) closeDeskMenu();
            if (a) ACT[a]();
        });
        document.addEventListener('submit', (e) => {
            if (!inDesk(e.target)) return;
            e.preventDefault();
            deskSaveQuote(e.target);
        });
        document.addEventListener('contextmenu', (e) => {
            const el = inDesk(e.target);
            if (el && !deskEditing && e.target.closest('.desk-body') && (deskHasImg() || deskQuote())) {
                e.preventDefault();
                const r = el.getBoundingClientRect();
                openDeskMenu(e.clientX - r.left, e.clientY - r.top);
            } else if (deskMenu && !(el && e.target.closest('.desk-menu'))) closeDeskMenu();
        });
        document.addEventListener('change', (e) => {
            if (!e.target.classList || !e.target.classList.contains('desk-file')) return;
            const file = e.target.files && e.target.files[0];
            e.target.value = '';
            if (file) setImageFromFile(file);
        });
        const bodyOf = (e) => inDesk(e.target) && e.target.closest('.desk-body');
        document.addEventListener('dragover', (e) => {
            const b = bodyOf(e);
            if (!b) return;
            e.preventDefault();
            if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
            b.classList.add('is-drag');
        });
        document.addEventListener('dragleave', (e) => { const b = bodyOf(e); if (b && !b.contains(e.relatedTarget)) b.classList.remove('is-drag'); });
        document.addEventListener('drop', (e) => {
            const b = bodyOf(e);
            if (!b) return;
            e.preventDefault();
            b.classList.remove('is-drag');
            handleImageBoxDrop(e.dataTransfer);
        });
        // Capture on window, before the document-level game shortcuts: Escape there resets the
        // running game, and 1–9 switch games.
        window.addEventListener('keydown', (e) => {
            const el = deskEl();
            if (!el || !(deskMenu || (deskEditing && el.contains(document.activeElement)))) return;
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                if (deskMenu) closeDeskMenu(true); else { deskEditing = false; renderDesk(); }
                return;
            }
            const menu = el.querySelector('.desk-menu');
            if (deskMenu && menu.contains(document.activeElement) && /^(ArrowDown|ArrowUp|Home|End)$/.test(e.key)) {
                const items = Array.from(menu.querySelectorAll('button'));
                let i = items.indexOf(document.activeElement);
                i = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
                items[i].focus();
                e.preventDefault();
            }
            if (e.key !== 'Tab') e.stopPropagation();
        }, true);
        window.addEventListener('resize', () => closeDeskMenu());
    }


    const modernStyles = `
        <style id="attendance-modern-styles">
            @import url('https://fonts.googleapis.com/css2?family=Inter:ital,opsz,wght@0,14..32,100..900;1,14..32,100..900&display=swap');
            @import url('https://fonts.googleapis.com/css2?family=Orbitron:wght@400;500;600;700;800;900&display=swap');
            @import url('https://fonts.googleapis.com/css2?family=Share+Tech+Mono&display=swap');
            @import url('https://fonts.googleapis.com/css2?family=Sora:wght@400;500;600;700&family=Chakra+Petch:wght@500;600;700&display=swap');

            /* not the blur: one that fades is another program for the browser at each size, half a second of pauses as a game starts */
            .developer-info, .settings-button, .pip-button { --att-fades: background-color, border-color, color, box-shadow, transform, opacity, filter; }
            html.atc-playing *, html.atc-playing *::before, html.atc-playing *::after { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }
            :root {
                --aurora-1: #667eea;
                --aurora-2: #764ba2;
                --aurora-3: #f093fb;
                --aurora-4: #4facfe; --aurora-5: #6c5ce7; --aurora-6: #a29bfe;
            }

            .attendance-summary {
                font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                background: linear-gradient(135deg, rgba(255, 255, 255, 0.12), rgba(255, 255, 255, 0.04));
                backdrop-filter: blur(28px) saturate(160%);
                -webkit-backdrop-filter: blur(28px) saturate(160%);
                border: 1px solid rgba(255, 255, 255, 0.22);
                border-radius: 24px;
                box-shadow:
                    0 8px 32px rgba(0, 0, 0, 0.1),
                    0 1px 2px rgba(0, 0, 0, 0.05),
                    inset 0 1px 0 rgba(255, 255, 255, 0.12),
                    5px 5px 15px rgba(0, 0, 0, 0.08),
                    -5px -5px 15px rgba(255, 255, 255, 0.05);
                margin: 32px auto;
                padding: 32px;
                max-width: 1600px;
                position: relative;
                overflow: hidden;
                transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1), background 0.5s ease, color 0.5s ease, border-color 0.5s ease;
                transform-style: preserve-3d;
                display: flex;
                gap: 24px;
                align-items: flex-start;
                /* Performance optimizations to prevent animation resets */
                will-change: transform;
                isolation: isolate;
            }

            .left-panel {
                width: 400px;
                display: flex;
                flex-direction: column;
                gap: 20px;
                flex-shrink: 0;
                /* CSS isolation to prevent reflows in other panels from affecting games */
                contain: layout style paint;
                will-change: contents;
                transform: translateZ(0);
                backface-visibility: hidden;
                transition: width 0.35s ease, opacity 0.3s ease, margin 0.35s ease;
            }

            /* Game Mode OFF — collapse side panels */
            .left-panel.game-mode-hidden,
            .right-panel.game-mode-hidden {
                width: 0 !important;
                min-width: 0 !important;
                opacity: 0 !important;
                overflow: hidden !important;
                margin: 0 !important;
                padding: 0 !important;
                pointer-events: none !important;
                flex-shrink: 1 !important;
                gap: 0 !important;
                max-height: 0 !important;
                height: 0 !important;
                transform: none !important;
            }

            #total-time-summary.game-mode-off {
                width: fit-content;
                transform: scale(0.9);
                transform-origin: top center;
                transition: transform 0.35s cubic-bezier(0.4, 0, 0.2, 1);
            }
            #total-time-summary:not(.game-mode-off) {
                transform: scale(1);
                transform-origin: top center;
                transition: transform 0.35s cubic-bezier(0.4, 0, 0.2, 1);
            }

            .main-attendance-content {
                flex: 1;
                min-width: 0;
                display: flex;
                flex-direction: column;
            }

            .right-panel {
                width: 400px;
                display: flex;
                flex-direction: column;
                gap: 20px;
                flex-shrink: 0;
                transition: width 0.35s ease, opacity 0.3s ease, margin 0.35s ease;
            }

            .attendance-summary::before {
                content: '';
                position: absolute;
                top: 0;
                left: 0;
                right: 0;
                height: 2px;
            }

            .emoji-display {
                font-size: 4rem;
                line-height: 1;
                filter: drop-shadow(0 6px 12px rgba(0, 0, 0, 0.25));
                cursor: pointer;
            }

            .summary-title {
                font-size: 1.2rem;
                font-weight: 700;
                font-variation-settings: 'wght' 700;
                color: var(--att-text);
                margin: 0;
                letter-spacing: -0.02em;
            }

            .modern-table {
                width: 100%;
                border-collapse: collapse;
                margin: 24px 0;
                background: rgba(255, 255, 255, 0.06);
                backdrop-filter: blur(8px);
                -webkit-backdrop-filter: blur(8px);
                border-radius: 16px;
                overflow: hidden;
                box-shadow: 0 4px 16px rgba(0, 0, 0, 0.1);
                border: 1px solid rgba(255, 255, 255, 0.1);
                transition: background 0.5s ease, box-shadow 0.5s ease;
            }

            .modern-table th {
                padding: 16px 20px;
                font-weight: 600;
                font-size: 0.875rem;
                text-transform: uppercase;
                letter-spacing: 0.05em;
                border: none;
            }

            .attendance-summary .modern-table thead th {
                background-color: transparent !important;
                background-image: none !important;
                position: static !important;
                top: auto !important;
                z-index: auto !important;
            }

            .modern-table td {
                padding: 16px 20px;
                border: none;
                border-bottom: 1px solid rgba(255, 255, 255, 0.1);
                font-weight: 500;
                color: rgba(255, 255, 255, 0.7);
                transition: background-color 0.2s ease, color 0.5s ease, border-color 0.5s ease;
            }

            .modern-table tbody tr {
                transition: all 0.1s ease;
            }

            .modern-table tbody tr:hover {
                background: rgba(255, 255, 255, 0.1);
                transform: scale(1.01);
            }

            .modern-table tbody tr:nth-child(even) {
                background: rgba(255, 255, 255, 0.03);
            }

            .gap-warning {
                background: linear-gradient(135deg, #ffeaa7, #fab1a0) !important;
                color: #2d3436 !important;
                font-weight: 600;
                text-align: center;
                padding: 12px !important;
                border-radius: 8px;
                margin: 8px 0;
                animation: warningPulse 1s ease-in-out infinite;
            }

            /* Bottom Control Bar — sits as normal flex child inside main-attendance-content */
            .bottom-control-bar {
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 10px;
                margin-top: auto;
                padding-top: 18px;
                width: 100%;
            }

            .developer-info {
                background: rgba(255, 255, 255, 0.08);
                backdrop-filter: blur(12px);
                border: 1px solid rgba(255, 255, 255, 0.15);
                border-radius: 12px;
                padding: 12px 16px;
                cursor: pointer;
                transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1); transition-property: var(--att-fades);
                font-size: 1.1rem;
                color: var(--aurora-1);
                text-decoration: none;
                position: relative;
            }

            .developer-info:hover {
                transform: scale(1.08) translateY(-4px);
                background: rgba(255, 255, 255, 0.12);
                border-color: rgba(255, 255, 255, 0.25);
                box-shadow: 0 8px 16px color-mix(in srgb, var(--aurora-1) 30%, transparent);
                z-index: 1000;
            }

            .settings-button {
                background: rgba(255, 255, 255, 0.08);
                backdrop-filter: blur(12px);
                border: 1px solid rgba(255, 255, 255, 0.15);
                border-radius: 12px;
                padding: 12px 16px;
                cursor: pointer;
                transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1); transition-property: var(--att-fades);
                font-size: 1.1rem;
                color: var(--aurora-2);
            }

            .settings-button:hover {
                transform: scale(1.08) translateY(-4px);
                background: rgba(255, 255, 255, 0.12);
                border-color: rgba(255, 255, 255, 0.25);
                box-shadow: 0 8px 16px color-mix(in srgb, var(--aurora-2) 30%, transparent);
            }

            /* Picture-in-Picture Button Styles - Material Design 3 FAB */
            .pip-button {
                background: var(--att-accent);
                color: var(--att-on-accent);
                border: none;
                border-radius: 16px;
                padding: 14px 24px;
                cursor: pointer;
                transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1); transition-property: var(--att-fades);
                z-index: 1000;
                font-size: 0.875rem;
                font-weight: 600;
                display: none; /* Hidden by default, shown when PiP is supported */
                box-shadow: 0 8px 16px rgba(0, 0, 0, 0.24), 0 4px 8px rgba(0, 0, 0, 0.12);
                backdrop-filter: blur(12px);
                border: 1px solid rgba(255, 255, 255, 0.2);
                letter-spacing: 0.5px;
            }

            .pip-button:hover {
                transform: none;
            }

            .pip-button:active {
                transform: scale(0.98);
            }

            .pip-icon {
                display: inline-block;
                margin-right: 6px;
                font-size: 1rem;
                transition: transform 0.3s ease;
            }

            .pip-button:hover .pip-icon {
                transform: scale(1.1);
            }

            .pip-button:focus {
                outline: 2px solid color-mix(in srgb, var(--aurora-1) 60%, transparent);
                outline-offset: 2px;
            }

            .settings-button:focus,
            .developer-info:focus {
                outline: 2px solid color-mix(in srgb, var(--aurora-2) 60%, transparent);
                outline-offset: 2px;
            }

            /* ATTENDANCE TOKENS (design: Attendance widget · revamped). Glass dark by default, Glass light
               under a light scheme, Cyberpunk from its own --rt-* colours. The About dialog and the float
               placeholder read them here; the float window copies them every tick. */
            .attendance-summary {
                --att-panel: #24202F; --att-border: rgba(255, 255, 255, 0.09); --att-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
                --att-text: #EEEAF6; --att-muted: #A8A2B8; --att-accent: #8B78F0; --att-on-accent: #14111F; --att-ink: #B3A6FF;
                --att-track: #2E2A3B; --att-inner: rgba(255, 255, 255, 0.045); --att-inner-b: rgba(255, 255, 255, 0.07);
                --att-display: 'Sora', system-ui, sans-serif; --att-scheme: dark;
                --att-card: rgba(36, 32, 48, 0.72); --att-ok: #5FD3A1; --att-danger: #FF8A95;
                --att-low: #7CB8FF; --att-tense: #FFB86B; --att-void: #B9A8FF; --att-up: #5FD3A1; --att-run: #FFC857; --att-home: #FF8FA3;
            }
            @media (prefers-color-scheme: light) {
                .attendance-summary:not(.retro-theme) {
                    --att-panel: #F6F4FC; --att-border: rgba(255, 255, 255, 0.85); --att-shadow: 0 12px 32px rgba(60, 40, 120, 0.14);
                    --att-text: #1E1B2E; --att-muted: #5B5670; --att-accent: #6D5BD0; --att-on-accent: #FFFFFF; --att-ink: #5A47BF;
                    --att-track: #D9D5E8; --att-inner: rgba(255, 255, 255, 0.6); --att-inner-b: rgba(109, 91, 208, 0.14); --att-scheme: light;
                    --att-card: rgba(255, 255, 255, 0.62); --att-ok: #1E8A5A; --att-danger: #B3261E;
                    --att-low: #1F5FBF; --att-tense: #9A5200; --att-void: #5B3FB8; --att-up: #1E7A50; --att-run: #8A5300; --att-home: #B0164E;
                }
            }
            .attendance-summary.retro-theme {
                --att-panel: var(--rt-panel-strong); --att-border: var(--rt-border); --att-shadow: 0 0 0 1px rgba(var(--rt-accent-rgb), 0.08);
                --att-text: var(--rt-text); --att-muted: var(--rt-text-dim); --att-accent: var(--rt-accent); --att-on-accent: var(--rt-bg-1); --att-ink: var(--rt-accent);
                --att-track: rgba(var(--rt-accent-rgb), 0.16); --att-inner: rgba(var(--rt-accent-rgb), 0.05); --att-inner-b: var(--rt-border);
                --att-display: 'Chakra Petch', 'Sora', sans-serif; --att-scheme: dark;
                --att-card: var(--rt-panel); --att-ok: #00F0A8; --att-danger: #FF5A6E;
                --att-low: #00E5FF; --att-tense: #F8E71C; --att-void: #B388FF; --att-up: #00F0A8; --att-run: #F8E71C; --att-home: #FF2BD6;
            }

            /* FLOAT PLACEHOLDER: the widget while its timer floats. */
            .pip-placeholder { flex: 1; min-height: 300px; box-sizing: border-box; padding: 28px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; text-align: center; color: var(--att-text); font-family: 'Sora', system-ui, sans-serif; }
            .pip-ph-disc { width: 64px; height: 64px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: var(--att-inner); border: 1px solid var(--att-inner-b); }
            .pip-ph-title { font: 700 20px var(--att-display); }
            .pip-ph-desc { max-width: 300px; font-size: 13px; line-height: 1.5; color: var(--att-muted); }
            .pip-ph-back { margin-top: 6px; height: 44px; padding: 0 18px; border: 0; border-radius: 12px; display: flex; align-items: center; gap: 8px; background: var(--att-accent); color: var(--att-on-accent); font: 600 13px 'Sora', system-ui, sans-serif; cursor: pointer; transition: transform 0.12s ease; }
            .pip-ph-back:hover { transform: translateY(-1px); }
            .pip-ph-back:focus-visible, .att-about-x:focus-visible { outline: 2px solid var(--att-ink); outline-offset: 2px; }
            /* Cyberpunk never fills a button with its accent under text: outlined instead. */
            .retro-theme .pip-ph-back { border-radius: 0; background: transparent; box-shadow: inset 0 0 0 1px var(--rt-accent); color: var(--rt-accent); }

            /* ABOUT (design: B1 About): a dialog over the control bar, opened by its (i) button. */
            .bottom-control-bar { position: relative; }
            .developer-info, .settings-button { display: inline-flex; align-items: center; justify-content: center; font: inherit; line-height: 1; }
            .pip-icon svg { display: block; }
            .att-about { position: absolute; left: 50%; bottom: calc(100% + 10px); transform: translateX(-50%); z-index: 1001; width: 720px; max-width: calc(100vw - 32px); box-sizing: border-box; padding: 20px 22px; display: flex; flex-direction: column; gap: 16px; border-radius: 20px; background: var(--att-panel); border: 1px solid var(--att-border); box-shadow: var(--att-shadow), 0 24px 60px rgba(0, 0, 0, 0.3); color: var(--att-text); font: 400 13px 'Sora', system-ui, sans-serif; text-align: left; animation: attPop 0.2s cubic-bezier(0.2, 0.8, 0.2, 1) both; }
            .att-about[hidden] { display: none; }
            @keyframes attPop { from { opacity: 0; translate: 0 8px; } }
            .att-about-head, .att-about-foot, .att-about-foot span { display: flex; align-items: center; }
            .att-about-head { gap: 14px; }
            .att-about-app, .att-about-x, .att-about-ver, .att-about-tile, .att-about-chips span { display: flex; align-items: center; justify-content: center; flex-shrink: 0; box-sizing: border-box; background: var(--att-inner); border: 1px solid var(--att-inner-b); }
            .att-about-app, .att-about-x { width: 44px; height: 44px; border-radius: 12px; }
            .att-about-x { padding: 0; color: inherit; cursor: pointer; }
            .att-about-x:hover { border-color: var(--att-ink); }
            .att-about-name { flex-grow: 1; display: flex; flex-direction: column; gap: 2px; font-size: 12px; color: var(--att-muted); }
            .att-about-name b { font: 700 18px var(--att-display); color: var(--att-text); }
            .att-about-ver { height: 26px; padding: 0 10px; border-radius: 13px; color: var(--att-ink); font-size: 12px; font-weight: 700; }
            .att-about-games { margin: 0; padding: 0; list-style: none; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 18px; }
            .att-about-games li { min-height: 36px; display: flex; align-items: center; gap: 10px; min-width: 0; }
            .att-about-games li > span + span { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; line-height: 1.35; color: var(--att-muted); }
            .att-about-games b { color: var(--att-text); }
            .att-about-tile { width: 30px; height: 30px; border-radius: 9px; }
            .att-about-chips { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
            .att-about-chips span { height: 30px; padding: 0 12px 0 10px; gap: 7px; border-radius: 15px; font-size: 12px; font-weight: 600; }
            .att-about-foot { justify-content: space-between; gap: 12px; padding-top: 16px; border-top: 1px solid var(--att-inner-b); font-size: 12px; color: var(--att-muted); }
            .att-about-foot span { gap: 6px; }

            /* COLOUR ICONS (attIcon) sit in a line of text where the emoji sat. */
            .att-ico { display: inline-block; vertical-align: -0.25em; flex-shrink: 0; }
            .emoji-display .att-ico { display: block; }

            /* WORKSPACE (design: Attendance widget · workspace layout): the day in the middle; games and
               the team's board on the left; rewards and the desk card on the right. */
            #total-time-summary { display: grid; grid-template-columns: 320px minmax(0, 1fr) 320px; gap: 16px; padding: 20px; max-width: 1296px; align-items: stretch; }
            #total-time-summary > .left-panel, #total-time-summary > .right-panel, #total-time-summary > .ws-center { width: auto; min-width: 0; display: flex; flex-direction: column; gap: 16px; }
            #total-time-summary > .game-mode-hidden, #total-time-summary.game-mode-off > :is(.left-panel, .right-panel) { display: none !important; } /* by the widget's own class: a rebuilt panel has no mark yet */
            #total-time-summary > .pip-placeholder { grid-column: 1 / -1; }
            #total-time-summary > .pip-hidden { display: none !important; }
            #total-time-summary .left-panel .snake-game-container { padding: 12px; border-radius: 22px; }
            .ws-card { position: relative; box-sizing: border-box; padding: 18px 22px; border-radius: 22px; background: var(--att-card); border: 1px solid var(--att-border); box-shadow: var(--att-shadow); backdrop-filter: blur(18px); color: var(--att-text); font-family: 'Sora', system-ui, sans-serif; }

            /* The header: mood, title and the day's one line, then Settings, About and Float. */
            #total-time-summary .ws-head { height: 76px; flex-shrink: 0; margin: 0; padding: 0 4px; display: flex; align-items: center; justify-content: flex-start; gap: 16px; text-align: left; position: relative; z-index: 3; }
            #total-time-summary .ws-head .emoji-display { width: 68px; height: 68px; flex-shrink: 0; box-sizing: border-box; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 46px; animation: none; background: color-mix(in srgb, var(--ws-tone) 12%, transparent); border: 2px solid color-mix(in srgb, var(--ws-tone) 50%, transparent); }
            #total-time-summary .ws-head .emoji-display:hover { transform: scale(1.06); }
            #total-time-summary .ws-head .emoji-display .att-ico[data-icon^="clown"] { width: 100%; height: 100%; } /* photo fills the ring */
            #total-time-summary .ws-head .emoji-display:focus-visible { outline: 2px solid var(--att-ink); outline-offset: 3px; }
            .ws-title { flex-grow: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
            #total-time-summary .ws-head .summary-title { margin: 0; font: 700 26px/1.1 var(--att-display); }
            .attendance-summary:not(.retro-theme) .ws-head .summary-title { color: var(--att-text); -webkit-text-fill-color: var(--att-text) !important; } /* the portal colours h2 */
            .ws-sub { font-size: 12px; color: var(--att-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            #total-time-summary .ws-head .bottom-control-bar { width: auto; margin: 0; padding: 0; gap: 8px; flex-shrink: 0; }
            #total-time-summary .ws-head .settings-button, #total-time-summary .ws-head .developer-info { width: 44px; height: 44px; padding: 0; border-radius: 12px; background: var(--att-inner); border: 1px solid var(--att-inner-b); box-shadow: none; transform: none; }
            #total-time-summary .ws-head .pip-button { height: 44px; padding: 0 16px 0 12px; gap: 8px; border: 0; border-radius: 12px; background: var(--att-accent); color: var(--att-on-accent); box-shadow: none; transform: none; font: 600 13px 'Sora', system-ui, sans-serif; letter-spacing: 0; }
            #total-time-summary .ws-head .pip-icon { margin: 0; }
            #total-time-summary .ws-head .att-about { top: calc(100% + 10px); bottom: auto; left: auto; right: 0; transform: none; }
            /* About hangs from the header (its right edge, the bar's), so Game Mode off can span it. */
            #total-time-summary .ws-head .bottom-control-bar { position: static; }
            /* Game Mode off: the widget is 640 px, so About spans the header instead of overhanging its left edge. */
            #total-time-summary.game-mode-off .ws-head .att-about { left: 0; right: 0; width: auto; padding: 16px 18px; gap: 14px; }
            #total-time-summary.game-mode-off .att-about-games { gap: 4px 14px; }

            /* The time card: the countdown, when it ends, and the mood path over the progress bar. */
            .ws-time { display: flex; flex-direction: column; gap: 14px; }
            .ws-time-top { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; }
            .ws-free { display: flex; flex-direction: column; gap: 2px; }
            .ws-k { font-size: 11px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: var(--ws-tone); }
            .ws-big { font: 700 52px/1 var(--att-display); font-variant-numeric: tabular-nums; color: var(--att-text); }
            .ws-at { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; padding-bottom: 4px; font-size: 11px; color: var(--att-muted); }
            .ws-at b { font: 700 22px var(--att-display); color: var(--att-ink); font-variant-numeric: tabular-nums; }
            .ws-path { height: 32px; display: flex; justify-content: space-between; align-items: center; }
            .ws-path:empty, #total-time-summary.game-mode-off .ws-path:empty { display: none; }
            .ws-slot { width: 24px; height: 24px; box-sizing: border-box; border-radius: 50%; display: flex; align-items: center; justify-content: center; border: 1px solid transparent; }
            .ws-slot .att-ico { opacity: .4; }
            .ws-slot.is-past .att-ico { opacity: .85; }
            .ws-slot.is-now { width: 32px; height: 32px; background: color-mix(in srgb, var(--ws-tone) 14%, transparent); border: 1.5px solid var(--ws-tone); }
            .ws-slot.is-now .att-ico { opacity: 1; }
            .attendance-summary:not(.retro-theme) .ws-time .progress-bar { height: 8px; margin: 0; border-radius: 4px; background: var(--att-track); box-shadow: none; transform: none; }
            .attendance-summary:not(.retro-theme) .ws-time .progress-fill { border-radius: 4px; background: var(--ws-fill) !important; animation: none !important; box-shadow: none; }

            /* Today's attendance: status, the day on a timeline, the punch log, the totals. */
            .ws-day { flex-grow: 1; display: flex; flex-direction: column; gap: 16px; }
            .ws-day-head { display: flex; align-items: center; justify-content: space-between; font-size: 16px; font-weight: 700; }
            .ws-pill { height: 28px; padding: 0 12px; border-radius: 14px; display: flex; align-items: center; gap: 8px; background: var(--att-inner); border: 1px solid var(--att-inner-b); font-size: 12px; font-weight: 600; }
            .ws-pill i { width: 8px; height: 8px; border-radius: 50%; background: var(--ws-dot); }
            .ws-tl { display: flex; flex-direction: column; gap: 6px; }
            .ws-tl-bar { position: relative; height: 30px; border-radius: 8px; background: var(--att-inner); border: 1px solid var(--att-inner-b); overflow: hidden; }
            .ws-tl-shift { position: absolute; top: 0; bottom: 0; background: color-mix(in srgb, var(--att-accent) 13%, transparent); border-left: 1px dashed var(--att-accent); border-right: 1px dashed var(--att-accent); }
            .ws-tl-work { position: absolute; top: 6px; bottom: 6px; border-radius: 6px; background-color: var(--ws-fill); background-image: repeating-linear-gradient(135deg, rgba(255, 255, 255, .28) 0 4px, transparent 4px 8px); animation: wsStripeCrawl 1.23s linear infinite; }
            /* One horizontal repeat of the 45° stripes (8 × √2 px) per cycle: the Punch Log chevrons' speed. */
            @keyframes wsStripeCrawl { to { background-position: 11.314px 0; } }
            .ws-tl-now { position: absolute; top: 2px; bottom: 2px; width: 2px; border-radius: 1px; background: var(--att-text); }
            .ws-tl-ticks { position: relative; height: 14px; }
            .ws-tl-ticks span { position: absolute; transform: translateX(-50%); font-size: 10px; color: var(--att-muted); font-variant-numeric: tabular-nums; }
            .ws-tl-ticks span:first-child { transform: none; } .ws-tl-ticks span:last-child { transform: translateX(-100%); }
            .attendance-summary:not(.retro-theme) .ws-day .modern-table { margin: 0; table-layout: fixed; background: none; backdrop-filter: none; border: 1px solid var(--att-inner-b); border-radius: 14px; box-shadow: none; }
            .attendance-summary:not(.retro-theme) .ws-day .modern-table thead { background: var(--att-inner); }
            .attendance-summary:not(.retro-theme) .ws-day .modern-table th { height: 36px; padding: 0 14px; background: none; font-size: 11px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; text-align: left; color: var(--att-muted); }
            .attendance-summary:not(.retro-theme) .ws-day .modern-table th:first-child { width: 40px; }
            .attendance-summary:not(.retro-theme) .ws-day .modern-table td { height: 48px; padding: 0 14px; font-size: 14px; text-align: left; color: var(--att-text); border-top: 1px solid var(--att-inner-b); font-variant-numeric: tabular-nums; }
            .attendance-summary:not(.retro-theme) .ws-day .modern-table td:first-child, .attendance-summary:not(.retro-theme) .ws-day .modern-table td:last-child { color: var(--att-muted); }
            .ws-totals { margin-top: auto; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
            .ws-tot { height: 64px; box-sizing: border-box; padding: 0 16px; border-radius: 14px; background: var(--att-inner); border: 1px solid var(--att-inner-b); display: flex; flex-direction: column; justify-content: center; gap: 3px; font-size: 11px; color: var(--att-muted); }
            .ws-tot b { font: 700 18px var(--att-display); color: var(--att-text); font-variant-numeric: tabular-nums; white-space: nowrap; }
            .ws-tot.is-target b { color: var(--att-ink); }

            /* GAME MODE OFF (design: Attendance summary · Game Mode off): the centre alone, as one 640px
               panel. The cards flatten into it and Today's attendance sits under a rule. */
            #total-time-summary.game-mode-off { width: 640px; max-width: 100%; box-sizing: border-box; grid-template-columns: minmax(0, 1fr); transform: none; }
            /* Laptops: the right column drops under the other two (Game Mode off keeps its one column). */
            @media (max-width: 1380px) { #total-time-summary { grid-template-columns: 320px minmax(0, 1fr); } #total-time-summary > .right-panel { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; } }
            #total-time-summary.game-mode-off > .ws-center { gap: 18px; padding: 20px 22px; border-radius: 24px; background: var(--att-card); border: 1px solid var(--att-border); box-shadow: var(--att-shadow); backdrop-filter: blur(18px); }
            #total-time-summary.game-mode-off .ws-card { padding: 0; border: 0; border-radius: 0; background: none; box-shadow: none; backdrop-filter: none; }
            #total-time-summary.game-mode-off .ws-head { height: auto; padding: 0; gap: 14px; }
            #total-time-summary.game-mode-off .ws-head .emoji-display { width: 60px; height: 60px; font-size: 40px; }
            #total-time-summary.game-mode-off .ws-head .summary-title { font-size: 22px; }
            #total-time-summary.game-mode-off .ws-head .pip-button { padding: 0 14px 0 10px; }
            #total-time-summary.game-mode-off .ws-big { font-size: 46px; }
            #total-time-summary.game-mode-off .ws-at b { font-size: 20px; }
            #total-time-summary.game-mode-off .ws-day { flex-grow: 0; gap: 12px; padding-top: 16px; border-top: 1px solid var(--att-inner-b); }
            #total-time-summary.game-mode-off .ws-day-head { align-items: baseline; }
            #total-time-summary.game-mode-off .ws-tl-bar { height: 26px; }
            /* What only Game Mode off shows (the check-in line, faces on the time axis over the timeline,
               the sessions count, "On shift", the day total, the hint, the rewards strip), and what it hides. */
            .ws-line-off, .ws-sessions, .ws-hint, .ws-rewards, .ws-tl.is-time, .ws-total-row, .ws-out-live b { display: none; }
            #total-time-summary.game-mode-off :is(.ws-line-on, .ws-pill, .ws-bar, .ws-tl.is-day, .ws-totals, .ws-out-live span) { display: none; }
            #total-time-summary.game-mode-off :is(.ws-line-off, .ws-sessions) { display: inline; }
            #total-time-summary.game-mode-off :is(.ws-hint, .ws-tl.is-time, .ws-rewards, .ws-out-live b) { display: flex; }
            #total-time-summary.game-mode-off .ws-total-row.is-multi { display: table-row; }
            #total-time-summary.game-mode-off .ws-path { position: relative; display: block; margin-bottom: -8px; }
            #total-time-summary.game-mode-off .ws-slot { position: absolute; top: 50%; left: var(--x); transform: translate(-50%, -50%); }
            .ws-out-live b { align-items: center; gap: 6px; color: var(--att-ok); font-weight: 600; }
            .ws-out-live b::before { content: ''; width: 8px; height: 8px; border-radius: 50%; background: var(--att-ok); }
            .attendance-summary:not(.retro-theme) .ws-total-row td { height: 44px; background: var(--att-inner); font-size: 13px; font-weight: 700; color: var(--att-text); }
            .ws-sessions { font-size: 12px; font-weight: 400; color: var(--att-muted); }
            .ws-hint { min-height: 44px; box-sizing: border-box; padding: 0 14px; border-radius: 12px; border: 1px dashed var(--att-inner-b); align-items: center; justify-content: center; text-align: center; font-size: 12px; color: var(--att-muted); }
            .ws-rewards { margin-top: auto; flex-wrap: wrap; row-gap: 10px; box-sizing: border-box; padding-top: 14px; border-top: 1px solid var(--att-inner-b); align-items: center; gap: 16px; font-size: 12px; color: var(--att-muted); }
            .ws-rw-streak { display: flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 700; color: var(--att-text); white-space: nowrap; }
            .ws-rw-xp { order: 3; flex: 1 0 100%; min-width: 0; display: flex; align-items: center; gap: 10px; }
            .ws-rw-xp b { height: 28px; padding: 0 12px; border-radius: 14px; display: flex; align-items: center; background: var(--att-accent); color: var(--att-on-accent); white-space: nowrap; }
            .ws-rw-xp > span { flex-grow: 1; height: 6px; border-radius: 3px; background: var(--att-track); overflow: hidden; }
            .ws-rw-xp i { display: block; height: 100%; border-radius: 3px; background: var(--att-accent); }
            .ws-rw-xp em { font-style: normal; font-size: 11px; white-space: nowrap; font-variant-numeric: tabular-nums; }
            .ws-rw-ach { margin-left: auto; white-space: nowrap; }

            /* GAMES (design: the workspace's left card). Colours are tokens, so Cyberpunk's !important look stays. */
            #total-time-summary .snake-game-container { padding: 12px; display: flex; flex-direction: column; gap: 10px; border-radius: 22px; background: var(--att-card); border: 1px solid var(--att-border); box-shadow: var(--att-shadow); backdrop-filter: blur(18px); color: var(--att-text); font-family: 'Sora', system-ui, sans-serif; }
            /* A slim scrollbar under the tiles, as the board's: no track, a rounded thumb. (No scrollbar-width:
               set, Chrome would ignore these rules and draw its own bar with arrows.) */
            #total-time-summary .game-switcher { flex-shrink: 0; box-sizing: border-box; margin: 0; padding: 6px 6px 4px; gap: 6px; border-radius: 14px; background: var(--att-inner); scrollbar-width: auto; scrollbar-color: auto; }
            #total-time-summary .game-switcher::-webkit-scrollbar { height: 4px; }
            #total-time-summary .game-switcher::-webkit-scrollbar-track { background: transparent; margin: 0 10px; }
            #total-time-summary .game-switcher::-webkit-scrollbar-thumb { border-radius: 999px; background: color-mix(in srgb, var(--att-text) 22%, transparent); }
            #total-time-summary .game-switcher::-webkit-scrollbar-thumb:hover { background: color-mix(in srgb, var(--att-text) 40%, transparent); }
            #total-time-summary .game-switch-btn { width: 44px; min-width: 44px; height: 44px; flex-shrink: 0; padding: 0; border-radius: 10px; background: transparent; border: 1.5px solid transparent; box-shadow: none; transform: none; font-size: 26px; transition: transform .12s ease, background .15s ease; }
            #total-time-summary .game-switch-btn:hover { transform: translateY(-1px); background: transparent; border-color: transparent; }
            #total-time-summary .game-switch-btn.active { background: var(--att-panel); border-color: var(--att-accent); box-shadow: none; color: inherit; }
            #total-time-summary .snake-game-header { height: 28px; margin: 0; gap: 8px; }
            #total-time-summary .snake-game-title { display: flex; align-items: center; gap: 8px; font-size: 15px; font-weight: 700; color: var(--att-text); }
            #total-time-summary .snake-scoreboard { gap: 6px; }
            #total-time-summary .snake-score { font-size: 11px; color: var(--att-muted); }
            #total-time-summary :is(.snake-mode-chip, .game-score-btn) { height: 26px; box-sizing: border-box; padding: 0 10px; border-radius: 13px; display: inline-flex; align-items: center; gap: 2px; background: var(--att-inner); border: 1px solid var(--att-inner-b); color: var(--att-text); font: 600 11px 'Sora', system-ui, sans-serif; }
            #total-time-summary .game-score-btn:hover { border-color: var(--att-accent); background: var(--att-inner); }
            #total-time-summary .game-score-btn :is(.gsb-score, .gsb-best) { font-size: 11px; opacity: 1; }
            #total-time-summary .game-score-btn .gsb-sep { margin: 0 2px; font-size: 11px; opacity: .5; }
            #total-time-summary :is(.snake-mode-chip .att-ico, .gsb-trophy) { display: none; }
            #total-time-summary .snake-canvas, #total-time-summary .prayer-panel { border-radius: 12px; }
            /* Square like the canvases (368 x 368, scaled to the column), not a fixed 368 px tall. */
            #total-time-summary .prayer-panel { height: auto; aspect-ratio: 1 / 1; }
            #total-time-summary .snake-game-container { container-type: inline-size; }
            #total-time-summary .snake-game-title { flex-shrink: 1; min-width: 0; white-space: nowrap; overflow: hidden; }
            #total-time-summary .snake-scoreboard { flex-shrink: 0; }
            #total-time-summary .snake-controls { margin: 0; gap: 6px; }
            #total-time-summary .snake-btn { flex: 1 1 0; min-width: 0; height: 44px; padding: 0 8px; border-radius: 12px; background: var(--att-inner); color: var(--att-text); border: 1px solid var(--att-inner-b); box-shadow: none; font: 600 12px 'Sora', system-ui, sans-serif; white-space: nowrap; transition: transform .12s ease, background .15s ease; }
            #total-time-summary .snake-btn:hover { transform: translateY(-1px); box-shadow: none; border-color: var(--att-accent); }
            #total-time-summary .snake-btn:active { transform: none; }
            #total-time-summary .snake-btn.is-primary { background: var(--att-accent); border-color: var(--att-accent); color: var(--att-on-accent); }
            #total-time-summary .snake-btn.is-icon { flex: 0 0 44px; padding: 0; display: flex; align-items: center; justify-content: center; font-size: 20px; }
            #total-time-summary .snake-btn:not(.is-icon) .att-ico { display: none; }
            #total-time-summary :is(.snake-btn, .game-switch-btn, .game-score-btn):focus-visible { outline: 2px solid var(--att-ink); outline-offset: 2px; }

            /* The left column's board: the team by total XP. */
            .ws-board { flex-grow: 1; padding: 14px 16px; display: flex; flex-direction: column; gap: 6px; }
            .ws-board-head { height: 28px; display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 14px; font-weight: 700; }
            .ws-board-head > span { display: flex; align-items: center; gap: 8px; }
            .ws-board-sub { white-space: nowrap; margin-right: 4px; font-size: 11px; font-weight: 400; color: var(--att-muted); }
            .ws-row { height: 40px; box-sizing: border-box; padding: 0 8px; border-radius: 10px; display: flex; align-items: center; gap: 10px; border: 1px solid transparent; font-size: 13px; font-weight: 600; }
            .ws-row.is-me { background: var(--att-inner); border-color: var(--att-accent); }
            .ws-row i { width: 16px; font-style: normal; font-size: 12px; font-weight: 700; color: var(--att-muted); font-variant-numeric: tabular-nums; }
            .ws-row em { width: 28px; height: 28px; flex-shrink: 0; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: var(--att-track); font-style: normal; font-size: 10px; font-weight: 700; }
            .ws-row span { flex-grow: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .ws-row b { font-size: 12px; font-variant-numeric: tabular-nums; }
            .ws-board-tools { display: flex; align-items: center; gap: 4px; }
            .ws-board-sync { width: 28px; height: 28px; padding: 0; border-radius: 8px; border: 1px solid var(--att-inner-b); background: none; display: flex; align-items: center; justify-content: center; font: 400 11px 'Sora', system-ui, sans-serif; color: var(--att-muted); cursor: pointer; }
            .ws-board-sync:hover { background: var(--att-inner); color: var(--att-text); }
            .ws-board-sync[hidden] { display: none; }
            .ws-board-rcv { position: relative; }
            .ws-board-rcv.is-nudge::after { content: ''; position: absolute; top: 3px; right: 3px; width: 7px; height: 7px; border-radius: 50%; background: var(--att-accent); }
            .ws-rcv-link { align-self: center; border: 0; background: none; padding: 6px 4px; font: 500 12px 'Sora', system-ui, sans-serif; color: var(--att-muted); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
            .ws-rcv-link:hover { color: var(--att-text); }
            /* Recovery: the achievements modal's frame, sized to its form. */
            .achievements-modal.rcv-modal { width: min(400px, calc(100vw - 32px)); height: auto; max-height: calc(100vh - 48px); overflow-y: auto; padding: 16px 18px 18px; gap: 12px; }
            .rcv-modal .rcv-lead { margin: 0; font-size: 13px; line-height: 1.5; color: var(--ach-muted); }
            .rcv-modal .rcv-lead b { color: var(--ach-text); }
            .rcv-modal .rcv-form { display: flex; flex-direction: column; gap: 10px; }
            .rcv-modal .rcv-field { display: flex; flex-direction: column; gap: 4px; font-size: 11px; font-weight: 600; letter-spacing: 0.04em; color: var(--ach-muted); }
            .rcv-modal .rcv-field input { height: 44px; box-sizing: border-box; padding: 0 12px; border-radius: 12px; border: 1px solid var(--ach-inner-border); background: var(--ach-inner); color: var(--ach-text); font: 14px var(--ach-font); letter-spacing: 0; outline: none; }
            .rcv-modal .rcv-field input:focus { border-color: var(--ach-accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--ach-accent) 25%, transparent); }
            .rcv-modal .rcv-go { height: 44px; border-radius: 12px; border: 0; padding: 0 16px; font: 600 14px var(--ach-font); cursor: pointer; }
            .rcv-modal .rcv-go { background: var(--ach-accent); color: var(--ach-on-accent); }
            .rcv-modal .rcv-go:disabled { opacity: 0.6; cursor: progress; }
            .rcv-modal .rcv-go:focus-visible { outline: 2px solid var(--ach-focus); outline-offset: 2px; }
            .rcv-modal .rcv-status { min-height: 18px; font-size: 12px; line-height: 1.5; color: var(--ach-muted); }
            .rcv-modal .rcv-status.is-busy { display: flex; align-items: center; gap: 8px; }
            .rcv-modal .rcv-status.is-busy::before { content: ''; width: 14px; height: 14px; flex-shrink: 0; border-radius: 50%; border: 2px solid var(--ach-inner-border); border-top-color: var(--ach-accent); animation: rcv-spin 0.8s linear infinite; }
            @keyframes rcv-spin { to { transform: rotate(360deg); } }
            .rcv-modal .rcv-link { align-self: center; border: 0; background: none; padding: 4px; font: 500 13px var(--ach-font); color: var(--ach-ink); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
            .rcv-modal .rcv-lead .rcv-link { padding: 0 2px; font-size: 12px; }
            .rcv-modal .rcv-link:focus-visible { outline: 2px solid var(--ach-focus); outline-offset: 2px; border-radius: 4px; }
            .rcv-modal .rcv-status.is-hot { color: #FF8A8A; }
            @media (prefers-color-scheme: light) { html:not(.atw-on.atw-retro) .rcv-modal .rcv-status.is-hot { color: #B3263A; } }
            .rcv-modal .rcv-done { display: flex; flex-direction: column; gap: 12px; }
            .rcv-modal .rcv-row { display: flex; gap: 8px; }
            .rcv-modal .rcv-row > * { flex: 1 1 0; }
            /* Asks for six rows (6 × 40 + 5 × 2 gap), so it never stretches the column beside it; a longer list grows into the card, then scrolls. */
            .ws-board-rows.is-long { flex: 1 1 0; min-height: 250px; max-height: none; }
            .ws-board-rows { min-height: 0; max-height: 250px; overflow-y: auto; display: flex; flex-direction: column; gap: 2px; padding-right: 2px; }
            .ws-board-rows::-webkit-scrollbar { width: 6px; }
            .ws-board-rows::-webkit-scrollbar-track { background: transparent; }
            .ws-board-rows::-webkit-scrollbar-thumb { border-radius: 999px; background: color-mix(in srgb, var(--att-text) 22%, transparent); }
            .ws-board-rows::-webkit-scrollbar-thumb:hover { background: color-mix(in srgb, var(--att-text) 40%, transparent); }
            button.ws-row { width: 100%; flex-shrink: 0; background: none; font: inherit; font-size: 13px; font-weight: 600; color: inherit; text-align: left; cursor: default; }
            button.ws-row:hover, button.ws-row[aria-expanded="true"] { background: var(--att-inner); }
            button.ws-row.is-me { position: sticky; top: 0; bottom: 0; z-index: 1; background: linear-gradient(var(--att-inner), var(--att-inner)), var(--att-panel); }
            button.ws-row:focus-visible { outline: 2px solid var(--att-ink); outline-offset: -2px; }
            .ws-join { display: flex; flex-direction: column; gap: 10px; padding: 4px 0; font-size: 12px; line-height: 1.5; color: var(--att-muted); }
            .ws-join-in { height: 44px; box-sizing: border-box; padding: 0 12px; border-radius: 12px; border: 1px solid var(--att-inner-b); background: var(--att-inner); color: var(--att-text); font: 13px 'Sora', system-ui, sans-serif; }
            .ws-join .desk-primary { justify-content: center; }
            .ws-board-empty { padding: 8px; font-size: 12px; font-weight: 400; color: var(--att-muted); }

            /* DESK CARD (design: Desk card · image and quote, one menu). The body clips the picture; the
               menu sits outside it, so a long menu may overhang the card. */
            .desk { position: relative; flex-grow: 1; min-height: 300px; font-family: 'Sora', system-ui, sans-serif; color: var(--att-text); }
            .desk-body { position: absolute; inset: 0; overflow: hidden; border-radius: 22px; border: 1px solid var(--att-border); background: var(--att-card); box-shadow: var(--att-shadow); }
            .desk-body.is-drag { outline: 2px dashed var(--att-accent); outline-offset: -6px; }
            .desk-img { position: absolute; inset: 0; width: 100%; height: 100%; background: #0A0912; }
            .desk-scrim { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(10, 8, 18, 0) 35%, rgba(10, 8, 18, .85) 100%); }
            .desk-qbg { position: absolute; inset: 0; background: radial-gradient(circle at 20% 15%, color-mix(in srgb, var(--att-accent) 33%, transparent) 0%, transparent 55%), radial-gradient(circle at 90% 90%, color-mix(in srgb, var(--att-ink) 20%, transparent) 0%, transparent 50%), var(--att-panel); }
            .desk-q { position: absolute; left: 18px; right: 18px; top: 50%; margin: 0; transform: translateY(-50%); display: flex; flex-direction: column; gap: 6px; }
            .desk.has-img .desk-q { top: auto; bottom: 16px; transform: none; color: #FFFFFF; }
            .desk-q { transition: opacity .45s ease, translate .45s ease; }
            .desk-q.is-fading { opacity: 0; translate: 0 6px; }
            .desk-q svg { opacity: .9; }
            .desk-q blockquote { margin: 0; font-size: 18px; font-style: italic; font-weight: 600; line-height: 1.45; }
            .desk.has-img .desk-q blockquote { font-size: 14px; }
            .desk-q figcaption { font-size: 11px; color: var(--att-muted); }
            .desk.has-img .desk-q figcaption { color: #E2DCEE; }
            .desk-kebab { position: absolute; top: 10px; right: 10px; z-index: 2; width: 44px; height: 44px; padding: 0; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: rgba(20, 18, 26, .55); border: 1px solid rgba(255, 255, 255, .16); backdrop-filter: blur(10px); color: #FFFFFF; cursor: pointer; opacity: 0; transition: opacity .16s ease; }
            .desk:hover .desk-kebab, .desk:focus-within .desk-kebab, .desk-kebab[aria-expanded="true"] { opacity: 1; }
            .desk-hint { position: absolute; left: 12px; top: 18px; padding: 4px 10px; border-radius: 999px; background: rgba(20, 18, 26, .6); color: #E9E4F5; font-size: 11px; pointer-events: none; }
            .desk-empty { position: absolute; inset: 0; box-sizing: border-box; padding: 20px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; text-align: center; border: 2px dashed var(--att-inner-b); border-radius: 22px; font-size: 12px; color: var(--att-muted); }
            .desk-empty b { font-size: 14px; color: var(--att-text); }
            .desk-empty > span { max-width: 220px; }
            .desk-empty div, .desk-edit div { display: flex; gap: 8px; }
            .desk-primary, .desk-ghost { height: 44px; padding: 0 14px; border-radius: 12px; display: flex; align-items: center; gap: 8px; font: 600 13px 'Sora', system-ui, sans-serif; cursor: pointer; }
            .desk-primary { border: 0; background: var(--att-accent); color: var(--att-on-accent); }
            .desk-ghost { background: var(--att-inner); border: 1px solid var(--att-inner-b); color: var(--att-text); }
            .desk-link { padding: 4px; border: 0; background: none; font: inherit; color: var(--att-ink); text-decoration: underline; cursor: pointer; }
            .desk-menu { position: absolute; z-index: 1002; width: 228px; box-sizing: border-box; padding: 6px; display: flex; flex-direction: column; border-radius: 14px; background: var(--att-panel); border: 1px solid var(--att-border); box-shadow: 0 18px 40px rgba(0, 0, 0, .45); }
            .desk-menu[hidden], .desk-toast[hidden] { display: none; }
            .desk-ml { padding: 6px 10px 2px; font-size: 10px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: var(--att-muted); }
            .desk-sep { height: 1px; margin: 4px 6px; background: var(--att-inner-b); }
            .desk-mi { width: 100%; height: 40px; box-sizing: border-box; padding: 0 10px; display: flex; align-items: center; gap: 10px; border: 0; border-radius: 8px; background: transparent; font: 13px 'Sora', system-ui, sans-serif; color: var(--att-text); text-align: left; cursor: pointer; }
            .desk-mi:hover, .desk-mi:focus-visible { background: rgba(127, 120, 160, .18); outline: none; }
            .desk-mi.is-danger { color: var(--att-danger); }
            .desk-mi.is-danger:hover, .desk-mi.is-danger:focus-visible { background: rgba(255, 90, 110, .16); }
            .desk-edit { position: absolute; inset: 0; box-sizing: border-box; padding: 16px; display: flex; flex-direction: column; gap: 10px; background: var(--att-panel); font-size: 14px; }
            .desk-edit label { font-size: 11px; font-weight: 600; color: var(--att-muted); }
            .desk-edit textarea, .desk-edit input { box-sizing: border-box; padding: 10px 12px; border-radius: 12px; border: 1px solid var(--att-inner-b); background: var(--att-inner); color: var(--att-text); font: 13px/1.5 'Sora', system-ui, sans-serif; }
            .desk-edit textarea { flex-grow: 1; min-height: 0; resize: none; }
            .desk-edit input { height: 44px; }
            .desk-edit div { justify-content: flex-end; }
            .desk-edit textarea:focus-visible, .desk-edit input:focus-visible, .desk-kebab:focus-visible, .desk-primary:focus-visible, .desk-ghost:focus-visible { outline: 2px solid var(--att-ink); outline-offset: 1px; }
            .desk-toast { position: absolute; left: 12px; right: 12px; bottom: 12px; z-index: 5; height: 48px; box-sizing: border-box; padding: 0 6px 0 14px; display: flex; align-items: center; justify-content: space-between; border-radius: 12px; background: var(--att-panel); border: 1px solid var(--att-border); box-shadow: 0 10px 24px rgba(0, 0, 0, .3); font-size: 13px; }
            .desk-toast button { height: 36px; padding: 0 12px; border-radius: 8px; border: 0; background: var(--att-inner); color: var(--att-ink); font: 700 13px 'Sora', system-ui, sans-serif; cursor: pointer; }

            .emoji-display, .progress-fill {
                will-change: transform;
            }

            .progress-bar {
                width: 100%;
                height: 12px;
                background: rgba(255, 255, 255, 0.1);
                border-radius: 12px;
                overflow: hidden;
                margin: 24px 0;
                position: relative;
                box-shadow:
                    inset 3px 3px 6px rgba(0, 0, 0, 0.1),
                    inset -3px -3px 6px rgba(255, 255, 255, 0.05);
                /* Isolate progress updates from parent style recalculation */
                contain: layout style;
            }

            .progress-fill {
                height: 100%;
                background: var(--att-accent);
                border-radius: 12px;
                transition: width 0.6s cubic-bezier(0.4, 0, 0.2, 1);
                position: relative;
                overflow: hidden;
                /* Force GPU compositing for smooth width transitions */
                will-change: width;
                transform: translateZ(0);
                backface-visibility: hidden;
            }

            @keyframes gradientFlow {
                0% { background-position: 0% 50%; }
                50% { background-position: 100% 50%; }
                100% { background-position: 0% 50%; }
            }

            @keyframes warningPulse {
                0%, 100% {
                    opacity: 1;
                    transform: scale(1);
                }
                50% {
                    opacity: 0.85;
                    transform: scale(0.98);
                }
            }

            .settings-modal {
                position: fixed;
                top: 50%;
                left: 50%;
                transform: translate(-50%, -50%) scale(0.9);
                background: linear-gradient(135deg, rgba(255, 255, 255, 0.15), rgba(255, 255, 255, 0.1));
                backdrop-filter: blur(30px);
                border: 1px solid rgba(255, 255, 255, 0.2);
                border-radius: 24px;
                padding: 32px;
                min-width: 400px;
                box-shadow:
                    0 20px 60px rgba(0, 0, 0, 0.3),
                    inset 0 1px 0 rgba(255, 255, 255, 0.2);
                z-index: 1000;
                opacity: 0;
                visibility: hidden;
                transition: all 0.3s cubic-bezier(0.68, -0.55, 0.27, 1.55);
            }

            .settings-modal.active {
                opacity: 1;
                visibility: visible;
                transform: translate(-50%, -50%) scale(1);
                max-height: 90vh;
                overflow-y: auto;

                scrollbar-width: none;

                -ms-overflow-style: none;
            }

            .settings-modal.active::-webkit-scrollbar {
                display: none;
            }

            .settings-modal.active {
                scrollbar-width: thin;
                scrollbar-color: rgba(255,255,255,.25) transparent;
            }

            .settings-modal.active::-webkit-scrollbar {
                width: 6px;
            }

            .settings-modal.active::-webkit-scrollbar-track {
                background: transparent;
            }

            .settings-modal.active::-webkit-scrollbar-thumb {
                background: rgba(255,255,255,.25);
                border-radius: 999px;
            }

            .settings-modal.active::-webkit-scrollbar-thumb:hover {
                background: rgba(255,255,255,.45);
            }

            .settings-modal-overlay {
                position: fixed;
                top: 0;
                left: 0;
                right: 0;
                bottom: 0;
                background: rgba(0, 0, 0, 0.6);
                backdrop-filter: blur(5px);
                z-index: 999;
                opacity: 0;
                visibility: hidden;
                transition: all 0.3s ease;
            }

            .settings-modal-overlay.active {
                opacity: 1;
                visibility: visible;
            }

            /* Pool Maximize Modal */
            .pool-modal-overlay {
                position: fixed;
                inset: 0;
                background: rgba(0, 0, 0, 0.65);
                backdrop-filter: blur(8px);
                -webkit-backdrop-filter: blur(8px);
                z-index: 9999;
                display: flex;
                align-items: center;
                justify-content: center;
                opacity: 0;
                visibility: hidden;
                transition: opacity 0.3s ease, visibility 0.3s ease;
            }

            .pool-modal-overlay.active {
                opacity: 1;
                visibility: visible;
            }

            .pool-modal-panel {
                background: linear-gradient(135deg, rgba(255,255,255,0.13), rgba(255,255,255,0.07));
                backdrop-filter: blur(30px);
                -webkit-backdrop-filter: blur(30px);
                border: 1px solid rgba(255,255,255,0.18);
                border-radius: 20px;
                padding: 18px;
                box-shadow: 0 24px 80px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.18);
                width: min(780px, 94vw);
                transform: scale(0.88);
                opacity: 0;
                transition: transform 0.32s cubic-bezier(0.34,1.56,0.64,1), opacity 0.28s ease;
            }

            .pool-modal-panel.active {
                transform: scale(1);
                opacity: 1;
            }

            .settings-title {
                font-size: 1.5rem;
                font-weight: 700;
                margin-bottom: 24px;
            }

            .settings-option {
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 16px;
                margin-bottom: 12px;
                background: rgba(255, 255, 255, 0.05);
                border-radius: 12px;
                border: 1px solid rgba(255, 255, 255, 0.1);
                transition: all 0.3s ease;
            }

            .settings-option:hover {
                background: rgba(255, 255, 255, 0.1);
            }

            .settings-option.disabled {
                opacity: 0.4;
                pointer-events: none;
                cursor: not-allowed;
            }

            .settings-option.disabled:hover {
                transform: none;
                background: rgba(255, 255, 255, 0.05);
            }

            .settings-option-label {
                font-weight: 500;
                color: rgba(255, 255, 255, 0.9);
            }

            /* The modal's groups, one at a time, behind a tab strip like the leaderboard's. */
            .settings-tabs {
                display: flex;
                flex-wrap: wrap;
                gap: 6px;
                margin: -8px 0 18px;
            }
            /* Pill tabs: ⚙️'s groups, and the leaderboard's boards. */
            .settings-tab { padding: 6px 12px; color: rgba(255, 255, 255, 0.7); font: inherit; font-size: 0.8rem; }
            .game-lb-tab { flex: 0 0 auto; padding: 3px 8px; color: rgba(255, 255, 255, 0.6); font-size: 0.62rem; }
            .settings-tab, .game-lb-tab {
                border-radius: 999px; border: 1px solid rgba(255, 255, 255, 0.14); background: rgba(255, 255, 255, 0.05);
                font-weight: 600; white-space: nowrap; cursor: pointer;
            }
            .settings-tab:hover { color: rgba(255, 255, 255, 0.95); }
            .game-lb-tab:hover { color: rgba(255, 255, 255, 0.9); }
            .settings-tab.is-active, .game-lb-tab.is-active { background: color-mix(in srgb, var(--aurora-5) 35%, transparent); border-color: color-mix(in srgb, var(--aurora-6) 70%, transparent); color: #fff; }
            .settings-tab:focus-visible { outline: 2px solid color-mix(in srgb, var(--aurora-6) 90%, transparent); outline-offset: 2px; }
            .settings-tab[hidden] { display: none !important; }
            /* Inside a group: which game the rows below it set. */
            .settings-subhead {
                margin: 18px 2px 8px;
                font-size: 0.7rem;
                font-weight: 700;
                letter-spacing: 0.12em;
                text-transform: uppercase;
                color: rgba(255, 255, 255, 0.62);
            }
            .settings-group > .settings-subhead:first-child { margin-top: 0; }

            .toggle-switch {
                width: 50px;
                height: 26px;
                background: rgba(255, 255, 255, 0.2);
                border-radius: 13px;
                position: relative;
                cursor: pointer;
                transition: background 0.3s ease;
            }

            .toggle-switch.active {
                background: var(--aurora-1);
            }

            .toggle-switch.disabled {
                opacity: 0.5;
                cursor: not-allowed;
                background: rgba(255, 255, 255, 0.1) !important;
            }

            .toggle-switch::after {
                content: '';
                position: absolute;
                top: 3px;
                left: 3px;
                width: 20px;
                height: 20px;
                background: white;
                border-radius: 50%;
                transition: transform 0.3s cubic-bezier(0.68, -0.55, 0.27, 1.55);
                box-shadow: 0 2px 4px rgba(0, 0, 0, 0.2);
            }

            .toggle-switch.active::after {
                transform: translateX(24px);
            }

            .settings-select {
                padding: 10px 16px;
                background: rgba(255, 255, 255, 0.1);
                border: 1px solid rgba(255, 255, 255, 0.2);
                border-radius: 8px;
                color: white;
                font-size: 0.875rem;
                font-weight: 500;
                cursor: pointer;
                outline: none;
                transition: all 0.3s ease;
                min-width: 140px;
            }

            .settings-select:hover {
                background: rgba(255, 255, 255, 0.15);
                border-color: rgba(255, 255, 255, 0.3);
            }

            .settings-select:focus {
                border-color: var(--aurora-1);
                box-shadow: 0 0 0 3px color-mix(in srgb, var(--aurora-1) 20%, transparent);
            }

            .settings-select option {
                background: #2d3436;
                color: white;
                padding: 8px;
            }

            .close-modal-button {
                margin-top: 24px;
                width: 100%;
                padding: 12px;
                background: linear-gradient(135deg, var(--aurora-1), var(--aurora-2));
                border: none;
                border-radius: 12px;
                color: white;
                font-weight: 600;
                cursor: pointer;
                transition: all 0.3s ease;
            }

            .close-modal-button:hover {
                transform: translateY(-2px);
                box-shadow: 0 6px 20px color-mix(in srgb, var(--aurora-1) 40%, transparent);
            }

            @media (max-width: 768px) {

                .summary-title {
                    font-size: 1.5rem;
                }

                .emoji-display {
                    font-size: 3rem;
                }

                .modern-table th,
                .modern-table td {
                    padding: 12px 16px;
                    font-size: 0.875rem;
                }

                .pip-button {
                    bottom: 16px;
                    padding: 12px 20px;
                    font-size: 0.8rem;
                    border-radius: 14px;
                }

                .pip-icon {
                    margin-right: 4px;
                    font-size: 0.9rem;
                }

                .settings-button {
                    transform: translateX(-100px);
                    padding: 10px 14px;
                    font-size: 1rem;
                }

                .settings-button:hover {
                    transform: translateX(-100px) scale(1.08) translateY(-4px) rotate(90deg);
                }

                .developer-info {
                    transform: translateX(50px);
                    padding: 10px 14px;
                    font-size: 1rem;
                }

                .developer-info:hover {
                    transform: translateX(50px) scale(1.08) translateY(-4px);
                    z-index: 1000;
                }
            }

            @media (max-width: 480px) {
                .settings-button {
                    transform: translateX(-70px);
                    padding: 8px 12px;
                    font-size: 0.95rem;
                }

                .settings-button:hover {
                    transform: translateX(-70px) scale(1.08) translateY(-4px) rotate(90deg);
                }

                .developer-info {
                    transform: translateX(30px);
                    padding: 8px 12px;
                    font-size: 0.95rem;
                }

                .developer-info:hover {
                    transform: translateX(30px) scale(1.08) translateY(-4px);
                    z-index: 1000;
                }

                .pip-button {
                    padding: 10px 16px;
                    font-size: 0.75rem;
                }
            }

            @media (prefers-color-scheme: dark) {
                .attendance-summary {
                    background: linear-gradient(135deg, rgba(22, 20, 35, 0.92), rgba(12, 10, 25, 0.88));
                    backdrop-filter: blur(28px) saturate(150%);
                    -webkit-backdrop-filter: blur(28px) saturate(150%);
                    border-color: rgba(255, 255, 255, 0.12);
                    color: rgba(255, 255, 255, 0.92);
                }

                .modern-table {
                    background: rgba(0, 0, 0, 0.25);
                    border: 1px solid rgba(255, 255, 255, 0.08);
                }

                .modern-table td {
                    color: rgba(255, 255, 255, 0.75);
                }

                .pip-button {
                    background: linear-gradient(135deg, var(--aurora-1), var(--aurora-2));
                    border-color: rgba(255, 255, 255, 0.2);
                    color: white;
                }

                .pip-button:hover {
                    box-shadow: 0 6px 20px color-mix(in srgb, var(--aurora-1) 40%, transparent);
                }
            }

            @media (prefers-color-scheme: light) {
                .attendance-summary:not(.retro-theme) {
                    background: linear-gradient(135deg, rgba(255, 255, 255, 0.92), rgba(245, 243, 255, 0.88));
                    backdrop-filter: blur(28px) saturate(150%);
                    -webkit-backdrop-filter: blur(28px) saturate(150%);
                    border-color: color-mix(in srgb, var(--aurora-1) 12%, transparent);
                    color: rgba(0, 0, 0, 0.9);
                    box-shadow:
                        0 8px 32px rgba(0, 0, 0, 0.08),
                        0 1px 2px rgba(0, 0, 0, 0.06),
                        inset 0 1px 0 rgba(255, 255, 255, 0.9);
                }

                .attendance-summary:not(.retro-theme)::before {
                    background: linear-gradient(
                        90deg,
                        transparent,
                        color-mix(in srgb, var(--aurora-1) 50%, transparent),
                        color-mix(in srgb, var(--aurora-2) 50%, transparent),
                        color-mix(in srgb, var(--aurora-3) 50%, transparent),
                        color-mix(in srgb, var(--aurora-4) 50%, transparent),
                        transparent
                    );
                    background-size: 200% 100%;
                    opacity: 0.7;
                }

                .attendance-summary:not(.retro-theme) .modern-table {
                    background: rgba(255, 255, 255, 0.75);
                    backdrop-filter: blur(8px);
                    -webkit-backdrop-filter: blur(8px);
                    box-shadow: 0 2px 12px rgba(0, 0, 0, 0.06);
                    border: 1px solid rgba(0, 0, 0, 0.06);
                }

                .attendance-summary:not(.retro-theme) .modern-table td {
                    color: rgba(0, 0, 0, 0.8);
                    border-bottom: 1px solid rgba(0, 0, 0, 0.06);
                }

                .attendance-summary:not(.retro-theme) .developer-info {
                    background: rgba(255, 255, 255, 0.8);
                    border-color: rgba(0, 0, 0, 0.1);
                    color: var(--aurora-1);
                }

                .attendance-summary:not(.retro-theme):hover {
                    box-shadow:
                        0 12px 40px rgba(0, 0, 0, 0.1),
                        0 4px 12px rgba(0, 0, 0, 0.06),
                        inset 0 1px 0 rgba(255, 255, 255, 0.9);
                }

                .attendance-summary:not(.retro-theme) .pip-button {
                    background: linear-gradient(135deg, var(--aurora-1), var(--aurora-2));
                    border-color: rgba(255, 255, 255, 0.2);
                    color: white;
                }

                .attendance-summary:not(.retro-theme) .pip-button:hover {
                    box-shadow: 0 6px 20px color-mix(in srgb, var(--aurora-1) 40%, transparent);
                }

                .attendance-summary:not(.retro-theme) .snake-game-container {
                    background: rgba(255, 255, 255, 0.8);
                    border-color: rgba(0, 0, 0, 0.1);
                    backdrop-filter: blur(20px);
                    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.1);
                }

                .attendance-summary:not(.retro-theme) .snake-game-title {
                    color: rgba(0, 0, 0, 0.85);
                }

                .attendance-summary:not(.retro-theme) .snake-score {
                    color: rgba(0, 0, 0, 0.65);
                }

                .attendance-summary:not(.retro-theme) .snake-canvas {
                    background: rgba(0, 0, 0, 0.05);
                }

                .attendance-summary:not(.retro-theme) .settings-button {
                    background: rgba(255, 255, 255, 0.8);
                    border-color: rgba(0, 0, 0, 0.1);
                    color: var(--aurora-2);
                }

                .attendance-summary:not(.retro-theme) .game-switcher {
                    background: rgba(0, 0, 0, 0.06);
                    scrollbar-color: rgba(0,0,0,0.15) transparent;
                }
                .attendance-summary:not(.retro-theme) .game-switch-btn {
                    background: rgba(0, 0, 0, 0.06);
                    border-color: rgba(0, 0, 0, 0.12);
                    color: rgba(0, 0, 0, 0.65);
                }
                .attendance-summary:not(.retro-theme) .game-switch-btn:hover {
                    background: rgba(0, 0, 0, 0.1);
                    border-color: rgba(0, 0, 0, 0.2);
                }
                .attendance-summary:not(.retro-theme) .game-switch-btn.active {
                    background: linear-gradient(135deg, var(--aurora-1), var(--aurora-2));
                    border-color: var(--aurora-1);
                    color: white;
                }

                .attendance-summary:not(.retro-theme) .snake-game-over {
                    background: rgba(255, 255, 255, 0.92);
                    box-shadow: 0 8px 32px rgba(0,0,0,0.18);
                }
                .attendance-summary:not(.retro-theme) .snake-game-over h3 {
                    color: #d63031;
                }
                .attendance-summary:not(.retro-theme) .snake-game-over p {
                    color: rgba(0, 0, 0, 0.7);
                }
                .attendance-summary:not(.retro-theme) .snake-game-header {
                    color: rgba(0, 0, 0, 0.85);
                }

                .attendance-summary:not(.retro-theme) .prayer-panel {
                    background: linear-gradient(160deg, #f0f2f5 0%, #e8edf4 50%, #f0f2f5 100%);
                }
                .attendance-summary:not(.retro-theme) .prayer-panel::before {
                    background: radial-gradient(ellipse at 50% 30%, color-mix(in srgb, var(--aurora-1) 10%, transparent) 0%, transparent 65%);
                }
                .attendance-summary:not(.retro-theme) .prayer-screen {
                    background: rgba(255, 255, 255, 0.75);
                    border-color: color-mix(in srgb, var(--aurora-1) 22%, transparent);
                    box-shadow: 0 0 18px color-mix(in srgb, var(--aurora-1) 10%, transparent), inset 0 0 8px rgba(0,0,0,0.04);
                }
                .attendance-summary:not(.retro-theme) .prayer-label {
                    color: #4c5fd5;
                }
                .attendance-summary:not(.retro-theme) .prayer-digital {
                    color: #059669;
                    text-shadow: 0 0 8px rgba(5,150,105,0.25);
                }
                .attendance-summary:not(.retro-theme) .prayer-sublabel {
                    color: rgba(0,0,0,0.58);
                }
                .attendance-summary:not(.retro-theme) .prayer-plus-btn {
                    box-shadow: 0 4px 14px color-mix(in srgb, var(--aurora-1) 30%, transparent), 0 2px 6px rgba(0,0,0,0.12);
                }
                .attendance-summary:not(.retro-theme) .prayer-reset-btn {
                    border-color: rgba(0,0,0,0.12);
                    background: rgba(0,0,0,0.05);
                    color: rgba(0,0,0,0.5);
                }
                .attendance-summary:not(.retro-theme) .prayer-reset-btn:hover {
                    background: rgba(239,68,68,0.12);
                    color: #dc2626;
                    border-color: rgba(239,68,68,0.3);
                }

            }

            /* Business and Material: a flat, quiet panel shadow. */
            .attendance-summary:is(.biz-theme, .mat-theme) {
                box-shadow: 0 4px 20px rgba(0, 0, 0, 0.08) !important;
            }

            /* ═══ CYBERPUNK HUD THEME — generated from cyber-dev/cyber-theme.css, do not edit here ═══ */
            /* CYBERPUNK HUD THEME
               Generated from cyber-dev/cyber-theme.css. Do not edit the copy in the
               userscript; run node cyber-dev/reinsert.js.

               TOKEN CONTRACT: three user-set groups, none derived from another.
                 STRUCTURE   --rt-bg-1  --rt-bg-2
                 ACCENTS     --rt-accent  --rt-cyber-hl  --rt-cyber-panel
                 LEGIBILITY  --rt-text  --rt-glow-color  --rt-border-color
               Dim variants derive from their OWN parent by opacity alone.
               All type reads --rt-text, all bloom --rt-glow, all frames --rt-border
               or --rt-outline. The one allowed inversion is a --rt-text fill carrying
               --rt-bg-1 glyphs; an accent fill carrying text never is (a dark
               Highlight would hide the label). --rt-outline redraws the border a
               clip-path cuts away, with four 1px drop-shadows that follow the clip. */

            .retro-theme {
                /* -- STRUCTURE (user-set) -- */
                --rt-bg-1: #0a0608;
                --rt-bg-2: #160b10;
                --rt-panel: rgba(6, 7, 16, 0.82);
                --rt-panel-strong: rgba(4, 5, 12, 0.94);

                /* -- ACCENTS (user-set) -- */
                --rt-accent: #fcee0a;
                --rt-accent-rgb: 252, 238, 10;
                /* Highlight + Panel need pre-JS defaults, or every consumer is invalid.
                   Panel has no -rgb companion: nothing takes it at partial alpha. */
                --rt-cyber-hl: var(--rt-cyan, #5ef6ff);
                --rt-cyber-hl-rgb: var(--rt-cyan-rgb, 94, 246, 255);
                --rt-cyber-panel: var(--rt-cyan, #5ef6ff);

                /* -- LEGIBILITY (user-set, independent of everything above) -- */
                --rt-text: #f6ece8;
                --rt-text-rgb: 246, 236, 232;
                --rt-glow-color: #ff3b4e;
                --rt-glow-rgb: 255, 59, 78;
                --rt-border-color: #ff3b4e;
                --rt-border-rgb: 255, 59, 78;

                /* Pre-JS fallback for Highlight and Panel only, never painted directly.
                   No other fixed hue exists: one no swatch can reach cannot be fixed. */
                --rt-cyan: #5ef6ff;
                --rt-cyan-rgb: 94, 246, 255;

                /* -- SEMANTIC ROLES -- accent marks what is TARGETED (remaining, live),
                   data marks what is MEASURED (worked, elapsed, logged). */
                --rt-data: var(--rt-cyber-hl);
                --rt-data-rgb: var(--rt-cyber-hl-rgb);

                /* -- DERIVED: opacity off their own parent, no cross-hue mixing -- */
                --rt-text-dim: rgba(var(--rt-text-rgb), 0.72);
                --rt-text-faint: rgba(var(--rt-text-rgb), 0.42);
                --rt-border: rgba(var(--rt-border-rgb), 0.38);
                --rt-border-strong: rgba(var(--rt-border-rgb), 0.85);
                --rt-grid: rgba(var(--rt-border-rgb), 0.07);
                /* Raw stored preference; no CSS rule may read it. */
                --rt-glow-mul: 0.6;

                /* GLOW SCALE, 0 to 1: pre-JS fallback for the value applyCyberTokens()
                   writes. Every glow scales RADIUS and alpha from zero, so 0 is no glow. */
                --rt-glow-k: 0.6;

                --rt-glow:
                    0 0 calc(6px * var(--rt-glow-k))
                        rgba(var(--rt-glow-rgb), calc(0.95 * var(--rt-glow-k))),
                    0 0 calc(22px * var(--rt-glow-k))
                        rgba(var(--rt-glow-rgb), calc(0.55 * var(--rt-glow-k))),
                    0 0 calc(48px * var(--rt-glow-k))
                        rgba(var(--rt-glow-rgb), calc(0.30 * var(--rt-glow-k)));

                /* Restrained pair for chrome that should be lit but not shouting. */
                --rt-glow-soft:
                    0 0 calc(4px * var(--rt-glow-k))
                        rgba(var(--rt-glow-rgb), calc(0.75 * var(--rt-glow-k))),
                    0 0 calc(16px * var(--rt-glow-k))
                        rgba(var(--rt-glow-rgb), calc(0.35 * var(--rt-glow-k)));
                --rt-scanline: rgba(var(--rt-border-rgb), 0.055);

                /* -- RUNTIME: written from outside this stylesheet -- */
                /* Written per render by renderFullContent() on .progress-bar, where the
                   playhead is drawn. Declared so it is never unset: an unset var()
                   invalidates the whole declaration. */
                --rt-progress: 0%;

                /* 45-degree hazard hatching. */
                --rt-hazard: repeating-linear-gradient(
                    45deg,
                    var(--rt-border-color) 0 5px,
                    transparent 5px 11px);
                --rt-hazard-dim: repeating-linear-gradient(
                    45deg,
                    rgba(var(--rt-border-rgb), 0.30) 0 5px,
                    transparent 5px 11px);
                /* Subtractive chevrons for meters. */
                --rt-chevron: repeating-linear-gradient(
                    115deg,
                    rgba(0, 0, 0, 0.55) 0 3px,
                    transparent 3px 9px);

                /* Chromatic aberration, warm one way, cool the other. Keep it at 2px. */
                --rt-aberr:
                    2px 0 rgba(var(--rt-accent-rgb), 0.55),
                    -2px 0 rgba(var(--rt-data-rgb), 0.40);

                /* 1px tick comb. */
                --rt-comb: repeating-linear-gradient(
                    90deg,
                    rgba(var(--rt-border-rgb), 0.75) 0 1px,
                    transparent 1px 3px,
                    rgba(var(--rt-border-rgb), 0.40) 3px 4px,
                    transparent 4px 7px);

                /* POSITIVE chevron: this one IS the meter fill. One 16px period, which
                   rtHazardCrawl walks exactly. */
                --rt-chevron-fill: repeating-linear-gradient(
                    115deg,
                    var(--rt-data) 0 8px,
                    rgba(var(--rt-data-rgb), 0.35) 8px 16px);

                /* One token outlining whatever silhouette --rt-clip cuts. Opaque on
                   purpose: stacked semi-transparent drop-shadows compound into a muddy edge. */
                --rt-outline:
                    drop-shadow(1px 0 0 var(--rt-border-color))
                    drop-shadow(-1px 0 0 var(--rt-border-color))
                    drop-shadow(0 1px 0 var(--rt-border-color))
                    drop-shadow(0 -1px 0 var(--rt-border-color));
            }

            /* PANEL SHAPE — cyberPanelShape, as .rt-shape-NAME on #total-time-summary.
               clip-path clips overflow AND box-shadow, so it goes only on elements with
               nothing escaping their box; the container takes border-radius only. */

            .retro-theme.rt-shape-notched {
                --rt-radius: 0px;
                --rt-radius-sm: 0px;
                --rt-cut: 26px;
                /* Right-angle STEP cut out of the bottom-right only. */
                --rt-clip: polygon(
                    0 0,
                    100% 0,
                    100% calc(100% - var(--rt-cut)),
                    calc(100% - var(--rt-cut)) calc(100% - var(--rt-cut)),
                    calc(100% - var(--rt-cut)) 100%,
                    0 100%
                );
                --rt-bk-inset: 3px;
            }

            /* The default. */
            .retro-theme,
            .retro-theme.rt-shape-chamfered {
                --rt-radius: 2px;
                --rt-radius-sm: 2px;
                --rt-cut: 18px;
                /* Top-right and bottom-left cut corners. */
                --rt-clip: polygon(
                    0 0,
                    calc(100% - var(--rt-cut)) 0,
                    100% var(--rt-cut),
                    100% 100%,
                    var(--rt-cut) 100%,
                    0 calc(100% - var(--rt-cut))
                );
                --rt-bk-inset: 3px;
            }

            .retro-theme.rt-shape-stepped {
                --rt-radius: 0px;
                --rt-radius-sm: 0px;
                --rt-cut: 9px;
                /* Terraced: two right-angle jumps on the top-right. */
                --rt-clip: polygon(
                    0 0,
                    calc(100% - var(--rt-cut) * 2) 0,
                    calc(100% - var(--rt-cut) * 2) var(--rt-cut),
                    calc(100% - var(--rt-cut)) var(--rt-cut),
                    calc(100% - var(--rt-cut)) calc(var(--rt-cut) * 2),
                    100% calc(var(--rt-cut) * 2),
                    100% 100%,
                    0 100%
                );
                --rt-bk-inset: 3px;
            }

            .retro-theme.rt-shape-rounded {
                --rt-radius: 14px;
                --rt-radius-sm: 10px;
                --rt-cut: 0px;
                --rt-clip: none;
                --rt-bk-inset: 7px;
            }

            /* CORNER BRACKETS + SCHEMATIC DOTS — painted as background layers because
               ::before and ::after are already taken on nearly every panel. */

            .retro-theme {
                --rt-bk-len: 12px;
                --rt-bk-w: 2px;
                --rt-bk-c: var(--rt-border-color);
                --rt-bk-dot: 3px;
                --rt-brackets:
                    /* top-left L */
                    linear-gradient(var(--rt-bk-c), var(--rt-bk-c))
                        left var(--rt-bk-inset) top var(--rt-bk-inset) /
                        var(--rt-bk-len) var(--rt-bk-w) no-repeat,
                    linear-gradient(var(--rt-bk-c), var(--rt-bk-c))
                        left var(--rt-bk-inset) top var(--rt-bk-inset) /
                        var(--rt-bk-w) var(--rt-bk-len) no-repeat,
                    /* top-right L */
                    linear-gradient(var(--rt-bk-c), var(--rt-bk-c))
                        right var(--rt-bk-inset) top var(--rt-bk-inset) /
                        var(--rt-bk-len) var(--rt-bk-w) no-repeat,
                    linear-gradient(var(--rt-bk-c), var(--rt-bk-c))
                        right var(--rt-bk-inset) top var(--rt-bk-inset) /
                        var(--rt-bk-w) var(--rt-bk-len) no-repeat,
                    /* bottom-left L */
                    linear-gradient(var(--rt-bk-c), var(--rt-bk-c))
                        left var(--rt-bk-inset) bottom var(--rt-bk-inset) /
                        var(--rt-bk-len) var(--rt-bk-w) no-repeat,
                    linear-gradient(var(--rt-bk-c), var(--rt-bk-c))
                        left var(--rt-bk-inset) bottom var(--rt-bk-inset) /
                        var(--rt-bk-w) var(--rt-bk-len) no-repeat,
                    /* Schematic terminal dots. Two only. */
                    radial-gradient(circle,
                        var(--rt-bk-c) 0 calc(var(--rt-bk-dot) / 2),
                        transparent calc(var(--rt-bk-dot) / 2 + 0.5px))
                        left calc(var(--rt-bk-inset) + var(--rt-bk-len) + 3px)
                        top calc(var(--rt-bk-inset) - 1px) /
                        var(--rt-bk-dot) var(--rt-bk-dot) no-repeat,
                    radial-gradient(circle,
                        var(--rt-bk-c) 0 calc(var(--rt-bk-dot) / 2),
                        transparent calc(var(--rt-bk-dot) / 2 + 0.5px))
                        right calc(var(--rt-bk-inset) + var(--rt-bk-len) + 3px)
                        bottom calc(var(--rt-bk-inset) - 1px) /
                        var(--rt-bk-dot) var(--rt-bk-dot) no-repeat;

                /* Container grid: square, not hex, which fights the 45-degree hatching.
                   Position and size live IN each layer, as in --rt-studs and
                   --rt-brackets, so the longhand lists never disagree. */
                --rt-grid-sq:
                    linear-gradient(var(--rt-grid) 1px, transparent 1px)
                        left top / 44px 44px,
                    linear-gradient(90deg, var(--rt-grid) 1px, transparent 1px)
                        left top / 44px 44px;

                /* EDGE STUDS — short bars on the frame edge at unrelated offsets. Painted
                   as background layers because the container may never be clipped. */
                --rt-studs:
                    linear-gradient(var(--rt-accent), var(--rt-accent))
                        left 0 top 58px / 5px 120px no-repeat,
                    linear-gradient(var(--rt-data), var(--rt-data))
                        right 0 bottom 68px / 5px 90px no-repeat;

            }

            /* KEYFRAMES — rt-prefixed to avoid the glassmorphic set. Transform, opacity,
               filter or background-position ONLY: an animated box-shadow overrides the
               static declaration outright. */

            @keyframes rtRailFlow {
                0%   { background-position: 0% 50%; }
                100% { background-position: 300% 50%; }
            }

            @keyframes rtHazardCrawl {
                0%   { background-position: 0 0; }
                100% { background-position: 22px 0; }
            }

            /* Scanline jitter via background-position-y, not transform: a transform
               would drag the bottom hazard strip on the same element with it. */
            @keyframes rtScanDrift {
                0%   { background-position-y: bottom, 0px, 0; }
                100% { background-position-y: bottom, 4px, 0; }
            }

            /* Bottom edge strip crawling sideways, one 22px tile per cycle — the same
               period every hazard band uses, so the loop point is invisible. */
            @keyframes rtEdgeCrawl {
                0%   { background-position-x: 0, 0, 0; }
                100% { background-position-x: 22px, 0, 0; }
            }

            @keyframes rtSecSweep {
                /* Inside the header end to end (24% wide, 316% of itself): no overflow to clip. */
                0%        { transform: translateX(0); opacity: 0; }
                8%        { opacity: 1; }
                50%, 100% { transform: translateX(316%); opacity: 0; }
            }

            @keyframes rtMeterSweep {
                0%   { transform: translateX(-100%); }
                100% { transform: translateX(200%); }
            }

            /* Mostly still, with brief bursts. */
            @keyframes rtGlitch {
                0%, 88%, 100% { transform: translate(0, 0) skewX(0deg); }
                89% { transform: translate(-2px, 1px) skewX(-1.4deg); }
                91% { transform: translate(2px, -1px) skewX(1.2deg); }
                93% { transform: translate(-1px, 0) skewX(0deg); }
                95% { transform: translate(1px, 1px) skewX(0.8deg); }
                97% { transform: translate(0, 0) skewX(0deg); }
            }

            @keyframes rtGhostL {
                0%, 88%, 100% { transform: translate(0, 0); opacity: 0; }
                89%           { transform: translate(-3px, 0); opacity: 0.8; }
                93%           { transform: translate(-2px, 1px); opacity: 0.5; }
                97%           { transform: translate(0, 0); opacity: 0; }
            }

            @keyframes rtGhostR {
                0%, 88%, 100% { transform: translate(0, 0); opacity: 0; }
                89%           { transform: translate(3px, 0); opacity: 0.8; }
                93%           { transform: translate(2px, -1px); opacity: 0.5; }
                97%           { transform: translate(0, 0); opacity: 0; }
            }

            @keyframes rtBoot {
                0% {
                    opacity: 0;
                    transform: translateY(5px) scaleY(0.93);
                    filter: brightness(2.6) saturate(0.15);
                }
                40%  { opacity: 1; filter: brightness(1.5) saturate(0.7); }
                100% { opacity: 1; transform: translateY(0) scaleY(1); filter: none; }
            }

            /* The run holds its text twice; -50% lands on the second copy. */
            @keyframes rtTicker {
                0%   { transform: translateX(0); }
                100% { transform: translateX(-50%); }
            }

            /* Percentages resolve against the 64px BAND, not the container: 2400% is
               1536px of travel, enough for a 1000px+ column with the table expanded. */
            @keyframes rtSweepDown {
                0%   { transform: translateY(-100%); }
                100% { transform: translateY(2400%); }
            }

            @keyframes rtBlink {
                0%, 46%   { opacity: 1; }
                50%, 96%  { opacity: 0.25; }
                100%      { opacity: 1; }
            }

            /* MAIN CONTAINER — never a filter: it would become the containing block
               for the position:fixed .lb-ach-popover. */

            .attendance-summary.retro-theme {
                background:
                    var(--rt-studs),
                    var(--rt-grid-sq),
                    linear-gradient(135deg, var(--rt-bg-1) 0%, var(--rt-bg-2) 100%) !important;
                color: var(--rt-text) !important;
                border: 1px solid var(--rt-border-strong) !important;
                border-radius: var(--rt-radius) !important;
                box-shadow:
                    0 8px 32px rgba(0, 0, 0, 0.55),
                    inset 0 0 0 1px var(--rt-border),
                    inset 0 0 calc(80px * var(--rt-glow-k))
                        rgba(var(--rt-glow-rgb), calc(0.10 * var(--rt-glow-k))),
                    0 0 calc(16px * var(--rt-glow-k))
                        rgba(var(--rt-glow-rgb), calc(0.55 * var(--rt-glow-k))) !important;
                position: relative;
                overflow: hidden;
            }

            /* Top rail. */
            .attendance-summary.retro-theme::before {
                background: linear-gradient(
                    90deg,
                    transparent 0%,
                    var(--rt-cyber-hl) 15%,
                    var(--rt-accent) 40%,
                    var(--rt-cyber-panel) 65%,
                    var(--rt-cyber-hl) 85%,
                    transparent 100%
                ) !important;
                background-size: 300% 100% !important;
                height: 3px !important;
                animation: rtRailFlow 4s linear infinite !important;
                z-index: 4;
                opacity: 1;
            }

            /* CRT layer + vignette + bottom hazard strip. NO TRANSFORM: it would move
               every layer together. background-position moves the scanlines
               vertically and the strip horizontally; the vignette stays put. */
            .attendance-summary.retro-theme::after {
                content: '';
                position: absolute;
                inset: -4px 0 0 0;
                background:
                    var(--rt-hazard-dim) left bottom / 22px 7px repeat-x,
                    repeating-linear-gradient(
                        0deg,
                        var(--rt-scanline) 0px,
                        transparent 1px,
                        transparent 3px,
                        var(--rt-scanline) 4px
                    ),
                    radial-gradient(
                        130% 100% at 50% 50%,
                        transparent 50%,
                        rgba(0, 0, 0, 0.5) 100%
                    );
                animation:
                    rtEdgeCrawl 1.6s linear infinite,
                    rtScanDrift 1.1s steps(4, end) infinite;
                pointer-events: none;
                z-index: 5;
                opacity: 0.68;
            }

            .attendance-summary.retro-theme .cyber-bg-image {
                position: absolute;
                inset: 0;
                z-index: 0;
                background-size: cover;
                background-position: center;
                background-repeat: no-repeat;
                pointer-events: none;
                border-radius: inherit;
            }

            .attendance-summary.retro-theme .summary-header,
            .attendance-summary.retro-theme .modern-table,
            .attendance-summary.retro-theme .progress-bar,
            .attendance-summary.retro-theme .left-panel,
            .attendance-summary.retro-theme .right-panel {
                position: relative;
                z-index: 1;
            }

            .attendance-summary.retro-theme .main-attendance-content {
                position: relative;
                z-index: 2;
            }

            .attendance-summary.retro-theme .developer-info {
                position: relative;
                z-index: 10;
            }

            .attendance-summary.retro-theme .developer-info:hover {
                z-index: 1000;
            }

            /* Boot-in scan reveal. Added on entering the theme and on Game
               Mode toggle, removed on a timer so it can re-trigger. */
            .attendance-summary.retro-theme.rt-booting .modern-table,
            .attendance-summary.retro-theme.rt-booting .progress-bar,
            .attendance-summary.retro-theme.rt-booting .snake-game-container,
            .attendance-summary.retro-theme.rt-booting .xpr {
                animation: rtBoot 500ms cubic-bezier(0.2, 0.9, 0.2, 1) both;
            }

            /* TITLE — aberrated display type, NOT a knocked-out plate, which would
               collide with the .rt-sec header bar directly below it. */

            .attendance-summary.retro-theme .summary-title {
                font-family: 'Orbitron', sans-serif !important;
                font-weight: 900 !important;
                letter-spacing: 0.22em !important;
                text-transform: uppercase !important;
                background: none !important;
                color: var(--rt-text) !important;
                -webkit-text-fill-color: var(--rt-text) !important;
                padding: 0 !important;
                clip-path: none;
                /* Aberration first so the glow sits behind both fringes. */
                text-shadow: var(--rt-aberr), var(--rt-glow) !important;
                box-shadow: none !important;
                position: relative;
                display: inline-block;
                animation: rtGlitch 7s steps(1, end) infinite !important;
            }

            /* Transient RGB-split ghosts for the glitch burst; opacity 0 for 88% of
               the cycle. */
            .attendance-summary.retro-theme .summary-title::before,
            .attendance-summary.retro-theme .summary-title::after {
                content: attr(data-rt-text);
                position: absolute;
                inset: 0;
                pointer-events: none;
                background: none;
                text-shadow: none;
                opacity: 0;
            }

            /* Same warm/cool pair --rt-aberr uses, so the permanent fringe and the
               glitch burst read as one effect at two intensities. */
            .attendance-summary.retro-theme .summary-title::before {
                color: var(--rt-accent);
                -webkit-text-fill-color: var(--rt-accent);
                animation: rtGhostL 7s steps(1, end) infinite;
            }

            .attendance-summary.retro-theme .summary-title::after {
                color: var(--rt-data);
                -webkit-text-fill-color: var(--rt-data);
                animation: rtGhostR 7s steps(1, end) infinite;
            }

            .attendance-summary.retro-theme .emoji-display {
                filter:
                    drop-shadow(0 2px 4px rgba(0, 0, 0, 0.4))
                    drop-shadow(0 0 calc(15px * var(--rt-glow-k))
                        rgba(var(--rt-glow-rgb), calc(0.85 * var(--rt-glow-k)))) !important;
            }

            /* HUD CHROME — decorative only. */

            .attendance-summary.retro-theme .rt-hud-rail {
                display: flex;
                align-items: center;
                gap: 7px;
                margin: 0 0 8px;
                position: relative;
                z-index: 2;
                user-select: none;
                pointer-events: none;
            }

            .attendance-summary.retro-theme .rt-code {
                font-family: 'Share Tech Mono', monospace;
                font-size: 0.56rem;
                letter-spacing: 0.16em;
                text-transform: uppercase;
                color: var(--rt-text-faint);
                white-space: nowrap;
            }

            .attendance-summary.retro-theme .rt-code.is-ok {
                color: rgba(var(--rt-text-rgb), 0.9);
            }

            /* Live is carried by the BLINK and the bullet glyph, never by a hue. */
            .attendance-summary.retro-theme .rt-code.is-live {
                color: var(--rt-text);
                animation: rtBlink 2.4s steps(1, end) infinite;
            }

            /* Solid knocked-out chip — --rt-text fill, --rt-bg-1 glyphs. */
            .attendance-summary.retro-theme .rt-code.is-block {
                background: var(--rt-text);
                color: var(--rt-bg-1);
                padding: 1px 6px 1px 5px;
                font-weight: 700;
                clip-path: polygon(0 0, 100% 0, calc(100% - 5px) 100%, 0 100%);
            }

            .attendance-summary.retro-theme .rt-hazard-strip {
                flex: 1 1 auto;
                height: 7px;
                min-width: 18px;
                background: var(--rt-hazard-dim);
                background-size: 22px 7px;
                animation: rtHazardCrawl 1.6s linear infinite;
            }

            /* Two-tone comb: a tall tick every fourth, short ones between. */
            .attendance-summary.retro-theme .rt-ticks {
                flex: 0 0 auto;
                width: 52px;
                height: 9px;
                background: var(--rt-comb);
            }

            /* SECTION HEADER — glyph bar, caps, hazard filler, mono readout; on every
               panel. On the table it is a caption, so it sits inside the clipped plate.
               THE DISPLAY MUST STAY table-caption: display:flex gets it wrapped in an
               anonymous box that narrows to one column. An inner element flexes. */
            .attendance-summary.retro-theme .rt-sec {
                --rt-sec-c: var(--rt-data);
                border-bottom: 1px solid rgba(var(--rt-border-rgb), 0.30);
                background: linear-gradient(
                    90deg,
                    rgba(var(--rt-border-rgb), 0.10),
                    transparent 60%);
                position: relative;
                z-index: 2;
            }

            /* A faint read-head across the header: the panel reads as live. */
            .attendance-summary.retro-theme .rt-sec::after {
                content: "";
                position: absolute;
                top: 0;
                bottom: 0;
                left: 0;
                width: 24%;
                background: linear-gradient(90deg, transparent, rgba(var(--rt-data-rgb), 0.14), transparent);
                opacity: 0;
                animation: rtSecSweep 5s ease-in-out infinite;
                pointer-events: none;
            }

            .attendance-summary.retro-theme .modern-table caption.rt-sec {
                display: table-caption;
                caption-side: top;
                text-align: left;
            }

            .attendance-summary.retro-theme .rt-sec-row {
                display: flex;
                align-items: center;
                gap: 11px;
                padding: 9px 14px;
            }

            /* The glyph bar — taller than wide, and glowing. */
            .attendance-summary.retro-theme .rt-sec-glyph {
                flex: 0 0 auto;
                width: 6px;
                height: 14px;
                background: var(--rt-sec-c);
                box-shadow:
                    0 0 calc(8px * var(--rt-glow-k)) var(--rt-sec-c),
                    0 0 calc(24px * var(--rt-glow-k)) var(--rt-sec-c);
            }

            .attendance-summary.retro-theme .rt-sec-name {
                font-family: 'Orbitron', sans-serif;
                font-weight: 700;
                font-size: 0.74rem;
                letter-spacing: 0.19em;
                text-transform: uppercase;
                color: var(--rt-text);
                white-space: nowrap;
            }

            /* Eats the slack. Decorative, so it takes the faint hazard. */
            .attendance-summary.retro-theme .rt-sec-fill {
                flex: 1 1 auto;
                min-width: 14px;
                height: 8px;
                background: var(--rt-hazard-dim);
                background-size: 22px 8px;
                animation: rtHazardCrawl 2.4s linear infinite;
            }

            .attendance-summary.retro-theme .rt-sec-meta {
                flex: 0 0 auto;
                font-family: 'Share Tech Mono', monospace;
                font-size: 0.58rem;
                letter-spacing: 0.12em;
                text-transform: uppercase;
                color: var(--rt-text-faint);
                white-space: nowrap;
            }

            /* TITLE CHROME — mono ident beside the big word, operator line beneath. */

            .attendance-summary.retro-theme .rt-subcode {
                font-family: 'Share Tech Mono', monospace;
                font-size: 0.6rem;
                letter-spacing: 0.2em;
                text-transform: uppercase;
                color: rgba(var(--rt-text-rgb), 0.65);
                white-space: nowrap;
                user-select: none;
            }

            /* SYS TICKER — translateX on a duplicated string, so it composites. */

            .attendance-summary.retro-theme .rt-ticker {
                display: flex;
                align-items: center;
                gap: 12px;
                margin: 10px 0 0;
                padding-top: 8px;
                border-top: 1px solid rgba(var(--rt-border-rgb), 0.25);
                position: relative;
                z-index: 2;
                user-select: none;
                pointer-events: none;
            }

            .attendance-summary.retro-theme .rt-ticker-track {
                flex: 1 1 auto;
                overflow: hidden;
                white-space: nowrap;
                /* Fade both ends so the text does not butt against the frame. */
                mask-image: linear-gradient(90deg,
                    transparent, #000 3%, #000 97%, transparent);
                -webkit-mask-image: linear-gradient(90deg,
                    transparent, #000 3%, #000 97%, transparent);
                /* Keeps the nowrap run out of the intrinsic width that Game Mode OFF's
                   width:fit-content measures; otherwise it blows the widget out. */
                contain: inline-size;
            }

            .attendance-summary.retro-theme .rt-ticker-run {
                display: inline-block;
                font-family: 'Share Tech Mono', monospace;
                font-size: 0.58rem;
                letter-spacing: 0.13em;
                text-transform: uppercase;
                color: var(--rt-text-faint);
                animation: rtTicker 34s linear infinite;
            }

            /* AMBIENT SWEEP — its own element because the container's ::before and
               ::after are already the top rail and the CRT layer. */

            .attendance-summary.retro-theme .rt-sweep {
                position: absolute;
                inset: 0;
                overflow: hidden;
                pointer-events: none;
                z-index: 6;
                border-radius: inherit;
            }

            .attendance-summary.retro-theme .rt-sweep::before {
                content: '';
                position: absolute;
                left: 0;
                right: 0;
                height: 64px;
                background: linear-gradient(
                    180deg,
                    transparent,
                    rgba(var(--rt-data-rgb), 0.08),
                    transparent);
                animation: rtSweepDown 9s linear infinite;
            }
            /* TABLE — flat plate, solid knocked-out header, hazard edge. */

            .attendance-summary.retro-theme .modern-table {
                background:
                    var(--rt-brackets),
                    var(--rt-panel) !important;
                border: 0 !important;
                border-radius: var(--rt-radius-sm) !important;
                clip-path: var(--rt-clip);
                filter: var(--rt-outline);
                backdrop-filter: none !important;
                -webkit-backdrop-filter: none !important;
                box-shadow: none !important;
                position: relative;
                overflow: hidden;
            }

            /* Quiet on purpose: two heavy bars stacked under .rt-sec read as a mistake. */
            .attendance-summary.retro-theme .modern-table thead {
                background:
                    var(--rt-hazard-dim) left top / 100% 3px no-repeat,
                    rgba(var(--rt-border-rgb), 0.07) !important;
            }

            .attendance-summary.retro-theme .modern-table th {
                font-family: 'Rajdhani', sans-serif !important;
                font-weight: 600 !important;
                letter-spacing: 0.18em !important;
                text-transform: uppercase !important;
                color: var(--rt-text-faint) !important;
                text-shadow: none !important;
                font-size: 0.62rem !important;
                padding-top: 11px !important;
            }

            .attendance-summary.retro-theme .modern-table td {
                color: var(--rt-text-dim) !important;
                font-family: 'Share Tech Mono', monospace !important;
                border-bottom: 1px dashed rgba(var(--rt-border-rgb), 0.20) !important;
            }

            /* COLUMN COLOUR CODING by meaning. Host column order: # / check-in /
               check-out / worked / difference. tbody only, so the footer is unaffected. */
            .attendance-summary.retro-theme .modern-table tbody td:nth-child(1) {
                color: var(--rt-text-faint) !important;
                font-size: 0.7rem !important;
            }

            .attendance-summary.retro-theme .modern-table tbody td:nth-child(2) {
                color: var(--rt-accent) !important;
            }

            .attendance-summary.retro-theme .modern-table tbody td:nth-child(4) {
                color: var(--rt-data) !important;
            }

            .attendance-summary.retro-theme .modern-table tbody td:nth-child(5) {
                color: var(--rt-text-faint) !important;
            }

            /* The open session, marked by the host: CSS cannot see that a cell says
               Current, and the last row is not reliably the live one. */
            .attendance-summary.retro-theme .modern-table tbody tr.rt-active td {
                background: rgba(var(--rt-accent-rgb), 0.07) !important;
            }

            .attendance-summary.retro-theme .modern-table tbody tr.rt-active td:first-child {
                background:
                    var(--rt-hazard) left top / 4px 100% no-repeat,
                    rgba(var(--rt-accent-rgb), 0.07) !important;
            }

            .attendance-summary.retro-theme .modern-table tbody tr:hover td {
                background: rgba(var(--rt-border-rgb), 0.05) !important;
            }

            .attendance-summary.retro-theme .modern-table tbody tr:last-child td {
                border-bottom: 0 !important;
            }

            /* Footer: one colspan cell in tfoot, inside the plate. It keeps
               display:table-cell; an inner element flexes. */
            .attendance-summary.retro-theme .modern-table td.rt-tbl-foot {
                padding: 0 !important;
                border-top: 1px solid rgba(var(--rt-border-rgb), 0.30) !important;
                border-bottom: 0 !important;
                /* Longhands: an important background-position would beat the crawl. */
                background-color: transparent !important;
                background-image: var(--rt-hazard-dim) !important;
                background-size: 22px 100%;
                animation: rtHazardCrawl 2.4s linear infinite;
                position: relative;
                z-index: 2;
                user-select: none;
            }

            .attendance-summary.retro-theme .rt-foot-row {
                display: flex;
                justify-content: space-between;
                align-items: center;
                padding: 9px 15px;
            }

            .attendance-summary.retro-theme .rt-foot-row > span:first-child {
                font-family: 'Rajdhani', sans-serif;
                font-weight: 700;
                font-size: 0.6rem;
                letter-spacing: 0.19em;
                text-transform: uppercase;
                color: var(--rt-text-faint);
            }

            .attendance-summary.retro-theme .rt-foot-row > span:last-child {
                font-family: 'Share Tech Mono', monospace;
                font-size: 0.72rem;
                color: var(--rt-accent);
            }

            /* STAT CARDS — glow is a filter: an animated box-shadow would override
               every declared shadow layer. */

            /* Blinking live tell on the hero card. Its own element: ::before is the
               shimmer and ::after the sensor sweep, both already taken on every card. */
            .attendance-summary.retro-theme .rt-live {
                position: absolute;
                top: 7px;
                right: 30px;
                font-family: 'Share Tech Mono', monospace;
                font-size: 0.5rem;
                letter-spacing: 0.14em;
                color: var(--rt-accent);
                animation: rtBlink 1.4s steps(1, end) infinite;
                pointer-events: none;
                user-select: none;
                z-index: 3;
            }

            /* DAY TIMELINE — hour ruler, tick comb, chevron fill and a hard playhead,
               so position in the day reads, not just percentage done. */

            .attendance-summary.retro-theme .rt-ruler {
                display: flex;
                justify-content: space-between;
                font-family: 'Share Tech Mono', monospace;
                font-size: 0.5rem;
                letter-spacing: 0.08em;
                color: var(--rt-text-faint);
                margin-bottom: 3px;
                position: relative;
                z-index: 2;
                user-select: none;
                pointer-events: none;
            }

            /* The comb sits between the labels and the track. */
            .attendance-summary.retro-theme .rt-ruler::after {
                content: '';
                position: absolute;
                left: 0;
                right: 0;
                bottom: -4px;
                height: 5px;
                background: repeating-linear-gradient(
                    90deg,
                    rgba(var(--rt-border-rgb), 0.55) 0 1px,
                    transparent 1px 12.5%);
            }

            /* overflow stays VISIBLE so the playhead can stand proud of the track.
               Nothing else may escape: the shimmer is clipped by .progress-fill. */
            .attendance-summary.retro-theme .progress-bar {
                background:
                    var(--rt-hazard-dim) !important;
                background-size: 22px 100% !important;
                border: 1px solid var(--rt-border) !important;
                border-radius: var(--rt-radius-sm) !important;
                box-shadow: none !important;
                backdrop-filter: none !important;
                -webkit-backdrop-filter: none !important;
                overflow: visible;
                position: relative;
            }

            /* The fill is ONE hue: a meter whose colour changes along its length cannot
               be read against the track behind it. The chevrons carry the motion. */
            .attendance-summary.retro-theme .progress-fill {
                background-color: transparent !important;
                background-image: var(--rt-chevron-fill) !important;
                background-size: 22px 100% !important;
                animation: rtHazardCrawl 1.5s linear infinite !important;
                box-shadow:
                    0 0 calc(8px * var(--rt-glow-k))
                        rgba(var(--rt-glow-rgb), calc(0.9 * var(--rt-glow-k))),
                    0 0 calc(26px * var(--rt-glow-k))
                        rgba(var(--rt-glow-rgb), calc(0.5 * var(--rt-glow-k))) !important;
                position: relative;
                /* Load-bearing: the highlight sweep child travels past both ends and
                   would otherwise run across the whole widget. */
                overflow: hidden;
                border-radius: 0 !important;
            }

            /* PLAYHEAD — on the TRACK, not the fill: inside .progress-fill it would be
               clipped by the fill's overflow and lag its width transition. */
            .attendance-summary.retro-theme .progress-bar::after {
                content: '';
                position: absolute;
                top: -3px;
                bottom: -3px;
                left: var(--rt-progress, 0%);
                margin-left: -1px;
                width: 2px;
                background: var(--rt-text);
                box-shadow:
                    0 0 calc(6px * var(--rt-glow-k)) var(--rt-text),
                    0 0 calc(20px * var(--rt-glow-k)) var(--rt-text);
                z-index: 3;
                pointer-events: none;
            }

            .attendance-summary.retro-theme .progress-fill::after {
                content: '' !important;
                position: absolute !important;
                top: 0 !important;
                left: 0 !important;
                width: 55% !important;
                height: 100% !important;
                background: linear-gradient(
                    90deg,
                    transparent,
                    rgba(255, 255, 255, 0.5),
                    transparent
                ) !important;
                transform: translateX(-120%);
                animation: rtMeterSweep 2.2s linear infinite !important;
            }

            /* renderFullContent() emits one tree for both themes, so every rt-* element
               needs an explicit hide rule here for Glassmorphic. */
            .attendance-summary:not(.retro-theme) .rt-hud-rail,
            .attendance-summary:not(.retro-theme) .rt-sec,
            .attendance-summary:not(.retro-theme) .rt-subcode,
            .attendance-summary:not(.retro-theme) .rt-hazard-strip,
            .attendance-summary:not(.retro-theme) .rt-ticks,
            .attendance-summary:not(.retro-theme) .rt-ruler,
            .attendance-summary:not(.retro-theme) .rt-live,
            .attendance-summary:not(.retro-theme) .rt-ticker,
            .attendance-summary:not(.retro-theme) .rt-sweep,
            .attendance-summary:not(.retro-theme) .rt-tbl-foot {
                display: none !important;
            }

            /* BUTTONS / CHIPS — outlined, knocked out when active. Never an accent fill
               carrying text: a dark Highlight would hide the label with no warning. */

            .attendance-summary.retro-theme .developer-info,
            .attendance-summary.retro-theme .settings-button {
                background: var(--rt-panel) !important;
                border: 1px solid var(--rt-border) !important;
                border-radius: var(--rt-radius-sm) !important;
                color: var(--rt-text) !important;
                backdrop-filter: none !important;
                -webkit-backdrop-filter: none !important;
                box-shadow: none !important;
            }

            .attendance-summary.retro-theme .developer-info:hover,
            .attendance-summary.retro-theme .settings-button:hover {
                background: var(--rt-text) !important;
                border-color: var(--rt-text) !important;
                color: var(--rt-bg-1) !important;
            }

            .attendance-summary.retro-theme .pip-button {
                background: var(--rt-panel) !important;
                border: 1px solid var(--rt-border-strong) !important;
                border-radius: 0 !important;
                clip-path: polygon(9px 0, 100% 0, 100% 100%, 0 100%, 0 9px);
                color: var(--rt-text) !important;
                font-family: 'Orbitron', sans-serif !important;
                font-weight: 700 !important;
                letter-spacing: 0.1em !important;
                text-transform: uppercase !important;
                text-shadow: var(--rt-glow-soft) !important;
                backdrop-filter: none !important;
                -webkit-backdrop-filter: none !important;
                box-shadow: none !important;
            }

            .attendance-summary.retro-theme .pip-button:hover {
                background: var(--rt-text) !important;
                color: var(--rt-bg-1) !important;
                text-shadow: none !important;
            }

            /* COMPLETION MESSAGE */

            /* SIDE PANELS — border-radius only, never clip-path or filter: these hold
               game canvases, trays, popovers and the two position:fixed elements
               (.lb-ach-popover). */

            .attendance-summary.retro-theme .snake-game-container {
                background:
                    var(--rt-brackets),
                    var(--rt-hazard-dim) left top / 3px 100% no-repeat,
                    var(--rt-panel) !important;
                border: 1px solid var(--rt-border) !important;
                border-radius: var(--rt-radius) !important;
                color: var(--rt-text);
                backdrop-filter: none;
                -webkit-backdrop-filter: none;
                box-shadow: none !important;
                position: relative;
                z-index: 1;
            }

            .attendance-summary.retro-theme .snake-game-title {
                color: var(--rt-text) !important;
                font-family: 'Orbitron', sans-serif !important;
                letter-spacing: 0.12em !important;
                text-transform: uppercase !important;
                text-shadow: var(--rt-glow-soft) !important;
                border-bottom: 1px solid var(--rt-border) !important;
                padding-bottom: 5px !important;
            }

            .attendance-summary.retro-theme .snake-score {
                color: var(--rt-text-dim) !important;
                font-family: 'Share Tech Mono', monospace !important;
            }

            .attendance-summary.retro-theme .snake-canvas {
                background: rgba(0, 0, 0, 0.4) !important;
                border: 1px solid var(--rt-border) !important;
                border-radius: 0 !important;
            }

            /* QUOTES */

            /* IMAGE BOX — selected states invert to a text fill like every toggle;
               Remove takes the accent because the theme has no fixed red. */

            /* GAME CONTROLS */

            .attendance-summary.retro-theme .game-switch-btn {
                background: transparent !important;
                border: 1px solid var(--rt-border) !important;
                border-radius: 0 !important;
                color: var(--rt-text-dim) !important;
            }

            .attendance-summary.retro-theme .game-switch-btn:hover {
                border-color: var(--rt-border-strong) !important;
                color: var(--rt-text) !important;
            }

            .attendance-summary.retro-theme .game-switch-btn.active {
                background: var(--rt-text) !important;
                border-color: var(--rt-text) !important;
                color: var(--rt-bg-1) !important;
            }

            .attendance-summary.retro-theme .snake-btn {
                background: transparent !important;
                color: var(--rt-text) !important;
                border: 1px solid var(--rt-border-strong) !important;
                border-radius: 0 !important;
                clip-path: polygon(7px 0, 100% 0, 100% 100%, 0 100%, 0 7px);
                font-family: 'Share Tech Mono', monospace !important;
                letter-spacing: 0.06em !important;
                text-shadow: var(--rt-glow-soft) !important;
            }

            .attendance-summary.retro-theme .snake-btn:hover {
                background: var(--rt-text) !important;
                color: var(--rt-bg-1) !important;
                text-shadow: none !important;
            }

            .attendance-summary.retro-theme .pool-cue-switch,
            .attendance-summary.retro-theme .pool-cue-opt { border-radius: 0; }
            .attendance-summary.retro-theme .pool-cue-switch {
                border-color: var(--rt-border);
                background: transparent;
            }
            .attendance-summary.retro-theme .pool-cue-opt.is-on {
                background: rgba(var(--rt-accent-rgb), 0.22);
                box-shadow: inset 0 0 0 1px var(--rt-accent);
            }

            /* Contrast guard readout. It warns; it never silently corrects. */
            .cyber-contrast-chip {
                font-family: 'Share Tech Mono', monospace;
                font-size: 0.66rem;
                letter-spacing: 0.06em;
                padding: 2px 7px;
                border-radius: 0;
                border: 1px solid currentColor;
                white-space: nowrap;
            }

            .cyber-contrast-chip.is-pass { color: #05ffa1; }
            .cyber-contrast-chip.is-warn { color: #ffb300; }
            .cyber-contrast-chip.is-fail { color: #ff2a6d; }

            /* EFFECTS (cyFx, on <html> as data-cy-fx): the endless motion and the CRT layer belong to Full.
               Calm and Performance keep the boot-in only; Performance also writes --rt-glow-k: 0. */
            html:not([data-cy-fx="full"]) .attendance-summary.retro-theme::before,
            html:not([data-cy-fx="full"]) .attendance-summary.retro-theme::after,
            html:not([data-cy-fx="full"]) .attendance-summary.retro-theme :is(.rt-sweep, .rt-ticker, .rt-hazard-strip, .rt-ticks) {
                display: none !important;
            }
            html:not([data-cy-fx="full"]) .attendance-summary.retro-theme :is(.summary-title, .progress-fill, .rt-tbl-foot, .rt-code, .rt-live, .rt-sec-fill, .rt-ticker-run, .ws-tl-work),
            html:not([data-cy-fx="full"]) .attendance-summary.retro-theme :is(.summary-title, .rt-sec)::before,
            html:not([data-cy-fx="full"]) .attendance-summary.retro-theme :is(.summary-title, .progress-fill, .rt-sec)::after {
                animation: none !important;
            }
            /* ═══ END CYBERPUNK HUD THEME ═══ */

            /* ═══ KEYSTORM THEME — generated from typist-dev/typist-theme.css, do not edit here ═══ */
            /* ═══ Keystorm: the widget's --att-* tokens (every theme sets them), then the compact panel, then Max. Design: typist-dev/ref/design ═══ */
            .typist-root { width: 100%; }
            .ks { --ks-panel: var(--att-panel, #24202F); --ks-bd: var(--att-border, rgba(255, 255, 255, 0.09)); --ks-in: var(--att-inner, rgba(255, 255, 255, 0.045)); --ks-inb: var(--att-inner-b, rgba(255, 255, 255, 0.09));
                --ks-text: var(--att-text, #EEEAF6); --ks-mut: var(--att-muted, #A8A2B8); --ks-acc: var(--att-accent, #8B78F0); --ks-on: var(--att-on-accent, #14111F); --ks-ink: var(--att-ink, #B3A6FF);
                --ks-ok: var(--att-ok, #5FD3A1); --ks-bad: var(--att-danger, #FF8A95); --ks-track: var(--att-track, #2E2A3B); --ks-gh: color-mix(in srgb, var(--ks-ink) 75%, transparent);
                --ks-font: var(--att-display, 'Sora', system-ui, sans-serif); --ks-mono: 'JetBrains Mono', 'Cascadia Mono', Consolas, ui-monospace, monospace; --ks-r: 12px; --ks-r2: 18px;
                position: relative; width: 100%; height: 480px; box-sizing: border-box; padding: 14px; display: flex; flex-direction: column; gap: 10px; overflow: hidden;
                background: var(--ks-panel); border: 1px solid var(--ks-bd); border-radius: var(--ks-r2); color: var(--ks-text); font-family: var(--ks-font); line-height: 1.3; text-align: left; }
            .retro-theme .ks, .ks-max-frame.retro-theme .ks { --ks-r: 2px; --ks-r2: 2px; }
            .ks button { font-family: var(--ks-font); cursor: pointer; }
            .ks .ks-i { width: 18px; height: 18px; flex-shrink: 0; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
            /* Compact: one 56 px row, the chip before and after a run, the HUD in its place during one (the text never moves) */
            .ks-top { height: 56px; flex-shrink: 0; display: flex; align-items: center; gap: 8px; }
            .ks-brand, .ks-best, .ks-xd, .ks-prac, .ks-mx .is-out, .ks-mx span, .ks-top .ks-seg, .ks-top .ks-tiers, .ks-top .ks-gh { display: none; }
            .ks:not([data-layout="max"]).is-run .ks-top, .ks:not([data-layout="max"]):not(.is-run) .ks-hud { display: none; }
            .ks:not([data-layout="max"]) .ks-top .ks-b { height: 56px; }
            .ks-pick { flex: 1; min-width: 0; height: 56px; padding: 0 12px; display: flex; align-items: center; gap: 10px; box-sizing: border-box; text-align: left; border-radius: var(--ks-r); border: 1px solid var(--ks-inb); background: var(--ks-in); color: var(--ks-ink); }
            .ks-pick-t { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
            .ks-pick-t b { font-size: 15px; font-weight: 700; color: var(--ks-text); }
            .ks-pick-t i { font-style: normal; font-size: 12px; color: var(--ks-mut); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .ks-pick .is-chev { color: var(--ks-mut); }
            .ks-seg { flex: 1; display: flex; gap: 3px; padding: 3px; background: var(--ks-in); border: 1px solid var(--ks-inb); border-radius: var(--ks-r); }
            .ks-seg button { flex: 1; height: 34px; border: 0; border-radius: calc(var(--ks-r) - 3px); background: transparent; color: var(--ks-mut); font-size: 14px; font-weight: 600; }
            .ks-seg button[aria-pressed="true"] { background: var(--ks-acc); color: var(--ks-on); }
            .ks-tiers { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
            .ks-tiers button { height: 36px; border-radius: var(--ks-r); border: 1.5px solid var(--ks-inb); background: transparent; color: var(--ks-mut); font-size: 13px; font-weight: 600; }
            .ks-tiers button[aria-pressed="true"] { border-color: var(--ks-acc); background: var(--ks-in); color: var(--ks-text); }
            .ks-rt { display: flex; align-items: center; gap: 8px; }
            .ks-b { height: 42px; padding: 0 14px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; box-sizing: border-box; border-radius: var(--ks-r); border: 1px solid var(--ks-inb); background: var(--ks-in); color: var(--ks-text); font-size: 14px; font-weight: 600; }
            .ks-b.is-p { background: var(--ks-acc); border-color: transparent; color: var(--ks-on); font-weight: 700; }
            .ks-b:disabled { opacity: 0.5; cursor: default; }
            .ks-gh[aria-pressed="true"] { border: 1.5px solid var(--ks-acc); color: var(--ks-ink); }
            .ks-mx { width: 56px; padding: 0; }
            .ks.is-drill .ks-tiers, .ks.is-drill .ks-gh { display: none; }
            .ks:not(.is-drill) .ks-xd { display: none; }
            .ks[data-layout="max"].is-drill .ks-prac { height: 36px; display: flex; align-items: center; gap: 10px; font-size: 13px; color: var(--ks-mut); }
            .ks-prac b { padding: 5px 10px; border-radius: 999px; background: var(--ks-track); color: var(--ks-text); font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; }
            .ks-prac em { font: 700 13px var(--ks-mono); color: var(--ks-ink); }

            /* HUD: live numbers are counters on --n (WPM, accuracy, ghost) and --m/--s (time) */
            .ks-hud { height: 56px; flex-shrink: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
            .ks-tile { min-width: 0; padding: 6px 12px; box-sizing: border-box; display: flex; flex-direction: column; justify-content: center; gap: 2px; background: var(--ks-in); border: 1px solid var(--ks-inb); border-radius: var(--ks-r); }
            .ks-tile .l { font-size: 11px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--ks-mut); }
            .ks-tile .v { display: flex; align-items: baseline; gap: 8px; font: 700 24px/1.1 var(--ks-font); font-variant-numeric: tabular-nums; }
            .ks-tile u { text-decoration: none; font: 400 14px var(--ks-font); color: var(--ks-mut); }
            .ks-tile.t-gh, .ks-tile u, .ks-bar { display: none; }
            .ks-tile.t-wpm .v { color: var(--ks-ink); }
            .ks .ks-n::after { counter-reset: n var(--n, 0); content: counter(n); }
            .ks .t-acc .ks-n::after { content: counter(n) "%"; }
            .ks .t-time .ks-n::after { counter-reset: m var(--m, 1) s var(--s, 0); content: counter(m) ":" counter(s, decimal-leading-zero); }
            .ks .t-gh .ks-n::after { content: "+" counter(n); }
            .ks .t-gh .ks-n.is-neg::after { content: "−" counter(n); }
            .ks:not(.is-live) :is(.t-wpm, .t-gh) .ks-n::after, .ks:not(.is-run):not(.is-done) .t-acc .ks-n::after { content: "—"; }
            .ks-tile.t-gh .v { color: var(--ks-ok); }
            .ks.is-behind .ks-tile.t-gh .v { color: var(--ks-bad); }
            .t-time u::after { content: "left"; }
            .ks.is-fin .t-time u::after { content: "elapsed"; }
            .t-gh u::after { content: "wpm ahead"; }
            .ks.is-behind .t-gh u::after { content: "wpm behind"; }
            .ks-bar i { display: block; height: 100%; background: var(--ks-acc); transform-origin: 0 0; transform: scaleX(0); }

            /* Text window: monospace, so the caret and ghost sit by column and row (transform only) */
            /* The info line keeps its height in every state; the text below it fills the rest (rows = its height ÷ --lh) */
            .ks-box { position: relative; flex: 1; min-height: 0; padding: 14px; display: flex; flex-direction: column; overflow: hidden; cursor: text; background: var(--ks-in); border: 1px solid var(--ks-inb); border-radius: var(--ks-r); }
            .ks-info { flex-shrink: 0; height: 16px; margin-bottom: 10px; font-size: 12px; line-height: 16px; color: var(--ks-mut); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .ks.is-code .ks-info { font-family: var(--ks-mono); }
            /* Monospace (columns, indents) outranks the business theme's !important font on everything (0,3,1) */
            .ks.ks .ks-txt.ks-txt, .ks.ks .ks-txt.ks-txt *, .ks.ks.is-code .ks-info.ks-info { font-family: var(--ks-mono) !important; }
            .ks-txt { --lh: 42px; --ch: 28px; flex: 1; min-height: 0; position: relative; font: 400 20px/var(--lh) var(--ks-mono); white-space: pre; color: var(--ks-mut); }
            .ks.is-code .ks-txt { --lh: 28px; --ch: 20px; font-size: 14px; }
            .ks-l { height: var(--lh); overflow: hidden; }
            .ks-w i { font-style: normal; }
            .ks-w i.o { color: var(--ks-text); }
            .ks-w i.b { color: var(--ks-bad); font-weight: 700; text-decoration: underline 2px; text-underline-offset: 5px; }
            .ks-w i.x { color: var(--ks-bad); text-decoration: line-through; }
            .ks-w i.m { text-decoration: underline dotted var(--ks-bad) 2px; text-underline-offset: 5px; }
            .ks-ind { display: inline-block; width: 2ch; height: var(--lh); box-sizing: border-box; vertical-align: top; border-left: 1px solid color-mix(in srgb, var(--ks-mut) 35%, transparent); }
            .ks-nl { margin-left: 6px; }
            .ks-car, .ks-gc { position: absolute; left: -1px; top: calc((var(--lh) - var(--ch)) / 2); height: var(--ch); pointer-events: none; }
            .ks-car { width: 2px; border-radius: 1px; background: var(--ks-acc); transition: transform 0.06s linear; }
            .ks:not(.is-run) .ks-car { animation: ks-blink 1s step-end infinite; }
            @keyframes ks-blink { 50% { opacity: 0; } }
            .ks-gc { width: 0; border-left: 2px dashed var(--ks-gh); }
            .ks-gc b { position: absolute; left: -10px; top: -14px; font: 700 10px/12px var(--ks-font); color: var(--ks-ink); }
            .ks.is-code .ks-gc b { display: none; }
            .ks-probe { position: absolute; visibility: hidden; white-space: pre; }
            .ks-focus { position: absolute; inset: 0; display: none; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 12px; text-align: center; }
            .ks-focus span { font-size: 12px; color: var(--ks-mut); }
            .ks.is-blur .ks-focus { display: flex; }
            .ks.is-blur .ks-txt { filter: blur(4px); opacity: 0.6; }
            .ks-in { position: absolute; left: 0; top: 0; width: 1px; height: 1px; padding: 0; border: 0; opacity: 0; resize: none; pointer-events: none; }
            @media (prefers-reduced-motion: reduce) { .ks-car { transition: none; } }

            .ks-foot { height: 22px; flex-shrink: 0; display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; color: var(--ks-mut); white-space: nowrap; }
            .ks-fl { overflow: hidden; text-overflow: ellipsis; }
            .ks-fl kbd ~ kbd { margin-left: 10px; }
            .ks-gl { display: none; align-items: center; gap: 5px; color: var(--ks-ok); }
            .ks-gl i { font-style: normal; }
            .ks-gl .z, .ks.is-behind .ks-gl .a { display: none; }
            .ks.is-behind .ks-gl { color: var(--ks-bad); }
            .ks.is-behind .ks-gl .z { display: inline; }
            .ks.is-gh.is-live:not(.is-done) .ks-gl { display: flex; }
            .ks.is-gh.is-live:not(.is-done) .ks-fl { display: none; }
            .ks kbd { margin-right: 6px; padding: 2px 6px; border-radius: 4px; border: 1px solid var(--ks-inb); background: var(--ks-in); font: 600 11px var(--ks-mono); color: var(--ks-text); }

            /* Results: compact stacks one column (the heatmap is a sheet); Max splits left and right */
            .ks-res { display: none; }
            .ks.is-done :is(.ks-top, .ks-hud, .ks-box, .ks-foot) { display: none; }
            .ks.is-done .ks-res { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 12px; }
            .ks-rl, .ks-rr { display: contents; }
            .ks-rh { order: 1; display: flex; justify-content: space-between; gap: 8px; }
            .ks-score { order: 2; display: flex; align-items: baseline; gap: 8px; }
            .ks-t4 { order: 3; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
            .ks-chart { order: 4; }
            .ks-chars { order: 5; font-size: 12px; color: var(--ks-mut); }
            .ks-gv { order: 6; display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 13px; font-weight: 600; }
            .ks-res .ks-btns { order: 7; margin-top: auto; grid-template-columns: none; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); }
            .ks-res .ks-btns .ks-b { padding: 0 8px; white-space: nowrap; }
            .ks-res .ks-heat, .ks-btns .is-mx, .ks-chart .c-m { display: none; }
            .ks-chip, .ks-nb { padding: 5px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; color: var(--ks-mut); }
            .ks-chip { background: var(--ks-in); border: 1px solid var(--ks-inb); }
            .ks-nb { border: 1.5px solid currentColor; font-weight: 700; }
            .ks .is-ok { color: var(--ks-ok); }
            .ks .is-bad { color: var(--ks-bad); }
            .ks-score b { font: 700 52px/1 var(--ks-font); font-variant-numeric: tabular-nums; }
            .ks-score i { font-style: normal; font-size: 15px; font-weight: 600; color: var(--ks-mut); }
            .ks-score em { margin-left: auto; font-style: normal; font-size: 13px; font-weight: 700; color: var(--ks-mut); }
            .ks-t4 div { min-width: 0; padding: 8px 9px; background: var(--ks-in); border: 1px solid var(--ks-inb); border-radius: var(--ks-r); }
            .ks-t4 span { display: block; font-size: 11px; font-weight: 600; color: var(--ks-mut); }
            .ks-t4 b { display: block; margin-top: 2px; font: 700 20px/1.15 var(--ks-font); font-variant-numeric: tabular-nums; }
            .ks-t4 .is-ink b { color: var(--ks-ink); }
            .ks-chars b { color: var(--ks-text); }
            .ks-gv > span { display: flex; align-items: center; gap: 6px; }
            .ks-xp { padding: 5px 10px; border-radius: 999px; background: var(--ks-track); font-size: 12px; font-weight: 700; }
            .ks-btns { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
            .ks-btns .ks-b { height: 44px; }
            .ks-card { padding: 10px; display: flex; flex-direction: column; gap: 6px; background: var(--ks-in); border: 1px solid var(--ks-inb); border-radius: var(--ks-r); }
            .ks-lg { display: flex; align-items: center; gap: 12px; font-size: 11px; color: var(--ks-mut); }
            .ks-lg b { margin-right: auto; font-weight: 600; color: var(--ks-text); }
            .ks-lg span { display: flex; align-items: center; gap: 4px; }
            .ks-lg :is(.y, .g, .e)::before { content: ""; width: 14px; height: 2px; background: var(--ks-acc); }
            .ks-lg .g::before { height: 0; background: none; border-top: 2px dashed var(--ks-gh); }
            .ks-lg .e::before { width: 6px; height: 6px; border-radius: 50%; background: var(--ks-bad); }
            .ks-chart svg { display: block; width: 100%; height: auto; overflow: visible; }
            .ks-chart line { stroke: var(--ks-track); }
            .ks-chart text { fill: var(--ks-mut); font-size: 10px; }
            .ks-chart polyline { fill: none; stroke-linejoin: round; stroke-linecap: round; }
            .ks-chart polyline.y { stroke: var(--ks-acc); stroke-width: 2.5; }
            .ks-chart polyline.g { stroke: var(--ks-gh); stroke-width: 2; stroke-dasharray: 5 4; }
            .ks-chart circle { fill: var(--ks-bad); }

            /* Weak keys: heat is the miss rate (--h) mixed into the danger colour */
            .ks-kb { display: flex; flex-direction: column; gap: 4px; }
            .ks-kb div { display: flex; gap: 4px; }
            .ks-kb span { width: 30px; height: 38px; box-sizing: border-box; display: flex; align-items: center; justify-content: center; border-radius: 7px; border: 1px solid var(--ks-inb); background: color-mix(in srgb, var(--ks-bad) var(--h), transparent); font: 600 14px var(--ks-mono); }
            .ks-kb span.is-w { border: 2px solid var(--ks-bad); }
            .ks-kb.is-big, .ks-kb.is-big div { gap: 6px; }
            .ks-kb.is-big span { width: 52px; height: 52px; border-radius: 9px; font-size: 18px; }
            .ks-keys, .ks-menu { position: absolute; inset: 0; z-index: 3; display: none; flex-direction: column; gap: 12px; padding: 14px; background: var(--ks-panel); }
            .ks.is-sheet .ks-keys, .ks:not([data-layout="max"]).is-menu .ks-menu { display: flex; }
            /* Some themes' panels are translucent (retro): what is under a sheet must not show through */
            .ks.is-menu :is(.ks-top, .ks-hud, .ks-box, .ks-foot), .ks.is-sheet :is(.ks-top, .ks-hud, .ks-box, .ks-foot, .ks-res) { visibility: hidden; }
            /* Menu: the mode switch, then one row per tier (radio, name, what it is · how long), the ghost switch, practice */
            .ks-menu { gap: 10px; }
            .ks-menu .ks-seg { flex: none; }
            .ks-opts { display: flex; flex-direction: column; gap: 6px; }
            .ks-opt { width: 100%; min-height: 48px; padding: 6px 12px; display: flex; align-items: center; gap: 12px; box-sizing: border-box; text-align: left; border-radius: var(--ks-r); border: 1.5px solid var(--ks-inb); background: transparent; color: var(--ks-text); font-family: var(--ks-font); }
            .ks-opt span { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
            .ks-opt b { font-size: 14px; font-weight: 700; }
            .ks-opt em { font-style: normal; font-size: 12px; line-height: 1.3; color: var(--ks-mut); }
            .ks-opt > i { position: relative; width: 16px; height: 16px; flex: none; box-sizing: border-box; border-radius: 50%; border: 2px solid var(--ks-mut); }
            .ks-opt[aria-pressed="true"] { border-color: var(--ks-acc); background: var(--ks-in); }
            .ks-opt[aria-pressed="true"] > i { border: 5px solid var(--ks-acc); }
            .ks-opt.is-tg > i { order: 2; width: 36px; height: 20px; border: 0; border-radius: 999px; background: var(--ks-track); }
            .ks-opt.is-tg > i::after { content: ""; position: absolute; left: 3px; top: 3px; width: 14px; height: 14px; border-radius: 50%; background: var(--ks-mut); transition: transform 0.15s; }
            .ks-opt.is-tg[aria-pressed="true"] > i { border: 0; background: var(--ks-acc); }
            .ks-opt.is-tg[aria-pressed="true"] > i::after { transform: translateX(16px); background: var(--ks-on); }
            .ks-menu .ks-btns { margin-top: auto; }
            .ks-menu .ks-btns .ks-b { padding: 0 8px; white-space: nowrap; }
            .ks-kh { display: flex; align-items: flex-start; gap: 8px; }
            .ks-kh div { flex: 1; }
            .ks-kh b { display: block; font-size: 18px; }
            .ks-kh span { font-size: 12px; color: var(--ks-mut); }
            .ks-kh .ks-b { width: 36px; height: 36px; padding: 0; }
            .ks-leg { display: flex; align-items: center; gap: 6px; font-size: 11px; color: var(--ks-mut); }
            .ks-leg i { width: 20px; height: 10px; border-radius: 3px; border: 1px solid var(--ks-inb); background: color-mix(in srgb, var(--ks-bad) var(--h), transparent); }
            .ks-wl { display: flex; flex-direction: column; gap: 6px; }
            .ks-wl div { height: 38px; display: flex; align-items: center; gap: 12px; padding: 0 10px; background: var(--ks-in); border: 1px solid var(--ks-inb); border-radius: var(--ks-r); }
            .ks-wl kbd { width: 26px; height: 26px; margin: 0; padding: 0; display: flex; align-items: center; justify-content: center; box-sizing: border-box; border: 2px solid var(--ks-bad); border-radius: 6px; font-size: 14px; font-weight: 700; }
            .ks-wl b { font-size: 13px; }
            .ks-wl i { margin-left: auto; font-style: normal; font-size: 12px; color: var(--ks-mut); }
            .ks-cap { margin: 0; font-size: 11px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--ks-mut); }
            .ks-keys .ks-btns { margin-top: auto; grid-template-columns: 2fr 1fr; }

            /* Max: 1280 × 800, scaled to fit by ksFitMax */
            .pool-modal-panel.ks-max-panel { position: relative; width: auto; padding: 0; overflow: visible; background: none; border: 0; border-radius: 0; box-shadow: none; backdrop-filter: none; -webkit-backdrop-filter: none; }
            .ks-max-frame { position: absolute; left: 0; top: 0; width: 1280px; height: 800px; transform-origin: 0 0; overflow: hidden; border-radius: 14px; box-shadow: 0 24px 80px rgba(0, 0, 0, 0.5); }
            .ks[data-layout="max"] { width: 1280px; height: 800px; padding: 40px 56px; gap: 28px; border: 0; border-radius: 0; }
            .ks[data-layout="max"] .ks-top { height: 56px; flex-wrap: nowrap; gap: 16px; }
            .ks[data-layout="max"] :is(.ks-brand, .ks-best) { display: flex; align-items: center; gap: 12px; }
            .ks[data-layout="max"] .ks-brand { margin-right: 12px; font-size: 22px; }
            .ks[data-layout="max"] .ks-brand i { width: 44px; height: 44px; display: flex; align-items: center; justify-content: center; border-radius: var(--ks-r); background: var(--ks-acc); color: var(--ks-on); }
            .ks[data-layout="max"] .ks-brand .ks-i { width: 24px; height: 24px; }
            .ks[data-layout="max"] .ks-seg { flex: 0 0 180px; display: flex; }
            .ks[data-layout="max"] .ks-pick { display: none; }
            .ks[data-layout="max"]:not(.is-drill) .ks-gh { display: inline-flex; }
            .ks[data-layout="max"] .ks-seg button { height: 38px; font-size: 15px; }
            .ks[data-layout="max"] .ks-tiers { display: flex; gap: 6px; }
            .ks[data-layout="max"].is-drill .ks-tiers { display: none; }
            .ks[data-layout="max"] .ks-tiers button { width: 84px; height: 44px; font-size: 14px; }
            .ks[data-layout="max"] .ks-rt { margin-left: auto; gap: 10px; }
            .ks[data-layout="max"] .ks-b { height: 44px; }
            .ks[data-layout="max"] .ks-best { height: 44px; padding: 0 14px; gap: 8px; box-sizing: border-box; border-radius: var(--ks-r); background: var(--ks-in); border: 1px solid var(--ks-inb); color: var(--ks-ink); }
            .ks[data-layout="max"] .ks-best b { font-size: 15px; color: var(--ks-text); font-variant-numeric: tabular-nums; }
            .ks[data-layout="max"] .ks-best i { font-style: normal; font-size: 12px; color: var(--ks-mut); }
            .ks[data-layout="max"] .ks-mx { width: auto; padding: 0 14px; }
            .ks[data-layout="max"] .ks-mx .is-in { display: none; }
            .ks[data-layout="max"] .ks-mx :is(.is-out, span) { display: inline; }
            .ks[data-layout="max"] .ks-hud { height: auto; gap: 16px; }
            .ks[data-layout="max"].is-gh .ks-hud { grid-template-columns: repeat(4, minmax(0, 1fr)); }
            .ks[data-layout="max"].is-gh .ks-tile.t-gh { display: flex; }
            .ks[data-layout="max"] .t-time .ks-bar { display: block; }
            .ks[data-layout="max"] .ks-tile { padding: 16px 20px; gap: 6px; }
            .ks[data-layout="max"] .ks-tile .l { font-size: 12px; }
            .ks[data-layout="max"] .ks-tile .v { font-size: 44px; line-height: 1; }
            .ks[data-layout="max"] .ks-tile u { display: inline; }
            .ks[data-layout="max"] .ks-bar { height: 6px; border-radius: 3px; background: var(--ks-track); overflow: hidden; }
            .ks[data-layout="max"] .ks-box { padding: 40px 48px; border-radius: var(--ks-r2); }
            .ks[data-layout="max"] .ks-info { height: 22px; margin-bottom: 16px; font-size: 16px; line-height: 22px; }
            .ks[data-layout="max"] .ks-txt { --lh: 64px; --ch: 44px; font-size: 34px; }
            .ks[data-layout="max"].is-code .ks-txt { --lh: 32px; --ch: 24px; font-size: 18px; }
            .ks[data-layout="max"] .ks-car { width: 3px; }
            .ks[data-layout="max"] .ks-gc { border-left-width: 3px; }
            .ks[data-layout="max"] .ks-gc b { left: -12px; top: -20px; font-size: 13px; }
            .ks[data-layout="max"] .ks-foot { height: 28px; font-size: 13px; }
            .ks[data-layout="max"].is-done :is(.ks-top, .ks-foot) { display: flex; }
            .ks[data-layout="max"].is-done .ks-res { display: grid; grid-template-columns: 420px minmax(0, 1fr); gap: 32px; }
            .ks[data-layout="max"] .ks-rl { display: flex; flex-direction: column; gap: 16px; }
            .ks[data-layout="max"] .ks-rr { display: flex; flex-direction: column; gap: 20px; min-width: 0; }
            .ks[data-layout="max"] :is(.ks-res .ks-heat, .ks-btns .is-mx) { display: flex; }
            .ks[data-layout="max"] .ks-chart .c-m { display: block; }
            .ks[data-layout="max"] :is(.ks-btns .is-cmp, .ks-chart .c-s) { display: none; }
            .ks[data-layout="max"] .ks-card { padding: 20px; gap: 12px; }
            .ks[data-layout="max"] .ks-lg { font-size: 13px; gap: 18px; }
            .ks[data-layout="max"] .ks-lg b { font-size: 15px; font-weight: 700; }
            .ks[data-layout="max"] .ks-score b { font-size: 96px; }
            .ks[data-layout="max"] .ks-score { flex-wrap: wrap; }
            .ks[data-layout="max"] .ks-score em { flex-basis: 100%; margin: 6px 0 0; font-size: 16px; }
            .ks[data-layout="max"] .ks-t4 { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
            .ks[data-layout="max"] .ks-t4 div { padding: 14px 18px; }
            .ks[data-layout="max"] .ks-t4 span { font-size: 13px; }
            .ks[data-layout="max"] .ks-t4 b { font-size: 32px; }
            .ks[data-layout="max"] :is(.ks-chars, .ks-gv) { font-size: 14px; }
            .ks[data-layout="max"] .ks-btns .ks-b { height: 52px; font-size: 15px; }
            .ks[data-layout="max"] .ks-chart text { font-size: 12px; }
            /* ═══ END KEYSTORM THEME ═══ */

            .snake-game-container {
                background: rgba(255, 255, 255, 0.08);
                border: 1px solid rgba(255, 255, 255, 0.15);
                border-radius: 16px;
                padding: 16px;
                position: relative;
                overflow: hidden;
            }

            .snake-game-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                margin-bottom: 12px;
            }
            /* A game that is a file of its own, until it is there: as tall as its panel, so nothing jumps. Shown only if it takes a moment. */
            .game-wait { box-sizing: border-box; aspect-ratio: 368 / 540; max-width: 420px; margin: 0 auto; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 24px; border: 1px solid var(--att-inner-b); border-radius: 12px; background: var(--att-inner); color: var(--att-text); text-align: center; animation: game-wait 0.25s 0.15s ease-out both; }
            .game-wait b { font-size: 15px; font-weight: 600; }
            .game-wait span { max-width: 240px; color: var(--att-muted); font-size: 13px; line-height: 1.45; }
            .game-wait[data-game="pool"] { aspect-ratio: 368 / 570; }
            #total-time-summary .game-wait .snake-btn { flex: none; margin-top: 6px; padding: 0 22px; }
            .game-wait i { position: relative; width: 120px; height: 3px; border-radius: 2px; background: var(--att-track); overflow: hidden; }
            .game-wait i::after { content: ''; position: absolute; inset: 0 auto 0 0; width: 40%; border-radius: inherit; background: var(--att-accent); animation: game-wait-run 1.1s ease-in-out infinite; }
            .retro-theme .game-wait { border-radius: var(--rt-radius); }
            @keyframes game-wait { from { opacity: 0; } }
            @keyframes game-wait-run { from { transform: translateX(-100%); } to { transform: translateX(300px); } }
            @media (prefers-reduced-motion: reduce) { .game-wait i::after { width: 100%; animation: none; } }

            .snake-game-title {
                font-size: 1rem;
                font-weight: 600;
                color: rgba(255, 255, 255, 0.9);
            }
            .snake-scoreboard {
                display: flex;
                gap: 12px;
            }
            .snake-score {
                font-size: 0.875rem;
                color: rgba(255, 255, 255, 0.7);
            }

            .snake-canvas {
                width: 100%;
                background: rgba(0, 0, 0, 0.3);
                border-radius: 12px;
                display: block;
                image-rendering: pixelated;
                box-shadow: inset 0 2px 8px rgba(0, 0, 0, 0.3);
            }

            .snake-controls {
                display: flex;
                justify-content: space-between;
                align-items: center;
                margin-top: 12px;
                gap: 8px;
            }

            .snake-btn {
                padding: 8px 16px;
                background: linear-gradient(135deg, var(--aurora-1), var(--aurora-2));
                border: none;
                border-radius: 8px;
                color: white;
                font-weight: 600;
                cursor: pointer;
                transition: all 0.3s ease;
                font-size: 0.875rem;
            }

            .snake-btn:hover {
                transform: scale(1.05);
                box-shadow: 0 4px 12px color-mix(in srgb, var(--aurora-1) 40%, transparent);
            }

            .snake-game-over {
                position: absolute;
                top: 50%;
                left: 50%;
                transform: translate(-50%, -50%);
                background: rgba(0, 0, 0, 0.9);
                padding: 24px;
                border-radius: 12px;
                text-align: center;
                display: none;
                z-index: 10;
            }

            .snake-game-over.active {
                display: block;
            }

            .snake-game-over h3 {
                color: #e17055;
                margin: 0 0 12px 0;
                font-size: 1.5rem;
            }

            .snake-game-over p {
                color: rgba(255, 255, 255, 0.8);
                margin: 8px 0;
            }

            .snake-game-over .snake-go-sub {
                font-size: 0.8rem;
                color: rgba(255, 255, 255, 0.55);
            }

            /* Header has to hold a title, a mode chip and the score button on one
               line in a ~340px column, so nothing here is allowed to wrap. */
            .snake-game-header {
                gap: 8px;
                flex-wrap: nowrap;
            }
            .snake-game-title {
                white-space: nowrap;
                flex: 0 0 auto;
            }
            .snake-scoreboard {
                align-items: center;
                min-width: 0;
            }

            .snake-mode-chip {
                padding: 2px 8px;
                border-radius: 999px;
                background: color-mix(in srgb, var(--aurora-5) 25%, transparent);
                border: 1px solid color-mix(in srgb, var(--aurora-5) 45%, transparent);
                white-space: nowrap;
                font-size: 0.72rem;
            }

            .game-score-btn {
                display: inline-flex;
                align-items: baseline;
                gap: 3px;
                padding: 3px 9px;
                border-radius: 999px;
                background: rgba(255, 255, 255, 0.08);
                border: 1px solid rgba(255, 255, 255, 0.18);
                color: rgba(255, 255, 255, 0.9);
                cursor: pointer;
                font-family: inherit;
                line-height: 1.1;
                white-space: nowrap;
                transition: border-color 0.2s ease, background 0.2s ease;
            }
            .game-score-btn:hover {
                background: color-mix(in srgb, var(--aurora-5) 22%, transparent);
                border-color: color-mix(in srgb, var(--aurora-5) 65%, transparent);
            }
            .game-score-btn .gsb-score {
                font-size: 0.9rem;
                font-weight: 700;
                font-variant-numeric: tabular-nums;
            }
            .game-score-btn .gsb-sep { opacity: 0.35; font-size: 0.72rem; }
            .game-score-btn .gsb-best {
                font-size: 0.72rem;
                opacity: 0.6;
                font-variant-numeric: tabular-nums;
            }
            .game-score-btn .gsb-trophy { font-size: 0.68rem; opacity: 0.75; }
            /* Secondary figures that sit beside the button — lines, level,
               lives, turn. Small and quiet: the score is the headline. */
            .gsb-aside {
                font-size: 0.68rem;
                opacity: 0.62;
                white-space: nowrap;
            }
            /* Live run is at or past the record — worth noticing mid-game. */
            .game-score-btn.is-record {
                background: rgba(253, 203, 110, 0.18);
                border-color: rgba(253, 203, 110, 0.7);
            }
            .game-score-btn.is-record .gsb-score { color: #ffeaa7; }

            /* In-game leaderboard, over the board rather than a panel switch. */
            .game-lb-overlay {
                position: absolute;
                left: 16px;
                right: 16px;
                top: 64px;
                bottom: 64px;
                z-index: 13;
                display: flex;
                flex-direction: column;
                border-radius: 12px;
                background: rgba(12, 16, 28, 0.95);
                border: 1px solid rgba(255, 255, 255, 0.14);
                box-shadow: 0 12px 32px rgba(0, 0, 0, 0.5);
                backdrop-filter: blur(8px);
                overflow: hidden;
            }
            .game-lb-head {
                display: flex;
                align-items: center;
                gap: 8px;
                padding: 10px 12px;
                font-size: 0.78rem;
                font-weight: 700;
                color: rgba(255, 255, 255, 0.9);
                border-bottom: 1px solid rgba(255, 255, 255, 0.1);
            }
            .game-lb-head > span:first-child { flex: 1; min-width: 0; }
            .game-lb-note {
                font-size: 0.6rem;
                font-weight: 500;
                opacity: 0.55;
                white-space: nowrap;
            }
            .game-lb-close {
                background: none;
                border: none;
                color: rgba(255, 255, 255, 0.55);
                cursor: pointer;
                font-size: 0.85rem;
                padding: 0 2px;
            }
            .game-lb-close:hover { color: #fff; }
            /* One tab per mode; Ludo's four tiers are otherwise settings-only. Scrolls
                           sideways — the overlay is ~300px and a wrapped second row eats the table. */
            .game-lb-tabs {
                display: flex;
                gap: 4px;
                padding: 6px 8px 0;
                overflow-x: auto;
                scrollbar-width: none;
                flex-shrink: 0;
            }
            .game-lb-tabs::-webkit-scrollbar { display: none; }
            .game-lb-dims { display: flex; gap: 3px; }
            .game-lb-dims .game-lb-tab:disabled { opacity: 0.38; cursor: default; }
            /* Marks the board the next win actually lands on, so switching tabs
               to compare can't leave you unsure which one that is. */
            .game-lb-live {
                margin-left: 3px;
                color: #55efc4;
                font-size: 0.8em;
                vertical-align: middle;
            }
            .game-lb-body {
                flex: 1;
                overflow-y: auto;
                padding: 4px 6px 8px;
            }
            .game-lb-foot {
                flex-shrink: 0;
                padding: 5px 10px 7px;
                font-size: 0.58rem;
                opacity: 0.45;
                text-align: center;
                border-top: 1px solid rgba(255, 255, 255, 0.08);
            }
            .game-lb-empty {
                text-align: center;
                opacity: 0.5;
                padding: 20px;
                font-size: 0.75rem;
            }

            /* Snake skin tray — over the canvas, not the settings modal: skins are game state. */
            .snake-skin-tray {
                position: absolute;
                left: 16px;
                right: 16px;
                bottom: 64px;
                z-index: 12;
                padding: 12px;
                border-radius: 12px;
                background: rgba(12, 16, 28, 0.94);
                border: 1px solid rgba(255, 255, 255, 0.14);
                box-shadow: 0 12px 32px rgba(0, 0, 0, 0.5);
                backdrop-filter: blur(8px);
            }

            .snake-skin-title {
                font-size: 0.8rem;
                font-weight: 700;
                color: rgba(255, 255, 255, 0.85);
                margin-bottom: 10px;
            }

            .snake-skin-grid {
                display: grid;
                grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
                gap: 8px;
            }

            .snake-skin-card {
                display: flex;
                flex-direction: column;
                align-items: center;
                gap: 4px;
                padding: 8px 4px;
                border-radius: 10px;
                border: 1px solid rgba(255, 255, 255, 0.12);
                background: rgba(255, 255, 255, 0.05);
                cursor: pointer;
                transition: transform 0.2s ease, border-color 0.2s ease;
            }

            .snake-skin-card:hover:not(.locked) {
                transform: translateY(-2px);
                border-color: color-mix(in srgb, var(--aurora-5) 70%, transparent);
            }

            .snake-skin-card.active {
                border-color: #6c5ce7;
                box-shadow: 0 0 0 1px #6c5ce7 inset;
            }

            /* Locked skins stay visible and name what earns them — a hidden
               skin is not a goal, it is just missing. */
            .snake-skin-card.locked {
                cursor: not-allowed;
                opacity: 0.5;
            }

            .snake-skin-swatch {
                width: 44px;
                height: 22px;
                border-radius: 6px;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 0.75rem;
                box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.25);
            }

            .snake-skin-name {
                font-size: 0.68rem;
                font-weight: 600;
                color: rgba(255, 255, 255, 0.9);
                text-align: center;
                line-height: 1.1;
            }

            .snake-skin-hint {
                font-size: 0.6rem;
                color: rgba(255, 255, 255, 0.5);
                text-align: center;
                line-height: 1.1;
            }

            .game-switcher {
                display: flex;
                gap: 6px;
                margin-bottom: 12px;
                padding: 8px;
                background: rgba(0, 0, 0, 0.2);
                border-radius: 12px;
                overflow-x: auto;
                overflow-y: hidden;
                -webkit-overflow-scrolling: touch;
                scrollbar-width: thin;
                scrollbar-color: rgba(255,255,255,0.2) transparent;
            }

            .game-switcher::-webkit-scrollbar {
                height: 4px;
            }

            .game-switcher::-webkit-scrollbar-track {
                background: transparent;
            }

            .game-switcher::-webkit-scrollbar-thumb {
                background: rgba(255,255,255,0.2);
                border-radius: 4px;
            }

            .game-switch-btn {
                padding: 8px 12px;
                background: rgba(255, 255, 255, 0.1);
                border: 1px solid rgba(255, 255, 255, 0.15);
                border-radius: 8px;
                color: rgba(255, 255, 255, 0.7);
                font-size: 1.2rem;
                cursor: pointer;
                transition: all 0.3s ease;
                min-width: 50px;
                display: flex;
                align-items: center;
                justify-content: center;
            }

            .game-switch-btn:hover {
                background: rgba(255, 255, 255, 0.2);
                transform: translateY(-2px);
                border-color: rgba(255, 255, 255, 0.3);
            }

            .game-switch-btn.active {
                background: linear-gradient(135deg, var(--aurora-1), var(--aurora-2));
                border-color: var(--aurora-1);
                color: white;
                box-shadow: 0 4px 12px color-mix(in srgb, var(--aurora-1) 40%, transparent);
            }

            .prayer-panel {
                width: 100%;
                height: 368px;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                gap: 20px;
                background: linear-gradient(160deg, #0d1b2a 0%, #1a2744 50%, #0d1b2a 100%);
                border-radius: 12px;
                position: relative;
                overflow: hidden;
            }
            .prayer-panel::before {
                content: '';
                position: absolute;
                inset: 0;
                background: radial-gradient(ellipse at 50% 30%, color-mix(in srgb, var(--aurora-1) 15%, transparent) 0%, transparent 65%);
                pointer-events: none;
            }
            .prayer-screen {
                background: rgba(0, 0, 0, 0.55);
                border: 1.5px solid color-mix(in srgb, var(--aurora-1) 35%, transparent);
                border-radius: 14px;
                padding: 18px 28px 14px;
                text-align: center;
                box-shadow: 0 0 24px color-mix(in srgb, var(--aurora-1) 20%, transparent), inset 0 0 12px rgba(0,0,0,0.4);
                min-width: 220px;
            }
            .prayer-label {
                font-size: 0.65rem;
                letter-spacing: 0.18em;
                color: color-mix(in srgb, var(--aurora-1) 75%, transparent);
                text-transform: uppercase;
                margin-bottom: 8px;
                font-family: 'Courier New', monospace;
            }
            .prayer-digital {
                font-family: 'Courier New', 'Lucida Console', monospace;
                font-size: 3.2rem;
                font-weight: 700;
                letter-spacing: 0.08em;
                color: #4ade80;
                text-shadow: 0 0 14px rgba(74,222,128,0.65), 0 0 28px rgba(74,222,128,0.25);
                line-height: 1.2;
                user-select: none;
                -webkit-font-smoothing: antialiased;
                font-variant-numeric: tabular-nums;
                word-spacing: -0.2em;
            }
            .prayer-sublabel {
                font-size: 0.6rem;
                color: rgba(255,255,255,0.35);
                margin-top: 6px;
                font-family: 'Courier New', monospace;
                letter-spacing: 0.08em;
            }
            .prayer-plus-btn {
                width: 88px;
                height: 88px;
                border-radius: 50%;
                border: 2.5px solid color-mix(in srgb, var(--aurora-1) 50%, transparent);
                background: linear-gradient(145deg, var(--aurora-1), var(--aurora-2));
                color: #fff;
                font-size: 1.6rem;
                font-weight: 700;
                font-family: 'Courier New', monospace;
                cursor: pointer;
                box-shadow: 0 4px 18px color-mix(in srgb, var(--aurora-1) 45%, transparent), 0 2px 6px rgba(0,0,0,0.4);
                transition: transform 0.08s ease, box-shadow 0.08s ease;
                user-select: none;
                -webkit-tap-highlight-color: transparent;
            }
            .prayer-plus-btn:hover {
                transform: scale(1.06);
                box-shadow: 0 6px 24px color-mix(in srgb, var(--aurora-1) 60%, transparent);
            }
            .prayer-plus-btn:active,
            .prayer-plus-btn.prayer-tap-flash {
                transform: scale(0.94);
                background: linear-gradient(145deg, #4ade80, #22d3ee);
                box-shadow: 0 2px 10px rgba(74,222,128,0.55);
            }
            .prayer-reset-btn {
                position: absolute;
                top: 10px;
                right: 12px;
                width: 30px;
                height: 30px;
                border-radius: 50%;
                border: 1.5px solid rgba(255,255,255,0.18);
                background: rgba(255,255,255,0.07);
                color: rgba(255,255,255,0.55);
                font-size: 0.85rem;
                cursor: pointer;
                display: flex;
                align-items: center;
                justify-content: center;
                transition: background 0.2s, color 0.2s;
            }
            .prayer-reset-btn:hover {
                background: rgba(239,68,68,0.25);
                color: #f87171;
                border-color: rgba(239,68,68,0.4);
            }

            @keyframes fadeOut {
                from { opacity: 1; transform: translateY(0); }
                to { opacity: 0; transform: translateY(-10px); }
            }

            /* ACHIEVEMENTS (POOL_V2_PLAN.md, Achievement icons). Tokens: Glassmorphic dark here,
               light under prefers-color-scheme, Cyberpunk under .retro-theme inside the widget
               or, for the modal, toast and popover on <body>, while the widget is in it. A locked medallion
               carries .ach-t-locked instead of its tier, so no tier colour reaches it. */
            .ach-ui {
                --ach-surface: #24202F;
                --ach-panel: rgba(36, 32, 48, 0.72);
                --ach-blur: blur(18px);
                --ach-border: rgba(255, 255, 255, 0.09);
                --ach-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
                --ach-text: #EEEAF6;
                --ach-muted: #A8A2B8;
                --ach-accent: #8B78F0;
                --ach-on-accent: #14111F;
                --ach-ink: #B3A6FF;
                --ach-inner: rgba(255, 255, 255, 0.045);
                --ach-inner-border: rgba(255, 255, 255, 0.07);
                --ach-track: #2E2A3B;
                --ach-ok: #5FD3A1;
                --ach-focus: #B3A6FF;
                --ach-font: 'Sora', system-ui, sans-serif;
                --ach-display: 'Sora', system-ui, sans-serif;
            }
            .ach-t-common    { --md-g: #B9C3CF; --md-disc: #262833; --md-ring: #4A5160; }
            .ach-t-rare      { --md-g: #7CB8FF; --md-disc: #1B2638; --md-ring: #3D6FB0; }
            .ach-t-epic      { --md-g: #C9A2FF; --md-disc: #261C38; --md-grad: linear-gradient(135deg, #B57BFF, #5E3BB3); }
            .ach-t-legendary { --md-g: #FFC857; --md-disc: #2E2412; --md-grad: conic-gradient(from 210deg, #FFD978, #E39A2D, #FFF1C2, #C77A1A, #FFD978); --md-sheen: rgba(255, 241, 194, 0.45); }
            .ach-t-locked    { --md-g: #625D72; --md-disc: #1D1B25; --md-ring: #34313F; --md-badge: #2A2735; --md-lock: #C4BFD2; }

            @media (prefers-color-scheme: light) {
                .ach-ui {
                    --ach-surface: #F6F4FC;
                    --ach-panel: rgba(255, 255, 255, 0.62);
                    --ach-border: rgba(255, 255, 255, 0.85);
                    --ach-shadow: 0 12px 32px rgba(60, 40, 120, 0.14);
                    --ach-text: #1E1B2E;
                    --ach-muted: #5B5670;
                    --ach-accent: #6D5BD0;
                    --ach-on-accent: #FFFFFF;
                    --ach-ink: #5A47BF;
                    --ach-inner: rgba(255, 255, 255, 0.6);
                    --ach-inner-border: rgba(109, 91, 208, 0.14);
                    --ach-track: #D9D5E8;
                    --ach-ok: #1E8A5A;
                    --ach-focus: #5A47BF;
                }
                .ach-t-common    { --md-g: #4F5B6B; --md-disc: #F1F2F6; --md-ring: #B9C0CC; }
                .ach-t-rare      { --md-g: #1F5FBF; --md-disc: #E6F0FF; --md-ring: #6C9EE6; }
                .ach-t-epic      { --md-g: #6B2FCB; --md-disc: #F1E8FF; --md-grad: linear-gradient(135deg, #9B5CF6, #5B2BB5); }
                .ach-t-legendary { --md-g: #8A5300; --md-disc: #FFF4DC; --md-grad: conic-gradient(from 210deg, #F5B83D, #C77A1A, #FFE7A8, #B86A0F, #F5B83D); --md-sheen: rgba(255, 255, 255, 0.75); }
                .ach-t-locked    { --md-g: #A19DB3; --md-disc: #EEEDF3; --md-ring: #D6D4DE; --md-badge: #FFFFFF; --md-lock: #5B5670; }
            }

            /* Cyberpunk follows the user's swatches, not fixed hexes: only the user-set --rt-* tokens,
               which applyCyberTokens() also mirrors onto <html> for the body-level modal, toast and
               popover. A fill that carries text is --rt-text with --rt-bg-1 type, never an accent
               (a dark pick would hide the label); the accent fills only the XP bar. */
            .retro-theme .ach-ui, html.atw-on.atw-retro .ach-ui {
                --ach-surface: var(--rt-bg-1, #07091a);
                --ach-panel: linear-gradient(160deg, var(--rt-bg-2, #11142b), var(--rt-bg-1, #07091a));
                --ach-blur: none;
                --ach-border: rgba(var(--rt-border-rgb, 255, 242, 0), 0.38);
                --ach-shadow: 0 0 calc(14px * var(--rt-glow-k, 0.6)) rgba(var(--rt-glow-rgb, 255, 242, 0), calc(0.3 * var(--rt-glow-k, 0.6)));
                --ach-text: var(--rt-text, #fff200);
                --ach-muted: rgba(var(--rt-text-rgb, 255, 242, 0), 0.72);
                --ach-accent: var(--rt-text, #fff200);
                --ach-on-accent: var(--rt-bg-1, #07091a);
                --ach-bar: var(--rt-accent, #fff200);
                --ach-ink: var(--rt-accent, #fff200);
                --ach-inner: rgba(var(--rt-border-rgb, 255, 242, 0), 0.06);
                --ach-inner-border: rgba(var(--rt-border-rgb, 255, 242, 0), 0.2);
                --ach-track: rgba(var(--rt-border-rgb, 255, 242, 0), 0.16);
                --ach-ok: var(--rt-cyber-hl, #00e5ff);
                --ach-focus: var(--rt-text, #fff200);
                --ach-font: 'Sora', system-ui, sans-serif;
                --ach-display: 'Chakra Petch', 'Sora', sans-serif;
            }
            /* The tiers take the palette too: Rare the Highlight, Epic the Accent, Legendary all three
               swatches. The ring style (solid, gradient, conic with a sheen) keeps them apart when two
               swatches match. */
            .retro-theme .ach-t-common,    html.atw-on.atw-retro .ach-ui .ach-t-common    { --md-g: rgba(var(--rt-text-rgb, 255, 242, 0), 0.72); --md-disc: var(--rt-bg-1, #07091a); --md-ring: rgba(var(--rt-border-rgb, 255, 242, 0), 0.35); }
            .retro-theme .ach-t-rare,      html.atw-on.atw-retro .ach-ui .ach-t-rare      { --md-g: var(--rt-cyber-hl, #00e5ff); --md-disc: color-mix(in srgb, var(--rt-cyber-hl, #00e5ff) 10%, var(--rt-bg-1, #07091a)); --md-ring: var(--rt-cyber-hl, #00e5ff); }
            .retro-theme .ach-t-epic,      html.atw-on.atw-retro .ach-ui .ach-t-epic      { --md-g: var(--rt-accent, #fff200); --md-disc: color-mix(in srgb, var(--rt-accent, #fff200) 10%, var(--rt-bg-1, #07091a)); --md-grad: linear-gradient(135deg, var(--rt-accent, #fff200), var(--rt-cyber-panel, #00e5ff)); }
            .retro-theme .ach-t-legendary, html.atw-on.atw-retro .ach-ui .ach-t-legendary { --md-g: var(--rt-text, #fff200); --md-disc: color-mix(in srgb, var(--rt-text, #fff200) 12%, var(--rt-bg-1, #07091a)); --md-grad: conic-gradient(from 210deg, var(--rt-accent, #fff200), var(--rt-cyber-hl, #00e5ff), var(--rt-text, #fff200), var(--rt-cyber-panel, #00e5ff), var(--rt-accent, #fff200)); --md-sheen: rgba(var(--rt-text-rgb, 255, 242, 0), 0.4); }
            .retro-theme .ach-t-locked,    html.atw-on.atw-retro .ach-ui .ach-t-locked    { --md-g: rgba(var(--rt-text-rgb, 255, 242, 0), 0.3); --md-disc: var(--rt-bg-1, #07091a); --md-ring: rgba(var(--rt-border-rgb, 255, 242, 0), 0.18); --md-badge: var(--rt-bg-2, #11142b); --md-lock: rgba(var(--rt-text-rgb, 255, 242, 0), 0.8); }

            /* The medallion: size, ring width and badge placement come inline from achMedal. */
            .ach-md {
                position: relative;
                flex-shrink: 0;
                box-sizing: border-box;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                border-radius: 50%;
                border-style: solid;
                border-color: var(--md-ring);
                background: var(--md-disc);
                color: var(--md-g);
            }
            .ach-md svg { display: block; flex-shrink: 0; }
            .ach-md.ach-t-epic,
            .ach-md.ach-t-legendary {
                border-color: transparent;
                background: linear-gradient(var(--md-disc), var(--md-disc)) padding-box, var(--md-grad) border-box;
            }
            .ach-md-lock {
                position: absolute;
                box-sizing: border-box;
                display: flex;
                align-items: center;
                justify-content: center;
                border-radius: 50%;
                border: 1.5px solid var(--ach-surface, #24202F);
                background: var(--md-badge);
                color: var(--md-lock);
            }
            /* Legendary's one sheen: a 4.2 s rest, then a 1.8 s sweep across the disc. */
            .ach-md.ach-t-legendary::after {
                content: '';
                position: absolute;
                inset: 0;
                border-radius: 50%;
                pointer-events: none;
                background: linear-gradient(115deg, rgba(0, 0, 0, 0) 35%, var(--md-sheen) 50%, rgba(0, 0, 0, 0) 65%) no-repeat;
                background-size: 250% 100%;
                animation: achSheen 6s ease-in-out infinite;
            }
            @keyframes achSheen {
                0%, 70% { background-position: 150% 0; }
                100% { background-position: -50% 0; }
            }

            /* AchEarned: the Work Rewards panel. 16 px in, 12 px in a column under 340 px (AchEarnedNarrow). */
            .right-panel { container: ach-rpanel / inline-size; }
            .xpr {
                position: relative;
                box-sizing: border-box;
                padding: 16px;
                display: flex;
                flex-direction: column;
                gap: 10px;
                border-radius: 20px;
                background: var(--ach-panel);
                border: 1px solid var(--ach-border);
                box-shadow: var(--ach-shadow);
                backdrop-filter: var(--ach-blur);
                -webkit-backdrop-filter: var(--ach-blur);
                color: var(--ach-text);
                font-family: var(--ach-font);
                line-height: 1.3;
            }
            @container ach-rpanel (max-width: 340px) {
                .xpr { padding: 12px; }
            }
            .xpr-head {
                height: 32px;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
            }
            .xpr-title {
                display: flex;
                align-items: center;
                gap: 8px;
                min-width: 0;
                color: var(--ach-ink);
            }
            .xpr-title > span {
                font-family: var(--ach-display);
                font-size: 16px;
                font-weight: 600;
                color: var(--ach-text);
                white-space: nowrap;
            }
            .xpr-level {
                height: 30px;
                padding: 0 12px;
                border-radius: 15px;
                display: flex;
                align-items: center;
                background: var(--ach-accent);
                color: var(--ach-on-accent);
                font-size: 13px;
                font-weight: 600;
                white-space: nowrap;
                font-variant-numeric: tabular-nums;
            }
            .xpr-progress {
                display: flex;
                flex-direction: column;
                gap: 6px;
            }
            .xpr-bar {
                height: 8px;
                border-radius: 4px;
                background: var(--ach-track);
                overflow: hidden;
            }
            .xpr-fill {
                height: 100%;
                border-radius: 4px;
                background: var(--ach-bar, var(--ach-accent));
                transition: width 0.5s ease;
            }
            .xpr-info {
                display: flex;
                justify-content: space-between;
                gap: 8px;
                font-size: 11px;
                color: var(--ach-muted);
                font-variant-numeric: tabular-nums;
            }
            .xpr-row {
                border-radius: 10px;
                background: var(--ach-inner);
                border: 1px solid var(--ach-inner-border);
                display: flex;
                align-items: center;
                justify-content: center;
            }
            .xpr-milestone {
                height: 34px;
                font-size: 12px;
                font-weight: 600;
            }
            .xp-tasks-b { width: 100%; height: 34px; gap: 8px; padding: 0 12px; justify-content: flex-start; font: 600 12px var(--ach-font); color: inherit; cursor: pointer; }
            .xp-tasks-b:hover { border-color: var(--ach-accent); } .xp-tasks-b:focus-visible, .xp-tasks button:focus-visible { outline: 2px solid var(--ach-focus); outline-offset: 2px; }
            .xp-tasks-dots { display: flex; gap: 4px; margin-left: auto; } .xp-tasks-dots i { width: 16px; height: 4px; border-radius: 2px; background: var(--ach-track); } .xp-tasks-dots i.on { background: var(--ach-ok); }
            .xp-tasks { position: fixed; inset: 0; margin: auto; height: fit-content; width: min(340px, calc(100vw - 32px)); box-sizing: border-box; padding: 16px; border: 1px solid var(--ach-border); border-radius: 16px; background: var(--ach-surface); color: var(--ach-text); box-shadow: var(--ach-shadow); font: 13px/1.35 var(--ach-font); }
            .xp-tasks::backdrop { background: rgba(0, 0, 0, .25); } .xp-tasks-h { display: flex; gap: 8px; margin-bottom: 4px; } .xp-tasks-h div, .xp-task { display: grid; gap: 4px; flex: 1; }
            .xp-tasks-h button { width: 32px; height: 32px; border: 0; border-radius: 8px; background: var(--ach-inner); color: inherit; cursor: pointer; } .xp-tasks span, .xp-task small { font-size: 11px; color: var(--ach-muted); }
            .xp-task { padding: 12px 0 0; margin-top: 12px; border-top: 1px solid var(--ach-inner-border); } .xp-task > div:first-child { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
            .xp-task-bar { height: 6px; border-radius: 3px; background: var(--ach-track); overflow: hidden; } .xp-task-bar i { display: block; height: 100%; border-radius: 3px; background: var(--ach-accent); transition: width .4s; }
            .xp-task.is-done .xp-task-bar i { background: var(--ach-ok); } .xp-task.is-done b { opacity: .7; }
            .xpr-streak {
                height: 40px;
                gap: 8px;
            }
            .xpr-flame { display: flex; color: var(--md-g); }
            .xpr-streak-n { font-size: 14px; font-weight: 600; }
            .xpr-muted { font-size: 12px; color: var(--ach-muted); }
            .xpr-stats {
                display: grid;
                grid-template-columns: repeat(2, minmax(0, 1fr));
                gap: 8px;
            }
            .xpr-stat {
                height: 60px;
                border-radius: 12px;
                background: var(--ach-inner);
                border: 1px solid var(--ach-inner-border);
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                gap: 2px;
            }
            .xpr-stat-l { font-size: 11px; color: var(--ach-muted); }
            .xpr-stat-v {
                font-family: var(--ach-display);
                font-size: 20px;
                font-weight: 700;
                color: var(--ach-ink);
                font-variant-numeric: tabular-nums;
            }

            /* A1: the earned row, rarest first, then View all. */
            .xp-achievements {
                box-sizing: border-box;
                padding: 10px 8px 6px;
                display: flex;
                flex-direction: column;
                gap: 4px;
                border-radius: 14px;
                background: var(--ach-inner);
                border: 1px solid var(--ach-inner-border);
            }
            .xp-ach-head {
                height: 20px;
                padding: 0 4px;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                font-size: 13px;
                font-weight: 600;
            }
            .xp-ach-count {
                font-size: 11px;
                font-weight: 400;
                color: var(--ach-muted);
                font-variant-numeric: tabular-nums;
            }
            /* As many 44 px columns as fit, sharing the leftover width, so a column
               that is not a multiple of 44 leaves no gap at the right edge. */
            .xp-ach-row {
                display: grid;
                grid-template-columns: repeat(auto-fill, minmax(44px, 1fr));
                justify-items: center;
                align-items: center;
            }
            .xp-ach-btn {
                width: 44px;
                height: 44px;
                padding: 0;
                border: 0;
                border-radius: 50%;
                background: transparent;
                display: flex;
                align-items: center;
                justify-content: center;
                cursor: pointer;
                transition: transform 0.12s ease;
            }
            .xp-ach-btn:hover { transform: translateY(-1px); }
            .xp-achievements-empty {
                grid-column: 1 / -1;
                justify-self: start;
                padding: 8px 4px;
                font-size: 12px;
                opacity: 0.7;
            }
            .xp-achievements-view-all {
                height: 36px;
                grid-column: span 3;
                justify-self: start;
                margin: 4px 0 4px 6px;
                padding: 0 14px;
                border: 0;
                border-radius: 18px;
                display: inline-flex;
                align-items: center;
                gap: 6px;
                background: var(--ach-accent);
                color: var(--ach-on-accent);
                font: inherit;
                font-size: 12px;
                font-weight: 600;
                white-space: nowrap;
                cursor: pointer;
                transition: transform 0.12s ease;
            }
            .xp-achievements-view-all span { font-variant-numeric: tabular-nums; }
            .xp-achievements-view-all:hover { transform: translateY(-1px); }
            .xp-ach-btn:focus-visible,
            .xp-achievements-view-all:focus-visible {
                outline: 2px solid var(--ach-focus);
                outline-offset: 2px;
            }

            /* A2: the modal. All / Earned / Locked, then two columns of cards. */
            .achievements-modal-overlay {
                position: fixed;
                inset: 0;
                background: rgba(0, 0, 0, 0.6);
                backdrop-filter: blur(6px);
                -webkit-backdrop-filter: blur(6px);
                z-index: 9998;
                opacity: 0;
                visibility: hidden;
                transition: opacity 0.2s ease, visibility 0.2s ease;
            }
            .achievements-modal-overlay.active {
                opacity: 1;
                visibility: visible;
            }
            .achievements-modal {
                position: fixed;
                top: 50%;
                left: 50%;
                transform: translate(-50%, -50%) scale(0.96);
                width: min(560px, calc(100vw - 32px));
                height: min(640px, calc(100vh - 48px));
                box-sizing: border-box;
                padding: 14px;
                display: flex;
                flex-direction: column;
                gap: 10px;
                border-radius: 20px;
                background: var(--ach-surface);
                border: 1px solid var(--ach-border);
                box-shadow: var(--ach-shadow);
                color: var(--ach-text);
                font-family: var(--ach-font);
                z-index: 9999;
                opacity: 0;
                visibility: hidden;
                /* Hidden only once faded out, visible at once on opening, so the close button can take focus. */
                transition: opacity 0.2s ease, visibility 0s linear 0.2s, transform 0.2s cubic-bezier(0.2, 0.8, 0.2, 1);
            }
            .achievements-modal.active {
                transition-delay: 0s;
                opacity: 1;
                visibility: visible;
                transform: translate(-50%, -50%) scale(1);
            }
            .achievements-modal-header {
                height: 44px;
                flex-shrink: 0;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
            }
            .achievements-modal-heading {
                display: flex;
                align-items: center;
                gap: 10px;
                min-width: 0;
            }
            .achievements-modal-heading > svg { flex-shrink: 0; color: var(--ach-ink); }
            .achievements-modal-title {
                font-family: var(--ach-display);
                font-size: 18px;
                font-weight: 600;
                line-height: 1.1;
            }
            .achievements-modal-subtitle {
                margin-top: 2px;
                font-size: 11px;
                color: var(--ach-muted);
            }
            .achievements-modal-close {
                width: 44px;
                height: 44px;
                flex-shrink: 0;
                padding: 0;
                border-radius: 12px;
                display: flex;
                align-items: center;
                justify-content: center;
                background: var(--ach-inner);
                border: 1px solid var(--ach-inner-border);
                color: var(--ach-text);
                cursor: pointer;
            }
            .ach-tabs {
                flex-shrink: 0;
                display: grid;
                grid-template-columns: repeat(3, minmax(0, 1fr));
                gap: 6px;
            }
            .ach-tab {
                position: relative;
                height: 36px;
                padding: 0;
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 6px;
                border-radius: 10px;
                background: var(--ach-inner);
                border: 1px solid var(--ach-inner-border);
                color: var(--ach-text);
                font: inherit;
                font-size: 12px;
                font-weight: 600;
                cursor: pointer;
            }
            /* 36 px drawn, 44 px to touch. */
            .ach-tab::after {
                content: '';
                position: absolute;
                left: -2px;
                right: -2px;
                top: -4px;
                bottom: -4px;
            }
            .ach-tab span { font-variant-numeric: tabular-nums; }
            .ach-tab[aria-pressed="true"] {
                background: var(--ach-accent);
                border-color: var(--ach-accent);
                color: var(--ach-on-accent);
            }
            .ach-tab:focus-visible,
            .achievements-modal-close:focus-visible {
                outline: 2px solid var(--ach-focus);
                outline-offset: 2px;
            }
            .achievements-modal-grid {
                flex: 1;
                min-height: 0;
                overflow-y: auto;
                display: grid;
                grid-template-columns: minmax(0, 1fr);
                gap: 8px;
                align-content: start;
                padding-right: 2px;
                scrollbar-width: thin;
                scrollbar-color: var(--ach-track) transparent;
            }
            @media (min-width: 480px) {
                .achievements-modal-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
            }
            .ach-card {
                box-sizing: border-box;
                padding: 10px;
                border-radius: 14px;
                display: flex;
                align-items: flex-start;
                gap: 10px;
                background: var(--ach-inner);
                border: 1px solid var(--ach-inner-border);
            }
            .ach-card-body {
                flex: 1;
                min-width: 0;
                display: flex;
                flex-direction: column;
                gap: 3px;
            }
            .ach-card-name {
                font-size: 13px;
                font-weight: 600;
                line-height: 1.2;
            }
            .ach-card-desc {
                font-size: 11px;
                line-height: 1.3;
                color: var(--ach-muted);
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            .ach-card-tier {
                font-size: 10px;
                font-weight: 600;
                letter-spacing: 0.08em;
                text-transform: uppercase;
                color: var(--md-g);
            }
            .ach-card.locked .ach-card-name,
            .ach-card.locked .ach-card-tier { color: var(--ach-muted); }
            .ach-card-status {
                flex-shrink: 0;
                display: flex;
                padding-top: 2px;
                color: var(--ach-ok);
            }

            /* A3: the unlock toast. The 560 ms reveal plays once; it holds 4 s, then fades. */
            .ach-toast {
                position: fixed;
                top: 20px;
                right: 20px;
                z-index: 10000;
                width: min(368px, calc(100vw - 32px));
                box-sizing: border-box;
                padding: 12px 14px 12px 12px;
                display: flex;
                align-items: center;
                gap: 12px;
                border-radius: 16px;
                background: var(--ach-surface);
                border: 1px solid var(--ach-border);
                box-shadow: 0 16px 36px rgba(0, 0, 0, 0.28);
                color: var(--ach-text);
                font-family: var(--ach-font);
                line-height: 1.3;
                pointer-events: none;
                animation: achToastIn 220ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
            }
            .ach-toast.is-out { animation: achToastOut 180ms ease forwards; }
            .ach-toast .ach-md { animation: achMedalIn 360ms cubic-bezier(0.2, 0.8, 0.2, 1) 80ms both; }
            .ach-toast .ach-draw {
                stroke-dasharray: 1;
                animation: achDraw 400ms ease-out 160ms both;
            }
            .ach-toast-text {
                flex: 1;
                min-width: 0;
                display: flex;
                flex-direction: column;
                gap: 2px;
            }
            .ach-toast-label {
                font-size: 10px;
                font-weight: 700;
                letter-spacing: 0.12em;
                text-transform: uppercase;
                color: var(--md-g);
            }
            .ach-toast-name,
            .ach-toast-desc {
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            .ach-toast-name {
                font-family: var(--ach-display);
                font-size: 15px;
                font-weight: 600;
            }
            .ach-toast-desc {
                font-size: 11px;
                color: var(--ach-muted);
            }
            .ach-toast-chip {
                height: 26px;
                padding: 0 10px;
                flex-shrink: 0;
                border-radius: 13px;
                display: flex;
                align-items: center;
                background: var(--ach-accent);
                color: var(--ach-on-accent);
                font-size: 12px;
                font-weight: 700;
                font-variant-numeric: tabular-nums;
                animation: achChipIn 240ms ease-out 300ms both;
            }
            @keyframes achToastIn {
                from { opacity: 0; transform: translateY(-8px); }
                to { opacity: 1; transform: none; }
            }
            @keyframes achToastOut { to { opacity: 0; } }
            @keyframes achMedalIn {
                0% { opacity: 0; transform: scale(0.6); }
                60% { opacity: 1; transform: scale(1.06); }
                100% { opacity: 1; transform: scale(1); }
            }
            @keyframes achDraw {
                from { stroke-dashoffset: 1; }
                to { stroke-dashoffset: 0; }
            }
            @keyframes achChipIn {
                from { opacity: 0; transform: translateX(-4px); }
                to { opacity: 1; transform: none; }
            }

            .xp-milestone-notification {
                position: fixed;
                top: 20px;
                right: 20px;
                padding: 16px 24px;
                border-radius: 12px;
                color: white;
                font-weight: 600;
                background: #24202F;
                box-shadow: 0 8px 24px rgba(0, 0, 0, 0.3);
                z-index: 10000;
                animation: slideInRight 0.5s ease, fadeOut 0.5s ease 2.5s forwards;
                pointer-events: none;
                border: 1px solid rgba(255, 255, 255, 0.25);
                backdrop-filter: none !important;
                -webkit-backdrop-filter: none !important;
                opacity: 1 !important;
            }

            .xp-notif-levelup { font-size: 1.1rem; }
            .xp-notif-achievement { font-size: 1.05rem; }
            .xp-notif-game { font-size: 1rem; }

            @keyframes slideInRight {
                from { transform: translateX(400px); opacity: 0; }
                to { transform: translateX(0); opacity: 1; }
            }

            #tetris-canvas {
                border-radius: 12px;
                box-shadow: 0 0 20px color-mix(in srgb, var(--aurora-5) 30%, transparent), inset 0 2px 8px rgba(0, 0, 0, 0.5);
                display: block;
                image-rendering: pixelated;
            }

            #breakout-canvas {
                border-radius: 12px;
                box-shadow: 0 0 24px rgba(0, 210, 255, 0.25), 0 0 8px rgba(124, 92, 252, 0.2);
                display: block;
                cursor: none;
            }

            /* 344 x 416: the board between two player strips. The canvas is see-through and takes its
               ink from color, so the strips follow the theme. */
            .ludo-root { display: flex; flex-direction: column; gap: 10px; color: var(--att-text, #EEEAF6); }
            .ludo-stage { position: relative; }
            #total-time-summary #ludo-scoreboard { flex: 0 1000 auto; } #ludo-scoreboard > * { flex: none; } #ludo-scoreboard > #ludo-turn-label { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
            #total-time-summary #ludo-controls .snake-btn { padding: 0 2px; } #ludo-mode-btn { position: relative; } .attendance-summary.retro-theme #ludo-controls .snake-btn { letter-spacing: 0 !important; }
            #ludo-canvas { display: block; width: 100%; height: auto; aspect-ratio: 344 / 416; cursor: pointer; touch-action: manipulation; }
            .ludo-sheet { position: absolute; inset: 0; display: flex; flex-direction: column; gap: 12px; padding: 14px; box-sizing: border-box; overflow-y: auto; border-radius: 16px; background: var(--att-panel, #221E2E); backdrop-filter: blur(20px); border: 1px solid var(--att-border, rgba(255, 255, 255, 0.12)); color: var(--att-text, #EEEAF6); font-size: 13px; text-align: left; }
            .ludo-sheet-head { display: flex; align-items: center; justify-content: space-between; font-size: 16px; }
            .ludo-x { width: 32px; height: 32px; border: 0; border-radius: 10px; background: var(--att-inner); color: inherit; font-size: 14px; cursor: pointer; }
            .ludo-row { display: flex; flex-direction: column; gap: 6px; } .ludo-row.is-line { flex-direction: row; align-items: center; } .is-line .ludo-label { flex: 0 0 48px; } .is-line :is(.ludo-seg, input) { flex: 1; min-width: 0; }
            .ludo-label { font-size: 12px; color: var(--att-muted); }
            .ludo-seg { display: flex; gap: 4px; padding: 4px; border-radius: 12px; background: var(--att-inner); border: 1px solid var(--att-inner-b); }
            .ludo-seg button { flex: 1 1 0; min-width: 0; height: 34px; padding: 0 1px; white-space: nowrap; border: 0; border-radius: 9px; background: transparent; color: inherit; font-family: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }
            .ludo-seg button[aria-checked="true"] { background: var(--att-accent); color: var(--att-on-accent); }
            .ludo-sub { margin: 0; font-size: 12px; line-height: 1.5; color: var(--att-muted); }
            .ludo-sub.is-hot, .ludo-sheet .snake-btn.is-hot { color: var(--att-danger) !important; }
            .ludo-sub a { color: var(--att-ink); }
            .ludo-sheet input { height: 40px; padding: 0 12px; box-sizing: border-box; border-radius: 10px; border: 1px solid var(--att-inner-b); background: var(--att-inner); color: inherit; font: inherit; }
            .ludo-seats, .ludo-tables { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
            .ludo-seats li, .ludo-tables li { display: flex; align-items: center; gap: 8px; min-height: 36px; padding: 4px 6px 4px 12px; border-radius: 10px; background: var(--att-inner); overflow-wrap: anywhere; }
            .ludo-seats i { flex: none; width: 12px; height: 12px; border-radius: 50%; }
            .ludo-sheet small, .ludo-seats .is-free { color: var(--att-muted); font-size: 11px; }
            .ludo-tables span { flex: 1; min-width: 0; display: flex; flex-direction: column; } .ludo-tables a { display: inline-flex; align-items: center; text-decoration: none; }
            .ludo-sheet > .snake-btn, .ludo-row .snake-btn, .ludo-tables .snake-btn, .ludo-max .snake-btn { flex: none !important; min-height: 40px; height: 40px !important; padding: 0 14px; border-radius: 12px; background: var(--att-inner); border: 1px solid var(--att-inner-b); color: var(--att-text); font-family: inherit; font-size: 12px; font-weight: 600; }
            :is(.ludo-sheet, .ludo-max) .snake-btn.is-primary { background: var(--att-accent); color: var(--att-on-accent); }
            .ludo-root button:focus-visible, .ludo-sheet input:focus-visible { outline: 2px solid var(--att-ink); outline-offset: 2px; }
            .ludo-react { display: flex; gap: 6px; }
            .ludo-react button { flex: 1 1 0; height: 34px; padding: 0; border: 1px solid var(--att-inner-b); border-radius: 10px; background: var(--att-inner); color: inherit; font-size: 15px; font-weight: 700; cursor: pointer; }
            #ludo-mode-btn.has-table::after { content: ''; position: absolute; top: 5px; right: 5px; width: 7px; height: 7px; border-radius: 50%; background: var(--att-ok, #5FD3A1); }
            .pool-modal-panel.ludo-max { width: min(94vw, calc((100vh - 150px) * 344 / 416)); box-sizing: border-box; background: var(--att-panel, #221E2E) !important; border-color: var(--att-border) !important; color: var(--att-text); }
            .ludo-max .snake-controls { margin: 0; } .ludo-max .snake-controls .snake-btn { flex: 1 1 0 !important; }

            .ludo-rule-toggles {
                display: flex;
                flex-direction: column;
                gap: 6px;
                width: 100%;
            }

            .ludo-rule-row {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 10px;
            }

            .ludo-rule-row span {
                color: azure;
                font-size: 0.82rem;
                opacity: 0.85;
            }

            .pool-color-swatches {
                display: flex;
                gap: 8px;
                align-items: center;
            }

            .pool-color-swatches { flex-wrap: wrap; justify-content: flex-end; max-width: 300px; }
            /* Custom: a dashed ring and a pencil, over the cloth it draws. */
            .pool-color-swatch.is-custom { position: relative; border-style: dashed; }
            .pool-color-swatch.is-custom::after {
                content: '✎'; position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
                color: #fff; font: 700 14px/1 system-ui, sans-serif; text-shadow: 0 1px 2px rgba(0, 0, 0, 0.7);
            }
            /* The settings modal is on <body>, so a light page needs its own ring: white disappears there. */
            html.atw-on.atw-biz .settings-modal .pool-color-swatch { border-color: rgba(0, 0, 0, 0.18); }
            html.atw-on.atw-biz .settings-modal .pool-color-swatch.active { border-color: #1565C0; box-shadow: 0 0 0 2px rgba(21, 101, 192, 0.3); }
            @media (prefers-color-scheme: light) {
                html:not(.atw-on.atw-retro) .settings-modal .pool-color-swatch { border-color: rgba(0, 0, 0, 0.18); }
                html:not(.atw-on.atw-retro) .settings-modal .pool-color-swatch:hover { border-color: rgba(0, 0, 0, 0.4); }
                html:not(.atw-on.atw-retro) .settings-modal .pool-color-swatch.active { border-color: #2d2d3a; box-shadow: 0 0 0 2px color-mix(in srgb, var(--aurora-1) 45%, transparent); }
            }
            .pool-color-swatch:focus-visible { outline: 2px solid var(--aurora-1, #667eea); outline-offset: 2px; }
            .pool-color-swatch {
                padding: 0;
                flex-shrink: 0;
                width: 28px;
                height: 28px;
                border-radius: 50%;
                border: 2px solid rgba(255,255,255,0.2);
                cursor: pointer;
                transition: transform 0.2s, border-color 0.2s, box-shadow 0.2s;
            }

            .pool-color-swatch:hover {
                transform: scale(1.15);
                border-color: rgba(255,255,255,0.5);
            }

            .pool-color-swatch.active {
                border-color: #fff;
                box-shadow: 0 0 8px rgba(255,255,255,0.4);
                transform: scale(1.1);
            }

            /* Palette presets — one click sets all eight cyber* tokens from CYBER_PALETTES.
                           The eight pickers below stay for fine-tuning after a preset, not instead of it. */
            .cyber-palette-swatches {
                display: flex;
                gap: 8px;
                align-items: center;
                flex-wrap: wrap;
            }
            .cyber-palette-btn {
                width: 30px;
                height: 30px;
                border-radius: 50%;
                border: 2px solid rgba(255, 255, 255, 0.2);
                cursor: pointer;
                padding: 0;
                transition: transform 0.2s, border-color 0.2s, box-shadow 0.2s;
            }
            .cyber-palette-btn:hover {
                transform: scale(1.15);
                border-color: rgba(255, 255, 255, 0.5);
            }
            .cyber-palette-btn.active {
                border-color: #fff;
                box-shadow: 0 0 8px rgba(255, 255, 255, 0.4);
                transform: scale(1.1);
            }

            .cyber-color-pickers {
                display: flex;
                gap: 10px;
                align-items: center;
                flex-wrap: wrap;
            }
            .cyber-color-pickers label {
                display: flex;
                flex-direction: column;
                align-items: center;
                gap: 4px;
                font-size: 0.65rem;
                color: rgba(255, 255, 255, 0.85);
                cursor: pointer;
                user-select: none;
            }
            .cyber-color-pickers input[type="color"] {
                width: 34px;
                height: 34px;
                padding: 0;
                border: 2px solid rgba(255, 255, 255, 0.25);
                border-radius: 8px;
                background: transparent;
                cursor: pointer;
                transition: transform 0.2s, border-color 0.2s, box-shadow 0.2s;
            }
            .cyber-color-pickers input[type="color"]:hover {
                transform: scale(1.1);
                border-color: rgba(255, 255, 255, 0.6);
                box-shadow: 0 0 8px rgba(255, 255, 255, 0.25);
            }
            .cyber-color-pickers input[type="color"]::-webkit-color-swatch-wrapper { padding: 2px; }
            .cyber-color-pickers input[type="color"]::-webkit-color-swatch { border: none; border-radius: 5px; }

            .cyber-bg-controls {
                display: flex;
                gap: 8px;
                align-items: center;
                flex-wrap: wrap;
            }
            .cyber-bg-btn {
                padding: 6px 14px;
                background: rgba(255, 255, 255, 0.08);
                border: 1px solid rgba(255, 255, 255, 0.22);
                border-radius: 8px;
                color: rgba(255, 255, 255, 0.9);
                font-size: 0.72rem;
                font-weight: 600;
                cursor: pointer;
                transition: all 0.2s ease;
            }
            .cyber-bg-btn:hover {
                background: rgba(255, 255, 255, 0.16);
                border-color: rgba(255, 255, 255, 0.4);
            }
            .cyber-bg-btn.cyber-bg-clear {
                padding: 6px 10px;
                color: #ff6b6b;
                border-color: rgba(255, 107, 107, 0.3);
            }
            .cyber-bg-btn.cyber-bg-clear:hover {
                background: rgba(255, 107, 107, 0.15);
            }
            .cyber-bg-opacity-label {
                display: flex;
                align-items: center;
                gap: 6px;
                font-size: 0.65rem;
                color: rgba(255, 255, 255, 0.7);
            }
            .cyber-bg-opacity-label input[type="range"] {
                width: 70px;
                height: 4px;
                accent-color: var(--aurora-1, #00e5ff);
                cursor: pointer;
            }

            @media (max-width: 1400px) {
                .attendance-summary {
                    flex-wrap: wrap;
                    justify-content: center;
                }

                .left-panel,
                .right-panel {
                    width: 350px;
                }
            }

            @media (max-width: 1200px) {
                .attendance-summary {
                    flex-direction: column;
                    max-width: 800px;
                    align-items: stretch;
                }

                .left-panel,
                .right-panel {
                    width: 100%;
                }

                .main-attendance-content {
                    order: -1; /* Show main content first on mobile */
                }
            }

            @media (max-width: 768px) {
                .attendance-summary {
                    padding: 20px;
                    margin: 16px auto;
                }

                .left-panel,
                .right-panel {
                    gap: 16px;
                }
            }

            /* LIGHT MODE — FINAL OVERRIDES
               Must be AFTER all component styles so cascade order wins. */
            @media (prefers-color-scheme: light) {

                .snake-game-container {
                    background: rgba(255, 255, 255, 0.82);
                    border-color: rgba(0, 0, 0, 0.10);
                    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.08);
                }

                .snake-game-header {
                    color: rgba(0, 0, 0, 0.85);
                }
                .snake-game-title {
                    color: rgba(0, 0, 0, 0.88);
                }
                .snake-score {
                    color: rgba(0, 0, 0, 0.60);
                }
                .snake-canvas {
                    background: rgba(0, 0, 0, 0.05);
                }
                .snake-game-over {
                    background: rgba(255, 255, 255, 0.94);
                    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.18);
                }
                .snake-game-over h3 {
                    color: #d63031;
                }
                .snake-game-over p {
                    color: rgba(0, 0, 0, 0.7);
                }
                .snake-btn {
                    box-shadow: 0 2px 8px rgba(0,0,0,0.12);
                }

                .game-switcher {
                    background: rgba(0, 0, 0, 0.04);
                    scrollbar-color: rgba(0, 0, 0, 0.15) transparent;
                }
                .game-switch-btn {
                    background: rgba(0, 0, 0, 0.05);
                    border-color: rgba(0, 0, 0, 0.10);
                    color: rgba(0, 0, 0, 0.65);
                }
                .game-switch-btn:hover {
                    background: rgba(0, 0, 0, 0.09);
                    border-color: rgba(0, 0, 0, 0.18);
                }
                .game-switch-btn.active {
                    background: linear-gradient(135deg, var(--aurora-1), var(--aurora-2));
                    border-color: var(--aurora-1);
                    color: #fff;
                }

                .prayer-panel {
                    background: linear-gradient(160deg, #f0f2f5 0%, #e8edf4 50%, #f0f2f5 100%);
                }
                .prayer-panel::before {
                    background: radial-gradient(ellipse at 50% 30%, color-mix(in srgb, var(--aurora-1) 8%, transparent) 0%, transparent 65%);
                }
                .prayer-screen {
                    background: rgba(255, 255, 255, 0.80);
                    border-color: color-mix(in srgb, var(--aurora-1) 20%, transparent);
                    box-shadow: 0 0 14px color-mix(in srgb, var(--aurora-1) 8%, transparent), inset 0 0 6px rgba(0,0,0,0.03);
                }
                .prayer-label {
                    color: #4c5fd5;
                }
                .prayer-digital {
                    color: #059669;
                    text-shadow: 0 0 6px rgba(5,150,105,0.20);
                }
                .prayer-sublabel {
                    color: rgba(0, 0, 0, 0.58);
                }
                .prayer-plus-btn {
                    box-shadow: 0 4px 14px color-mix(in srgb, var(--aurora-1) 25%, transparent), 0 2px 6px rgba(0,0,0,0.10);
                }
                .prayer-reset-btn {
                    border-color: rgba(0, 0, 0, 0.10);
                    background: rgba(0, 0, 0, 0.04);
                    color: rgba(0, 0, 0, 0.45);
                }
                .prayer-reset-btn:hover {
                    background: rgba(239,68,68,0.10);
                    color: #dc2626;
                    border-color: rgba(239,68,68,0.25);
                }

                .attendance-summary:not(.retro-theme) .pool-color-swatch {
                    border-color: rgba(0, 0, 0, 0.15);
                }
                .attendance-summary:not(.retro-theme) .pool-color-swatch:hover {
                    border-color: rgba(0, 0, 0, 0.35);
                }
                .attendance-summary:not(.retro-theme) .pool-color-swatch.active {
                    border-color: #333;
                    box-shadow: 0 0 8px rgba(0, 0, 0, 0.25);
                }

                /* Attendance core (re-assert after retro theme) --- */
                .attendance-summary:not(.retro-theme) {
                    background: linear-gradient(135deg, rgba(255,255,255,0.95), rgba(240,240,240,0.90));
                    border-color: rgba(0, 0, 0, 0.10);
                    color: rgba(0, 0, 0, 0.88);
                }
                .attendance-summary:not(.retro-theme) .modern-table td {
                    color: rgba(0, 0, 0, 0.78);
                    border-bottom-color: rgba(0, 0, 0, 0.08);
                }
                .attendance-summary:not(.retro-theme) .progress-bar {
                    background: rgba(0, 0, 0, 0.08);
                }
                .attendance-summary:not(.retro-theme) .progress-fill {
                    box-shadow: none;
                }
                .attendance-summary:not(.retro-theme) .developer-info {
                    background: rgba(255, 255, 255, 0.82);
                    border-color: rgba(0, 0, 0, 0.08);
                }
                .attendance-summary:not(.retro-theme) .developer-info:hover {
                    background: rgba(255, 255, 255, 0.92);
                    border-color: rgba(0, 0, 0, 0.16);
                    z-index: 1000;
                }
                .attendance-summary:not(.retro-theme) .settings-button {
                    background: rgba(255, 255, 255, 0.82);
                    border-color: rgba(0, 0, 0, 0.08);
                }
                .attendance-summary:not(.retro-theme) .settings-button:hover {
                    background: rgba(255, 255, 255, 0.92);
                    border-color: rgba(0, 0, 0, 0.16);
                }
                .attendance-summary:not(.retro-theme) .gap-warning {
                    background: linear-gradient(135deg, #ffeaa7, #fab1a0) !important;
                    color: #2d3436 !important;
                }

                /* Every game's header score button was white on the white header. */
                .attendance-summary:not(.retro-theme) .game-score-btn {
                    background: rgba(0, 0, 0, 0.05);
                    border-color: rgba(0, 0, 0, 0.12);
                    color: rgba(0, 0, 0, 0.85);
                }
                .attendance-summary:not(.retro-theme) .game-score-btn:hover {
                    background: color-mix(in srgb, var(--aurora-5) 12%, transparent);
                    border-color: color-mix(in srgb, var(--aurora-5) 45%, transparent);
                }
                .attendance-summary:not(.retro-theme) .game-score-btn .gsb-best { opacity: 0.72; }
                .attendance-summary:not(.retro-theme) .game-score-btn.is-record {
                    background: rgba(253, 203, 110, 0.28);
                    border-color: rgba(214, 158, 46, 0.75);
                }
                .attendance-summary:not(.retro-theme) .game-score-btn.is-record .gsb-score { color: #8a6300; }
                /* The figures beside it (lines, level, mode, turn) sat under 3:1. */
                .attendance-summary:not(.retro-theme) .gsb-aside { opacity: 0.85; }

                /* The settings modal and Ludo's Max panel live on <body>, outside
                   .attendance-summary, so the light rules written for them above never
                   matched. The same rules, keyed off the page not being in Cyberpunk.
                   Pool's Max panel is excluded: its frame draws its own surface. */
                html:not(.atw-on.atw-retro) .settings-modal {
                    background: linear-gradient(135deg, rgba(255,255,255,0.94), rgba(248,248,252,0.96));
                    border-color: rgba(0, 0, 0, 0.10);
                    box-shadow: 0 20px 60px rgba(0,0,0,0.16), inset 0 1px 0 rgba(255,255,255,0.95);
                    color: rgba(0, 0, 0, 0.85);
                }
                html:not(.atw-on.atw-retro) .settings-option {
                    background: rgba(0, 0, 0, 0.03);
                    border-color: rgba(0, 0, 0, 0.06);
                }
                html:not(.atw-on.atw-retro) .settings-option:hover { background: rgba(0, 0, 0, 0.06); }
                html:not(.atw-on.atw-retro) .settings-option-label { color: rgba(0, 0, 0, 0.85); }
                html:not(.atw-on.atw-retro) .settings-option-label small { color: rgba(0, 0, 0, 0.62); opacity: 1 !important; }
                html:not(.atw-on.atw-retro) .ludo-rule-row span { color: rgba(0, 0, 0, 0.82); opacity: 1; }
                html:not(.atw-on.atw-retro) .ludo-rule-row small { color: rgba(0, 0, 0, 0.60); opacity: 1 !important; }
                html:not(.atw-on.atw-retro) .ludo-rule-row code { color: rgba(0, 0, 0, 0.75); }
                html:not(.atw-on.atw-retro) .toggle-switch:not(.active) { background: rgba(0, 0, 0, 0.14); }
                html:not(.atw-on.atw-retro) .settings-select {
                    background: rgba(255, 255, 255, 0.88);
                    border-color: rgba(0, 0, 0, 0.14);
                    color: rgba(0, 0, 0, 0.85);
                }
                html:not(.atw-on.atw-retro) .settings-select:hover {
                    background: rgba(255, 255, 255, 0.96);
                    border-color: rgba(0, 0, 0, 0.22);
                }
                html:not(.atw-on.atw-retro) .settings-select option { background: #fff; color: #222; }
                html:not(.atw-on.atw-retro) .settings-modal-overlay { background: rgba(0, 0, 0, 0.30); }
                html:not(.atw-on.atw-retro) .settings-tab {
                    border-color: rgba(0, 0, 0, 0.12);
                    background: rgba(0, 0, 0, 0.03);
                    color: rgba(0, 0, 0, 0.68);
                }
                html:not(.atw-on.atw-retro) .settings-tab:hover { color: rgba(0, 0, 0, 0.9); }
                html:not(.atw-on.atw-retro) .settings-tab.is-active {
                    background: color-mix(in srgb, var(--aurora-5) 16%, transparent);
                    border-color: color-mix(in srgb, var(--aurora-5) 55%, transparent);
                    color: #3d2fa8;
                }
                html:not(.atw-on.atw-retro) .settings-subhead { color: rgba(0, 0, 0, 0.6); }
                html:not(.atw-on.atw-retro) .pool-modal-panel:not(.pool-max-panel) {
                    background: linear-gradient(135deg, rgba(255,255,255,0.94), rgba(248,248,252,0.96));
                    border-color: rgba(0, 0, 0, 0.10);
                    box-shadow: 0 24px 80px rgba(0,0,0,0.18), inset 0 1px 0 rgba(255,255,255,0.95);
                }

            }
            .lb-table {
                width: max-content;
                min-width: 100%;
                border-collapse: separate;
                border-spacing: 0;
                font-size: 0.72rem;
            }
            .lb-table thead th {
                position: sticky;
                top: 0;
                z-index: 2;
                padding: 7px 8px;
                text-align: left;
                font-weight: 700;
                font-size: 0.64rem;
                text-transform: uppercase;
                letter-spacing: 0.4px;
                opacity: 0.8;
                background: rgba(14,16,26,0.92);
                border-bottom: 1px solid rgba(255,255,255,0.12);
                white-space: nowrap;
            }
            .lb-table thead th[title] {
                text-align: center;
                font-size: 1rem;
                padding: 5px 6px;
                cursor: help;
                text-transform: none;
                letter-spacing: normal;
            }
            .lb-table tbody td {
                padding: 6px 8px;
                border-bottom: 1px solid rgba(255,255,255,0.05);
            }
            .lb-table tbody tr:last-child td { border-bottom: none; }
            /* Sticky cells (.lb-rank/.lb-name) carry their own opaque background and are
                           excluded here — a translucent hover tint would let the horizontally-scrolled
                           score columns show through them. */
            .lb-table tbody tr:hover td:not(.lb-rank):not(.lb-name) {
                background: rgba(255,255,255,0.045);
            }
            .lb-table tbody tr:hover .lb-rank,
            .lb-table tbody tr:hover .lb-name {
                filter: brightness(1.18);
            }
            .lb-row-me {
                background: color-mix(in srgb, var(--aurora-1) 15%, transparent);
                font-weight: 600;
            }
            .lb-row-me td { border-color: color-mix(in srgb, var(--aurora-1) 20%, transparent); }
            /* Rank + name freeze while the score columns scroll underneath, so the player
                           stays identifiable however far the table is scrolled. */
            .lb-rank {
                position: sticky;
                left: 0;
                z-index: 1;
                width: 30px;
                min-width: 30px;
                text-align: center;
                background: rgba(16,18,28,0.94);
            }
            .lb-name {
                position: sticky;
                left: 30px;
                z-index: 1;
                width: 96px;
                min-width: 96px;
                max-width: 96px;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
                background: rgba(16,18,28,0.94);
                box-shadow: 2px 0 6px rgba(0,0,0,0.28);
            }
            .lb-table thead .lb-rank, .lb-table thead .lb-name {
                z-index: 3;
                background: rgba(14,16,26,0.96);
            }
            .lb-row-me .lb-rank, .lb-row-me .lb-name {
                background: linear-gradient(color-mix(in srgb, var(--aurora-1) 32%, transparent), color-mix(in srgb, var(--aurora-1) 32%, transparent)), rgba(16,18,28,0.94);
            }
            .lb-score { text-align: right; min-width: 52px; font-variant-numeric: tabular-nums; opacity: 0.9; white-space: nowrap; }
            .lb-you {
                display: inline-block;
                margin-left: 4px;
                padding: 0 5px;
                border-radius: 999px;
                background: rgba(255,255,255,0.25);
                font-size: 0.58rem;
                font-weight: 700;
                text-transform: uppercase;
                letter-spacing: 0.3px;
                vertical-align: middle;
            }
            .lb-board-table td {
                padding: 5px 6px;
            }
            .lb-board-value {
                text-align: right;
                font-variant-numeric: tabular-nums;
                white-space: nowrap;
            }
            .lb-board-unit {
                font-size: 0.62rem;
                opacity: 0.5;
            }
            .lb-board-extra {
                font-size: 0.62rem;
                opacity: 0.65;
            }
            .lb-empty {
                text-align: center;
                opacity: 0.5;
                padding: 20px !important;
            }
            /* Fixed to the viewport (not the scrolling table) so it's never clipped
               by .leaderboard-panel/.lb-table-wrap's overflow:auto. */
            /* AchPopover: the player's medallions, rarest first, nine and then +N. */
            .lb-ach-popover {
                display: none;
                position: fixed;
                z-index: 99999;
                flex-direction: column;
                gap: 10px;
                width: 290px;
                max-width: calc(100vw - 8px);
                box-sizing: border-box;
                padding: 12px;
                border-radius: 14px;
                background: var(--ach-surface);
                border: 1px solid var(--ach-border);
                box-shadow: 0 14px 32px rgba(0, 0, 0, 0.22);
                color: var(--ach-text);
                font-family: var(--ach-font);
                line-height: 1.3;
                pointer-events: none;
            }
            .lb-ach-pop-head {
                display: flex;
                align-items: baseline;
                justify-content: space-between;
                gap: 8px;
            }
            .lb-ach-pop-name {
                min-width: 0;
                font-size: 13px;
                font-weight: 600;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            .lb-ach-pop-count,
            .lb-ach-pop-foot {
                font-size: 11px;
                color: var(--ach-muted);
                font-variant-numeric: tabular-nums;
                white-space: nowrap;
            }
            .lb-ach-pop-row {
                display: flex;
                align-items: center;
                gap: 6px;
            }
            .lb-ach-pop-row > span { display: flex; }
            .lb-ach-pop-more {
                height: 20px;
                padding: 0 7px;
                border-radius: 10px;
                display: flex;
                align-items: center;
                background: var(--ach-track);
                color: var(--ach-text);
                font-size: 10px;
                font-weight: 700;
                font-variant-numeric: tabular-nums;
            }
            /* Light mode: the boards' own surfaces (their text already follows the widget's).
               The sticky rank and name cells stay opaque, so scrolled scores never show through. */
            @media (prefers-color-scheme: light) {
                .attendance-summary:not(.retro-theme) .lb-table tbody td { border-bottom-color: rgba(0, 0, 0, 0.06); }
                .attendance-summary:not(.retro-theme) .lb-rank, .attendance-summary:not(.retro-theme) .lb-name { background: #fafafd; }
                .attendance-summary:not(.retro-theme) .lb-name { box-shadow: 2px 0 6px rgba(0, 0, 0, 0.08); }
                .attendance-summary:not(.retro-theme) .lb-table tbody tr:hover td:not(.lb-rank):not(.lb-name) { background: rgba(0, 0, 0, 0.035); }
                .attendance-summary:not(.retro-theme) .lb-table tbody tr:hover .lb-rank,
                .attendance-summary:not(.retro-theme) .lb-table tbody tr:hover .lb-name { filter: brightness(0.97); }
                .attendance-summary:not(.retro-theme) .lb-row-me .lb-rank,
                .attendance-summary:not(.retro-theme) .lb-row-me .lb-name { background: linear-gradient(color-mix(in srgb, var(--aurora-1) 18%, transparent), color-mix(in srgb, var(--aurora-1) 18%, transparent)), #fafafd; }
                .attendance-summary:not(.retro-theme) .lb-you { background: color-mix(in srgb, var(--aurora-1) 20%, transparent); }
                .attendance-summary:not(.retro-theme) .game-lb-overlay { background: rgba(250, 250, 253, 0.97); border-color: rgba(0, 0, 0, 0.1); box-shadow: 0 12px 32px rgba(0, 0, 0, 0.18); }
                .attendance-summary:not(.retro-theme) .game-lb-head { color: rgba(0, 0, 0, 0.85); border-bottom-color: rgba(0, 0, 0, 0.08); }
                .attendance-summary:not(.retro-theme) .game-lb-close { color: rgba(0, 0, 0, 0.5); }
                .attendance-summary:not(.retro-theme) .game-lb-close:hover { color: #000; }
                .attendance-summary:not(.retro-theme) .game-lb-foot { border-top-color: rgba(0, 0, 0, 0.08); }
                .attendance-summary:not(.retro-theme) .game-lb-live { color: #00977a; }
                .attendance-summary:not(.retro-theme) .game-lb-tab { border-color: rgba(0, 0, 0, 0.12); background: rgba(0, 0, 0, 0.03); color: rgba(0, 0, 0, 0.68); }
                .attendance-summary:not(.retro-theme) .game-lb-tab:hover { color: rgba(0, 0, 0, 0.9); }
                .attendance-summary:not(.retro-theme) .game-lb-tab.is-active { background: color-mix(in srgb, var(--aurora-5) 16%, transparent); border-color: color-mix(in srgb, var(--aurora-5) 55%, transparent); color: #3d2fa8; }
            }
        </style>
    `;

    // JUST BUSINESS (.biz-theme): the portal's flat light look, light whatever the OS scheme and with no motion.
    // Every light-scheme rule above is re-emitted under BIZ (same specificity via :where), then BIZ_CSS goes on top.
    const BIZ = 'html.atw-on.atw-biz';
    const BIZ_W = `:is(.attendance-summary.biz-theme,${BIZ} :is(.settings-modal,.settings-modal-overlay,.ach-ui,.achievements-modal-overlay,.pool-modal-overlay,.xp-milestone-notification))`;
    const BIZ_CSS = `
${BIZ}{--aurora-1:#1565C0;--aurora-2:#1565C0;--aurora-3:#1565C0;--aurora-4:#1565C0;--aurora-5:#1565C0;--aurora-6:#1565C0}
.attendance-summary.biz-theme{--att-panel:#FFFFFF;--att-border:#DDE1E7;--att-shadow:none;--att-text:#1D2939;--att-muted:#56606F;--att-accent:#1565C0;--att-on-accent:#FFFFFF;--att-ink:#1565C0;--att-track:#DDE1E7;--att-inner:#F7F8FA;--att-inner-b:#DDE1E7;--att-display:'Segoe UI',Roboto,Arial,sans-serif;--att-scheme:light;--att-card:#FFFFFF;--att-ok:#2E7D32;--att-danger:#C62828;--att-low:#1565C0;--att-tense:#B26A00;--att-void:#5E35B1;--att-up:#2E7D32;--att-run:#B26A00;--att-home:#C2185B;color-scheme:light}
.attendance-summary.biz-theme:is(*,:hover){background:#F4F5F7;border:1px solid #DDE1E7;border-radius:6px;box-shadow:none;color:#1D2939}
.attendance-summary.biz-theme::before{display:none}
${BIZ} .ach-ui{--ach-surface:#FFFFFF;--ach-panel:#FFFFFF;--ach-border:#DDE1E7;--ach-shadow:none;--ach-text:#1D2939;--ach-muted:#56606F;--ach-accent:#1565C0;--ach-on-accent:#FFFFFF;--ach-ink:#1565C0;--ach-inner:#F7F8FA;--ach-inner-border:#DDE1E7;--ach-track:#DDE1E7;--ach-focus:#1565C0}
${BIZ} .settings-modal{--att-accent:#1565C0;--att-on-accent:#FFFFFF}
${BIZ} .settings-tab.is-active{background:#ECEEF2;border-color:transparent;color:#1D2939}
${BIZ_W},${BIZ_W} *{font-family:'Segoe UI',Roboto,Arial,sans-serif!important}
.attendance-summary.biz-theme .ws-card{border-radius:6px}
.attendance-summary.biz-theme :is(.settings-button,.developer-info,.prayer-label){color:#56606F}
.attendance-summary.biz-theme .prayer-plus-btn{background:#1565C0;border-color:#1565C0;box-shadow:none}
.attendance-summary.biz-theme .prayer-screen{border-color:#DDE1E7;box-shadow:none}
.attendance-summary.biz-theme .snake-skin-card.active{border-color:#1565C0;box-shadow:inset 0 0 0 1px #1565C0}
.attendance-summary.biz-theme :is(.snake-canvas,#breakout-canvas,#ludo-canvas){box-shadow:none}
.attendance-summary.biz-theme :is(.emoji-display,.progress-bar,.modern-table tr,.settings-button,.developer-info,.pip-button,.game-switch-btn):hover{transform:none!important}
${BIZ_W},${BIZ_W}::before,${BIZ_W}::after,${BIZ_W} *,${BIZ_W} *::before,${BIZ_W} *::after{animation:none!important;transition:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}`;
    const bizScope = s => (s = s.trim(), /^(body|html|:root)\b/.test(s) ? s.replace(/^(body|html|:root)/, '$1:where(.atw-biz)') : `:where(${BIZ}) ${s}`);
    function bizLightCss(rules, light) {
        let out = '';
        for (const r of rules) {
            if (r instanceof CSSMediaRule) {
                const m = r.media.mediaText, isLight = m.includes('prefers-color-scheme: light');
                const rest = isLight ? m.replace(/\(prefers-color-scheme: light\)(\s*and\s*)?|\s*and\s*\(prefers-color-scheme: light\)/, '').trim() : m;
                const body = bizLightCss(r.cssRules, light || isLight);
                if (body) out += rest ? `@media ${rest}{${body}}` : body;
            } else if (light && r instanceof CSSStyleRule) out += r.selectorText.split(/,(?![^(]*\))/).map(bizScope).join(',') + '{' + r.style.cssText + '}';
        }
        return out;
    }
    function injectModernStyles() {
        if (document.getElementById('attendance-modern-styles')) return;
        document.head.insertAdjacentHTML('beforeend', modernStyles + '<style id="att-biz-styles"></style>');
        bizStyles();
    }
    // Worked out again when a game brings its rules, or takes them away.
    function bizStyles() {
        const s = document.getElementById('att-biz-styles');
        if (s) s.textContent = [...document.querySelectorAll('#attendance-modern-styles, style[id^="atc-game-"]')].map(e => bizLightCss(e.sheet.cssRules)).join('') + BIZ_CSS;
    }

    // The mood face for the time worked: the design's mood path (attMood), or none when hidden.
    const moodIdFor = worked => userPreferences.emojiSet === 'none' ? 'calendar' : attMood(worked, getShiftSeconds()).id;
    const moodHtml = id => id ? attIcon(id, '1em') : '';

    // ABOUT (design: Attendance widget · revamped, B1 About): the (i) button opens a dialog over the
    // control bar; its close button, Escape or a click outside shuts it.
    const ATT_ABOUT_GAMES = [['g-snake', 'Snake', '3 modes, 12 stages, golden bite, 5 skins'], ['g-pool', 'Pool', '8-Ball, 9-Ball, Snooker and Quick Fire, 4 CPU tiers, tournaments, 10 cues'],
        ['g-typist', 'Keystorm', 'Text &amp; code typing, 3 tiers, ghost race, weak-key drills'], ['g-aim', 'Shooting Range', '3 timed courses, a firing line and a quick draw, in 3D'],
        ['g-tasbih', 'Tasbih', 'Digital prayer counter with memory'], ['g-ludo', 'Ludo', 'Ludo Star rules, 2–4 players: CPUs, one screen or online tables'],
        ['g-tetris', 'Tetris', '7-bag + next piece, ghost, wall kicks'], ['g-breakout', 'Breakout', '11 powerups, multi-ball, combo system'],
        ['g-board', 'Leaderboard', 'Team by total XP, finds you; per-game boards']];
    function attAboutClose(about, focus) {
        if (about.hidden) return;
        const btn = about.parentNode.querySelector('.developer-info');
        about.hidden = true;
        btn.setAttribute('aria-expanded', 'false');
        if (focus) btn.focus();
    }
    document.addEventListener('click', e => document.querySelectorAll('.att-about:not([hidden])').forEach(p => { if (!p.contains(e.target)) attAboutClose(p); }));
    // Window capture: ahead of Pool's and the range's own Escape (also window capture, added later), so a game behind never sees it.
    window.addEventListener('keydown', e => { if (e.key !== 'Escape') return; const ab = [...document.querySelectorAll('.att-about:not([hidden]), [popover]:popover-open')]; ab.forEach(p => p.matches('[popover]') ? p.hidePopover() : attAboutClose(p, true));
        if (document.querySelector('#attendance-settings-modal.active')) toggleSettingsModal(); else if (!ab.length) return; e.stopImmediatePropagation(); }, true);

    function addDeveloperInfo(container) {
        const chips = [['f-xp', 'XP &amp; Levels'], ['f-ach', Object.keys(ACHIEVEMENTS).filter(k => !ACHIEVEMENTS[k].retired).length + ' Achievements'], ['f-cloud', 'Cloud Sync'], ['f-integrity', 'XP Integrity'],
            ['f-skins', 'Snake Skins'], ['g-pool', '10 Pool Cues'], ['monitor', 'Workspace Layout'], ['hourglass', 'Day Timeline'],
            ['image', 'Desk Card'], ['f-quotes', 'Rotating Quotes'], ['f-pip', 'Float Window'], ['f-theme', 'Aurora / Liquid Glass / Material You / Cyberpunk / Business'], ['f-shifts', 'Auto (portal) or 4h – 15h Shifts'],
            ['hourglass', 'Portal Time Chip'], ['f-integrity', 'Plus: Game Mode'], ['monitor', 'Plus: Web Theme'], ['g-pool', 'Online 8-Ball, 9-Ball &amp; Snooker'], ['f-cloud', 'Log In Anywhere']];
        container.insertAdjacentHTML('beforeend', `
            <button type="button" class="developer-info" aria-label="About Attendance Tracker Plus" aria-haspopup="dialog" aria-expanded="false">${attIcon('info', '24px')}</button>
            <section class="att-about" role="dialog" aria-label="About Attendance Tracker Plus" hidden>
                <div class="att-about-head">
                    <span class="att-about-app">${attIcon('u-app', 28)}</span>
                    <span class="att-about-name"><b>Attendance Tracker Plus</b></span>
                    <span class="att-about-ver">${BUILD_LABEL}</span>
                    <button type="button" class="att-about-x" aria-label="Close">${attIcon('u-close', 18)}</button>
                </div>
                <ul class="att-about-games" aria-label="Games and tools">${ATT_ABOUT_GAMES.map(([id, n, d]) =>
                    `<li title="${n} · ${d}"><span class="att-about-tile">${attIcon(id, 20)}</span><span><b>${n}</b> &middot; ${d}</span></li>`).join('')}</ul>
                <div class="att-about-chips">${chips.map(([id, n]) => `<span>${attIcon(id, 16)}${n}</span>`).join('')}</div>
                <div class="att-about-foot">
                    <span>Build ${BUILD_LABEL}</span>
                    <span>${attIcon('u-tip', 16)}${gamesUnlocked ? 'Click the mood icon for Game Mode' : 'Game Mode is Plus: click the mood icon to activate'}</span>
                    <span>${attIcon('u-settings', 16)}Settings</span>
                </div>
            </section>`);
        const btn = container.querySelector('.developer-info'), about = container.querySelector('.att-about');
        btn.onclick = e => {
            e.stopPropagation();
            if (!about.hidden) return attAboutClose(about);
            about.hidden = false;
            btn.setAttribute('aria-expanded', 'true');
        };
        about.querySelector('.att-about-x').onclick = () => attAboutClose(about, true);
    }

    function addSettingsButton(container) {
        const existingButton = container.querySelector('.settings-button');
        if (existingButton) {
            existingButton.remove();
        }

        const settingsButton = document.createElement('div');
        settingsButton.className = 'settings-button';
        settingsButton.innerHTML = attIcon('gear', '24px');
        settingsButton.title = 'Settings'; settingsButton.tabIndex = 0; settingsButton.setAttribute('role', 'button'); settingsButton.setAttribute('aria-label', 'Settings'); settingsButton.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleSettingsModal(); } };
        settingsButton.addEventListener('click', toggleSettingsModal);

        container.appendChild(settingsButton);
    }

    // The ⚙️ modal's open group: 'general' | 'theme' | 'cue' | 'ludo'. The game tabs are Plus only.
    let settingsTab = 'general';
    const SETTINGS_PLUS_TABS = ['cue', 'ludo'];
    function showSettingsTab(modal, key) {
        const plus = gamesOpen();
        if (!modal.querySelector('[data-settings-group="' + key + '"]') || (!plus && SETTINGS_PLUS_TABS.includes(key))) key = 'general';
        settingsTab = key;
        modal.querySelectorAll('.settings-tab').forEach(t => {
            t.hidden = !plus && SETTINGS_PLUS_TABS.includes(t.getAttribute('data-settings-tab'));
            const on = t.getAttribute('data-settings-tab') === key;
            t.classList.toggle('is-active', on);
            t.setAttribute('aria-selected', on ? 'true' : 'false');
            t.tabIndex = on ? 0 : -1;
        });
        modal.querySelectorAll('.settings-group').forEach(g => { g.hidden = g.getAttribute('data-settings-group') !== key; });
    }

    function toggleSettingsModal() {
        let modal = document.getElementById('attendance-settings-modal');
        let overlay = document.getElementById('settings-modal-overlay');

        if (!modal) {
            createSettingsModal();
            modal = document.getElementById('attendance-settings-modal');
            overlay = document.getElementById('settings-modal-overlay');
        }

        const wasOpen = modal.classList.contains('active');
        // Built once, so a select can be stale: another control (the pool panel's Game mode
        // sheet, say) may have changed its setting since. Opening shows every one as it is now.
        if (!wasOpen) {
            modal.querySelectorAll('.settings-select[data-pref]').forEach(sel => {
                const v = userPreferences[sel.getAttribute('data-pref')];
                if (v !== undefined && v !== null && Array.prototype.some.call(sel.options, o => o.value === String(v))) sel.value = String(v);
            });
            // It opens where it was left (General on a fresh page).
            showSettingsTab(modal, settingsTab);
        }
        modal.classList.toggle('active');
        overlay.classList.toggle('active'); (wasOpen ? document.querySelector('.settings-button') : modal)?.focus();

        // Sync once on close (not on every individual setting change)
        if (wasOpen && lbRegistered) {
            try { syncMyScore(); } catch (_) {}
        }
    }

    // A ⚙️ dropdown row: the pref it sets, its label and its [value, text] options. A value it does
    // not offer shows def (the first option unless given); id names the select, row adds attributes.
    function sel(pref, label, options, { def = options[0][0], id, row = '', icon } = {}) {
        const v = String(userPreferences[pref]), cur = options.some(o => o[0] === v) ? v : def;
        return `<div class="settings-option"${row}>
                    <span class="settings-option-label">${icon ? attIcon(icon) + ' ' : ''}${label}</span>
                    <select class="settings-select" data-pref="${pref}"${id ? ` id="${id}"` : ''}>${options.map(([val, text]) => `<option value="${val}"${val === cur ? ' selected' : ''}>${text}</option>`).join('')}</select>
                </div>`;
    }
    // A theme's own rows (data-theme-dependent: its theme, or several space-separated) show only under it (updateThemeDependentOptions).
    // A slider row: a percentage of the design's value.
    const lgRow = (th = 'liquid') => ` data-theme-dependent="${th}"` + (th.split(' ').includes(userPreferences.displayTheme) ? '' : ' style="display:none;"');
    const rngOut = (pref, v) => Math.round(v * 100) + '%';
    function rng(pref, label, min, max, step, th) {
        const v = Math.min(max, Math.max(min, +userPreferences[pref]));
        return `<div class="settings-option"${lgRow(th)}><span class="settings-option-label">${label}</span><label class="cyber-bg-opacity-label"><input type="range" data-pref="${pref}" min="${min}" max="${max}" step="${step}" value="${v}"><span>${rngOut(pref, v)}</span></label></div>`;
    }
    // A glass theme's background (Liquid: lg* prefs, Aurora: au*): the Background select, its image buttons and status, and the dim.
    const bgRows = (k, th, opts, lb = 'Background') => `${sel(k + 'Bg', lb, opts, { row: lgRow(th), icon: 'image' })}
                <div class="settings-option"${lgRow(th)}><span class="settings-option-label">${attIcon('image')} ${lb} Image</span><div class="cyber-bg-controls"><button class="cyber-bg-btn" data-bg-url="${k}">Image URL</button><button class="cyber-bg-btn" data-bg-file="${k}">Choose file</button><span class="cyber-bg-opacity-label" data-bg-status="${k}"></span></div></div>${rng(k + 'BgDim', 'Image Dim', 0, .7, .05, th)}`;

    // ⚙️ Table Cloth, per game: the presets as the gradient they draw, then Custom, whose two
    // colours (centre and edge) open below it. Snooker shows pool's cloth until it has its own.
    const FELT_PRESETS = [['green', 'Green'], ['red', 'Red'], ['blue', 'Blue'], ['lightgrey', 'Light Grey'], ['purple', 'Purple'], ['teal', 'Teal'], ['charcoal', 'Charcoal']];
    const FELT_PREFS = { pool: ['poolTableColor', 'poolFeltCustom'], snooker: ['snookerTableColor', 'snookerFeltCustom'] };
    const feltHex = v => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : null);
    // The cloth a game shows now: [preset or 'custom', { centre, edge }].
    function feltPick(game) {
        const [pick, cust] = FELT_PREFS[game], own = game === 'pool' || !!userPreferences[pick];
        const kind = own ? userPreferences[pick] : userPreferences.poolTableColor, c = (own ? userPreferences[cust] : userPreferences.poolFeltCustom) || {};
        return [kind === 'custom' || PG_FELTS[kind] ? kind : 'green', { centre: feltHex(c.centre) || '#2E8F70', edge: feltHex(c.edge) || '#114534' }];
    }
    const feltSwatchBg = m => `radial-gradient(circle at 50% 46%, ${m.felt[0]} 0%, ${m.felt[1]} 60%, ${m.felt[2]} 100%)`;
    function feltRows(game, icon) {
        const [kind, c] = feltPick(game);
        const swatch = (id, label, m) => `<button type="button" class="pool-color-swatch${id === 'custom' ? ' is-custom' : ''}${kind === id ? ' active' : ''}" data-felt-game="${game}" data-felt="${id}" title="${label}" aria-label="${label} cloth" aria-pressed="${kind === id}" style="background: ${feltSwatchBg(m)};"></button>`;
        return `<div class="settings-option">
                    <span class="settings-option-label">${attIcon(icon)} Table Cloth</span>
                    <div class="pool-color-swatches" role="group" aria-label="${game === 'pool' ? 'Pool' : 'Snooker'} table cloth">${FELT_PRESETS.map(([id, label]) => swatch(id, label, PG_FELTS[id])).join('')}${swatch('custom', 'Custom', pgFeltFrom(c.centre, c.edge))}</div>
                </div>
                <div class="settings-option pool-felt-custom" data-felt-custom="${game}" style="${kind === 'custom' ? '' : 'display:none;'}">
                    <span class="settings-option-label">${attIcon('f-skins')} Custom Cloth</span>
                    <div class="cyber-color-pickers">
                        <label title="The middle of the cloth"><input type="color" data-felt-game="${game}" data-felt-pick="centre" value="${c.centre}"><span>Centre</span></label>
                        <label title="The cloth by the cushions"><input type="color" data-felt-game="${game}" data-felt-pick="edge" value="${c.edge}"><span>Edge</span></label>
                    </div>
                </div>`;
    }

    function createSettingsModal() {
        const overlay = document.createElement('div');
        overlay.id = 'settings-modal-overlay';
        overlay.className = 'settings-modal-overlay';
        overlay.addEventListener('click', toggleSettingsModal);
        document.body.appendChild(overlay);

        const modal = document.createElement('div');
        modal.id = 'attendance-settings-modal';
        modal.className = 'settings-modal'; modal.tabIndex = -1; modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true'); modal.setAttribute('aria-label', 'Settings');


        modal.innerHTML = `
            <div class="settings-title">${attIcon('u-settings')} Customize Your Experience</div>
            <div class="settings-tabs" role="tablist" aria-label="Settings">
                <button type="button" role="tab" class="settings-tab" data-settings-tab="general" aria-selected="false">${attIcon('sparkle')} General</button>
                <button type="button" role="tab" class="settings-tab" data-settings-tab="theme" aria-selected="false">${attIcon('f-theme')} Theme</button>
                <button type="button" role="tab" class="settings-tab" data-settings-tab="cue" aria-selected="false">${attIcon('g-pool')} Cue Games</button>
                <button type="button" role="tab" class="settings-tab" data-settings-tab="ludo" aria-selected="false">${attIcon('g-ludo')} Ludo</button>
            </div>
            <div class="settings-group" role="tabpanel" data-settings-group="general" hidden>
                <div class="settings-option">
                    <span class="settings-option-label">${attIcon('f-shifts')} Shift Duration</span>
                    <select class="settings-select" data-pref="shiftDuration">
                        ${SHIFT_DURATIONS.map(([v, name]) => `<option value="${v}" ${userPreferences.shiftDuration === v ? 'selected' : ''}>${v} — ${name}</option>`).join('')}
                    </select>
                </div>
                ${sel('emojiSet', 'Mood Face', [['fun', 'Shown — follows your shift'], ['none', 'Hidden']], { icon: 'smile' })}
                <div class="settings-option">
                    <span class="settings-option-label"> Game Mode <span style="font-size:0.62rem;font-weight:700;letter-spacing:0.08em;padding:1px 6px;border-radius:6px;background:var(--att-accent, #8B78F0);color:var(--att-on-accent, #14111F);vertical-align:1px;">PLUS</span> <small style="opacity:0.6;font-size:0.75rem;">${gamesUnlocked ? 'Hides side panels' : 'Free tier: click the face at the top to activate Plus'}</small></span>
                    <div class="toggle-switch ${userPreferences.gameModeHidden && gamesUnlocked ? 'active' : ''} ${gamesUnlocked ? '' : 'disabled'}" data-pref="gameModeHidden"></div>
                </div>
                ${sel('gameFps', 'VSync', [['0', 'Every frame of your screen'], ['60', 'Full (60 FPS)'], ['30', 'Half (30 FPS)']], { id: 'fps-selector', icon: 'monitor' })}
                ${sel('gameSound', 'Game Sounds', [['high', 'High'], ['medium', 'Medium'], ['low', 'Low'], ['off', 'Off']], { def: 'medium', icon: 'g-pool' })}
                ${sel('gameAmbience', 'Room Sounds', [['on', 'On — pub music, the range'], ['off', 'Off']], { def: 'on', icon: 'g-pool' })}
            </div>
            <div class="settings-group" role="tabpanel" data-settings-group="theme" hidden>
                <div class="settings-subhead">Look</div>${sel('displayTheme', 'Display Theme', [['glassmorphic', 'Glassmorphic Aurora'], ['liquid', 'Liquid Glass'], ['retro-futuristic', 'Cyberpunk HUD'], ['business', 'Just Business'], ['material', 'Material You']], { id: 'theme-selector', icon: 'f-theme' })}
                <div class="settings-option" data-plus-only style="${gamesUnlocked ? '' : 'display:none;'}">
                    <span class="settings-option-label">${attIcon('monitor')} Web Theme <span style="font-size:0.62rem;font-weight:700;letter-spacing:0.08em;padding:1px 6px;border-radius:6px;background:var(--att-accent, #8B78F0);color:var(--att-on-accent, #14111F);vertical-align:1px;">PLUS</span> <small style="opacity:0.6;font-size:0.75rem;">Timeline &amp; Attendance follow the theme; off themes the widget only</small></span>
                    <div class="toggle-switch ${userPreferences.webTheme !== false ? 'active' : ''}" data-pref="webTheme"></div>
                </div>
                ${sel('myColor', 'Colour', [['blue', 'Blue'], ['purple', 'Purple'], ['teal', 'Teal'], ['green', 'Green'], ['amber', 'Amber'], ['red', 'Red'], ['pink', 'Pink'], ['custom', 'Custom colour'], ...['', 2, 3, 4].map(n => ['image' + n, 'From my desk image' + (n && ' ' + n)])], { row: lgRow('material'), icon: 'f-skins' })}<div class="settings-option my-seed"${lgRow('material')}><span class="settings-option-label">${attIcon('f-theme')} Hue</span><div class="cyber-color-pickers"><label><input type="color" data-pref="mySeed" value="${userPreferences.mySeed}"><span>Seed</span></label></div></div>
                ${sel('myStyle', 'Intensity', [['neutral', 'Neutral'], ['soft', 'Soft'], ['bright', 'Bright'], ['bold', 'Bold']], { def: 'soft', row: lgRow('material'), icon: 'sparkle' })}${sel('myMode', 'Mode', [['auto', 'System'], ['light', 'Light'], ['dark', 'Dark']], { row: lgRow('material'), icon: 'monitor' })}${sel('myContrast', 'Contrast', [['std', 'Standard'], ['medium', 'Medium'], ['high', 'High']], { row: lgRow('material'), icon: 'f-theme' })}
                ${sel('auPalette', 'Palette', [['glacier', 'Glacier'], ['sage', 'Sage'], ['clay', 'Clay'], ['graphite', 'Graphite'], ['tide', 'Tide'], ['classic', 'Classic']], { row: lgRow('glassmorphic'), icon: 'f-skins' })}
                ${bgRows('au', 'glassmorphic', [['mesh', 'Aurora sky'], ['auto', 'Aurora glass image'], ['image', 'My image — the URL or file below']])}
                ${sel('lgPalette', 'Palette', [['violet', 'Violet'], ['ocean', 'Arctic'], ['graphite', 'Graphite'], ['teal', 'Teal'], ['green', 'Green'], ['dusk', 'Dusk'], ['custom', 'Custom — the colours below']], { row: lgRow(), icon: 'f-skins' })}
                <div class="settings-option lg-colors"${lgRow()}><span class="settings-option-label">${attIcon('f-theme')} Glass Colors</span><div class="cyber-color-pickers">${[['lgAccent', 'Accent'], ['lgInk', 'Tint'], ['lgHi', 'Highlight']].map(([k, t]) => `<label><input type="color" data-pref="${k}" value="${userPreferences[k]}"><span>${t}</span></label>`).join('')}</div></div>
                ${bgRows('lg', 'liquid', [['auto', 'Palette image (Custom: mesh)'], ['mesh', 'Mesh'], ['image', 'My image — the URL or file below']])}
                <div class="settings-option"${lgRow('glassmorphic liquid')}><span class="settings-option-label">${attIcon('wave')} Hover Effects</span><div class="toggle-switch ${userPreferences.lgHoverFx !== false ? 'active' : ''}" data-pref="lgHoverFx"></div></div>
                <details class="lg-optics"${lgRow()}><summary class="settings-option"><span class="settings-option-label">${attIcon('sparkle')} Glass Optics</span><small>Refraction, edge, shade…</small></summary>
                ${[['lgRefract', 'Refraction', 0, 2, .05], ['lgEdge', 'Edge Thickness', .5, 1.6, .05], ['lgChroma', 'Dispersion', 0, 2, .05], ['lgSpec', 'Highlights', 0, 2, .05], ['lgLegible', 'Shade', 1, 1.5, .05]].map(a => rng(...a)).join('')}</details>
                ${sel('cyFx', 'Effects', [['perf', 'Performance'], ['calm', 'Calm'], ['full', 'Full']], { def: 'calm', row: lgRow('retro-futuristic'), icon: 'sparkle' })}
                <div class="settings-subhead"${lgRow('retro-futuristic')}>Colours</div><div class="settings-option cyber-color-row cy-pals"${lgRow('retro-futuristic')}>
                    <span class="settings-option-label">${attIcon('f-skins')} Palette</span>
                    <div class="cyber-palette-swatches" id="cyber-palette-swatches">
                        ${Object.keys(CYBER_PALETTES).map(key => {
                            const p = CYBER_PALETTES[key];
                            return `<button type="button" class="cyber-palette-btn${cyberIsPalette(p) ? ' active' : ''}" data-palette="${key}" title="${escapeHtml(p.label)}" style="--b:${p.cyberBgPrimary};--b2:${p.cyberBgSecondary};--a:${p.cyberAccent};--h:${p.cyberHighlight};--f:${p.cyberBorder};--t:${p.cyberText}"><i></i><span>${escapeHtml(p.label)}</span></button>`;
                        }).join('')}
                    </div>
                </div>
                <details class="lg-optics"${lgRow('retro-futuristic')}><summary class="settings-option"><span class="settings-option-label">${attIcon('f-theme')} Custom Colours</span><small>Text, frames, accents…</small></summary><div class="settings-option cyber-color-row">
                    <div class="cyber-color-pickers">
                        <label title="Background primary">
                            <input type="color" data-pref="cyberBgPrimary" value="${userPreferences.cyberBgPrimary || '#0a0608'}">
                            <span>BG 1</span>
                        </label>
                        <label title="Background secondary">
                            <input type="color" data-pref="cyberBgSecondary" value="${userPreferences.cyberBgSecondary || '#160b10'}">
                            <span>BG 2</span>
                        </label>
                        <label title="Accent (text glow, titles)">
                            <input type="color" data-pref="cyberAccent" value="${userPreferences.cyberAccent || '#fcee0a'}">
                            <span>Accent</span>
                        </label>
                        <label title="Highlight (buttons, progress)">
                            <input type="color" data-pref="cyberHighlight" value="${userPreferences.cyberHighlight || '#5ef6ff'}">
                            <span>Highlight</span>
                        </label>
                        <label title="Panel — the light on the page background">
                            <input type="color" data-pref="cyberPanelTint" value="${userPreferences.cyberPanelTint || '#ff3b4e'}">
                            <span>Panel</span>
                        </label>
                        <label title="Text — every piece of type. Independent of Accent and both backgrounds, on purpose.">
                            <input type="color" data-pref="cyberText" value="${userPreferences.cyberText || '#f6ece8'}">
                            <span>Text</span>
                        </label>
                        <label title="Glow — every bloom and drop-shadow">
                            <input type="color" data-pref="cyberGlow" value="${userPreferences.cyberGlow || '#ff3b4e'}">
                            <span>Glow</span>
                        </label>
                        <label title="Border — frames, corner brackets, grid and scanlines">
                            <input type="color" data-pref="cyberBorder" value="${userPreferences.cyberBorder || '#ff3b4e'}">
                            <span>Border</span>
                        </label>
                    </div>
                </div></details>
                <div class="settings-option cyber-color-row" data-theme-dependent="retro-futuristic" style="${userPreferences.displayTheme === 'retro-futuristic' ? '' : 'display:none;'}">
                    <span class="settings-option-label">${attIcon('u-tip')} Glow Intensity</span>
                    <div class="cyber-bg-controls">
                        <span class="cyber-contrast-chip is-pass" id="cyber-contrast-chip">Text vs BG</span>
                        <label class="cyber-bg-opacity-label">
                            <input type="range" min="0" max="${CYBER_GLOW_MAX_PCT}" step="5" value="${cyberGlowToPct(userPreferences.cyberGlowIntensity)}" id="cyber-glow-slider">
                            <span id="cyber-glow-value">${cyberGlowToPct(userPreferences.cyberGlowIntensity)}%</span>
                        </label>
                    </div>
                </div>
                <div class="settings-option cyber-color-row" data-theme-dependent="retro-futuristic" style="${userPreferences.displayTheme === 'retro-futuristic' ? '' : 'display:none;'}">
                    <span class="settings-option-label">${attIcon('setsquare')} Panel Shape</span>
                    <select class="settings-select" data-pref="cyberPanelShape">
                        <option value="chamfered" ${(userPreferences.cyberPanelShape || 'chamfered') === 'chamfered' ? 'selected' : ''}>Chamfered — cut corners</option>
                        <option value="notched" ${userPreferences.cyberPanelShape === 'notched' ? 'selected' : ''}>Notched — step cut</option>
                        <option value="stepped" ${userPreferences.cyberPanelShape === 'stepped' ? 'selected' : ''}>Stepped — terraced</option>
                        <option value="rounded" ${userPreferences.cyberPanelShape === 'rounded' ? 'selected' : ''}>Rounded — soft</option>
                    </select>
                </div>
                <div class="settings-subhead"${lgRow('retro-futuristic')}>Background</div><div class="settings-option cyber-color-row" data-theme-dependent="retro-futuristic" style="${userPreferences.displayTheme === 'retro-futuristic' ? '' : 'display:none;'}">
                    <span class="settings-option-label">${attIcon('image')} Widget Background</span>
                    <div class="cyber-bg-controls">
                        <button class="cyber-bg-btn" id="cyber-bg-change-btn" title="Set background image URL">Image URL</button><button class="cyber-bg-btn" id="cyber-bg-file-btn">Choose file</button>
                        <button class="cyber-bg-btn cyber-bg-clear" id="cyber-bg-clear-btn" title="Remove background image" ${userPreferences.cyberBgImage ? '' : 'style="display:none;"'}>✕</button>
                        <label class="cyber-bg-opacity-label" ${userPreferences.cyberBgImage ? '' : 'style="display:none;"'}>
                            <input type="range" min="0" max="100" value="${Math.round((userPreferences.cyberBgOpacity ?? 0.15) * 100)}" id="cyber-bg-opacity-slider">
                            <span>${Math.round((userPreferences.cyberBgOpacity ?? 0.15) * 100)}%</span>
                        </label>
                    </div>
                </div>
                ${bgRows('cy', 'retro-futuristic', [['grid', 'HUD grid'], ['image', 'My image — the URL or file below']], 'Portal Background')}
            </div>
            <div class="settings-group" role="tabpanel" data-settings-group="cue" hidden>
                <div class="settings-subhead">Both games</div>
                ${sel('poolShotCam', 'Shot Camera', [['overhead', 'Overhead — rise to the top view'], ['3d', 'Stay 3D — stand up, whole table']], { icon: 'g-pool' })}
                ${sel('poolLockSpeed', 'Mouse Lock Aim (L)', [['slow', 'Slow'], ['medium', 'Medium'], ['fast', 'Fast — as fast as unlocked']], { icon: 'g-pool' })}
                ${sel('poolGuideLen', 'Guideline', [['full', 'Full'], ['none', 'None']], { icon: 'pro' })}
                ${sel('poolMaxLayout', 'Max View', [['full', 'Full table — controls on it, between the pockets'], ['bars', 'Table between bars — nothing over the table']], { icon: 'g-pool' })}
                <div class="settings-subhead">${attIcon('g-pool')} 8-Ball Pool</div>
                ${feltRows('pool', 'g-pool')}
                ${sel('poolCloth', 'Cloth Speed', [['napped', 'Napped wool — slow, bar table (the default)'], ['worsted', 'Worsted — club speed'], ['tournament', 'Tournament worsted — fast']], { icon: 'g-pool' })}
                ${sel('poolDifficulty', 'CPU', [['adaptive', 'Adaptive — matches your form'], ['easy', 'Easy — simple pots, misses often'], ['normal', 'Normal — solid, little position'], ['hard', 'Hard — plays position'], ['pro', 'Pro — hardly misses, call every shot']], { icon: 'g-pool' })}
                ${sel('poolClock', 'Shot Clock', [['30', '30s — the default'], ['45', '45s'], ['0', 'Off — no clock']], { icon: 'f-shifts' })}
                <div class="settings-subhead">${attIcon('snooker')} Snooker</div>
                ${feltRows('snooker', 'snooker')}
                ${sel('snookerCloth', 'Cloth Speed', [['standard', 'Standard (the default)'], ['club', 'Club — slower, unheated'], ['championship', 'Championship — fast, heated slate']], { icon: 'snooker' })}
                ${sel('snookerReds', 'Reds', [['15', '15 — the full frame'], ['10', '10'], ['6', '6 — quick']], { icon: 'snooker' })}
                ${sel('snookerDifficulty', 'CPU', [['adaptive', 'Adaptive — matches your form'], ['easy', 'Easy — pots the simple ones'], ['normal', 'Normal — small breaks, some safety'], ['hard', 'Hard — position and safety, call the colours'], ['pro', 'Pro — hardly misses, call every ball']], { icon: 'snooker' })}
                ${sel('snookerClock', 'Shot Clock', [['30', '30s'], ['45', '45s — the default'], ['60', '60s'], ['0', 'Off — no clock']], { def: '45', icon: 'f-shifts' })}
                ${sel('snookerRing', 'Ball Ring', [['on', 'On'], ['off', 'Off']], { icon: 'snooker' })}
            </div>
            <div class="settings-group" role="tabpanel" data-settings-group="ludo" hidden>
                ${sel('ludoRotation', 'Board', [['0', 'Blue top-left (default)'], ['1', 'Blue bottom-left'], ['2', 'Blue bottom-right'], ['3', 'Blue top-right']], { icon: 'g-ludo' })}
                ${sel('ludoDifficulty', 'CPU', [['adaptive', 'Adaptive — follows your win rate'], ['easy', 'Easy — often plays a random move'], ['normal', 'Normal — plays well, ignores danger'], ['hard', 'Hard — also dodges your tokens']], { icon: 'g-ludo' })}
                <div class="settings-option" style="align-items: flex-start; flex-direction: column; gap: 10px;">
                    <span class="settings-option-label">${attIcon('g-ludo')} Rules</span>
                    <div class="ludo-rule-toggles">
                        <div class="ludo-rule-row">
                            <span>Blocks bar opponents <small style="opacity:0.6;">(never on ★ squares)</small></span>
                            <div class="toggle-switch ${userPreferences.ludoBlocks !== false ? 'active' : ''}" data-pref="ludoBlocks"></div>
                        </div>
                        <div class="ludo-rule-row">
                            <span>…and can't be jumped over <small style="opacity:0.6;">(off: hop past, still can't land)</small></span>
                            <div class="toggle-switch ${userPreferences.ludoBlockPassing !== false ? 'active' : ''}" data-pref="ludoBlockPassing"></div>
                        </div>
                        <div class="ludo-rule-row">
                            <span>Three 6s forfeit the turn</span>
                            <div class="toggle-switch ${userPreferences.ludoThreeSixes !== false ? 'active' : ''}" data-pref="ludoThreeSixes"></div>
                        </div>
                        <div class="ludo-rule-row">
                            <span>Exact roll to finish</span>
                            <div class="toggle-switch ${userPreferences.ludoExactHome !== false ? 'active' : ''}" data-pref="ludoExactHome"></div>
                        </div>
                        <div class="ludo-rule-row">
                            <span>Release on any roll <small style="opacity:0.6;">(no 6 needed)</small></span>
                            <div class="toggle-switch ${userPreferences.ludoFreeRelease === true ? 'active' : ''}" data-pref="ludoFreeRelease"></div>
                        </div>
                        <div class="ludo-rule-row" style="border-top: 1px solid rgba(255,255,255,0.12); padding-top: 8px; margin-top: 2px;">
                            <span>Sixes rolled <small style="opacity:0.6;">${typeof ludoDiceSummary === 'function' ? ludoDiceSummary() : ''} — a fair die lands 16.7%. <code>ludoDiceReset()</code> starts a fresh sample.</small></span>
                        </div>
                    </div>
                </div>
            </div>
            <button class="close-modal-button">${attIcon('check')} Done</button>
        `;

        document.body.appendChild(modal);

        // The tab strip, as the leaderboard's: one group of rows at a time.
        modal.querySelectorAll('.settings-tab').forEach(tab => {
            tab.addEventListener('click', () => showSettingsTab(modal, tab.getAttribute('data-settings-tab')));
        });
        // ←/→ walk the strip, as a tablist does.
        modal.querySelector('.settings-tabs').addEventListener('keydown', e => {
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
            const tabs = Array.prototype.slice.call(modal.querySelectorAll('.settings-tab:not([hidden])'));
            const i = tabs.indexOf(document.activeElement);
            if (i < 0) return;
            const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
            showSettingsTab(modal, next.getAttribute('data-settings-tab'));
            next.focus();
            e.preventDefault();
        });
        showSettingsTab(modal, settingsTab);

        modal.querySelectorAll('.toggle-switch').forEach(toggle => {
            toggle.setAttribute('role', 'switch'); toggle.tabIndex = 0; toggle.setAttribute('aria-checked', toggle.classList.contains('active')); toggle.setAttribute('aria-label', (toggle.parentElement.querySelector('.settings-option-label') || toggle.parentElement).textContent.trim()); toggle.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle.click(); } };
            toggle.addEventListener('click', function() {
                if (this.classList.contains('disabled')) {
                    return;
                }

                const pref = this.getAttribute('data-pref');
                this.classList.toggle('active'); this.setAttribute('aria-checked', this.classList.contains('active'));
                userPreferences[pref] = this.classList.contains('active');
                savePreferences();
                applyPreferences();
            });
        });

        modal.querySelectorAll('.settings-select').forEach(select => {
            select.addEventListener('change', function() {
                const pref = this.getAttribute('data-pref');
                // Selects hand back strings; these are numbers everywhere else.
                const numericPrefs = ['gameFps', 'ludoRotation', 'snookerReds', 'poolClock', 'snookerClock'];
                userPreferences[pref] = numericPrefs.indexOf(pref) !== -1
                    ? parseInt(this.value, 10) : this.value;
                savePreferences();
                applyPreferences();
                // The pool panel follows its settings now and ignores the rest.
                gameMods.pool?.pref(pref);

                if (pref === 'displayTheme') {
                    updateThemeDependentOptions(modal, this.value);
                }
            });
        });

        // A theme's own rows show only under that theme.
        function updateThemeDependentOptions(modal, theme) {
            modal.querySelectorAll('[data-theme-dependent]').forEach(option => {
                option.style.display = option.dataset.themeDependent.split(' ').includes(theme) ? '' : 'none';
            });
        }

        // Palette presets set all eight cyber* swatches from CYBER_PALETTES — the same object the
        // dev harness's quick-select row reads, so the two cannot drift. The eight individual
        // pickers below stay live: a preset is a starting point, not a lock.
        modal.querySelectorAll('.cyber-palette-btn').forEach(btn => {
            btn.addEventListener('click', function () {
                const preset = CYBER_PALETTES[this.dataset.palette];
                if (!preset) return;
                ['cyberBgPrimary', 'cyberBgSecondary', 'cyberAccent', 'cyberHighlight',
                 'cyberPanelTint', 'cyberText', 'cyberGlow', 'cyberBorder'].forEach(pref => {
                    userPreferences[pref] = preset[pref];
                    const input = modal.querySelector(`input[type="color"][data-pref="${pref}"]`);
                    // Assigning userPreferences alone does not move the input's
                    // own displayed swatch — it has to be told directly.
                    if (input) input.value = preset[pref];
                });
                savePreferences();
                applyPreferences();
                updateCyberContrastChip(modal);
                modal.querySelectorAll('.cyber-palette-btn').forEach(b => b.classList.remove('active'));
                this.classList.add('active');
            });
        });

        modal.querySelectorAll('input[type="color"][data-pref]').forEach(picker => {
            picker.addEventListener('input', function() {
                const pref = this.getAttribute('data-pref');
                userPreferences[pref] = this.value;
                if (pref.startsWith('lg')) modal.querySelector('[data-pref="lgPalette"]').value = userPreferences.lgPalette = 'custom'; else if (pref === 'mySeed') modal.querySelector('[data-pref="myColor"]').value = userPreferences.myColor = 'custom';
                applyPreferences(); // live preview while sliding
                updateCyberContrastChip(modal); modal.querySelectorAll('.cyber-palette-btn').forEach(b => b.classList.toggle('active', cyberIsPalette(CYBER_PALETTES[b.dataset.palette])));
            });
            picker.addEventListener('change', function() {
                const pref = this.getAttribute('data-pref');
                userPreferences[pref] = this.value;
                savePreferences();
                applyPreferences();
                updateCyberContrastChip(modal);
            });
        });

        // Liquid Glass: sliders preview on input and save on release; an image URL or a picked file (IndexedDB 'liquid', its pref a stamp) switches the background to it.
        modal.querySelectorAll('input[type="range"][data-pref]').forEach(r => ['input', 'change'].forEach(ev => r.addEventListener(ev, () => {
            userPreferences[r.dataset.pref] = parseFloat(r.value); r.nextElementSibling.textContent = rngOut(r.dataset.pref, +r.value); if (ev === 'change') savePreferences(); applyPreferences(); })));
        const bgImage = (k, url) => { userPreferences[k + 'BgUrl'] = url; modal.querySelector(`[data-pref="${k}Bg"]`).value = userPreferences[k + 'Bg'] = 'image'; savePreferences(); applyPreferences(); };
        modal.querySelectorAll('[data-bg-url]').forEach(b => b.addEventListener('click', () => { const k = b.dataset.bgUrl, was = userPreferences[k + 'BgUrl'], u = prompt('Background image URL:', /^https?:/.test(was) ? was : ''); if (u && u.trim()) bgImage(k, u.trim()); }));
        modal.querySelectorAll('[data-bg-file]').forEach(b => b.addEventListener('click', () => { const k = b.dataset.bgFile, i = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });
            i.onchange = () => { const f = i.files[0]; if (f) saveImageBlob(f, { lg: 'liquid', au: 'aurora', cy: 'cyber' }[k]).then(() => bgImage(k, 'idb:' + Date.now())).catch(() => deskToast('Couldn’t save that image')); }; i.click(); }));

        // Glow intensity has its own listener: the slider is 0-100, the stored value 0-1. Routed
        // through cyberGlowFromPct/ToPct so this panel and the dev harness share one conversion.
        const glowSlider = modal.querySelector('#cyber-glow-slider');
        if (glowSlider) {
            const onGlow = function (save) {
                userPreferences.cyberGlowIntensity = cyberGlowFromPct(glowSlider.value);
                const out = modal.querySelector('#cyber-glow-value');
                if (out) out.textContent = cyberGlowToPct(userPreferences.cyberGlowIntensity) + '%';
                if (save) savePreferences();
                applyPreferences();
            };
            glowSlider.addEventListener('input', function () { onGlow(false); });
            glowSlider.addEventListener('change', function () { onGlow(true); });
        }

        // Seed the contrast readout for whatever the stored palette already is.
        updateCyberContrastChip(modal);

        const bgChangeBtn = modal.querySelector('#cyber-bg-change-btn');
        const bgClearBtn = modal.querySelector('#cyber-bg-clear-btn');
        const bgOpacitySlider = modal.querySelector('#cyber-bg-opacity-slider');
        const bgOpacityLabel = bgOpacitySlider ? bgOpacitySlider.parentElement : null;
        modal.querySelector('#cyber-bg-file-btn')?.addEventListener('click', () => { const i = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' }); i.onchange = () => { const f = i.files[0]; if (f) saveImageBlob(f, 'cyberWidget').then(() => { userPreferences.cyberBgImage = 'idb:' + Date.now(); savePreferences(); applyPreferences(); [bgClearBtn, bgOpacityLabel].forEach(e => e && (e.style.display = '')); }).catch(() => deskToast('Couldn’t save that image')); }; i.click(); });

        if (bgChangeBtn) {
            bgChangeBtn.addEventListener('click', () => {
                const url = prompt('Enter background image URL:', /^https?:/.test(userPreferences.cyberBgImage) ? userPreferences.cyberBgImage : '');
                if (url !== null) {
                    userPreferences.cyberBgImage = url.trim();
                    savePreferences();
                    applyPreferences();
                    if (bgClearBtn) bgClearBtn.style.display = url.trim() ? '' : 'none';
                    if (bgOpacityLabel) bgOpacityLabel.style.display = url.trim() ? '' : 'none';
                }
            });
        }
        if (bgClearBtn) {
            bgClearBtn.addEventListener('click', () => {
                userPreferences.cyberBgImage = '';
                savePreferences();
                applyPreferences();
                bgClearBtn.style.display = 'none';
                if (bgOpacityLabel) bgOpacityLabel.style.display = 'none';
            });
        }
        if (bgOpacitySlider) {
            bgOpacitySlider.addEventListener('input', function() {
                const val = parseInt(this.value) / 100;
                userPreferences.cyberBgOpacity = val;
                applyPreferences();
                const spanEl = this.parentElement.querySelector('span');
                if (spanEl) spanEl.textContent = this.value + '%';
            });
            bgOpacitySlider.addEventListener('change', function() {
                savePreferences();
            });
        }

        modal.querySelector('.close-modal-button').addEventListener('click', toggleSettingsModal);

        // ⚙️ Table Cloth: a swatch picks the game's cloth; Custom opens its two colours, and moving
        // either of them makes the cloth Custom. The table redraws as it changes.
        const feltShow = (game, kind) => {
            modal.querySelectorAll(`.pool-color-swatch[data-felt-game="${game}"]`).forEach(sw => {
                const on = sw.dataset.felt === kind;
                sw.classList.toggle('active', on); sw.setAttribute('aria-pressed', on ? 'true' : 'false');
            });
            const row = modal.querySelector(`[data-felt-custom="${game}"]`);
            if (row) row.style.display = kind === 'custom' ? '' : 'none';
        };
        modal.querySelectorAll('.pool-color-swatch[data-felt]').forEach(swatch => {
            swatch.addEventListener('click', function() {
                const game = this.dataset.feltGame, [pick, cust] = FELT_PREFS[game];
                if (this.dataset.felt === 'custom') userPreferences[cust] = feltPick(game)[1];
                userPreferences[pick] = this.dataset.felt;
                savePreferences();
                feltShow(game, this.dataset.felt);
            });
        });
        modal.querySelectorAll('input[type="color"][data-felt-pick]').forEach(input => {
            const apply = save => {
                const game = input.dataset.feltGame, [pick, cust] = FELT_PREFS[game];
                userPreferences[cust] = Object.assign({}, feltPick(game)[1], { [input.dataset.feltPick]: input.value });
                userPreferences[pick] = 'custom';
                const sw = modal.querySelector(`.pool-color-swatch.is-custom[data-felt-game="${game}"]`);
                if (sw) sw.style.background = feltSwatchBg(pgFeltFrom(userPreferences[cust].centre, userPreferences[cust].edge));
                feltShow(game, 'custom');
                if (save) savePreferences();
            };
            input.addEventListener('input', () => apply(false));
            input.addEventListener('change', () => apply(true));
        });
    }

    // ═══ CYBERPUNK HUD — generated from cyber-dev/cyber-hud.js, do not edit here ═══
    // ============================================================
    // CYBERPUNK HUD — tokens, panel shape, contrast guard, boot-in
    //
    // Generated from cyber-dev/cyber-hud.js. Do not edit the copy in the
    // userscript; edit here and run node cyber-dev/reinsert.js.
    //
    // A block of the userscript's IIFE body with no exports; cyber-dev/load.js
    // wraps it in a Function for testing. Function declarations hoist, so
    // applyPreferences() can call in wherever this block lands.
    // ============================================================

    // Panel geometries, the default first. Unknown values fall back to it so the container always has a shape
    // class; without one, --rt-radius and --rt-clip are never set.
    const CYBER_PANEL_SHAPES = ['chamfered', 'notched', 'stepped', 'rounded'];

    // ------------------------------------------------------------------
    // The token map: pref name -> the CSS custom properties it drives.
    //
    // ONE list drives both writing and teardown, so the two cannot drift.
    // 'rgb' also emits "r, g, b" for use inside rgba(var(--x-rgb), a).
    // 'rgbName' states that property's name where varName + '-rgb' would be
    // wrong: the CSS reads --rt-glow-rgb / --rt-border-rgb, not
    // --rt-*-color-rgb. Section H2 of cyber-verify.js checks JS against CSS.
    // ------------------------------------------------------------------
    const CYBER_TOKENS = [
        // -- STRUCTURE --
        { pref: 'cyberBgPrimary',   varName: '--rt-bg-1',        fallback: '#0a0608' },
        { pref: 'cyberBgSecondary', varName: '--rt-bg-2',        fallback: '#160b10' },
        // -- ACCENTS --
        { pref: 'cyberAccent',      varName: '--rt-accent',      fallback: '#fcee0a', rgb: true },
        { pref: 'cyberHighlight',   varName: '--rt-cyber-hl',    fallback: '#5ef6ff', rgb: true },
        // No 'rgb': nothing consumes var(--rt-cyber-panel-rgb).
        { pref: 'cyberPanelTint',   varName: '--rt-cyber-panel', fallback: '#ff3b4e' },
        // -- LEGIBILITY: never linked to an accent or background, or a dark
        //    pick puts dark text on a dark panel with no way to undo it.
        { pref: 'cyberText',        varName: '--rt-text',         fallback: '#f6ece8', rgb: true },
        { pref: 'cyberGlow',        varName: '--rt-glow-color',   fallback: '#ff3b4e', rgb: true,
          rgbName: '--rt-glow-rgb' },
        { pref: 'cyberBorder',      varName: '--rt-border-color', fallback: '#ff3b4e', rgb: true,
          rgbName: '--rt-border-rgb' }
    ];

    // Single source of the -rgb name for write and teardown; if they disagree,
    // teardown leaves a token behind that bleeds into Glassmorphic.
    function cyberRgbVarName(t) {
        return t.rgbName || t.varName + '-rgb';
    }

    // Every property name this subsystem may have written, for teardown.
    function cyberTokenVarNames() {
        const names = [];
        CYBER_TOKENS.forEach(function (t) {
            names.push(t.varName);
            if (t.rgb) names.push(cyberRgbVarName(t));
        });
        names.push('--rt-glow-mul');
        names.push('--rt-glow-k');
        return names;
    }

    // Writes the token set onto the widget, documentElement (so body-level
    // modal rules resolve) or the PiP clone.
    function applyCyberTokens(el) {
        if (!el || !el.style) return;
        CYBER_TOKENS.forEach(function (t) {
            const hex = userPreferences[t.pref] || t.fallback;
            el.style.setProperty(t.varName, hex);
            if (t.rgb) el.style.setProperty(cyberRgbVarName(t), hexToRgbStr(hex));
        });
        // GLOW. --rt-glow-mul is the raw stored preference; --rt-glow-k is the
        // clamped value the stylesheet multiplies by. Written here, not derived
        // in CSS, because the body-level settings modal cannot see properties
        // declared inside .retro-theme, only what is mirrored onto
        // documentElement.
        const mul = userPreferences.cyberGlowIntensity;
        const safeMul = userPreferences.cyFx === 'perf' ? 0 : mul === undefined ? CYBER_GLOW_DEFAULT : Number(mul);
        el.style.setProperty('--rt-glow-mul', String(safeMul));
        el.style.setProperty('--rt-glow-k', String(cyberGlowScale(safeMul)));
    }

    // Removes every property applyCyberTokens could have set. Leftovers bleed
    // into Glassmorphic, where inline tokens still win over the stylesheet.
    function clearCyberTokens(el) {
        if (!el || !el.style) return;
        cyberTokenVarNames().forEach(function (p) { el.style.removeProperty(p); });
    }

    // ------------------------------------------------------------------
    // Glow scale: the slider value IS the scale, 0 (off) to 1 (full). The
    // CSS scales radius as well as alpha, from large layered base radii, so
    // the whole range does visible work. See --rt-glow in cyber-theme.css.
    // ------------------------------------------------------------------
    const CYBER_GLOW_DEFAULT = 0.6;
    const CYBER_GLOW_MAX_PCT = 100;

    // Guarded: a NaN would invalidate every glow declaration at once.
    function cyberGlowScale(mul) {
        const m = Number(mul);
        if (!isFinite(m) || m < 0) return CYBER_GLOW_DEFAULT;
        return Math.min(1, m);
    }

    function cyberGlowToPct(mul) {
        return Math.round(cyberGlowScale(mul === undefined ? CYBER_GLOW_DEFAULT : mul) * 100);
    }

    function cyberGlowFromPct(pct) {
        const p = parseInt(pct, 10);
        if (isNaN(p)) return CYBER_GLOW_DEFAULT;
        return Math.max(0, Math.min(CYBER_GLOW_MAX_PCT, p)) / 100;
    }

    // ------------------------------------------------------------------
    // Panel shape
    // ------------------------------------------------------------------
    function cyberPanelShape() {
        const s = userPreferences.cyberPanelShape;
        // Fallback must match the shape the bare .retro-theme block declares.
        return CYBER_PANEL_SHAPES.indexOf(s) === -1 ? CYBER_PANEL_SHAPES[0] : s;
    }

    function applyCyberShape(el) {
        if (!el || !el.classList) return;
        CYBER_PANEL_SHAPES.forEach(function (s) { el.classList.remove('rt-shape-' + s); });
        el.classList.add('rt-shape-' + cyberPanelShape());
    }

    function clearCyberShape(el) {
        if (!el || !el.classList) return;
        CYBER_PANEL_SHAPES.forEach(function (s) { el.classList.remove('rt-shape-' + s); });
    }

    // ------------------------------------------------------------------
    // Contrast guard. Warns, never corrects: overriding a colour the user
    // chose would fight them while they are still picking a palette.
    // ------------------------------------------------------------------

    // WCAG relative luminance; hexToRgbStr stays the only hex parser.
    function relativeLuminance(hex) {
        const parts = hexToRgbStr(hex).split(',').map(function (n) {
            const c = parseInt(n, 10) / 255;
            return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
        });
        return 0.2126 * parts[0] + 0.7152 * parts[1] + 0.0722 * parts[2];
    }

    function contrastRatio(hexA, hexB) {
        const a = relativeLuminance(hexA);
        const b = relativeLuminance(hexB);
        const hi = Math.max(a, b);
        const lo = Math.min(a, b);
        return (hi + 0.05) / (lo + 0.05);
    }

    // EVERY SWATCH THAT CARRIES TYPE IS MEASURED. cyber-verify.js (C2) fails
    // if the CSS colours type with a swatch missing from this list, so a new
    // coloured readout must add its swatch here. Each is checked against the
    // darker background stop, the worst case along the gradient.
    const CYBER_TEXT_SWATCHES = [
        { pref: 'cyberText',      label: 'Text',      fallback: '#f6ece8' },
        { pref: 'cyberAccent',    label: 'Accent',    fallback: '#fcee0a' },
        { pref: 'cyberHighlight', label: 'Highlight', fallback: '#5ef6ff' }
    ];

    function cyberSwatchContrast(pref, fallback) {
        const hex = userPreferences[pref] || fallback;
        const bg1 = userPreferences.cyberBgPrimary || '#0a0608';
        const bg2 = userPreferences.cyberBgSecondary || '#160b10';
        return Math.min(contrastRatio(hex, bg1), contrastRatio(hex, bg2));
    }

    // Text alone; the chip reports the worst swatch.
    function cyberTextContrast() {
        return cyberSwatchContrast('cyberText', '#f6ece8');
    }

    // The worst offender, by name, so the warning is actionable.
    function cyberWorstContrast() {
        let worst = null;
        CYBER_TEXT_SWATCHES.forEach(function (s) {
            const ratio = cyberSwatchContrast(s.pref, s.fallback);
            if (!worst || ratio < worst.ratio) worst = { ratio: ratio, label: s.label };
        });
        return worst;
    }

    // Repaints the Cyberpunk Colors chip; no-op while the modal is closed.
    function updateCyberContrastChip(root) {
        const scope = root || document;
        const chip = scope.querySelector('.cyber-contrast-chip');
        if (!chip) return;
        const worst = cyberWorstContrast();
        const ratio = worst.ratio;
        const shown = (Math.round(ratio * 10) / 10).toFixed(1);
        let cls = 'is-pass';
        let note = 'AA';
        if (ratio < 3) { cls = 'is-fail'; note = 'too low'; }
        else if (ratio < 4.5) { cls = 'is-warn'; note = 'large text only'; }
        chip.className = 'cyber-contrast-chip ' + cls;
        chip.textContent = worst.label + ' vs BG ' + shown + ':1 · ' + note;
        chip.title = 'WCAG contrast against the darker background stop, for the ' +
                     'worst of the swatches that colour text (Text, Accent, ' +
                     'Highlight). This is a warning only — nothing is changed for you.';
    }

    // ------------------------------------------------------------------
    // Title glitch ghosts: pseudo-elements using content: attr(data-rt-text),
    // so the title text is mirrored onto the attribute. Without it they
    // render empty, which degrades to a plain title.
    // ------------------------------------------------------------------
    function updateCyberTitleGhosts(container) {
        const root = container || document.getElementById('total-time-summary');
        if (!root) return;
        const title = root.querySelector('.summary-title');
        if (!title) return;
        // textContent: the decorative ghosts must never reproduce markup.
        const text = (title.textContent || '').trim();
        if (text) title.setAttribute('data-rt-text', text);
        else title.removeAttribute('data-rt-text');
    }

    // ------------------------------------------------------------------
    // Boot-in scan reveal. The class comes off on a timer: re-adding a class
    // that is already present does not restart a CSS animation.
    // ------------------------------------------------------------------
    let cyberBootTimer = null;

    function triggerCyberBoot(container) {
        const root = container || document.getElementById('total-time-summary');
        if (!root || !root.classList.contains('retro-theme')) return;
        root.classList.remove('rt-booting');
        // Forced reflow so remove + re-add in one frame still restarts it.
        void root.offsetWidth;
        root.classList.add('rt-booting');
        if (cyberBootTimer) clearTimeout(cyberBootTimer);
        // Longest stagger (140ms) + duration (520ms), plus a small margin.
        cyberBootTimer = setTimeout(function () {
            root.classList.remove('rt-booting');
            cyberBootTimer = null;
        }, 760);
    }

    // ------------------------------------------------------------------
    // PALETTES: nine built-in swatch sets, defined once and shared by the
    // settings modal and the dev harness. Each is a complete hand-picked set
    // of all eight swatches, never derived from one seed hue, and each must
    // pass the contrast guard (section H4).
    // ------------------------------------------------------------------
    const CYBER_PALETTES = {
        nightCity:   { label: 'Night City', cyberBgPrimary: '#0a0608', cyberBgSecondary: '#160b10',
                       cyberAccent: '#fcee0a', cyberHighlight: '#5ef6ff', cyberPanelTint: '#ff3b4e',
                       cyberText: '#f6ece8', cyberGlow: '#ff3b4e', cyberBorder: '#ff3b4e' },
        netrunner:   { label: 'Netrunner', cyberBgPrimary: '#050916', cyberBgSecondary: '#0a1230',
                       cyberAccent: '#ff3d94', cyberHighlight: '#25e4ff', cyberPanelTint: '#7a5cff',
                       cyberText: '#e6f4ff', cyberGlow: '#25e4ff', cyberBorder: '#25e4ff' },
        tactical:    { label: 'Tactical', cyberBgPrimary: '#070809', cyberBgSecondary: '#101214',
                       cyberAccent: '#f5f01c', cyberHighlight: '#dfe5e9', cyberPanelTint: '#8a949c',
                       cyberText: '#f1f3f4', cyberGlow: '#9aa4ab', cyberBorder: '#9aa4ab' },
        yellowCyan:  { label: 'Yellow / Cyan', cyberBgPrimary: '#07091a', cyberBgSecondary: '#11142b',
                       cyberAccent: '#fff200', cyberHighlight: '#00e5ff', cyberPanelTint: '#00e5ff',
                       cyberText: '#fff200', cyberGlow: '#fff200', cyberBorder: '#fff200' },
        bladeAmber:  { label: 'Blade Amber', cyberBgPrimary: '#0b0705', cyberBgSecondary: '#1c1209',
                       cyberAccent: '#ffa227', cyberHighlight: '#ffd08a', cyberPanelTint: '#c9741f',
                       cyberText: '#ffcf9b', cyberGlow: '#ff8c1a', cyberBorder: '#e2872b' },
        magentaNoir: { label: 'Magenta Noir', cyberBgPrimary: '#0a0512', cyberBgSecondary: '#170a26',
                       cyberAccent: '#ff2a6d', cyberHighlight: '#d16bff', cyberPanelTint: '#8a2be2',
                       cyberText: '#ffd6e8', cyberGlow: '#ff2a6d', cyberBorder: '#ff5c94' },
        acidGreen:   { label: 'Acid Green', cyberBgPrimary: '#04100a', cyberBgSecondary: '#082114',
                       cyberAccent: '#05ffa1', cyberHighlight: '#b4ff3a', cyberPanelTint: '#00c98a',
                       cyberText: '#c8ffe6', cyberGlow: '#05ffa1', cyberBorder: '#3affb0' },
        ghostMono:   { label: 'Ghost Mono', cyberBgPrimary: '#0c0c0f', cyberBgSecondary: '#16161c',
                       cyberAccent: '#9aa4b8', cyberHighlight: '#e6ebf5', cyberPanelTint: '#6b7488',
                       cyberText: '#eef2fa', cyberGlow: '#c3ccdd', cyberBorder: '#7d879c' },
        // A real choice; the deliberately failing palette lives only in the
        // dev harness.
        violetHaze:  { label: 'Violet Haze', cyberBgPrimary: '#0b0616', cyberBgSecondary: '#180d2c',
                       cyberAccent: '#c88bf5', cyberHighlight: '#e3b8ff', cyberPanelTint: '#7c3aed',
                       cyberText: '#ecdcff', cyberGlow: '#c77dff', cyberBorder: '#9d4edd' }
    };

    // True while all eight swatches are the palette's own.
    function cyberIsPalette(p) {
        return CYBER_TOKENS.every(function (t) { return String(userPreferences[t.pref] || t.fallback).toLowerCase() === p[t.pref]; });
    }

    // The whole Cyberpunk presentation pass; applyPreferences() delegates here.
    function applyCyberpunkTheme(container) {
        if (!container) return;
        applyCyberTokens(container);
        applyCyberShape(container);
        updateCyberTitleGhosts(container);

        // Mirror onto the document root so body-level modal rules
        // (html.atw-retro ...) can resolve the same tokens.
        applyCyberTokens(document.documentElement);
    }

    function clearCyberpunkTheme(container) {
        if (container) {
            clearCyberTokens(container);
            clearCyberShape(container);
            container.classList.remove('rt-booting');
            const title = container.querySelector('.summary-title');
            if (title) title.removeAttribute('data-rt-text');
        }
        clearCyberTokens(document.documentElement);
        if (cyberBootTimer) { clearTimeout(cyberBootTimer); cyberBootTimer = null; }
    }
    // ═══ END CYBERPUNK HUD ═══

    // Widget background: a URL, or 'idb:<stamp>' for the picked file (IndexedDB 'cyberWidget'), resolved once to an object URL.
    let cyBgObj = ['', '']; const cyberBgSrc = v => { if (!v.startsWith('idb:')) return v; if (cyBgObj[0] !== v) { if (cyBgObj[1]) URL.revokeObjectURL(cyBgObj[1]); cyBgObj = [v, '']; loadImageBlob('cyberWidget').then(b => { if (b && cyBgObj[0] === v) { cyBgObj[1] = URL.createObjectURL(b); applyPreferences(); } }, () => {}); } return cyBgObj[1]; };
    // The panel's theme on <html>, while it is on the page: for what lies outside it (the modals). Never body:has(…): under that any text
    // that changes anywhere, the countdown's each second, has the browser look at the whole portal again (50 ms).
    let markOf = '';
    function markTheme() {
        const k = keptPanel && keptPanel.isConnected ? keptPanel.className : ''; if (k === markOf) return; markOf = k;
        const H = document.documentElement.classList; H.toggle('atw-on', !!k); for (const t of ['retro', 'biz']) H.toggle('atw-' + t, k.includes(t + '-theme'));
    }
    function applyPreferences() {
        ATC.apply?.();
        const container = document.getElementById('total-time-summary');
        if (!container) return;
        container.classList.toggle('biz-theme', userPreferences.displayTheme === 'business');
        container.classList.toggle('mat-theme', userPreferences.displayTheme === 'material');
        container.classList.toggle('lg-theme', userPreferences.displayTheme === 'liquid');
        if (userPreferences.displayTheme === 'retro-futuristic') {
            // Captured before the class goes on: the boot-in reveal fires on switch-in, not on every
            // colour-slider move (applyPreferences() runs on each of those).
            const enteringRetro = !container.classList.contains('retro-theme');
            container.classList.add('retro-theme');

            // Tokens, panel shape, title ghosts and the PiP/root mirrors live in cyber-dev/cyber-hud.js,
            // so one place defines what applying the theme means and the write and teardown lists both
            // derive from a single array.
            applyCyberpunkTheme(container);
            if (enteringRetro) triggerCyberBoot(container);

            let bgEl = container.querySelector('.cyber-bg-image');
            if (userPreferences.cyberBgImage) {
                if (!bgEl) {
                    bgEl = document.createElement('div');
                    bgEl.className = 'cyber-bg-image';
                    container.insertBefore(bgEl, container.firstChild);
                }
                const u = cyberBgSrc(userPreferences.cyberBgImage); bgEl.style.backgroundImage = u ? `url("${u.replace(/"/g, '')}")` : '';
                bgEl.style.opacity = userPreferences.cyberBgOpacity ?? 0.15;
            } else if (bgEl) {
                bgEl.remove();
            }
        } else {
            container.classList.remove('retro-theme');
            // Clears every property CYBER_TOKENS could have written, on both the container and
            // documentElement — a leftover has no meaning under Glassmorphic but still beats the stylesheet.
            clearCyberpunkTheme(container);
            const bgEl = container.querySelector('.cyber-bg-image');
            if (bgEl) bgEl.remove();
        }

        const emojiDisplay = container.querySelector('.emoji-display');
        if (emojiDisplay) {
            // Trigger a refresh; the next update loop picks up the correct emoji.
            const totalWorkedElement = document.getElementById('total-worked-time');
            if (totalWorkedElement) {
                const timeStr = totalWorkedElement.textContent;
                const seconds = timeToSeconds(timeStr);
                emojiDisplay.innerHTML = moodHtml(moodIdFor(seconds));
            }
        }

        applyGameMode();
        // The games' canvases cannot read CSS, so they keep the theme's colours; and their sound follows its settings.
        Object.values(gameMods).forEach(g => g.theme());
        if (typeof ksOnThemeChange === 'function') ksOnThemeChange();
    }

    // Game Mode: show/hide left and right panels
    // gameModeHidden: true  = Game Mode ON  → panels visible, widget full size
    // gameModeHidden: false = Game Mode OFF → panels hidden, widget shrinks 10%
    function applyGameMode() {
        const container = document.getElementById('total-time-summary');
        if (!container) return;
        // Locked (no access key redeemed on this browser) reads as OFF; the preference is kept.
        const gameModeOn = userPreferences.gameModeHidden && gamesOpen(); // true = ON
        const leftPanel  = container.querySelector('.left-panel');
        const rightPanel = container.querySelector('.right-panel');

        [leftPanel, rightPanel].forEach(panel => {
            if (!panel) return;
            if (gameModeOn) {
                panel.classList.remove('game-mode-hidden'); // ON → show panels
            } else {
                panel.classList.add('game-mode-hidden');    // OFF → hide panels
            }
        });

        if (gameModeOn) {
            container.classList.remove('game-mode-off');
        } else {
            container.classList.add('game-mode-off');
        }

        const emojiEl = container.querySelector('.emoji-display');
        if (emojiEl) {
            emojiEl.title = !gamesUnlocked ? 'Game Mode is a Plus feature. Click to log in or activate Plus'
                : gameModeOn ? 'Game Mode ON — click to turn off'
                : 'Game Mode OFF — click to turn on';
        }

        const toggle = document.querySelector('.toggle-switch[data-pref="gameModeHidden"]');
        if (toggle) {
            toggle.classList.toggle('active', gameModeOn);
            toggle.classList.toggle('disabled', !gamesUnlocked);
        }
        document.querySelectorAll('[data-plus-only]').forEach(r => { r.style.display = gamesUnlocked ? '' : 'none'; });
    }

    // A game in play: started and not paused or over (Pool: past PLAY; the range: countdown or run).
    function atcGamePlaying() {
        const box = document.getElementById('total-time-summary');
        if (!box || box.classList.contains('game-mode-off')) return false;
        try {
            switch (currentGame) {
                case 'snake': return snakeGameRunning && !snakeGamePaused;
                case 'tetris': return tetrisGameRunning && !tetrisGameOver;
                case 'breakout': return breakoutGameRunning && !breakoutGameOver;
                case 'pool': case 'aim': return !!gameMods[currentGame] && gameMods[currentGame].live();
                case 'typist': return ksS.phase === 'run' && !ksS.paused;
                case 'ludo': return ludoStarted && !ludoGameOver;
            }
        } catch (_) {}
        return false;
    }
    // While playing, the theme's endless animations (Cyberpunk's crawls, sweeps, glitches) hold still; the games' own and
    // one-shot ones (toasts) run. Only what this paused is resumed. The tick re-sweeps for ones started since.
    const ATC_CALM_KEEP = '#pool-root, #aim-root, #typist-root, .pool-modal-overlay', atcCalmed = new Set();
    function atcCalm(on) {
        if (!document.getAnimations) return;
        // Only what is still paused: a theme switch or re-render cancels an animation, and play() would restart it.
        if (!on) {
            atcCalmed.forEach(a => { try { if (a.playState === 'paused') a.play(); } catch (_) {} }); atcCalmed.clear();
            document.querySelectorAll('.desk-still').forEach(c => { if (c.previousElementSibling) c.previousElementSibling.hidden = false; c.remove(); });
            return;
        }
        // The desk image (a GIF animates and repaints under the quote every frame): its current frame, still, on a canvas.
        const im = document.querySelector('img.desk-img:not([hidden])');
        if (im && im.complete && im.naturalWidth) {
            const c = Object.assign(document.createElement('canvas'), { className: 'desk-img desk-still', width: im.naturalWidth, height: im.naturalHeight });
            c.style.objectFit = im.style.objectFit; c.getContext('2d').drawImage(im, 0, 0); im.after(c); im.hidden = true;
        }
        for (const a of document.getAnimations()) {
            const t = a.effect && a.effect.target;
            if (!t || atcCalmed.has(a) || a.playState !== 'running' || a.effect.getTiming().iterations !== Infinity || (t.closest && t.closest(ATC_CALM_KEEP))) continue;
            a.pause(); atcCalmed.add(a);
        }
    }

    function insertAndCalculate() {
        injectModernStyles();

        const tableDiv = document.querySelector('.main-attendance-table');
        if (!tableDiv || !attendanceLoaded(tableDiv)) {
            return;
        }

        // Back on Attendance after in-app navigation: the same element goes back, so the games keep their DOM.
        let totalTimeDiv = document.getElementById('total-time-summary') || keptPanel;
        let isNewElement = false;
        if (!totalTimeDiv) {
            totalTimeDiv = document.createElement('div');
            totalTimeDiv.id = 'total-time-summary';
            totalTimeDiv.className = 'attendance-summary';
            if (userPreferences.displayTheme === 'retro-futuristic') totalTimeDiv.classList.add('retro-theme');
            if (userPreferences.displayTheme === 'business') totalTimeDiv.classList.add('biz-theme');
            if (userPreferences.displayTheme === 'material') totalTimeDiv.classList.add('mat-theme');
            if (userPreferences.displayTheme === 'liquid') totalTimeDiv.classList.add('lg-theme');
            isFirstRender = true;
            isNewElement = true;
            keptPanel = totalTimeDiv;
        }

        calculateTotalTime(totalTimeDiv);

        if (isNewElement) {
            setTimeout(() => { applyPreferences(); applyGameMode(); }, 0);
        }
    }

    // The report is in: a dated row, or "No Record Found." alone (an empty report, not one still loading).
    function attendanceLoaded(table) {
        const rows = [...table.querySelectorAll('tbody tr')];
        return rows.some(r => [...r.cells].some(c => /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(c.textContent.trim())))
            || (rows.length === 1 && /No Record/i.test(rows[0].textContent));
    }

    // The report's cells, read again only when its text is another.
    let punchText = '', punchCells = [];
    function punchRows(rows) {
        const text = [...rows].map(r => r.textContent).join('\n');
        if (text !== punchText) { punchText = text; punchCells = [...rows].map(r => [...r.querySelectorAll('td')].map(c => c.innerText.trim())); }
        return punchCells;
    }

    function calculateTotalTime(totalTimeDiv) {
        const today = attendanceNow(), day = attendanceDay(today);
        const todayFormatted = formatDate(day);

        let totalWorkedTime = 0;
        let checkInTime = null;
        let lastCheckOutTime = null;
        let checkInOutList = [];

        const rows = document.querySelectorAll('.main-attendance-table tbody tr');

        if (rows.length > 0) {
            punchRows(rows).forEach(rowData => {
                if (rowData.length < 5) {
                    return;
                }

                const date = rowData[1];
                const time = rowData[3];
                const checkInOut = rowData[4];
                const checkInHour = parseInt(time.split(":")[0], 10);

                if (date === todayFormatted) {
                    if (checkInOut === 'In' && checkInHour >= ATTENDANCE_ROLLOVER_H) {
                        if (lastCheckOutTime) {
                            const gap = calculateTimeDifference(lastCheckOutTime, time);
                            if (gap <= 21600) {
                                checkInTime = time;
                            } else {
                                checkInTime = time;
                                totalWorkedTime = 0;
                            }
                        } else {
                            checkInTime = time;
                        }
                    } else if (checkInOut === 'Out' && checkInTime) {
                        const workedTime = calculateTimeDifference(checkInTime, time);
                        totalWorkedTime += workedTime;
                        checkInOutList.push({
                            checkIn: checkInTime,
                            checkOut: time,
                            workedTime: secondsToHHMMSS(workedTime),
                        });
                        lastCheckOutTime = time;
                        checkInTime = null;
                    }
                } else if (date === formatDate(today) && today.getHours() < ATTENDANCE_ROLLOVER_H && checkInHour < ATTENDANCE_ROLLOVER_H) {
                    if (checkInOut === 'In') {
                        if (lastCheckOutTime) {
                            const gap = calculateTimeDifference(lastCheckOutTime, time);
                            if (gap <= 21600) {
                                checkInTime = time;
                            } else {
                                checkInTime = time;
                                totalWorkedTime = 0;
                            }
                        } else {
                            checkInTime = time;
                        }
                    } else if (checkInOut === 'Out' && checkInTime) {
                        const workedTime = calculateTimeDifference(checkInTime, time);
                        totalWorkedTime += workedTime;
                        checkInOutList.push({
                            checkIn: checkInTime,
                            checkOut: time,
                            workedTime: secondsToHHMMSS(workedTime),
                        });
                        lastCheckOutTime = time;
                        checkInTime = null;
                    }
                }
            });

            if (checkInTime) {
                const currentTimeFormatted = formatTime(today);
                const workedTime = calculateTimeDifference(checkInTime, currentTimeFormatted);
                totalWorkedTime += workedTime;
                checkInOutList.push({
                    checkIn: checkInTime,
                    checkOut: 'Current',
                    workedTime: secondsToHHMMSS(workedTime),
                });
                checkInTime = null;
            }

            // Re-render only when the punches change (first load, a new punch, a check-out); after init renderFullContent keeps the game panel
            const isInitialRender = !totalTimeDiv.firstChild;
            const punchSig = userPreferences.shiftDuration + '|' + checkInOutList.map(x => x.checkIn + '>' + x.checkOut).join(); // a new shift pick redraws TGT and the ruler too

            const shouldRerender = isInitialRender || totalTimeDiv.dataset.punches !== punchSig;

            if (shouldRerender) {
                totalTimeDiv.dataset.punches = punchSig;
                renderFullContent(totalTimeDiv, totalWorkedTime, checkInOutList, today, day);
            } else {
                // Just update dynamic content without re-rendering to preserve animations
                updateDynamicContent(totalWorkedTime, today, checkInOutList, day);
            }

            lastTotalWorkedTime = totalWorkedTime;
            lastAttLive = !!checkInOutList.length && checkInOutList[checkInOutList.length - 1].checkOut === 'Current';
        }

        if (!totalTimeDiv.isConnected) {
            $('.main-attendance-table').before(totalTimeDiv);
        }
    }

    function formatDate(date) {
        return `${(date.getMonth() + 1).toString().padStart(2, '0')}/${date.getDate().toString().padStart(2, '0')}/${date.getFullYear()}`;
    }

    function formatTime12Hour(date) {
        let hours = date.getHours();
        const minutes = date.getMinutes().toString().padStart(2, '0');
        const seconds = date.getSeconds().toString().padStart(2, '0');
        const period = hours >= 12 ? 'PM' : 'AM';
        hours = hours % 12 || 12;
        return `${hours}:${minutes}:${seconds} ${period}`;
    }

    function formatTime(date) {
        return `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}:${date.getSeconds().toString().padStart(2, '0')}`;
    }

    function calculateTimeDifference(startTime, endTime) {
        const start = new Date(`1970-01-01T${startTime}Z`);
        const end = new Date(`1970-01-01T${endTime}Z`);
        let diffInSeconds = (end - start) / 1000;

        if (diffInSeconds < 0) {
            diffInSeconds += 24 * 3600;
        }

        return diffInSeconds;
    }

    function secondsToHHMMSS(seconds) {
        const hours = Math.floor(seconds / 3600);
        seconds %= 3600;
        const minutes = Math.floor(seconds / 60);
        seconds %= 60;
        return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }

    function timeToSeconds(timeString) {
        const parts = timeString.split(':');
        return (+parts[0]) * 3600 + (+parts[1]) * 60 + (+parts[2]);
    }

    function isPipSupported() {
        return 'documentPictureInPicture' in window;
    }

    function createPipButton(container) {
        if (!isPipSupported()) {
            return null;
        }

        const existingButton = container.querySelector('.pip-button');
        if (existingButton) {
            existingButton.remove();
        }

        const pipButton = document.createElement('button');
        pipButton.className = 'pip-button';
        pipButton.innerHTML = `
            <span class="pip-icon">${attIcon('float', '22px')}</span>
            <span class="pip-text">Float</span>
        `;

        pipButton.addEventListener('click', togglePictureInPicture);
        container.appendChild(pipButton);
        pipButton.style.display = 'flex';
        pipButton.style.alignItems = 'center';
        return pipButton;
    }

    // FLOAT (design: Attendance widget · revamped, B1 Floating window): an always-on-top window with one
    // borderless row, the mood face, the countdown and a thin progress rail; the browser draws the title
    // bar. The face closes it. As it narrows the label, then the rail, give way. Colours are the widget's
    // --att-* tokens, re-read every tick; off Attendance (the navbar chip's Float) the time and colours
    // come from ATCShell.js (ATC.worked, ATC.vars). It ticks on its own window's timer (a hidden tab's
    // frames and timers stall) and recalculates the widget itself while the tab is hidden.
    const ATT_PIP_VARS = ['panel', 'text', 'muted', 'accent', 'track', 'display', 'scheme', 'low', 'tense', 'void', 'up', 'run', 'home'];
    const ATT_PIP_CSS = `
        html, body { margin: 0; height: 100%; overflow: hidden; }
        body { background: var(--att-panel); color: var(--att-text); color-scheme: var(--att-scheme); font: 400 13px 'Sora', system-ui, sans-serif; }
        main { height: 100%; box-sizing: border-box; padding: 0 max(6px, 4vw); display: flex; align-items: center; justify-content: center; gap: max(6px, 3vw); }
        .mood { width: clamp(24px, 58vh, 48px); aspect-ratio: 1; flex-shrink: 0; box-sizing: border-box; border: 0; padding: 0; border-radius: 50%; display: flex; align-items: center; justify-content: center;
            background: color-mix(in srgb, var(--tone) 14%, transparent); cursor: pointer; transition: background-color .15s; }
        .mood:hover { background: color-mix(in srgb, var(--tone) 26%, transparent); }
        .mood:empty { display: none; }
        .mood svg { animation: moodIn 260ms cubic-bezier(.2, .8, .2, 1) both; } .mood svg[data-icon^="clown"] { width: 100%; height: 100%; }
        @keyframes moodIn { from { opacity: 0; transform: scale(.85); } }
        .txt { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
        .time { font: 700 clamp(18px, min(11.5vw, 42vh), 44px)/1 var(--att-display); font-variant-numeric: tabular-nums; white-space: nowrap; }
        .label { font-size: clamp(8px, min(3.2vw, 12vh), 11px); font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: var(--att-muted); white-space: nowrap; }
        .quiet .label { font-size: clamp(10px, min(4.8vw, 15vh), 13px); font-weight: 500; letter-spacing: 0; text-transform: none; }
        .rail { width: max(6px, 1.6vw); height: clamp(24px, 62vh, 72px); flex-shrink: 0; border-radius: 99px; background: var(--att-track); display: flex; align-items: flex-end; overflow: hidden; }
        .rail i { width: 100%; background: var(--fill); transition: height .6s ease; }
        @media (max-width: 230px) { .label { display: none; } }
        @media (max-width: 170px) { .rail { display: none; } }
        .biz * { animation: none !important; transition: none !important; }`;

    async function togglePictureInPicture() {
        if (isPipActive && pipWindow && !pipWindow.closed) return pipWindow.close();
        const panel = () => document.getElementById('total-time-summary');
        if (!panel() && !(ATC.worked && ATC.vars)) return;
        try {
            const w = pipWindow = await documentPictureInPicture.requestWindow({ width: 240, height: 80 });
            const doc = w.document, b = doc.body, q = sel => doc.querySelector(sel);
            isPipActive = true;
            doc.title = 'Time until freedom';
            doc.head.innerHTML = `<meta name="color-scheme" content="light dark"><style>@import url('https://fonts.googleapis.com/css2?family=Sora:wght@400;700&family=Chakra+Petch:wght@700&family=Oxanium:wght@700&display=swap');${ATT_PIP_CSS}</style>`;
            b.innerHTML = '<main><button type="button" class="mood" title="Close the floating window" aria-label="Close the floating window"></button><span class="txt"><span class="time"></span><span class="label"></span></span>' +
                '<span class="rail" role="progressbar" aria-label="Shift progress" aria-valuemin="0" aria-valuemax="100"><i></i></span></main>';
            q('.mood').onclick = () => w.close();
            let face = null;
            const tick = () => {
                const host = panel(), v = !host && ATC.vars && ATC.vars();
                if (host && document.hidden) insertAndCalculate();
                if (host && !host.querySelector('.pip-placeholder')) showPipPlaceholder(host); // a full re-render wiped it
                const cs = host && getComputedStyle(host), shift = getShiftSeconds(), worked = Math.max(0, host ? lastTotalWorkedTime : Math.floor((ATC.worked && ATC.worked()) || 0)), left = shift - worked;
                const m = attMood(worked, shift), pct = Math.round(Math.min(1, worked / shift) * 100), id = userPreferences.emojiSet === 'none' ? 'calendar' : m.id;
                ATT_PIP_VARS.forEach(k => b.style.setProperty('--att-' + k, cs ? cs.getPropertyValue('--att-' + k) : (v && v[k]) || ''));
                b.style.setProperty('--tone', `var(--att-${m.tone})`); b.classList.toggle('biz', host ? host.classList.contains('biz-theme') : userPreferences.displayTheme === 'business'); b.classList.toggle('quiet', /^(glassmorphic|business)$/.test(userPreferences.displayTheme));
                b.style.setProperty('--fill', m.kind === 'shift' ? 'var(--att-accent)' : 'var(--tone)');
                if (id !== face) q('.mood').innerHTML = (face = id) && attIcon(id, '68%');
                q('.time').textContent = (left < 0 ? '+' : '') + secondsToHHMMSS(Math.abs(left));
                q('.label').textContent = { shift: 'Until freedom', run: 'Freedom reached', home: 'Overstayed' }[m.kind];
                q('.rail i').style.height = pct + '%';
                q('.rail').setAttribute('aria-valuenow', pct);
            };
            tick();
            const timer = w.setInterval(tick, 1000);
            w.addEventListener('pagehide', () => { w.clearInterval(timer); isPipActive = false; pipWindow = null; if (panel()) hidePipPlaceholder(panel()); });
        } catch (error) {
            console.error('Failed to open the floating window:', error);
            isPipActive = false;
        }
    }

    // While the timer floats the widget shows only this card; "Bring it back" closes the float.
    function showPipPlaceholder(container) {
        for (const c of container.children) c.classList.add('pip-hidden');
        container.insertAdjacentHTML('beforeend', `<section class="pip-placeholder" aria-label="Floating window active">
            <span class="pip-ph-disc">${attIcon('u-float', 36)}</span>
            <span class="pip-ph-title">Floating window active</span>
            <span class="pip-ph-desc">Your attendance summary is in the floating window and stays on top while you work.</span>
            <button type="button" class="pip-ph-back">${attIcon('u-back', 20)}Bring it back</button></section>`);
        container.querySelector('.pip-ph-back').onclick = () => pipWindow && pipWindow.close();
    }

    function hidePipPlaceholder(container) {
        container.querySelector('.pip-placeholder')?.remove();
        for (const c of container.children) c.classList.remove('pip-hidden');
    }

    function shouldPreserveGamePanel() {
        return featuresInitialized;
    }

    // WORKSPACE (design: Attendance widget · workspace layout). One model of the day feeds both the
    // full render and the per-second update, so the two can never disagree.
    const ATT_MOOD_NAME = { sweat: 'Sweating', yawn: 'Yawning', smile: 'Slight smile', blush: 'Smiling', grin: 'Grinning', run: 'Run for it' };
    const moodName = id => ATT_MOOD_NAME[id] || id.charAt(0).toUpperCase() + id.slice(1);
    const hhmm = s => secondsToHHMMSS(((Math.round(s) % 86400) + 86400) % 86400).slice(0, 5);
    function wsModel(worked, list, today) {
        const shift = getShiftSeconds(), H = Math.round(shift / 3600), m = attMood(worked, shift), left = shift - worked, kind = m.kind;
        // Wall-clock seconds from the first check-in; a session past midnight counts on from it.
        const now0 = timeToSeconds(formatTime(today)), inAt = list.length ? timeToSeconds(list[0].checkIn) : now0 - worked;
        const at = t => { const s = timeToSeconds(t); return s < inAt ? s + 86400 : s; }, now = now0 < inAt ? now0 + 86400 : now0;
        const live = !!list.length && list[list.length - 1].checkOut === 'Current';
        let brk = 0;
        list.forEach((v, i) => { const g = i ? at(v.checkIn) - at(list[i - 1].checkOut) : 0; if (g > 0 && g < 21600) brk += g; });
        // Shift end moves with breaks: the projected completion, or check-in + breaks + shift once done.
        const end = left > 0 ? now + left : inAt + brk + shift;
        // The timeline: an hour either side of the shift.
        const t0 = Math.floor(inAt / 3600) - 1, t1 = Math.ceil(Math.max(end, now) / 3600) + 1, span = (t1 - t0) * 3600;
        const x = s => (Math.max(0, Math.min(1, (s - t0 * 3600) / span)) * 100).toFixed(1) + '%';
        const pct = Math.round(Math.min(1, worked / shift) * 100), per = (end - inAt) / m.lad.length, hide = userPreferences.emojiSet === 'none';
        const name = (SHIFT_DURATIONS.find(d => d[0] === userPreferences.shiftDuration) || [0, 'Standard'])[1];
        const slot = (id, k) => { const now = k === m.i && kind === 'shift';
            return `<span class="ws-slot${now ? ' is-now' : k < m.i ? ' is-past' : ''}" style="--x: ${x(inAt + (k + 0.5) * per)}" title="${moodName(id)} · ${hhmm(inAt + k * per)}–${hhmm(inAt + (k + 1) * per)}">${attIcon(id, now ? '24px' : '18px')}</span>`; };
        const r = {
            key: (hide ? 'calendar' : m.id) + '|' + m.i + '|' + H, mood: hide ? 'calendar' : m.id, pct,
            vars: `--ws-tone: var(--att-${m.tone}); --ws-fill: ${kind === 'shift' ? 'var(--att-accent)' : 'var(--ws-tone)'}; --ws-dot: ${!live ? 'var(--att-muted)' : kind === 'shift' ? 'var(--att-ok)' : 'var(--ws-tone)'}`,
            lineOff: `${H}h ${name} shift · ` + (list.length ? 'check-in ' + list[0].checkIn : 'not checked in yet'),
            sessions: list.length + (list.length === 1 ? ' session' : ' sessions'), multi: list.length > 1,
            line: `${H}h ${name} shift · ` + (kind === 'shift' ? `hour ${Math.min(H, Math.floor(worked / 3600) + 1)} of ${H} · ${moodName(m.id)}` : kind === 'run' ? 'done · run for it' : 'over · go home'),
            freeK: kind === 'shift' ? 'Time until freedom' : kind === 'run' ? 'Freedom reached' : 'Overstayed by',
            freeV: (left < 0 ? '+' : '') + secondsToHHMMSS(Math.abs(left)),
            outAt: formatTime12Hour(new Date(today.getTime() + left * 1000)),
            status: live ? (kind === 'shift' ? 'Checked in · on shift' : kind === 'run' ? 'Shift complete' : 'Overstaying')
                : !list.length ? 'Not checked in' : kind === 'shift' ? 'Checked out' : 'Shift complete',
            worked: secondsToHHMMSS(worked), brk: secondsToHHMMSS(brk), target: `${H}h 00m · ${pct}%`,
            path: hide ? '' : m.lad.map(slot).join(''),
            bars: list.map(v => { const a = at(v.checkIn), b = v.checkOut === 'Current' ? now : at(v.checkOut); return [x(a), (Math.max(0, b - a) / span * 100).toFixed(1) + '%']; }),
            nowX: x(now), shiftX: `left: ${x(inAt)}; width: ${((end - inAt) / span * 100).toFixed(2)}%`,
            ticks: Array.from({ length: t1 - t0 + 1 }, (_, k) => { const h = (t0 + k + 24) % 24; return `<span style="left: ${x((t0 + k) * 3600)}">${h % 12 || 12}${h < 12 ? 'a' : 'p'}</span>`; }).join('')
        };
        r.spans = r.bars.map(([l, w]) => `<span class="ws-tl-work" style="left: ${l}; width: ${w}"></span>`).join('');
        r.pathKey = r.key + '|' + x(inAt) + x(end);
        return r;
    }

    // The per-second pass: writes only what changed, so hover states and animations survive.
    function wsUpdate(root, M) {
        const q = s => root.querySelector(s), each = (s, f) => root.querySelectorAll(s).forEach(f), set = (el, v, p = 'textContent') => { if (el && el[p] !== v) el[p] = v; };
        if (root.dataset.wsVars !== M.vars) { root.dataset.wsVars = M.vars; M.vars.split('; ').forEach(d => { const i = d.indexOf(': '); root.style.setProperty(d.slice(0, i), d.slice(i + 2)); }); }
        if (root.dataset.wsKey !== M.key) { root.dataset.wsKey = M.key; set(q('.emoji-display'), moodHtml(M.mood), 'innerHTML'); }
        if (root.dataset.wsPath !== M.pathKey) { root.dataset.wsPath = M.pathKey; set(q('.ws-path'), M.path, 'innerHTML'); }
        [['[data-ws="line-off"]', M.lineOff], ['[data-ws="sessions"]', M.sessions], ['[data-ws="worked"]', M.worked], ['[data-ws="freek"]', M.freeK], ['#remaining-time', M.freeV], ['#completion-time', M.outAt], ['[data-ws="line"]', M.line], ['[data-ws="status"]', M.status],
            ['#total-worked-time', M.worked], ['[data-ws="break"]', M.brk], ['[data-ws="target"]', M.target], ['#rt-day-total', M.worked + ' / ' + secondsToHHMMSS(getShiftSeconds())]]
            .forEach(([s, v]) => each(s, el => set(el, v)));
        each('[data-ws="spans"]', el => { if (el.children.length !== M.bars.length) { el.innerHTML = M.spans; return; }
            M.bars.forEach(([l, w], i) => { const s = el.children[i].style; if (s.left !== l) s.left = l; if (s.width !== w) s.width = w; }); });
        each('.ws-tl-ticks', el => set(el, M.ticks, 'innerHTML'));
        each('.ws-tl-shift', el => { if (el.getAttribute('style') !== M.shiftX) el.setAttribute('style', M.shiftX); });
        each('.ws-tl-now', el => { if (el.style.left !== M.nowX) el.style.left = M.nowX; });
        each('.ws-total-row', el => el.classList.toggle('is-multi', M.multi));
        const rw = q('.ws-rewards'), rk = xpSystemReady ? [userXP.level, userXP.currentXP, userXP.consecutiveDays, userXP.achievements.length].join() : '';
        if (rw && rk && rw.dataset.k !== rk) { rw.dataset.k = rk; rw.innerHTML = wsRewardsHtml(); }
        const fill = q('.progress-fill'), bar = q('.progress-bar');
        if (fill && fill.style.width !== M.pct + '%') {
            fill.style.width = M.pct + '%';
            // The Cyberpunk playhead reads this off the track, so it moves in the same frame as the fill.
            bar.style.setProperty('--rt-progress', M.pct + '%');
            bar.setAttribute('aria-valuenow', M.pct);
        }
    }

    // Players ranked on one board, best first.
    function lbRanked(game, mode) {
        return leaderboardData.map(p => ({ p, v: lbBoardValue(p, game, mode) })).filter(r => r.v > 0).sort((a, b) => (lbLower(game, mode) ? a.v - b.v : b.v - a.v));
    }

    // THE LEADERBOARD (left column; it replaced the Leaderboard tab): the team by total XP. Each game's
    // own board stays behind its score button. A row's hover, focus or press shows the player's
    // achievements. Runs every tick, but writes only when its markup changes, so a scroll or an open
    // popover survives.
    function renderMiniBoard() {
        const box = document.querySelector('#total-time-summary .ws-board');
        if (!box) return;
        const attr = v => escapeHtml(String(v)).replace(/"/g, '&quot;');
        const html = !lbRegistered
            ? `<div class="ws-join"><span>Join to see where you rank with your team. Your level, XP and game scores are shared.</span>
                <input id="lb-name-input" class="ws-join-in" type="text" placeholder="Display name" maxlength="20" aria-label="Display name">
                <button type="button" class="lb-register-btn desk-primary" onclick="window.lbRegister()">Join the leaderboard</button>
                <button type="button" class="ws-rcv-link" onclick="window.atcAccountDialog('login')">Already on the leaderboard? Log in</button></div>`
            : leaderboardData.map(p => ({ p, v: p.totalXP || 0 })).sort((a, b) => b.v - a.v).map((r, i) => {
                const me = r.p.clientId === lbClientId, name = String(r.p.displayName || '') + (me ? ' (you)' : '');
                const keys = (Array.isArray(r.p.achievements) ? r.p.achievements : []).filter(k => ACHIEVEMENTS[k]).join(',');
                return `<button type="button" class="ws-row${me ? ' is-me' : ''}" data-ach-name="${attr(name)}" data-ach-keys="${keys}" aria-label="${attr(name + ', rank ' + (i + 1) + ', ' + r.v.toLocaleString())}"><i>${i + 1}</i><em>${escapeHtml(lbInitials(r.p.displayName))}</em><span>${escapeHtml(name)} <small>· ${levelTitle(r.p.level)}</small></span><b>${r.v.toLocaleString()}</b></button>`;
            }).join('') || `<div class="ws-board-empty">${lbFetching ? 'Loading the board…' : 'No scores on this board yet.'}</div>`;
        const list = box.querySelector('.ws-board-rows'), sync = box.querySelector('.ws-board-sync:not(.ws-board-rcv):not(.ws-board-out)'), rcv = box.querySelector('.ws-board-rcv'), out = box.querySelector('.ws-board-out');
        if (sync) sync.hidden = !lbRegistered;
        if (out) out.hidden = !lbRegistered;
        if (rcv) {
            // The key: this account's password; a dot until one is set.
            const own = leaderboardData.find(p => p.clientId === lbClientId), bare = !!own && !own.login;
            rcv.hidden = !lbRegistered;
            rcv.classList.toggle('is-nudge', bare);
            const say = bare ? 'Set a password to log in anywhere' : 'Change password';
            if (rcv.title !== say) { rcv.title = say; rcv.setAttribute('aria-label', say); }
        }
        if (list.innerHTML !== html) { list.innerHTML = html; list.classList.toggle('is-long', list.children.length > 6); }
        const me = list.querySelector('.ws-row.is-me'), rank = me ? String(Array.prototype.indexOf.call(list.children, me)) : '';
        if (me && list.dataset.meRank !== rank) { list.dataset.meRank = rank; list.scrollTop = +rank * (list.children[0].offsetHeight + 2); }
    }

    // Game Mode off's foot: the streak, the level and its XP, the achievements.
    function wsRewardsHtml() {
        const need = calculateXPForNextLevel(userXP.level), total = Object.keys(ACHIEVEMENTS).filter(k => achOn(k, userXP.achievements)).length;
        return `<span class="ws-rw-streak">${attIcon('flame', '18px')}${userXP.consecutiveDays}-day streak</span>
            <span class="ws-rw-xp"><b>Level ${userXP.level} · ${levelTitle(userXP.level)}</b><span role="progressbar" aria-label="XP to level ${userXP.level + 1}" aria-valuemin="0" aria-valuemax="${need}" aria-valuenow="${userXP.currentXP}"><i style="width: ${Math.min(100, userXP.currentXP / need * 100).toFixed(1)}%"></i></span><em>${userXP.currentXP.toLocaleString()} / ${need.toLocaleString()} XP</em></span>
            <span class="ws-rw-ach">${userXP.achievements.filter(k => ACHIEVEMENTS[k]).length}/${total} achievements</span>`;
    }

    function renderFullContent(totalTimeDiv, totalWorkedTime, checkInOutList, today, day) {
        const M = wsModel(totalWorkedTime, checkInOutList, today), progress = M.pct;
        const shiftCode = userPreferences.shiftDuration === 'auto' ? Math.round(getShiftSeconds() / 360) / 10 + 'H' : String(userPreferences.shiftDuration || '8h').toUpperCase();

        // Header: the mood (a click toggles Game Mode), the title and the day's one line, then the
        // control bar (Settings, About, Float). .rt-sweep and .rt-subcode are Cyberpunk-only chrome,
        // hidden by .attendance-summary:not(.retro-theme) in the theme block; .rt-subcode stays a
        // direct child of .summary-header.
        const headerHTML = `
            <div class="rt-sweep" aria-hidden="true"></div>
            <header class="summary-header ws-head">
                <div class="emoji-display" id="game-mode-emoji-toggle" role="button" tabindex="0" title="Game Mode ON — click to turn off">${moodHtml(M.mood)}</div>
                <div class="ws-title"><h2 class="summary-title">Attendance Summary</h2><span class="ws-sub"><span class="ws-line-on" data-ws="line">${M.line}</span><span class="ws-line-off" data-ws="line-off">${M.lineOff}</span></span></div>
                <span class="rt-subcode" aria-hidden="true">// SHIFT.${shiftCode}</span>
                <div class="bottom-control-bar"></div>
            </header>
        `;

        // Caption and tfoot go INSIDE the table: the theme draws .modern-table as one clipped plate,
        // so a sibling div would sit outside it. Both keep TABLE display and hold an inner row that
        // does the flex layout — display:flex on a caption or a colspan td stops it being a proper
        // table child, so the browser wraps it in an anonymous cell, narrowing the caption and
        // dropping the colspan. Neither fails loudly.
        let tableHTML = `
            <table class="modern-table">
                <caption class="rt-sec" aria-hidden="true">
                    <span class="rt-sec-row">
                        <span class="rt-sec-glyph"></span>
                        <span class="rt-sec-name">Punch Log</span>
                        <span class="rt-sec-fill"></span>
                        <span class="rt-sec-meta">${checkInOutList.length} SESSIONS &middot; TGT ${shiftCode}</span>
                    </span>
                </caption>
                <thead>
                    <tr>
                        <th>#</th>
                        <th>Check-in</th>
                        <th>Check-out</th>
                        <th>Worked</th>
                        <th>Break</th>
                    </tr>
                </thead>
                <tbody>
        `;

        checkInOutList.forEach((item, index) => {
            let durationDifference = '';
            let isSixHourGap = false;

            if (index > 0) {
                const prevItem = checkInOutList[index - 1];
                durationDifference = calculateTimeDifference(prevItem.checkOut, item.checkIn);
                if (durationDifference >= 21600) {
                    isSixHourGap = true;
                }
                durationDifference = secondsToHHMMSS(durationDifference);
            }

            if (isSixHourGap) {
                tableHTML += `
                    <tr>
                        <td colspan="5" class="gap-warning">
                            ${attIcon('warn')} 6+ Hour Gap Detected (not added in total time)
                        </td>
                    </tr>
                `;
            }

            const isLastRow = index === checkInOutList.length - 1;
            const isCurrentSession = item.checkOut === 'Current';
            const workedTimeCellId = (isLastRow && isCurrentSession) ? ' id="current-worked-time"' : '';

            tableHTML += `
                <tr class="${isCurrentSession ? 'rt-active' : ''}">
                    <td>${index + 1}</td>
                    <td>${item.checkIn}</td>
                    <td${isCurrentSession ? ' class="ws-out-live"' : ''}>${isCurrentSession ? '<span>Current</span><b>On shift</b>' : item.checkOut}</td>
                    <td${workedTimeCellId}>${item.workedTime}</td>
                    <td>${durationDifference || '—'}</td>
                </tr>
            `;
        });

        tableHTML += `</tbody>
            <tfoot>
                <tr class="ws-total-row${checkInOutList.length > 1 ? ' is-multi' : ''}"><td></td><td>Day total</td><td></td><td data-ws="worked">${secondsToHHMMSS(totalWorkedTime)}</td><td data-ws="break"></td></tr>
                <tr>
                    <td class="rt-tbl-foot" colspan="5">
                        <span class="rt-foot-row">
                            <span>Day Total</span>
                            <span id="rt-day-total">${secondsToHHMMSS(totalWorkedTime)} / ${secondsToHHMMSS(getShiftSeconds())}</span>
                        </span>
                    </td>
                </tr>
            </tfoot>
        </table>`;

        // HOUR RULER — labels the day meter with wall-clock hours, derived from the first check-in
        // and the shift length. Check-in strings are 24h HH:MM:SS, the same form
        // calculateTimeDifference() hands to Date, so timeToSeconds() reads them directly.
        // With an empty list there is nothing to anchor to, so the ruler is omitted, not guessed.
        const shiftHours = Math.max(1, Math.round(getShiftSeconds() / 3600));
        let rulerHTML = '';
        if (checkInOutList.length) {
            const startHour = Math.floor(timeToSeconds(checkInOutList[0].checkIn) / 3600);
            let marks = '';
            for (let h = 0; h <= shiftHours; h++) {
                marks += '<span>' + String((startHour + h) % 24).padStart(2, '0') + '</span>';
            }
            rulerHTML = `<div class="rt-ruler" aria-hidden="true">${marks}</div>`;
        }
        const progressBarHTML = `
            <div class="rt-hud-rail" aria-hidden="true">
                <span class="rt-code is-block">SHIFT ${shiftCode}</span>
                <span class="rt-code">LOAD ${Math.round(progress)}%</span>
                <span class="rt-hazard-strip"></span>
                <span class="rt-ticks"></span>
                <span class="rt-code is-live">&#9679; LIVE</span>
                <span class="rt-code">BUILD ${BUILD_LABEL}</span>
            </div>
            ${rulerHTML}
            <!-- --rt-progress duplicates the fill width as a custom property.
                 The Cyberpunk playhead is drawn on the TRACK rather than the
                 fill (the fill has to clip its own highlight sweep, and the
                 playhead has to overhang), so the track needs to know the
                 percentage too. Unused by every other theme. -->
            <div class="progress-bar" role="progressbar" aria-label="Shift progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}" style="--rt-progress: ${progress}%">
                <div class="progress-fill" style="width: ${progress}%"></div>
            </div>
        `;

        const totalTimeFormatted = M.worked, remainingTimeFormatted = M.freeV;
        // The day on a timeline: the shift, each session, now. Game Mode off shows it in the time card.
        const tlHTML = cls => `<div class="ws-tl ${cls}" aria-label="Day timeline"><div class="ws-tl-bar"><span class="ws-tl-shift" style="${M.shiftX}"></span><span data-ws="spans">${M.spans}</span><span class="ws-tl-now" style="left: ${M.nowX}"></span></div><div class="ws-tl-ticks">${M.ticks}</div></div>`;
        // The time card: what is left (or how far over), when the shift ends, the mood path and the bar.
        const timeCardHTML = `
            <section class="ws-card ws-time" aria-label="Time">
                <span class="rt-live" aria-hidden="true">&#9679; LIVE</span>
                <div class="ws-time-top">
                    <div class="ws-free"><span class="ws-k" data-ws="freek">${M.freeK}</span><span id="remaining-time" class="ws-big">${M.freeV}</span></div>
                    <div class="ws-at">Complete at<b id="completion-time">${M.outAt}</b></div>
                </div>
                <div class="ws-path" aria-label="Mood path">${M.path}</div>
                <div class="ws-bar">${progressBarHTML}</div>
                ${tlHTML('is-time')}
            </section>
        `;
        // Today's attendance: status, the sessions on a timeline, the punch log, the totals.
        const dayCardHTML = `
            <section class="ws-card ws-day" aria-label="Today's attendance">
                <div class="ws-day-head">Today's attendance<span class="ws-pill"><i></i><span data-ws="status">${M.status}</span></span><span class="ws-sessions" data-ws="sessions">${M.sessions}</span></div>
                ${tlHTML('is-day')}
                ${tableHTML}
                <span class="ws-hint">Punch out for a break and it appears here as a new session.</span>
                <div class="ws-totals">
                    <div class="ws-tot">Worked today<b id="total-worked-time">${M.worked}</b></div>
                    <div class="ws-tot">Break<b data-ws="break">${M.brk}</b></div>
                    <div class="ws-tot is-target">Target<b data-ws="target">${M.target}</b></div>
                </div>
            </section>
        `;

        // Left panel: the games, then the board for the open one
        // A game's header button, which opens its board: this run / best and a trophy, or the best
        // (wins) alone when there is no run figure.
        const gameScoreBtn = (g, best, cur, blank = '0', hidden) =>
            `<button id="${g}-lb-btn" class="game-score-btn"${hidden ? ' style="display: none;"' : ''} onclick="window.openGameLeaderboard('${g}')">` +
            (cur ? `<span class="gsb-score" id="${cur}">${blank}</span><span class="gsb-sep">/</span>` : '') +
            `<span class="gsb-best" id="${best}">${blank}</span><span class="gsb-trophy">${attIcon('trophy')}</span></button>`;
        const leftPanelHTML = `
            <div class="left-panel">
                <div class="snake-game-container">
                    <div class="game-switcher">
                        <button id="game-switch-snake" class="game-switch-btn active" onclick="window.switchGame('snake')" title="Snake Game">${attIcon('g-snake')}</button>
                        <button id="game-switch-typist" class="game-switch-btn" onclick="window.switchGame('typist')" title="Keystorm">${attIcon('g-typist')}</button>
                        <button id="game-switch-tetris" class="game-switch-btn" onclick="window.switchGame('tetris')" title="Tetris">${attIcon('g-tetris')}</button>
                        <button id="game-switch-aim" class="game-switch-btn" onclick="window.switchGame('aim')" title="Shooting Range">${attIcon('g-aim')}</button>
                        <button id="game-switch-breakout" class="game-switch-btn" onclick="window.switchGame('breakout')" title="Breakout">${attIcon('g-breakout')}</button>
                        <button id="game-switch-pool" class="game-switch-btn" onclick="window.switchGame('pool')" title="8-Ball Pool">${attIcon('g-pool')}</button>
                        <button id="game-switch-ludo" class="game-switch-btn" onclick="window.switchGame('ludo')" title="Ludo">${attIcon('g-ludo')}</button>
                        <button id="game-switch-prayer" class="game-switch-btn" onclick="window.switchGame('prayer')" title="Prayer Counter">${attIcon('g-tasbih')}</button>
                    </div>

                    <div class="snake-game-header">
                        <span id="game-title" class="snake-game-title">${attIcon('g-snake')} Snake</span>
                        <div id="snake-scoreboard" class="snake-scoreboard">
                            <span id="snake-mode-chip" class="snake-score snake-mode-chip">${attIcon('walled')} Walled</span>
                            ${gameScoreBtn('snake', 'snake-high-score', 'snake-current-score')}
                        </div>
                        <div id="typist-scoreboard" class="snake-scoreboard" style="display: none;">
                            ${gameScoreBtn('typist', 'typist-high-score', 'typist-current-score')}
                        </div>
                        <div id="tetris-scoreboard" class="snake-scoreboard" style="display: none;">
                            <span class="snake-score gsb-aside">Ln <span id="tetris-lines">0</span> · Lv <span id="tetris-level">1</span></span>
                            ${gameScoreBtn('tetris', 'tetris-high-score', 'tetris-score')}
                        </div>
                        <div id="aim-scoreboard" class="snake-scoreboard" style="display: none;">
                            ${gameScoreBtn('aim', 'aim-high-score', 'aim-current-score')}
                        </div>
                        <div id="breakout-scoreboard" class="snake-scoreboard" style="display: none;">
                            <span class="snake-score gsb-aside">Lv <span id="breakout-level">1</span></span>
                            <span id="breakout-lives" class="snake-score gsb-aside">${attIcon('heart')}${attIcon('heart')}${attIcon('heart')}</span>
                            ${gameScoreBtn('breakout', 'breakout-hiscore', 'breakout-score')}
                        </div>
                        <div id="pool-scoreboard" class="snake-scoreboard" style="display: none;">
                            ${gameScoreBtn('pool', 'pool-wins')}
                            ${gameScoreBtn('snooker', 'snooker-wins', null, '0', true)}
                            ${gameScoreBtn('nine', 'nine-wins', null, '0', true)}
                            ${gameScoreBtn('quick', 'quick-wins', null, '0', true)}
                        </div>
                        <div id="ludo-scoreboard" class="snake-scoreboard" style="display: none;">
                            <span class="snake-score gsb-aside" id="ludo-tier-label">${attIcon('normal')} normal</span>
                            <span class="snake-score gsb-aside" id="ludo-home-label">${attIcon('home')} 0/4</span>
                            <span class="snake-score gsb-aside" id="ludo-turn-label">Press Play</span>
                            ${gameScoreBtn('ludo', 'ludo-wins')}
                        </div>
                        <div id="prayer-scoreboard" class="snake-scoreboard" style="display: none;">
                            <span class="snake-score">${attIcon('g-tasbih')} Count: <span id="prayer-hdr-count">0</span></span>
                        </div>
                    </div>

                    <canvas id="snake-canvas" class="snake-canvas" width="368" height="368"></canvas>

                    <!-- Keystorm: initKeystorm() builds the panel in here (typist-dev/). -->
                    <div id="typist-root" class="typist-root" style="display: none;"></div>

                    <canvas id="tetris-canvas" class="snake-canvas" width="368" height="368" style="display:none;"></canvas>
                    <canvas id="breakout-canvas" class="snake-canvas" width="368" height="368" style="display:none; cursor:none;"></canvas>
                    <!-- 8-Ball Pool: ATCPool.js builds the cards, the table and the footer in here. -->
                    <div id="pool-root" class="pool-root" style="display:none;"></div>
                    <!-- Ludo: the board, its menu sheet, online reactions and buttons; ⛶ Max moves the lot. -->
                    <div id="ludo-root" class="ludo-root" style="display:none;">
                        <div class="ludo-stage">
                            <canvas id="ludo-canvas" width="344" height="416"></canvas>
                            <div id="ludo-sheet" class="ludo-sheet" role="dialog" aria-label="Ludo menu" style="display:none;"></div>
                        </div>
                        <div id="ludo-react" class="ludo-react" style="display:none;"></div>
                        <div id="ludo-controls" class="snake-controls">
                            <button class="snake-btn" id="ludo-mode-btn" onclick="window.openLudoMenuBtn()" title="Players, CPU level and online tables">${attIcon('swap')} Vs CPU</button>
                            <button class="snake-btn is-primary" onclick="window.startLudoGameBtn()">${attIcon('play')} Play</button>
                            <button class="snake-btn" onclick="window.resetLudoGameBtn()">${attIcon('reset')} Reset</button>
                            <button class="snake-btn" id="ludo-max-btn" onclick="window.toggleLudoMaximizeBtn()">⛶ Max</button>
                        </div>
                    </div>

                    <!-- The shooting range: ATCRange.js builds the panel in here (aim-dev/). -->
                    <div id="aim-root" class="aim-root" style="display: none;"></div>

                    <div id="prayer-panel" class="prayer-panel" style="display: none;">
                        <div class="prayer-screen">
                            <div class="prayer-label">TASBIH COUNTER</div>
                            <div id="prayer-count-display" class="prayer-digital">000000</div>
                            <div class="prayer-sublabel">tap +1 to count dhikr</div>
                        </div>
                        <button class="prayer-plus-btn" onclick="window.prayerIncrementBtn()">+1</button>
                        <button class="prayer-reset-btn" onclick="window.prayerResetBtn()" title="Reset counter" aria-label="Reset counter">${attIcon('reset')}</button>
                    </div>

                    <div id="snake-controls" class="snake-controls">
                        <button id="snake-mode-btn" class="snake-btn" onclick="window.cycleSnakeModeBtn()" title="Walls are lethal">${attIcon('walled')} Walled</button>
                        <button id="snake-play-btn" class="snake-btn is-primary" onclick="window.snakePlayPause()">${attIcon('play')} Play</button>
                        <button class="snake-btn" onclick="window.resetSnake()">${attIcon('reset')} Reset</button>
                        <button class="snake-btn is-icon" onclick="window.toggleSnakeSkinTrayBtn()" title="Snake skins" aria-label="Snake skins">${attIcon('f-skins')}</button>
                    </div>

                    <!-- Snake Skin Tray (rendered by renderSnakeSkinTray) -->
                    <div id="snake-skin-tray" class="snake-skin-tray" style="display:none;"></div>

                    <!-- Per-game leaderboard, shown over whichever board is active.
                         One element for all panels: only one game is ever visible. -->
                    <div id="game-lb-overlay" class="game-lb-overlay" style="display:none;"></div>

                    <div id="tetris-controls" class="snake-controls" style="display: none;">
                        <button class="snake-btn is-primary" onclick="window.startTetrisGameBtn()">${attIcon('play')} Play</button>
                        <button class="snake-btn" onclick="window.resetTetrisGameBtn()">${attIcon('reset')} Reset</button>
                    </div>

                    <div id="breakout-controls" class="snake-controls" style="display: none;">
                        <button class="snake-btn is-primary" onclick="window.startBreakoutGameBtn()">${attIcon('play')} Play</button>
                        <button class="snake-btn" onclick="window.resetBreakoutGameBtn()">${attIcon('reset')} Reset</button>
                    </div>

                    <!-- Pool has no controls row: its footer is part of the panel. -->
                    <div id="pool-controls" class="snake-controls" style="display: none;"></div>

                    <!-- Prayer Counter Controls (empty — interaction is on the panel itself) -->
                    <div id="prayer-controls" class="snake-controls" style="display: none;"></div>

                    <div id="snake-game-over" class="snake-game-over">
                        <h3>Game Over!</h3>
                        <p>Final Score: <span class="final-score">0</span></p>
                        <p class="snake-go-sub"></p>
                        <p>Auto restarting...</p>
                    </div>
                </div>


                <section class="ws-card ws-board" aria-label="Leaderboard">
                    <div class="ws-board-head"><span>${attIcon('g-board')} Leaderboard</span><span class="ws-board-tools"><span class="ws-board-sub" title="Total XP">XP</span><button type="button" class="ws-board-sync ws-board-rcv" onclick="window.atcAccountDialog()" title="Password" aria-label="Password" hidden><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="15" r="4"></circle><path d="M10.8 12.2L20 3M16 7l3 3M14 9l2 2"></path></svg></button><button type="button" class="ws-board-sync ws-board-out" onclick="window.atcAccountDialog('logout')" title="Log out" aria-label="Log out" hidden>${achSvg('M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9', 16, 2)}</button><button type="button" class="ws-board-sync" onclick="window.lbSync()" title="Sync and refresh" aria-label="Sync and refresh">${attIcon('f-cloud', '18px')}</button></span></div>
                    <div class="ws-board-rows"></div>
                </section>
            </div>
        `;

        // SYS TICKER. The run holds its text TWICE and the marquee travels exactly -50%, so the
        // loop point lands on the start of the second copy and the seam is invisible.
        // Every field is a real reading. Decorative in role, so aria-hidden and pointer-transparent.
        const tickerRun = [
            `${checkInOutList.length} SESSIONS LOGGED`,
            `WORKED ${totalTimeFormatted}`,
            `REMAINING ${remainingTimeFormatted}`,
            `TARGET ${shiftCode}`,
            `LOAD ${Math.round(progress)}%`,
            `BUILD ${BUILD_LABEL}`
        ].join(' &middot; ') + ' &middot; ';

        const tickerHTML = `
            <div class="rt-ticker" aria-hidden="true">
                <span class="rt-code is-block">SYS</span>
                <span class="rt-ticker-track">
                    <span class="rt-ticker-run">${tickerRun}${tickerRun}</span>
                </span>
                <span class="rt-code">${shiftCode} SHIFT</span>
            </div>
        `;

        // Centre panel. The ticker sits inside .main-attendance-content, not at the container edge:
        // Game Mode collapses .left-panel and .right-panel only, so anything that must survive it
        // has to live in the centre column.
        const mainContentHTML = `
            <div class="main-attendance-content ws-center" style="${M.vars}" data-ws-key="${M.key}">
                ${headerHTML}
                ${timeCardHTML}
                ${dayCardHTML}
                <div class="ws-rewards" aria-label="Rewards"></div>
                ${tickerHTML}
            </div>
        `;

        // Right panel: Work Rewards, then the desk card
        const rightPanelHTML = `
            <div class="right-panel">
                <!-- Work Rewards (AchEarned): the level, its bar, today's milestone, the streak, the totals, the earned row -->
                <section class="xpr ach-ui" aria-label="Work rewards">
                    <div class="xpr-head">
                        <span class="xpr-title">${attIcon('spark', '18px')}<span>Work Rewards</span></span>
                        <span class="xpr-level">Level&nbsp;<span id="xp-level">1</span></span>
                    </div>
                    <div class="xpr-progress">
                        <div id="xp-progress-bar" class="xpr-bar" role="progressbar" aria-label="XP to the next level" aria-valuemin="0" aria-valuemax="120" aria-valuenow="0">
                            <div id="xp-progress-fill" class="xpr-fill" style="width: 0%"></div>
                        </div>
                        <div class="xpr-info">
                            <span><span id="xp-current">0</span> XP</span>
                            <span><span id="xp-needed">120</span> XP to next level</span>
                        </div>
                    </div>
                    <div id="xp-next-milestone" class="xpr-row xpr-milestone" style="display: none;"></div><button type="button" id="xp-daily" class="xpr-row xp-tasks-b" popovertarget="xp-tasks" aria-haspopup="dialog"></button><div id="xp-tasks" class="xp-tasks" popover role="dialog" aria-label="Today's tasks"></div>
                    <div class="xpr-row xpr-streak">
                        <span class="xpr-flame">${attIcon('flame', '18px')}</span>
                        <span class="xpr-streak-n"><span id="xp-streak">0</span>-Day Streak</span>
                        <span class="xpr-muted">Best: <span id="xp-longest-streak">0</span></span>
                    </div>
                    <div class="xpr-stats">
                        <div class="xpr-stat">
                            <span class="xpr-stat-l">Total XP</span>
                            <span id="xp-total" class="xpr-stat-v">0</span>
                        </div>
                        <div class="xpr-stat">
                            <span class="xpr-stat-l">Today's Hours</span>
                            <span id="xp-today-hours" class="xpr-stat-v">0</span>
                        </div>
                    </div>
                    <div id="xp-achievements" class="xp-achievements"></div>
                </section>

                ${DESK_HTML}
            </div>
        `;

        // Check if we should preserve the game panel to prevent blinking
        const preserveGames = shouldPreserveGamePanel();
        const existingLeftPanel = totalTimeDiv.querySelector('.left-panel');

        if (preserveGames && existingLeftPanel) {
            // Games are running - only update center and right panels, leave games untouched
            const swap = (sel, html, after) => { const t = document.createElement('div'), old = totalTimeDiv.querySelector(sel); t.innerHTML = html.trim();
                if (old) old.replaceWith(t.firstElementChild); else if (after) after.after(t.firstElementChild); else totalTimeDiv.appendChild(t.firstElementChild); };
            swap('.main-attendance-content', mainContentHTML, existingLeftPanel);
            swap('.right-panel', rightPanelHTML);
        } else {
            // First render or games not initialized - build everything
            totalTimeDiv.innerHTML = leftPanelHTML + mainContentHTML + rightPanelHTML;
        }

        // A rebuilt right panel starts with an empty desk card; before the first init, initDesk() fills it.
        if (featuresInitialized) renderDesk();

        const _emojiToggle = totalTimeDiv.querySelector('#game-mode-emoji-toggle');
        if (_emojiToggle) {
            _emojiToggle.addEventListener('click', () => {
                if (!gamesOpen()) { atcAccountDialog('login'); return; }
                userPreferences.gameModeHidden = !userPreferences.gameModeHidden;
                savePreferences();
                applyGameMode();
                _emojiToggle.style.transition = 'transform 0.22s cubic-bezier(0.68,-0.55,0.27,1.55)';
                _emojiToggle.style.transform = 'scale(1.45) rotate(-12deg)';
                setTimeout(() => { _emojiToggle.style.transform = ''; }, 230);
            });
            _emojiToggle.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); _emojiToggle.click(); } });
        }

        const _mainContent = totalTimeDiv.querySelector('.main-attendance-content');
        const _target = _mainContent || totalTimeDiv;
        let _controlBar = _target.querySelector('.bottom-control-bar');
        if (!_controlBar) {
            _controlBar = document.createElement('div');
            _controlBar.className = 'bottom-control-bar';
            _target.appendChild(_controlBar);
        }
        _controlBar.innerHTML = ''; // repopulate fresh each render
        addSettingsButton(_controlBar);
        addDeveloperInfo(_controlBar);
        createPipButton(_controlBar);

        if (!featuresInitialized) {
            setTimeout(() => {
                initSnakeGame();
                initXPSystem();
                initDesk();
                initLeaderboard();
                checkGamesUnlock();
                setInterval(gamesOpen, 5000);
                tetrisHighScore = loadTetrisHighScore();

                awardXP(totalWorkedTime / 3600, day);

                document.addEventListener('keydown', (e) => {
                    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable || document.querySelector('#attendance-settings-modal.active')) return;
                    if (!gamesOpen()) return;

                    switch(e.key) {
                        case '1': window.switchGame('snake'); break;
                        case '2': window.switchGame('typist'); break;
                        case '3': window.switchGame('tetris'); break;
                        case '5': window.switchGame('aim'); break;
                        case '6': window.switchGame('breakout'); break;
                        case '7': window.switchGame('pool'); break;
                        case '9': window.switchGame('ludo'); break;
                        case 'p': case 'P':
                            if (currentGame === 'snake' && snakeGameRunning) pauseSnakeGame();
                            break;
                        case 'Escape':
                            switch(currentGame) {
                                case 'snake': resetSnakeGame(); break;
                                case 'tetris': resetTetrisGame(); break;
                                case 'breakout': resetBreakoutGame(); break;
                                case 'ludo': resetLudoGame(); break;
                            }
                            break;
                    }
                });

                document.addEventListener('wheel', (e) => {
                    const rail = e.target.closest && e.target.closest('#total-time-summary .game-switcher');
                    if (!rail || !e.deltaY || rail.scrollWidth <= rail.clientWidth) return;
                    rail.scrollLeft += e.deltaY;
                    e.preventDefault();
                }, { passive: false });

                featuresInitialized = true;
            }, 100);
        } else {
            awardXP(totalWorkedTime / 3600, day);
        }

        // Expose functions to window for onclick handlers
        window.snakePlayPause = () => {
            if (!snakeGameRunning) {
                startSnakeGame();
            } else {
                pauseSnakeGame();
            }
        };
        window.resetSnake = resetSnakeGame;
        window.cycleSnakeModeBtn = () => {
            cycleSnakeMode();
            updateSnakeModeButton();
            toggleSnakeSkinTray(false);
        };
        window.toggleSnakeSkinTrayBtn = () => toggleSnakeSkinTray();
        window.openGameLeaderboard = (game) => toggleGameLeaderboard(game);
        window.closeGameLeaderboard = () => toggleGameLeaderboard(gameLbOpen || currentGame, false);
        window.setGameLeaderboardMode = (mode) => {
            if (!gameLbOpen) return;
            const cfg = LB_BOARDS[gameLbOpen];
            if (!cfg || !cfg.modes || !cfg.modes[mode]) return;
            gameLbModeOverride = mode;
            renderGameLeaderboard(gameLbOpen);
        };
        window.setGameLeaderboardDim = (dim) => {
            if (!gameLbOpen || !LB_BOARDS[gameLbOpen] || !LB_BOARDS[gameLbOpen].dims) return;
            gameLbDimOverride = dim === '3d' ? '3d' : '2d';
            renderGameLeaderboard(gameLbOpen);
        };

        window.switchGame = (gameKey) => {
            switchToGame(gameKey);
            updateGameTitle(gameKey);
        };

        window.startTetrisGameBtn = () => { startTetrisGame(); };
        window.resetTetrisGameBtn = () => { resetTetrisGame(); };
        window.startBreakoutGameBtn = () => { startBreakoutGame(); };
        window.resetBreakoutGameBtn = () => { resetBreakoutGame(); };
        window.startLudoGameBtn = () => { startLudoGame(); };
        window.resetLudoGameBtn = () => { resetLudoGame(); };
        window.openLudoMenuBtn = () => { ludoMenuOpen(!ludoMenu.open); };
        window.toggleLudoMaximizeBtn = () => { toggleLudoMaximize(); };
        // Dice audit, for settling "is the CPU cheating?" with your own data:
        //   ludoDiceStats()  -> a table of every roll each colour has made
        //   ludoDiceReset()  -> start a fresh sample
        window.ludoDiceStats = () => {
            const s = ludoDiceStats();
            if (console.table) console.table(s); else console.log(s);
            return s;
        };
        window.ludoDiceReset = () => ludoDiceReset();
        window.prayerIncrementBtn = prayerIncrement;
        window.prayerResetBtn = prayerReset;
        // Game Mode lock: every game entry point on window does nothing while locked.
        ['snakePlayPause', 'resetSnake', 'cycleSnakeModeBtn', 'toggleSnakeSkinTrayBtn', 'switchGame',
            'startTetrisGameBtn', 'resetTetrisGameBtn', 'startBreakoutGameBtn', 'resetBreakoutGameBtn',
            'startLudoGameBtn', 'resetLudoGameBtn', 'openLudoMenuBtn', 'toggleLudoMaximizeBtn', 'prayerIncrementBtn', 'prayerResetBtn'].forEach(name => {
            const fn = window[name];
            if (typeof fn === 'function') window[name] = (...args) => (gamesOpen() ? fn(...args) : gamesLockedNotice());
        });

        // This player's board row from local state, ahead of the API's cached copy.
        const lbOwnEntry = () => ({
            level: userXP.level || 1, totalXP: userXP.totalXP || 0, totalWorkDays: userXP.totalWorkDays || 0,
            consecutiveDays: userXP.consecutiveDays || 0, longestStreak: userXP.longestStreak || 0,
            achievements: Array.isArray(userXP.achievements) ? userXP.achievements.slice() : [],
            gameBests: collectGameBests(), gameModeBests: collectGameModeBests()
        });
        window.lbRegister = async () => {
            if (!gamesOpen()) { showXPNotification('The leaderboard is part of Plus. Click the face at the top to activate it.', 'hourly', 'block'); return; }
            const input = document.getElementById('lb-name-input');
            const name = (input ? input.value : '').trim();
            if (!name || name.length < 2) {
                showXPNotification('Enter a display name (2+ chars)', 'hourly', 'warn');
                return;
            }
            const btn = document.querySelector('.lb-register-btn');
            if (btn) { btn.disabled = true; btn.innerHTML = attIcon('hourglass') + ' Joining...'; }
            const ok = await registerPlayer(name);
            if (ok) {
                await fetchLeaderboard();
                // Ensure own entry is visible immediately even if sync hasn't run
                if (leaderboardData.length === 0) {
                    leaderboardData = [Object.assign({ clientId: lbClientId, displayName: lbDisplayName }, lbOwnEntry(),
                        { joinedAt: new Date().toISOString().split('T')[0], lastSync: new Date().toISOString() })];
                }
                renderMiniBoard();
            } else if (btn) { btn.disabled = false; btn.innerHTML = attIcon('rocket') + ' Join Now'; }
        };
        // Restore and upload in one: the cloud's progress comes down, this browser's goes up.
        window.lbSync = async () => {
            showXPNotification('Syncing scores...', 'hourly', 'f-cloud');
            const st = await syncMyScore();
            await fetchLeaderboard();
            // Ensure local entry reflects latest localStorage scores (avoids stale API cache)
            const myEntry = leaderboardData.find(p => p.clientId === lbClientId);
            if (myEntry) Object.assign(myEntry, lbOwnEntry());
            renderMiniBoard();
            // A restore says so itself, and the refusals already said why.
            const say = { uploaded: ['Progress uploaded. The board catches up in about 30 seconds.', 'check'], current: ['Up to date with the cloud', 'check'],
                cooldown: ['Synced moments ago. The rest goes up in a couple of minutes.', 'hourglass'], noPlus: ['The leaderboard is part of Plus. Click the face at the top to activate it.', 'block'],
                busy: ['A sync is already running', 'hourglass'], failed: ['Could not reach the cloud. Try again.', 'cross'] }[st];
            if (say) showXPNotification(say[0], 'hourly', say[1]);
        };

        function updateGameTitle(gameKey) {
            const el = document.getElementById('game-title'), g = GAME_PANELS[gameKey];
            if (!el || !g) return;
            if (gameKey === 'pool' && gameMods.pool) gameMods.pool.title(el);
            else el.innerHTML = attIcon(g.icon) + ' ' + escapeHtml(gameTitle(gameKey));
        }

        renderMiniBoard();
    }

    function updateDynamicContent(totalWorkedTime, today, checkInOutList = [], day) {
        const award = () => awardXP(totalWorkedTime / 3600, day), play = besideGame(); if (play) later.push(award, renderMiniBoard); else award();
        const last = checkInOutList[checkInOutList.length - 1], cell = document.getElementById('current-worked-time');
        if (last && last.checkOut === 'Current' && cell && cell.textContent !== last.workedTime) cell.textContent = last.workedTime;
        const root = document.querySelector('#total-time-summary .ws-center');
        if (root) wsUpdate(root, wsModel(totalWorkedTime, checkInOutList, today));
        if (!play) renderMiniBoard();
    }

    // The tick's work still to do. Beside a game one piece a frame, right after its picture is drawn and laid out there, so that none waits for it. Else all of it, at once.
    const later = [], besideGame = () => !document.hidden && atcGamePlaying();
    function startUpdateLoop() {
        let lastUpdateTime = 0;

        function updateLoop(currentTime) {
            markTheme();
            if (currentTime - lastUpdateTime >= 1000 && !later.length) {
                const att = onAtt(), play = besideGame(), H = document.documentElement;
                later.push(() => { if (play !== H.classList.contains('atc-playing')) H.classList.toggle('atc-playing', play); if (play || atcCalmed.size) atcCalm(play); },
                    () => { if (att) { insertAndCalculate(); gameTick(); } },
                    () => { try { ATC.tick?.(att, play ? later : null); } catch (e) { ATC.tick = null; console.warn('ATCShell:', e); } });
                lastUpdateTime = currentTime;
            }
            if (later.length) { if (besideGame()) setTimeout(() => { const f = later.shift(); if (f) { f(); void document.body.offsetHeight; } }); else while (later.length) later.shift()(); }

            animationFrameId = requestAnimationFrame(updateLoop);
        }

        animationFrameId = requestAnimationFrame(updateLoop);
    }

    function stopUpdateLoop() {
        if (animationFrameId) {
            cancelAnimationFrame(animationFrameId);
            animationFrameId = null;
        }
    }

    // ATCShell.js bridge: read-only views of widget state; the shell adds tick/apply and follows displayTheme.
    Object.assign(ATC, { prefs: () => userPreferences, shift: getShiftSeconds, fmt: secondsToHHMMSS, att: () => ({ worked: lastTotalWorkedTime, live: lastAttLive }), onAtt, plus: gamesOpen, float: togglePictureInPicture, img: loadImageBlob, title: levelTitle, calc: insertAndCalculate, face: w => attMood(w, getShiftSeconds()).id, icon: attIcon });
    // A fresh browser off Attendance (no XP/leaderboard init there): take only the account's prefs from the gist, local wins as in applyPlayerRecordToLocal.
    async function prefsFromGist() {
        const prof = lsJSON('atc_lb_profile', null); if (!prof || !prof.registered || lsJSON('attendancePrefs', {}).displayTheme) return;
        const rec = (((await fetchRegistry()) || {}).players || []).find(p => p.clientId === prof.clientId), cp = rec && rec.userPreferences;
        if (cp && typeof cp === 'object') { const m = prefsMigrate({ ...cp, ...lgMove(cyMove(lsJSON('attendancePrefs', {}))) }); localStorage.setItem('attendancePrefs', JSON.stringify(m)); userPreferences = { ...userPreferences, ...m }; applyPreferences(); }
    }
    function loadShell() {
        const url = localStorage.getItem('atcShellUrl') || atcDir() + 'ATCShell.js?v=' + Date.now(); // never a cached shell under a newer widget
        fetch(url).then(r => r.ok ? r.text() : Promise.reject(r.status)).then(code => { new Function('ATC', code)(ATC); ATC.apply?.(); })
            .catch(e => console.warn('ATCShell:', e));
    }

    function boot() {
        loadPreferences();
        if (onAtt()) insertAndCalculate();
        // Delegated: the Attendance search button comes and goes with the route.
        document.addEventListener('click', e => { if (onAtt() && e.target.closest?.('.gp-btn.gp-btn-primary')) setTimeout(insertAndCalculate, 500); });
        // Theme changed in another tab (or by the gist restore there): every open portal page follows.
        window.addEventListener('storage', e => { if (e.key === 'attendancePrefs') { loadPreferences(); applyPreferences(); } });
        loadShell();
        if (!onAtt()) prefsFromGist();
        startUpdateLoop();
    }
    if (document.readyState === 'complete') boot(); else window.addEventListener('load', boot);

    window.addEventListener('beforeunload', () => {
        stopUpdateLoop();
    });
})();