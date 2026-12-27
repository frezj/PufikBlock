/*
 * Pufik Block popup. License: GPL-3.0
 */
import { browser, localRead, sendMessage } from '../js/ext.js';

const texts = {
    ru: {
        on: 'Пуфик охраняет эту страницу',
        off: 'Здесь Пуфик спит и ничего не блокирует',
        locked: 'Safari пока не пускает Пуфика на все сайты. Разрешите доступ, и он включит полную защиту.',
        pause: 'Не блокировать на этом сайте',
        resume: 'Снова блокировать',
        grant: 'Разрешить на всех сайтах',
        count: (n, total) => `Остановлено вкладок: ${n}, всего: ${total}`,
        zap: 'Убрать элемент',
        settings: 'Настройки',
        none: 'Откройте сайт, чтобы управлять блокировкой',
    },
    sr: {
        on: 'Pufik čuva ovu stranicu',
        off: 'Pufik ovde spava i ništa ne blokira',
        locked: 'Safari još ne pušta Pufika na sve sajtove. Dozvolite pristup i uključiće punu zaštitu.',
        pause: 'Ne blokiraj na ovom sajtu',
        resume: 'Blokiraj ponovo',
        grant: 'Dozvoli na svim sajtovima',
        count: (n, total) => `Zaustavljeno kartica: ${n}, ukupno: ${total}`,
        zap: 'Ukloni element',
        settings: 'Podešavanja',
        none: 'Otvorite sajt da biste upravljali blokiranjem',
    },
    en: {
        on: 'Pufik is guarding this page',
        off: 'Pufik is asleep here and blocks nothing',
        locked: 'Safari does not let Pufik on all websites yet. Allow it to get full protection.',
        pause: 'Do not block on this site',
        resume: 'Block again',
        grant: 'Allow on all websites',
        count: (n, total) => `Tabs stopped: ${n}, in total: ${total}`,
        zap: 'Remove an element',
        settings: 'Settings',
        none: 'Open a website to control blocking',
    },
};
const lang = (browser.i18n.getUILanguage?.() ?? navigator.language).slice(0, 2);
const t = texts[lang] ?? texts.en;
document.documentElement.lang = texts[lang] ? lang : 'en';

const $ = id => document.getElementById(id);
const state = { tab: undefined, host: '', level: 0, all: false };

const render = async ( ) => {
    const paused = state.host !== '' && state.level === 0;
    const locked = state.all === false;
    document.body.classList.toggle('paused', paused);
    document.body.classList.toggle('locked', locked);
    $('pufik').src = `../img/pufik-${paused ? 'sleeping' : 'awake'}.jpg`;
    $('host').textContent = state.host;
    $('host').hidden = state.host === '';
    $('state').textContent = locked ? t.locked : state.host === '' ? t.none : paused ? t.off : t.on;
    $('toggle').textContent = locked ? t.grant : paused ? t.resume : t.pause;
    $('toggle').hidden = locked === false && state.host === '';
    $('zap').textContent = t.zap;
    $('zap').hidden = state.host === '' || paused || locked;
    $('settings').textContent = t.settings;
    const total = await localRead('pufik.total') ?? 0;
    const page = await browser.tabs.sendMessage(state.tab?.id, { what: 'pufik:status' }, { frameId: 0 }).catch(( ) => { });
    $('count').textContent = t.count(page?.count ?? 0, total);
    $('count').hidden = state.host === '' || locked;
};

const load = async ( ) => {
    const [ tab ] = await browser.tabs.query({ active: true, currentWindow: true });
    state.tab = tab;
    let url;
    try { url = new URL(tab.url); } catch { }
    state.host = /^https?:$/.test(url?.protocol) ? url.hostname.replace(/^www\./, '') : '';
    const data = await sendMessage({
        what: 'popupPanelData', origin: url?.origin ?? '', hostname: state.host || 'all-urls',
    });
    state.level = data?.level ?? 0;
    state.all = data?.hasOmnipotence === true;
};

$('toggle').addEventListener('click', async ( ) => {
    if ( state.all === false ) {
        await browser.permissions.request({ origins: [ '<all_urls>' ] }).catch(( ) => { });
    } else {
        const level = state.level === 0
            ? await sendMessage({ what: 'getDefaultFilteringMode' })
            : 0;
        await sendMessage({ what: 'setFilteringMode', hostname: state.host, level });
        browser.tabs.reload(state.tab.id);
    }
    await load();
    render();
});

$('zap').addEventListener('click', ( ) => {
    browser.scripting.executeScript({
        files: [ '/js/scripting/tool-overlay.js', '/js/scripting/zapper.js' ],
        target: { tabId: state.tab.id },
    });
    self.close();
});

$('settings').addEventListener('click', ( ) => {
    browser.runtime.openOptionsPage();
    self.close();
});

load().then(render).finally(( ) => document.body.classList.remove('loading'));
