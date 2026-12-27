/*
 * Pufik Block: pass reports from frames to the main page of the same tab.
 *
 * License: GPL-3.0
 */
const api = globalThis.browser ?? globalThis.chrome;

api.runtime.onMessage.addListener((request, sender) => {
    if ( request?.what !== 'pufik:frame' || sender.tab?.id === undefined ) { return; }
    api.tabs.sendMessage(sender.tab.id,
        { what: 'pufik:report', msg: request.msg },
        { frameId: 0 }
    ).catch(( ) => { });
});
