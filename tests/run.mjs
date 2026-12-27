import { AD, askUser, attacks, normal, pages } from './cases.mjs';
import { chromium, webkit } from 'playwright';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const guard = fs.readFileSync(`${root}/extension/guard-main.js`, 'utf8');
const bridge = fs.readFileSync(`${root}/extension/guard-bridge.js`, 'utf8');
const only = process.argv.find(a => a.startsWith('only='))?.slice(5);
const verbose = process.argv.includes('-v');

// Enough of the extension API for guard-bridge.js
const fakeAPI = `globalThis.browser ??= (( ) => {
    const store = { ...(globalThis.__store ?? {}) };
    return {
        i18n: { getUILanguage: ( ) => 'ru' },
        runtime: { onMessage: { addListener() { } }, sendMessage() { } },
        storage: {
            onChanged: { addListener() { } },
            local: {
                async get(keys) { return Object.fromEntries([ keys ].flat().filter(k => k in store).map(k => [ k, store[k] ])); },
                async set(o) { Object.assign(store, o); },
            },
        },
    };
})();`;

async function run(browser, test, { guarded, tap, store }) {
    const context = await browser.newContext({
        viewport: { width: 428, height: 926 }, hasTouch: true, ignoreHTTPSErrors: true,
    });
    const tabs = [];
    const hits = [];
    await context.route('**/*', route => {
        const url = route.request().url();
        if ( route.request().isNavigationRequest() ) { hits.push(url); }
        const body = url === 'https://site.test/' ? test.html
            : pages[url] ?? `<title>${url}</title><p>${url}`;
        route.fulfill({ contentType: 'text/html', body });
    });
    if ( guarded ) {
        if ( store ) { await context.addInitScript(`globalThis.__store=${JSON.stringify(store)}`); }
        await context.addInitScript(guard);
        await context.addInitScript(`{${fakeAPI}\n${bridge}}`);
    }
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    context.on('page', p => tabs.push(p));
    await page.goto('https://site.test/');
    await page.waitForTimeout(100);
    if ( test.noTap !== true ) {
        const box = await page.locator('#go').boundingBox();
        const x = box.x + Math.min(box.width / 2, 60), y = box.y + box.height / 2;
        if ( tap ) { await page.touchscreen.tap(x, y); } else { await page.mouse.click(x, y); }
    }
    await page.waitForTimeout(150);
    if ( test.back ) { page.evaluate(( ) => { history.back(); }).catch(( ) => { }); }
    await page.waitForTimeout(test.wait ?? 700);
    const result = {
        at: page.url(),
        title: await page.title().catch(( ) => ''),
        tabs: tabs.map(p => p.url()),
        ad: hits.some(u => u.startsWith(AD)) || tabs.some(p => p.url().startsWith(AD)),
        notice: await page.evaluate(( ) => document.querySelector('pufik-notice') !== null).catch(( ) => false),
        errors,
    };
    await context.close();
    return result;
}

const same = (a, b) => JSON.stringify([ ...a ].sort()) === JSON.stringify([ ...b ].sort());

let failed = 0, passed = 0;
const engines = (process.env.ENGINES ?? 'webkit').split(',');
for ( const engine of engines ) {
    const browser = await { webkit, chromium }[engine].launch();
    console.log(`\n${engine} ${browser.version()}`);
    for ( const tap of [ true, false ] ) {
        const how = tap ? 'tap' : 'mouse';
        for ( const [ kind, list ] of Object.entries({ attacks, normal, askUser }) ) {
            for ( const [ name, test ] of Object.entries(list) ) {
                if ( only && name.includes(only) === false ) { continue; }
                const why = [];
                if ( kind === 'attacks' && test.bare !== false ) {
                    const bare = await run(browser, test, { guarded: false, tap });
                    if ( bare.ad === false ) { why.push(`the attack does not work even without the guard: ${JSON.stringify(bare)}`); }
                }
                const r = await run(browser, test, { guarded: true, tap });
                if ( r.ad ) { why.push('AD OPENED'); }
                if ( r.at !== test.at ) { why.push(`at ${r.at}`); }
                const extra = r.tabs.filter(u => (test.maybe ?? []).includes(u) === false);
                if ( same(extra, test.tabs ?? []) === false ) { why.push(`tabs ${JSON.stringify(r.tabs)}`); }
                if ( test.title && r.title !== test.title ) { why.push(`title "${r.title}"`); }
                if ( test.notice && r.notice === false ) { why.push('no notice'); }
                if ( kind === 'normal' && r.notice ) { why.push('needless notice'); }
                if ( r.errors.length ) { why.push(`errors ${r.errors}`); }
                if ( why.length ) { failed += 1; } else { passed += 1; }
                if ( why.length || verbose ) {
                    console.log(`${why.length ? 'FAIL' : 'ok  '} [${how}] ${kind}: ${name}${why.length ? `\n       ${why.join('\n       ')}` : ''}${verbose ? ` ${r.notice ? '(notice)' : ''}` : ''}`);
                }
            }
        }
    }
    // Paused site: everything must behave as if there were no guard
    const paused = await run(browser, attacks['window.open on any click, link tapped'],
        { guarded: true, tap: true, store: { filteringModeDetails: { none: [ 'site.test' ] } } });
    if ( paused.ad ) { passed += 1; } else { failed += 1; console.log('FAIL pause does not turn the guard off'); }
    await browser.close();
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
