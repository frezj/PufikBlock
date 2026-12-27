// Pages for app/UITests.swift. The site is localhost, the ad is 127.0.0.1, so
// Safari sees two different sites. GET /hits lists what has been opened.
import http from 'node:http';

const AD = 'http://127.0.0.1:8000/ad';
let hits = [];

const page = (body, script = '') => `<!doctype html><meta charset=utf-8>
<meta name=viewport content="width=device-width,initial-scale=1"><title>Pufik test</title>
<body style="margin:0;font:28px sans-serif;height:1500px">${body}<script>const AD='${AD}';${script}</script>`;
const LINK = '<a id=go href="/album" style="display:block;height:900px;background:#cde">Album</a>';

const pages = {
    // Taps go to the middle of the screen, the link is right there
    '/open': page(LINK, `document.addEventListener('click',()=>window.open(AD+'?open'))`),
    '/layer': page(LINK + `<a href="${AD}?layer" target=_blank style="position:fixed;inset:0;z-index:99999"></a>`),
    '/script-layer': page(LINK + '<div id=l style="position:fixed;inset:0;z-index:99999"></div>', `l.onclick=()=>window.open(AD+'?script-layer')`),
    '/borrowed': page(LINK, `document.addEventListener('click',()=>{const f=document.createElement('iframe');document.body.appendChild(f);f.contentWindow.open(AD+'?borrowed')})`),
    '/under': page(LINK, `go.addEventListener('click',e=>{e.preventDefault();window.open(go.href);location.href=AD+'?under'})`),
    '/button': page(`<button id=go style="width:100%;height:900px;font-size:40px">Mirror</button>`, `go.onclick=()=>window.open(AD+'?button')`),
    '/lists': page('<div id=AdContainerTop style="height:50px">ad</div><p>Lists</p>', `
        const s=document.createElement('script');s.src='/js/flyad.js';document.head.append(s);
        setTimeout(()=>fetch('/report?hidden='+(getComputedStyle(AdContainerTop).display==='none')+'&script='+(window.flyad===true)),4000)`),
    '/album': page('<h1>Album</h1>'),
    '/js/flyad.js': 'window.flyad=true',
};

http.createServer((req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    if ( pathname === '/hits' ) { return res.end(JSON.stringify(hits)); }
    if ( pathname === '/reset' ) { hits = []; return res.end('ok'); }
    if ( pathname !== '/favicon.ico' ) { hits.push(`${req.headers.host.split(':')[0]}${req.url}`); }
    res.setHeader('Content-Type', pathname.endsWith('.js') ? 'text/javascript' : 'text/html');
    res.setHeader('Cache-Control', 'no-store');
    res.end(pages[pathname] ?? page(`<h1>${pathname === '/ad' ? 'AD' : pathname}</h1>`));
}).listen(8000, '0.0.0.0');
