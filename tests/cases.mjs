// site.test is the page the user is on, ads.test is always an ad,
// other.test and pay.test are places the user may really want to go to.
export const AD = 'https://ads.test/ad';

const page = (body, script = '') => `<!doctype html><meta charset=utf-8>
<meta name=viewport content="width=device-width,initial-scale=1">
<body style="margin:0;font:20px sans-serif">
<div style="padding:40px 20px">
${body}
</div><div style="height:300px"></div><script>const AD='${AD}';${script}</script>`;

const LINK = '<a id=go href="/album" style="display:block;padding:20px">Album</a>';
const BUTTON = '<button id=go onclick="document.title=\'pressed\'" style="padding:20px">Play</button>';
const ALBUM = 'https://site.test/album';
const HOME = 'https://site.test/';

// tabs: what may open in new tabs, at: where the main tab must end up
export const attacks = {
    'window.open on any click, link tapped': {
        html: page(LINK, `document.addEventListener('click',()=>window.open(AD))`), at: ALBUM },
    'window.open on any click, button tapped': {
        html: page(BUTTON, `document.addEventListener('click',()=>window.open(AD))`), at: HOME, title: 'pressed' },
    'window.open on empty space': {
        html: page('<p id=go>Just text</p>', `for(const t of ['click','touchend'])document.addEventListener(t,()=>window.open(AD))`), at: HOME },
    'window.open on touch, before the click': {
        html: page(LINK, `for(const t of ['pointerdown','touchstart','mousedown','touchend','pointerup','mouseup'])
            window.addEventListener(t,()=>window.open(AD),true)`), at: ALBUM },
    'window.open a bit later': {
        html: page(BUTTON, `document.addEventListener('click',()=>setTimeout(()=>window.open(AD),300))`), at: HOME },
    'window.open with noopener, then plan B': {
        html: page(BUTTON, `document.addEventListener('click',()=>{const w=window.open(AD,'_blank','noopener');if(!w)location.href=AD})`), at: HOME },
    'transparent link over the page': {
        html: page(LINK + `<a href="${AD}" target=_blank style="position:fixed;inset:0;z-index:99999"></a>`), at: ALBUM },
    'transparent link with text and zero opacity': {
        html: page(LINK + `<a href="${AD}" target=_blank style="position:fixed;inset:0;z-index:99999;opacity:0">Click</a>`), at: ALBUM },
    'transparent link in the same tab': {
        html: page(LINK + `<a href="${AD}" style="position:fixed;inset:0;z-index:99999"></a>`), at: ALBUM },
    'small invisible link over the button': {
        html: page(`<div style="position:relative;display:inline-block">${BUTTON}<a href="${AD}" target=_blank style="position:absolute;inset:0"></a></div>`), at: HOME, title: 'pressed' },
    'three transparent links in a pile': {
        html: page(LINK + `<a href="${AD}" target=_blank style="position:fixed;inset:0;z-index:99999"></a>`.repeat(3)), at: ALBUM },
    'transparent layer with a script': {
        html: page(LINK + '<div id=layer style="position:fixed;inset:0;z-index:99999"></div>',
            `layer.onclick=()=>{window.open(AD);layer.remove()}`), at: ALBUM },
    'transparent layer that stays': {
        html: page(LINK + '<div id=layer style="position:fixed;inset:0;z-index:99999"></div>',
            `layer.onclick=()=>window.open(AD)`), at: ALBUM },
    'almost transparent link over the page': {
        html: page(`<div style="position:relative;display:inline-block">${BUTTON}<a href="${AD}" target=_blank style="position:absolute;inset:0;background:rgba(0,0,0,.01)"></a></div>`), at: HOME, title: 'pressed' },
    'link in a shadow root over the page': {
        html: page(LINK + '<div id=host></div>', `host.attachShadow({mode:'closed'}).innerHTML='<a href="'+AD+'" target=_blank style="position:fixed;inset:0;z-index:99999"></a>'`), at: ALBUM },
    'hidden link pressed by script': {
        html: page(LINK, `document.addEventListener('click',e=>{if(!e.isTrusted)return;const a=document.createElement('a');a.href=AD;a.target='_blank';a.click()})`), at: ALBUM },
    'attached link pressed by script': {
        html: page(LINK, `document.addEventListener('click',e=>{if(!e.isTrusted)return;const a=document.createElement('a');a.href=AD;a.target='_blank';document.body.append(a);a.click();a.remove()})`), at: ALBUM },
    'hidden link pressed by dispatchEvent': {
        html: page(LINK, `document.addEventListener('click',e=>{if(!e.isTrusted)return;const a=document.createElement('a');a.href=AD;a.target='_blank';a.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window}))})`), at: ALBUM },
    'address swapped on touch': {
        html: page('<a id=go href="/album" target=_blank style="display:block;padding:20px">Album</a>',
            `for(const t of ['pointerdown','touchstart','mousedown'])go.addEventListener(t,()=>{go.href=AD})`), at: HOME, tabs: [ ALBUM ] },
    'address swapped in the click handler': {
        html: page('<a id=go href="/album" target=_blank style="display:block;padding:20px">Album</a>',
            `go.addEventListener('click',()=>{go.href=AD;setTimeout(()=>go.href='/album',100)})`), at: HOME, tabs: [ ALBUM ] },
    'address swapped, same tab': {
        html: page(LINK, `go.addEventListener('touchstart',()=>{go.href=AD});go.addEventListener('mousedown',()=>{go.href=AD})`), at: ALBUM },
    'open() borrowed from a new iframe': {
        html: page(LINK, `document.addEventListener('click',()=>{const f=document.createElement('iframe');document.body.appendChild(f);f.contentWindow.open.call(window,AD)})`), at: ALBUM },
    'open() borrowed through window[0]': {
        html: page(LINK, `document.addEventListener('click',()=>{const f=document.createElement('iframe');document.body.append(f);window[0].open(AD)})`), at: ALBUM },
    'open() borrowed through innerHTML and frames': {
        html: page(LINK + '<div id=box></div>', `document.addEventListener('click',()=>{box.innerHTML='<iframe></iframe>';frames[0].open(AD)})`), at: ALBUM },
    'open() borrowed from srcdoc': {
        html: page(LINK + '<iframe id=f srcdoc="<p>hi" style="display:none"></iframe>', `document.addEventListener('click',()=>f.contentWindow.open(AD))`), at: ALBUM },
    'empty window, then location =': {
        html: page(BUTTON, `document.addEventListener('click',()=>{const w=window.open('','_blank');w.location=AD})`), at: HOME },
    'empty window, then location.href and replace': {
        html: page(BUTTON, `document.addEventListener('click',()=>{const w=window.open('about:blank');w.location.href=AD;w.location.replace(AD)})`), at: HOME },
    'empty window, then a script inside it': {
        html: page(BUTTON, `document.addEventListener('click',()=>{const w=window.open('about:blank');w.document.write('<script>location.href="'+AD+'"<\\/script>');w.document.location.href=AD})`), at: HOME },
    'empty window, then a refresh tag inside it': {
        html: page(BUTTON, `document.addEventListener('click',()=>{const w=window.open('about:blank');w.document.write('<meta http-equiv=refresh content="0;url='+AD+'">');w.document.close()})`), at: HOME },
    'frame as big as the page, visible': {
        html: page('<div id=go style="position:relative;width:300px;height:200px"><iframe src="https://ads.test/frame" style="width:300px;height:200px;border:0"></iframe></div>'), at: HOME },
    'open() from an old copy of the page script': {
        html: page(LINK, `const {open}=window;document.addEventListener('click',()=>open(AD))`), at: ALBUM },
    'location of the parent frame': {
        html: page(LINK + '<iframe id=f srcdoc="<script>window.go2=u=>open(u,\'_blank\')<\/script>" style="display:none"></iframe>', `document.addEventListener('click',()=>f.contentWindow.go2(AD))`), at: ALBUM },
    'form sent to a new tab': {
        html: page(BUTTON, `document.addEventListener('click',()=>{const f=document.createElement('form');f.action=AD;f.target='_blank';document.body.append(f);f.submit()})`), at: HOME, title: 'pressed' },
    'tab-under: link in a new tab, page goes to an ad': {
        html: page(LINK, `go.addEventListener('click',e=>{e.preventDefault();window.open(go.href);location.href=AD})`), at: HOME, tabs: [ ALBUM ] },
    'tab-under, delayed': {
        html: page(LINK, `go.addEventListener('click',e=>{e.preventDefault();window.open(go.href);setTimeout(()=>location.replace(AD),700)})`), at: HOME, tabs: [ ALBUM ], wait: 1300 },
    'tab-under with a normal target=_blank link': {
        html: page('<a id=go href="https://other.test/x" target=_blank style="display:block;padding:20px">Other</a>',
            `go.addEventListener('click',()=>setTimeout(()=>{location=AD},200))`), at: HOME, tabs: [ 'https://other.test/x' ] },
    'same page twice, first copy goes to an ad': {
        html: page(BUTTON, `document.addEventListener('click',()=>{window.open(location.href+'?2');location.href=AD})`), at: HOME, tabs: [ 'https://site.test/?2' ] },
    'link replaced by an ad jump': {
        html: page(LINK, `go.addEventListener('click',e=>{e.preventDefault();location.href=AD})`), at: HOME },
    'jump to an ad from empty space': {
        html: page('<p id=go>Just text</p>', `for(const t of ['click','touchend'])document.addEventListener(t,()=>{location.href=AD})`), at: HOME },
    'back button trap': {
        html: page(BUTTON, `history.pushState(1,'','#a');window.addEventListener('popstate',()=>{location.href=AD})`), at: HOME, back: true },
    'transparent frame over the page': {
        html: page(LINK + `<iframe src="https://ads.test/frame" style="position:fixed;inset:0;width:100%;height:100%;border:0;opacity:0;z-index:99999"></iframe>`), at: HOME },
    'link made in a frame and pressed there': {
        html: page(LINK, `document.addEventListener('click',e=>{if(!e.isTrusted)return;const f=document.createElement('iframe');document.body.append(f);const d=f.contentDocument;const a=d.createElement('a');a.href=AD;a.target='_blank';d.body.append(a);a.click()})`), at: ALBUM },
    'link made in a frame, detached': {
        html: page(BUTTON, `document.addEventListener('click',e=>{if(!e.isTrusted)return;const f=document.createElement('iframe');document.body.append(f);const a=f.contentDocument.createElement('a');a.href=AD;a.target='_blank';document.body.append(a);a.click()})`), at: HOME, title: 'pressed' },
    'invisible button of an ad form': {
        html: page(LINK + `<form action="${AD}" target=_blank><button style="position:fixed;inset:0;width:100%;height:100%;opacity:0;z-index:99999">x</button></form>`), at: ALBUM },
    'page rewritten with document.open': {
        html: page('', `setTimeout(()=>{document.open();document.write('<body style="margin:0"><a id=go href="/album" style="display:block;padding:60px">Album</a><a href="'+AD+'" target=_blank style="position:fixed;inset:0;z-index:99999"></a>');document.close()},20)`), at: ALBUM },
    'link pressed on touchend': {
        html: page(LINK, `for(const t of ['touchend','mouseup'])document.addEventListener(t,()=>{const a=document.createElement('a');a.href=AD;a.target='_blank';a.dispatchEvent(new MouseEvent('click'))})`), at: ALBUM },
    'new tab to its own redirect after a blocked one': {
        html: page(BUTTON, `document.addEventListener('click',()=>{window.open(AD);window.open('/go?ad')})`), at: HOME },
    'open() deleted to get the original back': {
        html: page(LINK, `document.addEventListener('click',()=>{try{delete window.open}catch{};(window.open||Window.prototype.open||(()=>{}))(AD)})`), at: ALBUM, bare: false },
};

const EXT = 'https://other.test/page';
export const normal = {
    'link on the same site': { html: page(LINK), at: ALBUM },
    'link to another site': { html: page(`<a id=go href="${EXT}">Other</a>`), at: EXT },
    'link to another site in a new tab': { html: page(`<a id=go href="${EXT}" target=_blank>Other</a>`), at: HOME, tabs: [ EXT ] },
    'picture link to another site': { html: page(`<a id=go href="${EXT}" target=_blank><img width=200 height=100 src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></a>`), at: HOME, tabs: [ EXT ] },
    'card with a stretched labelled link': { html: page(`<div id=go style="position:relative;padding:30px"><h3>Card</h3><a href="${EXT}" target=_blank aria-label="Card" style="position:absolute;inset:0"></a></div>`), at: HOME, tabs: [ EXT ] },
    'button opens a page of the same site': { html: page('<button id=go>Print</button>', `go.onclick=()=>window.open('/print')`), at: HOME, tabs: [ 'https://site.test/print' ] },
    'script opens the tapped link itself': { html: page(`<a id=go href="${EXT}">Other</a>`, `go.onclick=e=>{e.preventDefault();window.open(go.href,'_blank','noopener')}`), at: HOME, tabs: [ EXT ] },
    'Google login in a new window': { html: page('<button id=go>Sign in</button>', `go.onclick=()=>{const w=window.open('https://accounts.google.com/o/oauth2','login','width=500,height=600');document.title=String(!!w&&!w.closed)}`), at: HOME, tabs: [ 'https://accounts.google.com/o/oauth2' ], title: 'true' },
    'shop button leads to payment': { html: page('<button id=go>Pay</button>', `go.onclick=()=>{location.href='https://pay.test/order'}`), at: 'https://pay.test/order' },
    'shop button leads to payment after a request': { html: page('<button id=go>Pay</button>', `go.onclick=async()=>{await new Promise(r=>setTimeout(r,400));location.href='https://pay.test/order'}`), at: 'https://pay.test/order' },
    'payment form': { html: page('<form action="https://pay.test/order"><button id=go>Pay</button></form>'), at: 'https://pay.test/order?' },
    'payment form sent by script': { html: page('<form id=f action="https://pay.test/order"></form><button id=go>Pay</button>', `go.onclick=()=>f.submit()`), at: 'https://pay.test/order?' },
    'print window': { html: page('<button id=go>Print</button>', `go.onclick=()=>{const w=window.open('','_blank');w.document.write('<title>doc</title><p>Invoice');w.document.close();document.title=w.document.title}`), at: HOME, tabs: [ 'about:blank' ], title: 'doc' },
    'empty window filled with a same-site address later': { html: page('<button id=go>Open</button>', `go.onclick=()=>{const w=window.open('');setTimeout(()=>{w.location.href='/print'},100)}`), at: HOME, tabs: [ 'https://site.test/print' ] },
    'script link: href=#': { html: page(`<a id=go href="#" onclick="document.title='menu'">Menu</a>`), at: 'https://site.test/#', title: 'menu' },
    'script link leads to another site': { html: page(`<a id=go href="javascript:void(0)" onclick="location.href='${EXT}'">Go</a>`), at: EXT },
    'single page app link': { html: page(LINK, `go.onclick=e=>{e.preventDefault();history.pushState(1,'','/album')}`), at: ALBUM },
    'automatic redirect without a tap': { html: page('<p id=go>Wait', `setTimeout(()=>location.replace('${EXT}'),50)`), at: EXT, noTap: true },
    'search form': { html: page('<form action="/search"><input name=q value=1><button id=go>Find</button></form>'), at: 'https://site.test/search?q=1' },
    'embedded player with its own link': { html: page(`<iframe id=go src="https://player.test/embed" style="width:300px;height:100px;border:0"></iframe>`), at: HOME, tabs: [ 'https://player.test/watch' ] },
    'form opens a new tab of another site': { html: page('<form action="https://pay.test/order" target=_blank><button id=go>Donate</button></form>'), at: HOME, tabs: [ 'https://pay.test/order?' ] },
    'icon font link': { html: page(`<style>.i::before{content:"T"}</style><a id=go href="${EXT}" target=_blank style="display:inline-block;padding:30px"><i class=i></i></a>`), at: HOME, tabs: [ EXT ] },
    'icon link drawn with a mask': { html: page(`<a id=go href="${EXT}" target=_blank style="display:inline-block"><span style="display:block;width:60px;height:60px;background:currentColor;-webkit-mask-image:linear-gradient(#000,#000)"></span></a>`), at: HOME, tabs: [ EXT ] },
    'icon link with a web component': { html: page(`<a id=go href="${EXT}" target=_blank style="display:inline-block;padding:30px"><my-icon></my-icon></a>`), at: HOME, tabs: [ EXT ] },
    'svg link': { html: page(`<svg width=200 height=100><a href="${EXT}"><rect id=go width=200 height=100 fill=teal /></a></svg>`), at: EXT },
    'page with document.write still works': { html: page('', `document.write('<a id=go href="/album">Album</a>')`), at: ALBUM },
    'back works': { html: page('<button id=go onclick="history.pushState(1,\'\',\'#a\')">Next</button>'), at: HOME, back: true },
};

// Blocked, but the user must get a notice with a way through
export const askUser = {
    'button opens another site': { html: page('<button id=go>Download</button>', `go.onclick=()=>window.open('${EXT}')`), at: HOME, notice: 'tab' },
    'fake link opens another site': { html: page(`<a id=go href="#x" onclick="event.preventDefault();window.open('${EXT}')">Mirror</a>`), at: HOME, notice: 'tab' },
    'link jumps somewhere else': { html: page(LINK, `go.onclick=e=>{e.preventDefault();location.href='${EXT}'}`), at: HOME, notice: 'move' },
};

export const pages = {
    'https://ads.test/frame': `<body style="margin:0;height:100vh"><script>for(const t of ['click','touchend'])document.addEventListener(t,()=>window.open('${AD}'))</script>`,
    'https://player.test/embed': `<body style="margin:0"><a href="https://player.test/watch" target=_blank style="display:block;padding:40px">Watch</a>`,
};
