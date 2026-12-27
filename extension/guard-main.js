/*
 * Pufik Block, tab guard. Runs in the page's own world before any page script.
 *
 * Rule: a page may open a new tab only if it leads to the link you tapped.
 * Everything else is an ad until proven otherwise. No filter lists here, so it
 * also works on sites and ad domains nobody has seen yet.
 *
 * License: GPL-3.0
 */
(( ) => {
'use strict';

const W = window;
const D = document;
const isTop = W === W.top;

// Take native functions first, pages like to replace them.
const { apply } = Reflect;
const U = URL;
const nOpen = W.open;
const nClick = HTMLElement.prototype.click;
const nDispatch = EventTarget.prototype.dispatchEvent;
const nAdd = EventTarget.prototype.addEventListener;
const nPath = Event.prototype.composedPath;
const nPrevent = Event.prototype.preventDefault;
const nStop = Event.prototype.stopImmediatePropagation;
const nRect = Element.prototype.getBoundingClientRect;
const nFromPoint = Document.prototype.elementFromPoint;
const nStyle = W.getComputedStyle;
const nSetTimeout = W.setTimeout;
const nNow = Date.now;
const nCustomEvent = CustomEvent;
const nParse = JSON.parse;
const nStringify = JSON.stringify;
const getterOf = (proto, name) => Object.getOwnPropertyDescriptor(proto, name).get;
const aHref = getterOf(HTMLAnchorElement.prototype, 'href');
const areaHref = getterOf(HTMLAreaElement.prototype, 'href');
const fAction = getterOf(HTMLFormElement.prototype, 'action');

const on = (target, type, fn, opts = true) => apply(nAdd, target, [ type, fn, opts ]);

/******************************************************************************/
// State

let off = false;            // paused on this site
let shady = false;          // the page has already tried something dirty
let armedUntil = 0;         // a tab was just opened, watch for a tab-under
let lastPop = 0;            // last "back" press
let replaying = false;      // we click for the user
let gesture = null;
let passURL = '';           // the user agreed to go there
const allowed = new Set();  // sites the user allowed from here

const GESTURE_TTL = 3000;

/******************************************************************************/
// Hosts

// Login, payment and share windows. They need a real new window to work.
const FRIENDS = [
    'accounts.google.com', 'pay.google.com', 'appleid.apple.com', 'idmsa.apple.com',
    'login.microsoftonline.com', 'login.live.com', 'github.com', 'gitlab.com',
    'facebook.com', 'x.com', 'twitter.com', 'linkedin.com', 'discord.com',
    'id.twitch.tv', 'oauth.telegram.org', 'web.telegram.org',
    'id.vk.com', 'id.vk.ru', 'oauth.vk.com', 'oauth.vk.ru',
    'oauth.yandex.ru', 'passport.yandex.ru', 'connect.ok.ru', 'id.sber.ru',
    'esia.gosuslugi.ru', 'eid.gov.rs', 'paypal.com', 'checkout.stripe.com',
    'auth0.com', 'okta.com',
];
const isFriend = host => FRIENDS.some(d => host === d || host.endsWith(`.${d}`));

const SECOND_LEVEL = new Set([
    'ac', 'co', 'com', 'edu', 'gob', 'gov', 'in', 'msk', 'ne', 'net', 'or', 'org', 'spb',
]);
const siteOf = host => {
    if ( /^[\d.]+$/.test(host) || host.includes(':') ) { return host; }
    const parts = host.split('.');
    const n = parts.length > 2 &&
        parts[parts.length-1].length === 2 &&
        SECOND_LEVEL.has(parts[parts.length-2]) ? 3 : 2;
    return parts.slice(-n).join('.');
};
const parse = (href, base) => {
    try { return new U(href, base ?? D.baseURI); } catch { }
};
const isWeb = url => url.protocol === 'https:' || url.protocol === 'http:';
// The site in the address bar. A frame does not get to vouch for itself.
const here = ( ) => {
    const above = W.location.ancestorOrigins;
    const host = isTop === false && above?.length > 0
        ? parse(above[above.length-1])?.hostname ?? ''
        : W.location.hostname;
    return siteOf(host !== '' ? host : parse(D.baseURI)?.hostname ?? '');
};
const samePlace = (a, b) => a.origin === b.origin && a.pathname === b.pathname;

/******************************************************************************/
// Talking to guard-bridge.js, which has access to extension storage and shows
// the notice. The channel name is random and is given away only once, before
// the page gets a chance to run.

const channel = `p${W.crypto.randomUUID()}`;
let sealed = false;
const say = (type, detail) =>
    apply(nDispatch, D, [ new nCustomEvent(type, { detail }) ]);

on(D, 'pufik-ask', ( ) => {
    if ( sealed ) { return; }
    sealed = true;
    say('pufik-hello', channel);
});
on(D, `${channel}-in`, ev => {
    sealed = true;
    const msg = nParse(ev.detail);
    if ( typeof msg.off === 'boolean' ) { off = msg.off; }
    if ( Array.isArray(msg.allow) ) { msg.allow.forEach(site => allowed.add(site)); }
    if ( typeof msg.pass === 'string' ) { passURL = msg.pass; }
});
say('pufik-hello', channel);

/******************************************************************************/
// What did the user touch?

// By name, not by instanceof: an element made in a frame has other classes
const hrefOf = el => {
    try {
        if ( el.localName === 'area' ) { return apply(areaHref, el, []); }
        if ( el.localName !== 'a' ) { return ''; }
        return typeof el.href === 'string' ? apply(aHref, el, []) : el.href.baseVal;
    } catch { }
    return '';
};

const describeLink = el => {
    const href = hrefOf(el);
    if ( href === '' ) { return; }
    const url = parse(href);
    if ( url === undefined ) { return; }
    // "#" and "javascript:" links are just buttons
    const real = isWeb(url) &&
        (samePlace(url, W.location) && url.search === W.location.search) === false;
    return { el, href: url.href, url, real, site: isWeb(url) ? siteOf(url.hostname) : '' };
};

// An event does not show what is inside a closed shadow root, so remember them
const closedRoots = new WeakMap();
const nShadowFromPoint = ShadowRoot.prototype.elementFromPoint;
const nAttachShadow = Element.prototype.attachShadow;
Element.prototype.attachShadow = new Proxy(nAttachShadow, {
    apply(target, self, args) {
        const root = apply(target, self, args);
        if ( root.mode === 'closed' ) { closedRoots.set(self, root); }
        return root;
    },
});

const dig = (el, x, y) => {
    for ( let i = 0; i < 10 && closedRoots.has(el); i++ ) {
        const inner = apply(nShadowFromPoint, closedRoots.get(el), [ x, y ]);
        if ( inner === null || inner === el ) { break; }
        el = inner;
    }
    return el;
};

const pathOf = (ev, x, y) => {
    const path = apply(nPath, ev, []);
    const inner = [];
    let el = dig(path[0], x, y);
    while ( el instanceof Node && el !== path[0] ) {
        inner.push(el);
        el = el.parentNode ?? el.host;
    }
    return [ ...inner, ...path ];
};

const linkFrom = path => {
    for ( const node of path ) {
        if ( node instanceof Element === false ) { continue; }
        const link = describeLink(node);
        if ( link ) { return link; }
    }
};

const opensNewTab = el => {
    const target = (el.getAttribute('target') ??
        D.querySelector('base[target]')?.getAttribute('target') ?? '').toLowerCase();
    return target !== '' && /^_(self|parent|top)$/.test(target) === false;
};

const BUTTONS = 'a,button,input,select,textarea,label,summary,video,[onclick],' +
    '[role="button"],[role="link"],[role="menuitem"],[role="tab"],[role="option"]';

const isInteractive = target => {
    if ( target instanceof Element === false ) { return false; }
    if ( target.closest(BUTTONS) ) { return true; }
    if ( target === D.body || target === D.documentElement ) { return false; }
    return nStyle(target).cursor === 'pointer';
};

const coverage = el => {
    const r = apply(nRect, el, []);
    const w = Math.min(r.right, W.innerWidth) - Math.max(r.left, 0);
    const h = Math.min(r.bottom, W.innerHeight) - Math.max(r.top, 0);
    if ( w <= 0 || h <= 0 ) { return 0; }
    return w * h / (W.innerWidth * W.innerHeight);
};

const isInvisible = el => {
    let opacity = 1;
    for ( let e = el, i = 0; e && i < 5; e = e.parentElement, i++ ) {
        opacity *= parseFloat(nStyle(e).opacity);
    }
    return opacity < 0.1;
};

const MEDIA = 'img,svg,video,canvas,picture,object';

// An empty layer spread over the page to catch taps
const isGhostLayer = el => {
    if ( el instanceof HTMLElement === false ) { return false; }
    if ( el === D.body || el === D.documentElement ) { return false; }
    const { position } = nStyle(el);
    if ( position !== 'fixed' && position !== 'absolute' ) { return false; }
    if ( coverage(el) < 0.5 ) { return false; }
    return isInvisible(el) ||
        el.textContent.trim() === '' && el.querySelector(MEDIA) === null;
};

const alphaOf = color => {
    const m = /^rgba\(.*,\s*([\d.]+)\)$/.exec(color);
    return m ? parseFloat(m[1]) : color === 'transparent' ? 0 : 1;
};

// Icons are often drawn with a font, a mask or a background
const isPainted = el => {
    for ( const e of [ el, ...Array.from(el.querySelectorAll('*')).slice(0, 20) ] ) {
        if ( e.localName.includes('-') ) { return true; }
        for ( const pseudo of [ null, '::before', '::after' ] ) {
            const style = nStyle(e, pseudo);
            const { content } = style;
            if ( pseudo !== null ) {
                if ( content === 'none' || content === 'normal' ) { continue; }
                if ( content !== '""' && content !== "''" ) { return true; }
            }
            if ( style.backgroundImage !== 'none' ) { return true; }
            if ( (style.maskImage || style.webkitMaskImage || 'none') !== 'none' ) { return true; }
            if ( alphaOf(style.backgroundColor) > 0.05 ) { return true; }
            if ( parseFloat(style.borderTopWidth) > 0 && alphaOf(style.borderTopColor) > 0.05 ) { return true; }
        }
    }
    return false;
};

// A link you cannot see, put where you are going to tap
const isGhostLink = link => {
    if ( link.real === false || link.site === here() ) { return false; }
    const { el } = link;
    if ( isInvisible(el) ) { return true; }
    const style = nStyle(el);
    const covers = coverage(el);
    if ( covers > 0.6 && (style.position === 'fixed' || style.position === 'absolute') ) {
        return true;
    }
    if ( el instanceof SVGElement ) { return false; }
    if ( el.textContent.trim() !== '' ) { return false; }
    if ( el.querySelector(MEDIA) !== null || isPainted(el) ) { return false; }
    if ( el.getAttribute('aria-label') || el.getAttribute('title') ) { return covers > 0.3; }
    return true;
};

const startGesture = ev => {
    const x = ev.clientX ?? ev.changedTouches?.[0]?.clientX ?? -1;
    const y = ev.clientY ?? ev.changedTouches?.[0]?.clientY ?? -1;
    const path = pathOf(ev, x, y);
    const target = path[0];
    gesture = {
        t: nNow(), x, y,
        link: linkFrom(path),
        target,
        interactive: isInteractive(target),
        ghost: isGhostLayer(target),
        opened: 0,
        prevented: false,
        clicked: false,
    };
};

const onTouch = ev => {
    if ( ev.isTrusted !== true || off ) { return; }
    const fresh = gesture !== null && gesture.clicked === false &&
        nNow() - gesture.t < GESTURE_TTL;
    if ( ev.type !== 'pointerdown' && ev.type !== 'keydown' && fresh ) { return; }
    startGesture(ev);
};
const activeGesture = ( ) =>
    gesture !== null && nNow() - gesture.t < GESTURE_TTL ? gesture : null;

/******************************************************************************/
// Verdicts

const ALLOW = 0;
const BLOCK = 1;

const judgeTab = url => {
    const site = siteOf(url.hostname);
    if ( allowed.has(site) || isFriend(url.hostname) ) { return ALLOW; }
    const g = activeGesture();
    // One tap, one tab
    if ( g !== null && g.opened !== 0 ) { return BLOCK; }
    if ( g?.link?.real ) {
        if ( samePlace(url, g.link.url) ) { return ALLOW; }
        return site === g.link.site && site !== here() ? ALLOW : BLOCK;
    }
    return site === here() && shady === false ? ALLOW : BLOCK;
};

const judgeMove = url => {
    const site = siteOf(url.hostname);
    if ( site === here() ) { return ALLOW; }
    if ( allowed.has(site) || isFriend(url.hostname) ) { return ALLOW; }
    const now = nNow();
    if ( now - lastPop < 1500 ) { return BLOCK; }
    const g = activeGesture();
    if ( g?.link?.real ) { return site === g.link.site ? ALLOW : BLOCK; }
    if ( now < armedUntil || shady ) { return BLOCK; }
    return g !== null && g.interactive === false ? BLOCK : ALLOW;
};

// Tell the user only if the block may have cost them something: they pressed a
// button and nothing else has happened.
const report = (kind, url) => {
    const g = activeGesture();
    // Scripts try several times per tap, count it once
    if ( g === null || g.counted !== true ) {
        if ( g !== null ) { g.counted = true; }
        say(`${channel}-out`, nStringify({ kind: 'count', host: url.hostname }));
    }
    nSetTimeout(( ) => {
        const lost = kind === 'move' ||
            g !== null && g.opened === 0 && g.interactive &&
            (g.link?.real !== true || g.prevented);
        if ( lost === false ) { return; }
        say(`${channel}-out`, nStringify({ kind, url: url.href, host: url.hostname }));
    }, 60);
};

const blocked = (kind, url) => {
    shady = true;
    const g = activeGesture();
    if ( g?.ghost ) {
        g.ghost = false;
        nSetTimeout(( ) => clickThrough(g.target, g.x, g.y), 0);
    }
    report(kind, url);
};

// Take the ghost away and press what the user was aiming at
const clickThrough = (ghost, x, y) => {
    for ( let i = 0; i < 5; i++ ) {
        if ( ghost?.isConnected ) {
            ghost.style.setProperty('display', 'none', 'important');
        }
        const top = apply(nFromPoint, D, [ x, y ]);
        if ( top === null || top === D.body || top === D.documentElement ) { return; }
        const el = dig(top, x, y);
        const a = el.closest('a,area');
        const link = a ? describeLink(a) : undefined;
        if ( link && isGhostLink(link) ) { ghost = a; continue; }
        if ( isGhostLayer(el) ) { ghost = el; continue; }
        gesture = {
            t: nNow(), x, y, link, target: el,
            interactive: isInteractive(el), ghost: false,
            opened: 0, prevented: false, clicked: true,
        };
        replaying = true;
        try {
            apply(nClick, el instanceof HTMLElement ? el : el.closest('a,button') ?? D.createElement('i'), []);
        } finally {
            replaying = false;
        }
        return;
    }
};

const opened = ( ) => {
    const g = activeGesture();
    if ( g !== null ) { g.opened += 1; }
    armedUntil = nNow() + 30000;
};

/******************************************************************************/
// window.open()

// Popunder scripts check whether the window has really opened and switch to
// plan B if not. Give them something that looks like a window.
const makeDecoy = realOpen => {
    let real = null;
    let href = 'about:blank';
    let doc = null;         // detached document the page writes into
    let docProxy = null;    // what the page sees instead of it
    const go = to => {
        const url = parse(to);
        if ( url === undefined || isWeb(url) === false ) { return; }
        href = url.href;
        if ( judgeTab(url) === BLOCK ) { return blocked('tab', url); }
        opened();
        real = realOpen(url.href);
        if ( real === null ) { report('tab', url); }
    };
    const location = new Proxy({}, {
        get(_, k) {
            if ( k === 'assign' || k === 'replace' ) { return go; }
            if ( k === 'reload' ) { return ( ) => { }; }
            if ( k === 'toString' || k === Symbol.toPrimitive ) { return ( ) => href; }
            return parse(href)?.[k];
        },
        set(_, k, v) {
            if ( k === 'href' ) { go(`${v}`); }
            return true;
        },
    });
    // Printing and previews write into an empty window. Collect what they
    // write and open a real window only when the content is there and it is
    // not a jump to somewhere else.
    let written = '';
    const flush = ( ) => {
        if ( real !== null || doc === null ) { return; }
        const html = written !== '' ? written
            : doc.body.childNodes.length !== 0 ? doc.documentElement.outerHTML : '';
        if ( html === '' ) { return; }
        written = '';
        const g = activeGesture();
        if ( shady || g === null || g.interactive === false || g.opened !== 0 ) { return; }
        if ( /location|refresh|navigat|\bopen\s*\(|\bsrc\s*=\s*["']?(https?:)?\/\/|atob|fromCharCode/i.test(html) ) {
            shady = true;
            return;
        }
        opened();
        real = realOpen('about:blank');
        real?.document.write(html);
        real?.document.close();
    };
    const getDocument = ( ) => {
        if ( real !== null ) { return real.document; }
        if ( docProxy !== null ) { return docProxy; }
        doc = D.implementation.createHTMLDocument('');
        const add = (...parts) => { written += parts.join(''); };
        const own = {
            open: ( ) => { written = ''; return docProxy; },
            write: add,
            writeln: (...parts) => add(...parts, '\n'),
            close: flush,
            location,
        };
        docProxy = new Proxy(doc, {
            get(target, k) {
                if ( Object.hasOwn(own, k) ) { return own[k]; }
                const v = target[k];
                return typeof v === 'function' ? v.bind(target) : v;
            },
            set(target, k, v) {
                if ( k === 'location' ) { go(`${v}`); } else { target[k] = v; }
                return true;
            },
        });
        nSetTimeout(flush, 0);
        return docProxy;
    };
    const fake = {
        closed: false, name: '', length: 0, opener: W, frameElement: null,
        innerWidth: W.innerWidth, innerHeight: W.innerHeight,
        outerWidth: W.outerWidth, outerHeight: W.outerHeight,
        screenX: 0, screenY: 0,
        close() { this.closed = true; },
    };
    for ( const name of [
        'focus', 'blur', 'postMessage', 'moveTo', 'moveBy', 'resizeTo', 'resizeBy',
        'stop', 'addEventListener', 'removeEventListener',
    ] ) { fake[name] = ( ) => { }; }
    fake.print = ( ) => { flush(); real?.print(); };
    const decoy = new Proxy(fake, {
        get(target, k) {
            if ( k === 'location' ) { return real !== null ? real.location : location; }
            if ( k === 'document' ) { return getDocument(); }
            if ( k === 'window' || k === 'self' ) { return decoy; }
            if ( real !== null ) {
                const v = real[k];
                return typeof v === 'function' ? v.bind(real) : v;
            }
            return target[k];
        },
        set(target, k, v) {
            if ( k === 'location' ) {
                if ( real !== null ) { real.location = v; } else { go(`${v}`); }
            } else {
                (real ?? target)[k] = v;
            }
            return true;
        },
    });
    return decoy;
};

const guardedOpen = (native, self, args) => {
    const pass = ( ) => apply(native, self, args);
    if ( off ) { return pass(); }
    const name = `${args[1] ?? ''}`.toLowerCase();
    if ( isTop && /^_(self|parent|top)$/.test(name) ) { return pass(); }
    const raw = `${args[0] ?? ''}`;
    const url = raw === '' ? parse('about:blank') : parse(raw);
    if ( url === undefined ) { return pass(); }
    const noopener = /\bno(opener|referrer)\b/i.test(`${args[2] ?? ''}`);
    const realOpen = href => apply(native, self, [ href, args[1], args[2] ]);
    // Safari would ask the user about it. Better not to bother them.
    if ( W.navigator.userActivation?.isActive === false ) {
        if ( isWeb(url) === false || judgeTab(url) === BLOCK ) { return null; }
        return pass();
    }
    if ( url.protocol === 'about:' ) { return makeDecoy(realOpen); }
    if ( isWeb(url) ) {
        if ( judgeTab(url) === ALLOW ) { opened(); return pass(); }
        blocked('tab', url);
        return noopener ? null : makeDecoy(realOpen);
    }
    // blob: is a file made by the page itself, the rest are apps
    const g = activeGesture();
    if ( url.protocol === 'blob:' || g !== null && g.interactive ) { return pass(); }
    return null;
};

/******************************************************************************/
// Scripts that press links and forms by themselves

const pressedByScript = el => {
    if ( off || replaying ) { return false; }
    const link = describeLink(el);
    if ( link === undefined || isWeb(link.url) === false ) { return false; }
    if ( opensNewTab(el) === false || el.hasAttribute('download') ) { return false; }
    if ( judgeTab(link.url) === ALLOW ) { opened(); return false; }
    blocked('tab', link.url);
    return true;
};

const submittedByScript = form => {
    if ( off || opensNewTab(form) === false ) { return false; }
    const url = parse(apply(fAction, form, []));
    if ( url === undefined || isWeb(url) === false ) { return false; }
    if ( judgeTab(url) === ALLOW ) { opened(); return false; }
    blocked('tab', url);
    return true;
};

const isLinkElement = el => el?.localName === 'a' || el?.localName === 'area';

// Links inside this page are checked in onClick(), these never get there
const isOutside = el => el.isConnected === false || el.ownerDocument !== D;

/******************************************************************************/
// The same functions exist in every frame, and popunder scripts borrow them
// from an empty iframe. Patch those too.

const ours = new WeakSet();

const wrap = (obj, name, handler) => {
    const native = obj?.[name];
    if ( typeof native !== 'function' || ours.has(native) ) { return; }
    const proxy = new Proxy(native, {
        apply: (target, self, args) => handler(target, self, args),
    });
    ours.add(proxy);
    try { obj[name] = proxy; } catch { }
};

const harden = win => {
    try {
        if ( ours.has(win.open) ) { return; }
        wrap(win, 'open', (native, self, args) =>
            guardedOpen(native, self ?? win, args));
        wrap(win.HTMLElement.prototype, 'click', (native, self, args) => {
            if ( isLinkElement(self) && isOutside(self) && pressedByScript(self) ) { return; }
            return apply(native, self, args);
        });
        wrap(win.EventTarget.prototype, 'dispatchEvent', (native, self, args) => {
            if ( args[0]?.type === 'click' && isLinkElement(self) && isOutside(self) ) {
                if ( pressedByScript(self) ) { return true; }
            }
            return apply(native, self, args);
        });
        for ( const name of [ 'submit', 'requestSubmit' ] ) {
            wrap(win.HTMLFormElement.prototype, name, (native, self, args) => {
                if ( submittedByScript(self) ) { return; }
                return apply(native, self, args);
            });
        }
    } catch { // cross-origin frame, it has its own guard
    }
};

harden(W);

const hardenFrames = ( ) => {
    for ( let i = 0; i < W.length; i++ ) { harden(W[i]); }
};
let frameCount = 0;
const afterInsert = ( ) => {
    if ( W.length === frameCount ) { return; }
    frameCount = W.length;
    hardenFrames();
};
for ( const [ proto, names ] of [
    [ Node.prototype, [ 'appendChild', 'insertBefore', 'replaceChild' ] ],
    [ Element.prototype, [
        'append', 'prepend', 'before', 'after', 'replaceWith', 'replaceChildren',
        'insertAdjacentElement', 'insertAdjacentHTML',
    ] ],
] ) {
    for ( const name of names ) {
        wrap(proto, name, (native, self, args) => {
            const r = apply(native, self, args);
            afterInsert();
            return r;
        });
    }
}
for ( const [ proto, name ] of [
    [ Element.prototype, 'innerHTML' ],
    [ Element.prototype, 'outerHTML' ],
] ) {
    const desc = Object.getOwnPropertyDescriptor(proto, name);
    if ( desc?.set === undefined ) { continue; }
    Object.defineProperty(proto, name, {
        ...desc,
        set(v) { apply(desc.set, this, [ v ]); afterInsert(); },
    });
}
for ( const [ name, toWindow ] of [
    [ 'contentWindow', v => v ],
    [ 'contentDocument', v => v?.defaultView ],
] ) {
    const desc = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, name);
    Object.defineProperty(HTMLIFrameElement.prototype, name, {
        ...desc,
        get() {
            const v = apply(desc.get, this, []);
            const win = toWindow(v);
            if ( win ) { harden(win); }
            return v;
        },
    });
}

/******************************************************************************/
// Clicks on links

// A submit button of an ad form works like a link too
const isGhostButton = el => {
    if ( el?.localName !== 'button' && el?.localName !== 'input' ) { return false; }
    if ( el.form == null || /^(submit|image)$/.test(el.type) === false ) { return false; }
    const url = parse(apply(fAction, el.form, []));
    if ( url === undefined || isWeb(url) === false ) { return false; }
    if ( siteOf(url.hostname) === here() ) { return false; }
    return isInvisible(el) || isGhostLayer(el);
};

const refuse = ev => {
    apply(nPrevent, ev, []);
    apply(nStop, ev, []);
};

const onClick = ev => {
    if ( off || replaying ) { return; }
    const link = linkFrom(pathOf(ev, ev.clientX, ev.clientY));

    if ( ev.isTrusted !== true ) {
        if ( link && isLinkElement(link.el) && pressedByScript(link.el) ) { refuse(ev); }
        return;
    }

    const stale = gesture === null || gesture.clicked ||
        nNow() - gesture.t > GESTURE_TTL;
    if ( stale ) { startGesture(ev); }
    const g = gesture;
    g.t = nNow();
    g.clicked = true;
    nSetTimeout(( ) => { g.prevented = ev.defaultPrevented; }, 0);

    if ( isGhostButton(g.target) ) {
        refuse(ev);
        shady = true;
        report('tab', parse(apply(fAction, g.target.form, [])));
        clickThrough(g.target, ev.clientX, ev.clientY);
        return;
    }

    if ( link === undefined ) { return; }

    if ( isGhostLink(link) ) {
        refuse(ev);
        shady = true;
        report('tab', link.url);
        clickThrough(link.el, ev.clientX, ev.clientY);
        return;
    }

    // The address under the finger must stay the same from touch to click
    const before = g.link;
    const swapped = now =>
        before?.real && now.real &&
        now.site !== before.site && now.site !== here();
    if ( swapped(link) ) {
        refuse(ev);
        blocked('tab', link.url);
        g.opened = 0;
        if ( before.el.isConnected ) {
            before.el.setAttribute('href', before.href);
            replaying = true;
            try { apply(nClick, before.el, []); } finally { replaying = false; }
        }
        return;
    }
    if ( before === undefined ) { g.link = link; }

    // Same check after the page's own handlers
    const last = ( ) => {
        if ( ev.defaultPrevented ) { return; }
        const now = describeLink(link.el);
        if ( now === undefined || now.href === link.href ) { return; }
        if ( now.site === link.site || now.site === here() ) { return; }
        shady = true;
        link.el.setAttribute('href', link.href);
        report('tab', now.url);
    };
    on(link.el, 'click', last, { once: true });
    on(W, 'click', last, { once: true });
};

/******************************************************************************/
// The page itself runs away to an ad

const APPS = /^(?!https?:|about:|blob:|data:|javascript:|mailto:|tel:|sms:|facetime:)/;

const watchMoves = (win, check) => {
    if ( win.navigation === undefined ) { return; }
    apply(nAdd, win.navigation, [ 'navigate', ev => {
        if ( ev.isTrusted !== true || ev.cancelable !== true ) { return; }
        if ( ev.hashChange || ev.downloadRequest != null ) { return; }
        if ( ev.navigationType === 'traverse' || ev.navigationType === 'reload' ) { return; }
        const url = parse(ev.destination.url);
        if ( url === undefined ) { return; }
        if ( check(url) ) { apply(nPrevent, ev, []); }
    }, true ]);
};

const onPop = ev => { if ( ev.isTrusted ) { lastPop = nNow(); } };

const onMove = url => {
    if ( off || url.href === passURL ) { return false; }
    const g = activeGesture();
    if ( isWeb(url) === false ) {
        if ( APPS.test(url.href) === false ) { return false; }
        return g === null || g.interactive === false;
    }
    if ( judgeMove(url) === ALLOW ) { return false; }
    blocked('move', url);
    return true;
};
if ( isTop ) { watchMoves(W, onMove); }

/******************************************************************************/
// document.open() wipes all listeners of the page, ours included. Adding the
// same listener twice changes nothing, so just add them again.

const listen = ( ) => {
    for ( const type of [ 'pointerdown', 'touchstart', 'mousedown', 'keydown' ] ) {
        on(W, type, onTouch, { capture: true, passive: true });
    }
    on(W, 'click', onClick);
    if ( isTop ) { on(W, 'popstate', onPop); }
};
listen();

for ( const name of [ 'open', 'write', 'writeln' ] ) {
    wrap(Document.prototype, name, (native, self, args) => {
        const r = apply(native, self, args);
        if ( self === D ) { listen(); afterInsert(); }
        return r;
    });
}

})();
