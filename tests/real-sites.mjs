// Opens popular sites with and without the guard. Prints links that the guard
// would take for hidden ads and page errors that appear only with it.
// Needs the network and depends on other people's sites, so it never fails.
import fs from 'node:fs';
import { webkit } from 'playwright';

const SITES = process.argv.slice(2).length ? process.argv.slice(2) : [
    'https://en.wikipedia.org/wiki/Spitz', 'https://github.com/uBlockOrigin/uBOL-home',
    'https://stackoverflow.com/questions', 'https://news.ycombinator.com', 'https://www.bbc.com',
    'https://www.theguardian.com/international', 'https://www.theverge.com', 'https://www.imdb.com',
    'https://www.apple.com', 'https://www.booking.com', 'https://dev.to', 'https://medium.com',
    'https://www.twitch.tv', 'https://www.ikea.com/rs/sr/', 'https://www.b92.net', 'https://www.politika.rs/scc',
    'https://www.kupujemprodajem.com', 'https://www.halooglasi.com', 'https://habr.com/ru/feed/',
    'https://pikabu.ru', 'https://lenta.ru', 'https://www.kinopoisk.ru', 'https://www.reddit.com/r/dogs/',
    'https://www.nytimes.com', 'https://www.amazon.com', 'https://duckduckgo.com/?q=spitz',
    'https://www.google.com/search?q=spitz', 'https://tailwindcss.com', 'https://www.npmjs.com/package/playwright',
];

const root = new URL('..', import.meta.url).pathname;
const source = fs.readFileSync(`${root}/extension/guard-main.js`, 'utf8');
const guard = source.replace('\nlisten();\n', '\nlisten();\nW.__pufik = el => { const l = describeLink(el); return l ? isGhostLink(l) : false; };\n');
if ( guard === source ) { throw new Error('test hook not found'); }

const browser = await webkit.launch();
const visit = async (url, guarded) => {
    const context = await browser.newContext({
        viewport: { width: 428, height: 926 }, hasTouch: true, isMobile: true,
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1',
    });
    if ( guarded ) { await context.addInitScript(guard); }
    const page = await context.newPage();
    const errors = new Set();
    page.on('pageerror', e => errors.add(e.message.slice(0, 160)));
    let status = '';
    await page.goto(url, { timeout: 30000, waitUntil: 'domcontentloaded' })
        .then(r => { status = r?.status() ?? ''; }).catch(e => { status = e.message.split('\n')[0]; });
    await page.waitForTimeout(5000);
    const links = guarded ? await page.evaluate(( ) => {
        const all = Array.from(document.querySelectorAll('a[href]')).filter(a => a.getClientRects().length);
        const bad = all.filter(a => { a.scrollIntoView({ block: 'center' }); return self.__pufik?.(a); });
        return { total: all.length, bad: bad.map(a => a.outerHTML.slice(0, 220)) };
    }).catch(e => ({ total: 0, bad: [ `scan failed: ${e.message.split('\n')[0]}` ] })) : undefined;
    const length = await page.evaluate(( ) => document.body?.innerText.length ?? 0).catch(( ) => 0);
    await context.close();
    return { status, errors, links, length };
};

let total = 0, bad = 0;
for ( const url of SITES ) {
    const [ plain, guarded ] = await Promise.all([ visit(url, false), visit(url, true) ]);
    const fresh = Array.from(guarded.errors).filter(e => plain.errors.has(e) === false);
    total += guarded.links.total;
    bad += guarded.links.bad.length;
    console.log(`${url} ${guarded.status}: ${guarded.links.total} links, ${guarded.links.bad.length} taken for ads, text ${plain.length} -> ${guarded.length}, new errors ${fresh.length}`);
    for ( const html of guarded.links.bad ) { console.log(`    ${html.replace(/\s+/g, ' ')}`); }
    for ( const e of fresh ) { console.log(`    error: ${e}`); }
}
console.log(`\n${total} links, ${bad} taken for ads`);
await browser.close();
