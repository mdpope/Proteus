import {appRequest,defaultMacStatus,ownerRequest,scratchpadComputers} from './shared-app.js';
import {instantMessageRequest} from '../../../public/features/instant-messages/request.js';

const browserAccount = document.body.dataset.browserAccount;
const draftPrefix = 'proteus.web-im.' + browserAccount + '.';
const mounted = new Set();
let signedOut = false;
let delivery;
let activePage = true;
let profileRequest;
const profile = () => profileRequest ??= appRequest().catch(error => { profileRequest = null; throw error; });

async function request(command, input) {
    if (signedOut) throw Error('Sign in to Life to open Instant Messages.');
    const {endpoint, options} = instantMessageRequest(command, input);
    return appRequest(endpoint, options.method, options.body);
}

async function pickSources(kind) {
    const [{openMessageSourcePicker}, computers] = await Promise.all([
        import('../../../public/features/instant-messages/source-picker.js'), scratchpadComputers()
    ]);
    const sources = [];
    if (kind === 'workspace') {
        const catalogs = await Promise.allSettled(computers.map(owner => ownerRequest(owner.id, 'context.get')));
        catalogs.forEach((result,index) => {
            if (result.status !== 'fulfilled') return;
            const owner = computers[index];
            for (const workspace of result.value.workspaces || []) {
                sources.push({id:JSON.stringify([owner.id, workspace.id]), workspaceId:workspace.id, name:owner.name+' · '+workspace.name});
            }
        });
    }
    if (signedOut || !activePage) return [];
    return openMessageSourcePicker(kind,{
        initialWorkspace:new URL(location.href).searchParams.get('workspace') || defaultMacStatus().workspaceId,
        scratchOwners:() => computers, workspaceSources:() => sources,
        scratchRequest:(owner,input) => ownerRequest(owner,'scratchpad.command',input),
        fileRequest:(source,action,input) => {
            const [owner,workspaceId] = JSON.parse(source);
            return ownerRequest(owner,'files.'+action,{...input,workspaceId});
        }
    });
}

export async function openWebMessenger(host, tabId, options = {}) {
    const [{mountInstantMessages}, identity, markdown] = await Promise.all([
        import('../../../public/features/instant-messages/instant-messages.js'),
        profile(), import('../../../src/shared/markdown-renderer.js')
    ]);
    await import('../../../public/features/instant-messages/instant-messages.css');
    if (signedOut || !host.isConnected) return;
    const selectedKey = draftPrefix + tabId + '.conversation';
    let initial = options.initialConversation;
    if (options.single && !initial) {
        const savedId = localStorage.getItem(selectedKey);
        if (savedId) {
            const catalog = await request('conversations.list');
            initial = catalog.items.find(item => item.id === savedId && item.membership === 'active');
        }
    }
    if (signedOut || !host.isConnected) return;
    const view = mountInstantMessages(host, {
        pickSources,...options, initialConversation:initial, request, accountId: identity.accountId, storageKey: draftPrefix + tabId,
        onSelected: row => {
            if (options.single) localStorage.setItem(selectedKey, row.id);
            options.onSelected?.(row);
        },
        renderMarkdown: (element, text) => markdown.mount(element, text, {allowExternalImages:false,
            copy:value => navigator.clipboard.writeText(value),
            link:url => { if (/^https?:\/\//i.test(url)) window.open(url, '_blank','noopener,noreferrer'); }}),
        isCurrent: () => !signedOut && host.isConnected
    });
    const close = () => { if (mounted.delete(close)) view.destroy(); };
    close.openDestination = (...args) => view.openDestination(...args);
    close.resume = () => view.resume?.();
    close.pause = () => view.pause?.();
    if (!host.closest('[hidden]')) close.resume();
    mounted.add(close);
    return close;
}

function stop() {
    activePage = false;
    delivery?.stop();
    delivery = undefined;
    for (const close of mounted) close();
}
function signOut() {
    signedOut = true;
    stop();
    for (const key of Object.keys(localStorage)) if (key.startsWith(draftPrefix)) localStorage.removeItem(key);
}

async function showInvitations(toggle, settings, status) {
    const params = new URL(location.href).searchParams;
    if (params.has('account') && params.get('account') !== (await profile()).accountId) return;
    const result = await request('invitations.list');
    if (!toggle.isConnected || signedOut) return;
    const area = document.createElement('section');
    for (const [group, rows] of [[false,result.items],[true,result.groups]]) {
        for (const row of rows || []) {
            const entry = document.createElement('p');
            entry.textContent = group ? row.creatorName+' invited you to '+row.title+'. ' : row.displayName+' invited you to connect. ';
            const operationId = crypto.randomUUID();
            for (const accept of [true,false]) {
                const button = document.createElement('button');
                button.textContent = accept ? (settings.enabled?'Accept':'Enable Instant Messages and accept') : 'Decline';
                button.onclick = async () => {
                    const controls = [...entry.querySelectorAll('button')];
                    controls.forEach(control=>control.disabled=true);
                    try {
                        if (group) await request(accept?'conversations.accept':'conversations.leave',{conversationId:row.id,inviteId:row.inviteId,operationId,enable:accept});
                        else await request(accept?'friends.accept':'friends.decline',{id:row.id,enable:accept});
                        if (accept) location.assign('/instant-messages');
                        else entry.remove();
                    } catch(error) {
                        status.textContent = error.message;
                        controls.forEach(control=>control.disabled=false);
                    }
                };
                entry.append(button);
            }
            area.append(entry);
        }
    }
    if (area.childNodes.length) status.after(area);
}
document.querySelector('form[action$="/logout"]')?.addEventListener('submit', signOut);
const accountChannel = typeof BroadcastChannel === 'function' && new BroadcastChannel('proteus-remote-account');
accountChannel?.addEventListener?.('message',event => {
    if (event.data?.type === 'logout' && event.data.account === browserAccount) signOut();
});
window.addEventListener('pagehide', stop);
window.addEventListener('pageshow', event => {
    if (event.persisted && document.querySelector('[data-shell-nav="instant-messages"], #enable-instant-messages')) location.reload();
});

export async function setupWebMessenger() {
    if (document.querySelector('[data-shell-nav="instant-messages"]')) {
        void Promise.all([profile(), request('settings.read'), import('./instant-message-delivery.js')])
            .then(([identity, settings, module]) => {
                if (activePage && !signedOut && settings.enabled && settings.available) {
                    delivery = module.startWebInstantMessageDelivery({accountId:identity.accountId,request,isCurrent:()=>activePage && !signedOut});
                }
            }).catch(() => { /* The message list remains available when live delivery is offline. */ });
    }
    const toggle = document.querySelector('#enable-instant-messages');
    if (toggle) {
        const status = document.querySelector('[data-im-status]');
        try {
            const settings = await request('settings.read');
            toggle.checked = settings.enabled;
            toggle.disabled = !settings.available && !settings.enabled;
            if (!settings.available) status.textContent = 'Messaging is unavailable on this Life server.';
            toggle.onchange = async () => {
                const enabled = toggle.checked;
                toggle.disabled = true;
                try {
                    await request('settings.update', {enabled});
                    location.reload();
                } catch (error) {
                    toggle.checked = !enabled;
                    toggle.disabled = false;
                    status.textContent = error.message;
                }
            };
            if (settings.available) await showInvitations(toggle,settings,status);
        } catch (error) { status.textContent = error.message; }
    }
    const host = document.querySelector('#instant-messages');
    if (!host) return;
    const params = new URL(location.href).searchParams;
    const tabId = params.get('tab');
    let resources;
    try {
        if (!tabId) {
            const {featureResources} = await import('./feature-resources.js');
            resources = featureResources(host, 'instant-messages');
        }
        let inbox = await openWebMessenger(host, tabId || 'inbox', {
            single: Boolean(tabId), contentTabs: resources,
            onOpenRecord: resources && (row => resources.openConversation(row))
        });
        const openDestination = async detail => {
            const identity = await profile();
            if (signedOut || !activePage || detail.accountId !== identity.accountId) return;
            const catalog = await request('conversations.list');
            const row = catalog.items.find(item => item.id === detail.conversationId && item.membership === 'active');
            if (!row || signedOut || !host.isConnected) return;
            if (resources) await resources.openConversation(row, detail);
            else {
                inbox?.();
                inbox = await openWebMessenger(host, tabId, {single:true,initialConversation:row});
                await inbox?.openDestination(detail.parentId,detail.messageId);
            }
        };
        const routeEvent = event => void openDestination(event.detail || {}).catch(() => {});
        window.addEventListener('proteus-im-open', routeEvent);
        window.addEventListener('pagehide', () => window.removeEventListener('proteus-im-open', routeEvent), {once:true});
        if (params.get('account') && params.get('conversation')) {
            await openDestination({accountId:params.get('account'),conversationId:params.get('conversation'),
                parentId:params.get('parent'),messageId:params.get('message')});
        }
    } catch (error) { host.textContent = error.message; }
    window.addEventListener('pagehide', () => resources?.destroy(), {once:true});
}
