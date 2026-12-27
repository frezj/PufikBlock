<div align="center">
  <img src="extension/img/pufik-awake.jpg" width="160" alt="Pufik, a fluffy Spitz, watching" />
  <h1>Pufik Block</h1>
  <p>Ad blocker for Safari on iPhone. It does not let sites open tabs you did not ask for.</p>
</div>

I got tired of sites where any tap opens an ad in a new tab. Normal blockers work with lists of ad
domains, and these domains change every day. The tab opens first, and only then the blocker checks
its address.

Pufik works the other way round. A page may open a new tab only if it leads to the link you tapped.
Everything else does not open. No list is needed for this, so it also works on new sites.

What it does:

- **Stops unwanted tabs.** Scripts, invisible links over the page, swapped addresses, tabs from
  hidden frames.
- **Stops redirects.** You tap a link, and the page tries to go to an ad instead. It stays.
- **Your tap still works.** If there was an invisible ad over a button, Pufik removes it and presses
  the button for you.
- **Blocks ads, trackers, cookie windows and "open in the app" banners** with about 145,000 rules.
  Safari takes 150,000 at most, so this is close to the limit. Russian and Serbian lists are on.
- **Asks when not sure.** If a button wanted to open another site, there is a small notice with an
  Open button. Pufik remembers your answer for this site.

Login with Google, Apple and others, payments and printing work as usual. If a site breaks, open
Pufik Block from the Safari menu and press **Do not block on this site**.

## How to install it on an iPhone

You need an iPhone with iOS 18.6 or newer, a computer and an Apple ID. A free one works. iOS 26.2 or
newer is better: redirects can be stopped only there.

The app is not in the App Store. I sign it with my own Apple ID through
[atvloadly](https://github.com/bitxeno/atvloadly).

1. Connect the iPhone to atvloadly, see **Add device > iPhone** there.
2. Click the iPhone, choose **Source**, type `frezj/PufikBlock` and press **Fetch**.
3. Press **Install**. Keep the extension, do not turn on "Remove extensions".
4. Open Pufik Block on the iPhone and press **Open Safari settings**.
5. Turn on Pufik Block. Turn on **Allow in Private Browsing** too if you need it there.
6. On the same page open **All Websites** and choose **Allow**. The tab guard does not work without
   this.

With a free Apple ID the signature lasts 7 days, atvloadly renews it. The iPhone has to be unlocked
and in Wi-Fi at that moment.

New filter lists come out every Friday as a new release.

## Privacy

Pufik Block needs access to all pages, or it could not guard them. It sends nothing anywhere. It has
no server, no statistics and no accounts. Settings and the counter stay on the phone.

## Credits

The filtering engine and the lists come from
[uBlock Origin Lite](https://github.com/uBlockOrigin/uBOL-home) by Raymond Hill. I take its Safari
package as it is, turn on the strictest settings and add the tab guard. This is not an official
uBlock Origin version, so please do not send its authors questions about Pufik Block.

License: [GPL-3.0](LICENSE).

<details>
<summary><b>На русском</b></summary>

## Что это

Блокировщик рекламы для Safari на iPhone. Главное в нём: сайт не может открыть вкладку, о которой вы
не просили.

Обычные блокировщики сверяют адрес со списком рекламных доменов, а домены меняются каждый день.
Pufik Block делает наоборот. Новая вкладка откроется, только если она ведёт туда, куда вы нажали.
Списки для этого не нужны, поэтому он работает и на новых сайтах.

- Не пускает лишние вкладки и переходы на рекламу.
- Если поверх кнопки лежала невидимая реклама, убирает её и нажимает кнопку за вас.
- Убирает рекламу, слежку, окна про cookies и плашки «откройте в приложении». Включены русские и
  сербские списки.
- Если не уверен, показывает внизу кнопку «Открыть» и запоминает ответ для этого сайта.

Если сайт сломался, откройте Pufik Block в меню Safari и нажмите **Не блокировать на этом сайте**.

## Как поставить

Нужны iPhone с iOS 18.6 или новее (лучше 26.2 и новее), компьютер и Apple ID, подойдёт бесплатный.

1. Подключите iPhone к [atvloadly](https://github.com/bitxeno/atvloadly): «Добавить новое
   устройство», вкладка iPhone.
2. Нажмите на iPhone, выберите **Источник**, впишите `frezj/PufikBlock` и нажмите **Загрузить**.
3. Нажмите **Установить**. «Удалить расширения» не включайте.
4. Откройте Pufik Block на iPhone и нажмите **Открыть настройки Safari**.
5. Включите Pufik Block. Если нужен в приватных вкладках, включите и это, строкой ниже.
6. На той же странице откройте **Все веб-сайты** и выберите **Разрешить**. Без этого защита от
   вкладок не работает.

С бесплатным Apple ID подпись живёт 7 дней, atvloadly её продлевает. iPhone в это время должен быть
разблокирован и подключён к Wi-Fi.

Свежие списки фильтров выходят каждую пятницу новым релизом.

</details>

<details>
<summary><b>For developers</b></summary>

- `extension/guard-main.js` is the tab guard. It runs in the page before its scripts.
- `extension/guard-bridge.js` reads settings and shows the notice.
- `scripts/build-extension.mjs` downloads uBlock Origin Lite and puts the guard in.
- `scripts/build-app.sh` makes an unsigned `.ipa` on a Mac.

`npm install && npx playwright install webkit && npm test` runs the guard in WebKit against almost 50
ad tricks and more than 20 normal pages. Every trick is first checked without the guard to be sure
that it really opens an ad.

`node tests/real-sites.mjs` opens popular sites and lists the links that the guard would take for
hidden ads.

The build also starts real Safari in the iPhone simulator, turns the extension on in Settings and
taps through the same tricks.

</details>
