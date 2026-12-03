const sourceFields = ['workspaceId', 'projectId', 'commandFolder', 'agentId', 'includeDefaults'];
const busy = new WeakSet();
const mounted = new WeakMap();

export function newChatSourceArguments(values, draft, scope, internet = false) {
    const args = Object.fromEntries(sourceFields.filter(key => values[key] !== undefined).map(key => [key, values[key]]));
    if (scope?.projectId) args.projectId = scope.projectId;
    if (internet) {
        delete args.agentId;
        delete args.includeDefaults;
        return {...args, chatType: 'internet'};
    }
    args.selectedIds = [...(draft.selectedIds || [])].sort();
    args.includeDefaults = values.includeDefaults !== 'false' && values.includeDefaults !== false;
    return args;
}

export function newChatContextRejection(error, submission, draft) {
    if (!submission) return false;
    const legacy = /^(?:Instructions|Skills|Agents|MCP(?:s| configurations)?) changed\. Refresh context before starting: (.+)$/.exec(error.message);
    if (error.code !== 'CHAT_CONTEXT_STALE' && !legacy) return false;
    const sourceName = error.details?.sourceName || legacy?.[1];
    draft.contextRecovery = {
        phase: 'stale',
        requestId: submission.id,
        proven: error.code === 'CHAT_CONTEXT_STALE',
        message: sourceName ? sourceName + ' changed on disk. Refresh context to load the latest instructions.' : error.message
    };
    return true;
}

export function newChatContextPending(draft) {
    return busy.has(draft);
}

export function newChatContextBlocked(draft) {
    return ['stale', 'retry', 'review', 'created'].includes(draft.contextRecovery?.phase);
}

export const newChatContextMarkup = `<div data-new-context-status class="remote-new-context-status"><p role="status" aria-live="polite" aria-atomic="true" data-new-context-message></p><div class="remote-composer-actions"><button type="button" data-new-context-action hidden></button><button type="button" data-new-context-review hidden>Review sources</button></div></div>`;
export const newChatSourceMarkup = `<details data-new-context-picker><summary>Instructions, skills, agents &amp; MCPs</summary><label>Filter sources<input type="search" data-new-context-filter></label><div data-new-context-entries></div><details data-new-context-preview><summary>Sources and why they load</summary><div data-new-context-preview-entries></div></details><button type="button" data-new-context-refresh aria-label="Refresh sources">↻ Refresh sources</button></details>`;

export function mountNewChatContext(form, {draft, catalog, request, supported, persist, sourceArguments, onCreated, rememberCatalog, canSubmit, submitting, signal}) {
    const status = form.querySelector('[data-new-context-message]');
    if (!status) return () => {};
    const action = form.querySelector('[data-new-context-action]'), review = form.querySelector('[data-new-context-review]');
    const picker = form.querySelector('[data-new-context-picker]');
    const filter = picker?.querySelector('[data-new-context-filter]'), entries = picker?.querySelector('[data-new-context-entries]');
    const preview = picker?.querySelector('[data-new-context-preview]'), previewEntries = picker?.querySelector('[data-new-context-preview-entries]');
    const refresh = picker?.querySelector('[data-new-context-refresh]');
    const show = (node, value) => { if (node.textContent !== value) node.textContent = value; };
    const update = () => {
        if (!form.isConnected) return;
        const pending = busy.has(draft), state = draft.contextRecovery;
        show(status, pending ? 'Refreshing context…' : state?.message || '');
        const actionLabel = {stale:'Refresh context', retry:'Retry refresh', review:'Retry refresh', uncertain:'Check send status', created:'Open started chat'}[state?.phase];
        const actionFocused = document.activeElement === action;
        action.hidden = !actionLabel && !pending;
        show(action, pending ? 'Refreshing context…' : actionLabel || '');
        review.hidden = state?.phase !== 'review' || !picker;
        if (refresh) refresh.disabled = pending || submitting();
        action.disabled = pending || submitting();
        const submit = form.querySelector('button[type=submit]');
        if (submit) {
            submit.disabled = !canSubmit() || pending || newChatContextBlocked(draft);
            if (actionFocused && action.hidden && !submit.disabled) submit.focus({preventScroll:true});
        }
    };
    const renderSources = () => {
        if (!picker?.open || !form.isConnected) return;
        const scroll = entries.scrollTop, query = filter.value.toLocaleLowerCase();
        const available = new Map((catalog?.entries || []).map(entry => [entry.id, entry]));
        const rows = new Map([...available].filter(([, entry]) => entry.mode !== 'disabled'));
        for (const id of [...(draft.selectedIds || []), form.elements.namedItem('agentId')?.value].filter(Boolean)) {
            if (!rows.has(id)) rows.set(id, available.get(id) || {id, name: draft.sourceLabels?.[id] || id, missing: true});
        }
        entries.replaceChildren();
        for (const entry of rows.values()) {
            const description = [entry.name, entry.kind, entry.path].filter(Boolean).join(' · ');
            const checked = !!draft.selectedIds?.includes(entry.id);
            const unusable = entry.missing || entry.mode === 'disabled' || entry.unsupportedAgentFields?.length > 0;
            if (query && !description.toLocaleLowerCase().includes(query) && !(unusable && checked)) continue;
            const label = document.createElement('label'), input = document.createElement('input');
            input.type = 'checkbox';
            input.checked = checked;
            input.disabled = !!unusable && !input.checked;
            input.addEventListener('change', () => {
                draft.selectedIds = input.checked ? [...new Set([...(draft.selectedIds || []), entry.id])] : draft.selectedIds.filter(id => id !== entry.id);
                draft.sourceLabels = {...draft.sourceLabels, [entry.id]: entry.name};
                schedulePreview();
                void persist();
            }, {signal});
            label.append(input, description + (unusable ? ' (unavailable)' : ''));
            entries.append(label);
        }
        entries.scrollTop = scroll;
    };
    let catalogRevision = 0;
    const replaceCatalog = next => {
        catalogRevision++;
        catalog = next;
        const select = form.elements.namedItem('agentId');
        if (select?.tagName === 'SELECT') {
            const selected = select.value;
            const options = [new Option('Default agent','')];
            for (const entry of catalog.entries || []) {
                if (entry.kind === 'agent' && entry.userInvocable !== false && entry.mode !== 'disabled' && !entry.missing && !entry.unsupportedAgentFields?.length) options.push(new Option(entry.name,entry.id));
            }
            if (selected && !options.some(option => option.value === selected)) {
                const name = select.selectedOptions[0]?.textContent?.replace(/ \(unavailable\)$/,'') || selected;
                options.push(new Option(name+' (unavailable)',selected));
            }
            select.replaceChildren(...options);
            select.value = selected;
        }
        renderSources();
        schedulePreview();
    };
    const schedulePreview = () => {
        if (!preview?.open) return;
        clearTimeout(preview.timer);
        preview.timer = setTimeout(async () => {
            const args = sourceArguments();
            try {
                const plan = await request('context.preview', args);
                if (!signal.aborted && JSON.stringify(args) === JSON.stringify(sourceArguments())) show(previewEntries, (plan.entries || []).map(entry => entry.name + ' · ' + entry.loadReason).join('\n') || 'No sources will load.');
            } catch (error) {
                if (!signal.aborted) show(previewEntries, 'Preview unavailable. ' + error.message);
            }
        }, 180);
    };
    let readingScope;
    const loadScope = async () => {
        const {workspaceId} = sourceArguments();
        if (!workspaceId || catalog?.workspaceId === workspaceId || readingScope === workspaceId) return;
        const revision = catalogRevision;
        readingScope = workspaceId;
        try {
            const next = await request('context.get',{workspaceId});
            if (!signal.aborted && revision === catalogRevision && workspaceId === sourceArguments().workspaceId && next.workspaceId === workspaceId) {
                rememberCatalog(next,workspaceId);
                replaceCatalog(next);
            }
        } catch {
            // Refresh is the explicit path that reports owner or source errors.
        } finally {
            if (readingScope === workspaceId) readingScope = null;
        }
    };
    const run = () => {
        if (submitting()) return;
        const failed = error => { if (form.isConnected) show(status, error.message); };
        if (draft.contextRecovery?.phase === 'created') return void onCreated(draft.contextRecovery.runId).catch(failed);
        const args = sourceArguments();
        void refreshNewChatContext({draft, args, supported, request, persist, sourceArguments, changed: next => {
            if (next) rememberCatalog(next,args.workspaceId);
            mounted.get(draft)?.(next,args.workspaceId);
        }}).catch(failed);
    };
    action.onclick = run;
    action.onmousedown = event => event.preventDefault();
    if (picker) {
        picker.open = !!draft.sourcePickerOpen;
        filter.value = draft.sourceFilter || '';
        preview.open = !!draft.sourcePreviewOpen;
        picker.ontoggle = () => {
            draft.sourcePickerOpen = picker.open;
            if (picker.open) { renderSources(); entries.scrollTop = draft.sourceScroll || 0; void loadScope(); }
        };
        preview.ontoggle = () => { draft.sourcePreviewOpen = preview.open; schedulePreview(); };
        filter.oninput = () => { draft.sourceFilter = filter.value; renderSources(); };
        review.onclick = () => {
            const setup = picker.closest('details[data-setup-disclosure]');
            if (setup) setup.open = true;
            picker.open = true;
            filter.focus();
        };
        refresh.onclick = run;
        refresh.onmousedown = event => event.preventDefault();
        form.addEventListener('change', event => {
            if (event.target.name === 'workspaceId') void loadScope();
            schedulePreview();
        }, {signal});
        signal.addEventListener('abort', () => clearTimeout(preview.timer), {once:true});
        renderSources();
        entries.scrollTop = draft.sourceScroll || 0;
        entries.onscroll = () => { draft.sourceScroll = entries.scrollTop; };
        schedulePreview();
    }
    const updateMounted = (next,workspaceId) => {
        if (next && workspaceId === sourceArguments().workspaceId) replaceCatalog(next);
        update();
    };
    mounted.set(draft,updateMounted);
    signal.addEventListener('abort',()=>{
        if (mounted.get(draft) === updateMounted) mounted.delete(draft);
    },{once:true});
    update();
    return update;
}

// Refresh validates choices on the owner. Only its settled pre-create receipt can
// retire an existing Send; checking a receipt never replays the request.
export async function refreshNewChatContext({draft, args, request, supported, persist, changed, sourceArguments = () => args}) {
    if (busy.has(draft)) return;
    const previous = draft.contextRecovery, submission = draft.submission;
    busy.add(draft);
    changed();
    try {
        if (!supported) throw Error('Update the owning computer to refresh context from this draft.');
        if (submission && !(previous?.proven && previous?.requestId === submission.id)) {
            const receipt = await request('chat.start.status', {requestId: submission.id});
            if (receipt.status === 'created' && receipt.runId) {
                draft.contextRecovery = {phase: 'created', message: 'The previous Send started a chat.', runId: receipt.runId};
                return;
            }
            if (!['context-stale','rejected'].includes(receipt.status)) {
                draft.contextRecovery = {phase: 'uncertain', message: 'The owner has not confirmed the previous Send. Check again, or retry the original Send.'};
                return;
            }
        }
        const result = await request('chat.context.refresh', args);
        if (result.workspaceId !== args.workspaceId || !Array.isArray(result.issues)) throw Error('The owner returned a refresh for a different workspace.');
        if (result.issues.some(issue => issue.sourceId && issue.sourceName)) {
            draft.sourceLabels = {...draft.sourceLabels,...Object.fromEntries(result.issues.filter(issue=>issue.sourceId&&issue.sourceName).map(issue=>[issue.sourceId,issue.sourceName]))};
        }
        if (result.catalog) changed(result.catalog);
        const current = JSON.stringify(args) === JSON.stringify(sourceArguments());
        if (!current || !result.refreshed || result.issues.length) {
            draft.contextRecovery = {
                phase: current && result.issues.some(issue => ['CONTEXT_SOURCE_UNAVAILABLE','CONTEXT_SOURCE_DISABLED','CONTEXT_VALIDATION_FAILED'].includes(issue.code)) ? 'review' : 'retry',
                requestId: submission?.id, proven: !!submission,
                message: current ? result.issues.map(issue => issue.message).filter(Boolean).join(' ') || 'Context could not be refreshed. Try again.' : 'Source choices changed during refresh. Refresh context to check the current choices.'
            };
            return;
        }
        if (submission && draft.submission === submission) {
            delete draft.submission;
            delete draft.sentAt;
            draft.id = crypto.randomUUID();
            draft.issuedAt = new Date().toISOString();
        }
        draft.contextRecovery = {phase: 'ready', message: 'Context refreshed'};
    } catch (error) {
        const phase = previous?.phase === 'uncertain' ? 'uncertain' : 'retry';
        draft.contextRecovery = {...previous, phase, message: error.message};
    } finally {
        busy.delete(draft);
        changed();
        await persist();
    }
}
