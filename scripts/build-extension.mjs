// Takes a released uBlock Origin Lite package for Safari, turns on the strict
// settings and adds the tab guard. Result: build/extension
//
//   node scripts/build-extension.mjs            version from upstream.json
//   node scripts/build-extension.mjs latest     newest release

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'build/extension');
const config = JSON.parse(fs.readFileSync(path.join(root, 'upstream.json'), 'utf8'));
const REPO = 'https://github.com/uBlockOrigin/uBOL-home';

// Safari takes 150,000 rules at most. Lists are added in this order while they
// fit, the rest stays available in the settings.
const MAX_RULES = 147000;
const LISTS = [
    'ublock-filters', 'easylist', 'easyprivacy',
    'adguard-mobile', 'annoyances-overlays', 'annoyances-cookies',
    'annoyances-notifications', 'annoyances-widgets', 'annoyances-others',
    'annoyances-social', 'block-lan', 'ublock-experimental',
    'rus-0', 'hrv-0', 'rus-1', 'ukr-0',
];

const file = name => path.join(out, name);
const read = name => fs.readFileSync(file(name), 'utf8');
const readJSON = name => JSON.parse(read(name));
const write = (name, data) => fs.writeFileSync(file(name), typeof data === 'string' ? data : JSON.stringify(data, null, 2));

// Fails the build if upstream has changed the code we rely on
const patch = (name, before, after) => {
    const text = read(name);
    const count = text.split(before).length - 1;
    if ( count !== 1 ) { throw new Error(`${name}: found ${count} times:\n${before}`); }
    write(name, text.replace(before, ( ) => after));
};

/******************************************************************************/

let { version } = config;
if ( process.argv[2] === 'latest' ) {
    const response = await fetch(`${REPO}/releases/latest`);
    version = response.url.split('/').pop();
}
if ( /^\d+\.\d+\.\d+$/.test(version) === false ) { throw new Error(`Bad version: ${version}`); }

const zip = path.join(root, `build/uBOLite_${version}.safari.zip`);
fs.mkdirSync(path.dirname(zip), { recursive: true });
if ( fs.existsSync(zip) === false ) {
    const response = await fetch(`${REPO}/releases/download/${version}/uBOLite_${version}.safari.zip`);
    if ( response.ok === false ) { throw new Error(`Download failed: ${response.status}`); }
    fs.writeFileSync(zip, Buffer.from(await response.arrayBuffer()));
}
fs.rmSync(out, { recursive: true, force: true });
execFileSync('unzip', [ '-qo', zip, '-d', out ]);

/******************************************************************************/
// Filter lists

const details = readJSON('rulesets/ruleset-details.json');
const enabled = new Set();
let rules = 0;
for ( const id of LISTS ) {
    const list = details.find(a => a.id === id);
    if ( list === undefined ) { console.log(`no such list any more: ${id}`); continue; }
    if ( rules + list.rules.total > MAX_RULES ) { console.log(`does not fit: ${id} (${list.rules.total})`); continue; }
    rules += list.rules.total;
    enabled.add(id);
}
for ( const list of details ) { list.enabled = enabled.has(list.id); }
write('rulesets/ruleset-details.json', details);

// Only our choice, no extra lists guessed from the phone's languages
patch('js/ruleset-manager.js',
    `        if ( typeof ruleset.lang === 'string' ) {
            if ( reTargetLang`,
    `        if ( ruleset ) { continue; }
        if ( typeof ruleset.lang === 'string' ) {
            if ( reTargetLang`);

/******************************************************************************/
// Strictest mode by default

patch('js/mode-manager.js',
    `    optimal: [ 'all-urls' ],
    complete: [],`,
    `    optimal: [],
    complete: [ 'all-urls' ],`);
patch('js/mode-manager.js',
    'await setDefaultFilteringMode(MODE_OPTIMAL);',
    'await setDefaultFilteringMode(MODE_COMPLETE);');

/******************************************************************************/
// Tab guard

fs.mkdirSync(file('pufik'));
for ( const name of [ 'guard-main.js', 'guard-bridge.js', 'relay.js', 'popup.html', 'popup.css', 'popup.js' ] ) {
    fs.copyFileSync(path.join(root, 'extension', name), file(`pufik/${name}`));
}
fs.cpSync(path.join(root, 'extension/img'), file('img'), { recursive: true });
patch('js/background.js',
    `import { deferredTasks } from './deferred-tasks.js';`,
    `import '../pufik/relay.js';\nimport { deferredTasks } from './deferred-tasks.js';`);

/******************************************************************************/
// Name, icons, texts

const NAME = 'Pufik Block';
const ABOUT = {
    en: 'Blocks ads, trackers and tabs that pages open without asking.',
    ru: 'Убирает рекламу, слежку и вкладки, которые сайты открывают без спроса.',
    sr: 'Uklanja reklame, praćenje i kartice koje sajtovi otvaraju bez pitanja.',
};
for ( const lang of fs.readdirSync(file('_locales')) ) {
    const name = `_locales/${lang}/messages.json`;
    const messages = readJSON(name);
    for ( const entry of Object.values(messages) ) {
        entry.message = entry.message.replaceAll('uBlock Origin Lite', NAME).replaceAll('uBO Lite', NAME);
    }
    messages.extShortDesc.message = ABOUT[lang] ?? ABOUT.en;
    write(name, messages);
}
patch('dashboard.html', '<img data-i18n-title="extName" src="img/ublock.svg" alt="uBO Lite">',
    `<img data-i18n-title="extName" src="img/icon_64.png" alt="${NAME}" style="border-radius:22%">`);
patch('dashboard.html', '<div class="li">Copyright (c) Raymond Hill 2014-present</div>',
    `<div class="li">Based on <a href="${REPO}">uBlock Origin Lite</a> ${version}, copyright (c) Raymond Hill 2014-present</div>
            <div class="li">Tab guard and changes: <a href="https://github.com/frezj/PufikBlock">frezj/PufikBlock</a>, GPL-3.0</div>`);

/******************************************************************************/
// Manifest

const manifest = readJSON('manifest.json');
const [ year, day, minute ] = version.split('.').map(Number);
manifest.name = NAME;
manifest.short_name = NAME;
manifest.author = 'frezj, based on uBlock Origin Lite by Raymond Hill';
manifest.version = [ year, day, minute + config.revision ].join('.');
manifest.action.default_popup = 'pufik/popup.html';
for ( const rule of manifest.declarative_net_request.rule_resources ) {
    rule.enabled = enabled.has(rule.id);
}
manifest.content_scripts = [ 'MAIN', 'ISOLATED' ].map(world => ({
    matches: [ '<all_urls>' ],
    js: [ world === 'MAIN' ? 'pufik/guard-main.js' : 'pufik/guard-bridge.js' ],
    all_frames: true,
    match_origin_as_fallback: true,
    run_at: 'document_start',
    world,
}));
write('manifest.json', manifest);

fs.writeFileSync(path.join(root, 'build/version.txt'), manifest.version);
console.log(`${NAME} ${manifest.version}: ${enabled.size} lists, ${rules} rules (${Array.from(enabled).join(', ')})`);
