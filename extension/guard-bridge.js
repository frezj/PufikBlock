/*
 * Pufik Block, the other half of the tab guard. Runs in the extension's world:
 * reads settings, counts, and shows a notice when a block needs a decision.
 *
 * License: GPL-3.0
 */
(( ) => {
'use strict';

const api = globalThis.browser ?? globalThis.chrome;
if ( api?.storage?.local === undefined ) { return; }

const isTop = self === self.top;
const FRAME_MESSAGE = 'pufik-block-frame';

const topHost = (( ) => {
    const above = location.ancestorOrigins;
    const origin = isTop === false && above?.length > 0
        ? above[above.length-1]
        : document.baseURI;
    try { return new URL(isTop && location.hostname ? location.href : origin).hostname; } catch { }
    return '';
})();

let channel;
let count = 0;
const recent = [];

/******************************************************************************/
// Settings

const tellGuard = msg => {
    if ( channel === undefined ) { return; }
    document.dispatchEvent(new CustomEvent(`${channel}-in`, {
        detail: JSON.stringify(msg),
    }));
};

const isPaused = none => none.some(hn =>
    hn === 'all-urls' || hn === topHost || topHost.endsWith(`.${hn}`)
);

const syncSettings = async ( ) => {
    const bin = await api.storage.local.get([ 'filteringModeDetails', 'pufik.allow' ]);
    tellGuard({
        off: isPaused(bin.filteringModeDetails?.none ?? []),
        allow: bin['pufik.allow']?.[topHost] ?? [],
    });
};

const allowSite = async host => {
    const bin = await api.storage.local.get('pufik.allow');
    const allow = bin['pufik.allow'] ?? {};
    const list = new Set(allow[topHost]);
    list.add(host.split('.').slice(-2).join('.'));
    list.add(host);
    allow[topHost] = Array.from(list);
    await api.storage.local.set({ 'pufik.allow': allow });
};

let pending = 0;
let timer;
const addToTotal = ( ) => {
    pending += 1;
    clearTimeout(timer);
    timer = setTimeout(async ( ) => {
        const n = pending;
        pending = 0;
        const bin = await api.storage.local.get('pufik.total');
        api.storage.local.set({ 'pufik.total': (bin['pufik.total'] ?? 0) + n });
    }, 300);
};

/******************************************************************************/
// Notice

const texts = {
    ru: { tab: 'Не пустил вкладку', move: 'Остановил переход', open: 'Открыть' },
    sr: { tab: 'Zatvorio sam karticu', move: 'Zaustavio sam prelazak', open: 'Otvori' },
    en: { tab: 'Blocked a new tab', move: 'Stopped a redirect', open: 'Open' },
};
const lang = (api.i18n?.getUILanguage?.() ?? navigator.language).slice(0, 2);
const t = texts[lang] ?? texts.en;

let notice;
const hideNotice = ( ) => {
    clearTimeout(notice?.timer);
    notice?.root.remove();
    notice = undefined;
};

const showNotice = msg => {
    hideNotice();
    const make = (tag, css, text = '') => {
        const el = document.createElement(tag);
        el.style.cssText = css;
        el.textContent = text;
        return el;
    };
    const root = make('pufik-notice', 'all:initial !important;position:fixed !important;' +
        'left:0 !important;right:0 !important;z-index:2147483647 !important;' +
        'bottom:calc(16px + env(safe-area-inset-bottom)) !important;' +
        'display:flex !important;justify-content:center !important;' +
        'pointer-events:none !important;');
    const box = make('div', 'display:flex;align-items:center;gap:10px;max-width:92vw;' +
        'box-sizing:border-box;padding:8px 8px 8px 14px;border-radius:16px;' +
        'background:#3b2a20;color:#fff7ee;pointer-events:auto;' +
        'font:15px/1.3 -apple-system,system-ui,sans-serif;' +
        'box-shadow:0 6px 24px rgba(0,0,0,.35);');
    const text = make('div', 'min-width:0;overflow-wrap:anywhere;', `${t[msg.kind]}: ${msg.host}`);
    const button = make('button', 'all:unset;flex:none;cursor:pointer;min-height:44px;' +
        'padding:0 16px;border-radius:12px;background:#f0a35e;color:#2b1c12;' +
        'font:600 15px/44px -apple-system,system-ui,sans-serif;', t.open);
    button.setAttribute('role', 'button');
    button.addEventListener('click', ev => {
        if ( ev.isTrusted !== true ) { return; }
        hideNotice();
        allowSite(msg.host);
        if ( msg.kind === 'tab' ) {
            window.open(msg.url, '_blank', 'noopener');
        } else {
            tellGuard({ pass: msg.url });
            location.assign(msg.url);
        }
    });
    box.append(text, button);
    root.attachShadow({ mode: 'closed' }).append(box);
    (document.body ?? document.documentElement).append(root);
    notice = { root, timer: setTimeout(hideNotice, 7000) };
};

/******************************************************************************/
// Reports from the guard. Frames hand them over to the main page.

const onReport = msg => {
    if ( typeof msg?.host !== 'string' ) { return; }
    if ( msg.kind === 'count' ) {
        count += 1;
        if ( recent.includes(msg.host) === false ) { recent.unshift(msg.host); }
        recent.length = Math.min(recent.length, 5);
        return;
    }
    if ( msg.kind !== 'tab' && msg.kind !== 'move' ) { return; }
    if ( /^https?:\/\//.test(msg.url) ) { showNotice(msg); }
};

// A transparent frame over the whole page eats taps the same way a layer does
const dropGhostFrame = source => {
    for ( const frame of document.querySelectorAll('iframe') ) {
        if ( frame.contentWindow !== source ) { continue; }
        const r = frame.getBoundingClientRect();
        const covers = r.width * r.height / (innerWidth * innerHeight);
        const style = getComputedStyle(frame);
        const floats = style.position === 'fixed' || style.position === 'absolute';
        if ( floats && covers > 0.5 && parseFloat(style.opacity) < 0.1 ) {
            frame.style.setProperty('display', 'none', 'important');
        }
        return;
    }
};

if ( isTop ) {
    self.addEventListener('message', ev => {
        if ( ev.data !== FRAME_MESSAGE ) { return; }
        ev.stopImmediatePropagation();
        dropGhostFrame(ev.source);
    }, true);
    api.runtime.onMessage.addListener((msg, sender, reply) => {
        if ( msg?.what === 'pufik:report' ) { return onReport(msg.msg); }
        if ( msg?.what === 'pufik:status' ) { reply({ count, recent }); }
    });
}

/******************************************************************************/
// Meet the guard. Either script may start first.

const connect = ev => {
    if ( channel !== undefined || typeof ev.detail !== 'string' ) { return; }
    channel = ev.detail;
    document.addEventListener(`${channel}-out`, ev => {
        const msg = JSON.parse(ev.detail);
        if ( msg.kind === 'count' ) { addToTotal(); }
        if ( isTop ) { return onReport(msg); }
        // The page can fake a window message, so the report itself goes
        // through the extension (see relay.js)
        api.runtime.sendMessage({ what: 'pufik:frame', msg });
        self.top.postMessage(FRAME_MESSAGE, '*');
    });
    tellGuard({});
    syncSettings();
};
document.addEventListener('pufik-hello', connect, { once: true });
document.dispatchEvent(new CustomEvent('pufik-ask'));

api.storage.onChanged.addListener((changes, area) => {
    if ( area !== 'local' ) { return; }
    if ( changes.filteringModeDetails || changes['pufik.allow'] ) { syncSettings(); }
});

})();
