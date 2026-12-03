import assert from 'node:assert/strict';
import test from 'node:test';
import {
    newChatContextBlocked, newChatContextRejection, newChatSourceArguments, refreshNewChatContext
} from '../resources/js/new-chat-context.js';

const sameDraft = () => {
    const values = {workspaceId:'owner-workspace', includeDefaults:'true', prompt:'Preserve this draft'};
    const draft = {id:'original-command', values, selectedIds:['original-source']};
    const args = newChatSourceArguments(values,draft,{projectId:'owner-project'});
    draft.submission = {id:draft.id, prepared:{method:'chat.start',args:{...args,prompt:values.prompt}},values};
    return {draft,args};
};
const options = ({draft,args},request) => ({draft,args,request,supported:true,persist:async()=>{},changed:()=>{}});

test('a changed source keeps the original Send until the owner validates the current selection', async () => {
    const {draft,args} = sameDraft(), retained = draft.submission;
    const rejection = Object.assign(Error('Changed'), {code:'CHAT_CONTEXT_STALE',details:{sourceName:'Policy'}});
    assert.equal(newChatContextRejection(rejection,retained,draft),true);
    assert.equal(newChatContextBlocked(draft),true);
    const failed = options({draft,args},async method=>{
        assert.equal(method,'chat.context.refresh');
        return {workspaceId:args.workspaceId,refreshed:false,issues:[{code:'CONTEXT_SOURCE_UNAVAILABLE',message:'Policy is unavailable',sourceId:'original-source'}]};
    });
    await refreshNewChatContext(failed);
    assert.equal(draft.contextRecovery.phase,'review');
    assert.equal(draft.submission,retained);
    const success = options({draft,args},async method=>{
        assert.equal(method,'chat.context.refresh');
        return {workspaceId:args.workspaceId,refreshed:true,issues:[]};
    });
    await refreshNewChatContext({...success,sourceArguments:()=>({...args,selectedIds:[]})});
    assert.equal(draft.contextRecovery.phase,'retry');
    assert.equal(draft.submission,retained);
    await refreshNewChatContext(success);
    assert.equal(draft.contextRecovery.phase,'ready');
    assert.equal(draft.submission,undefined);
    assert.notEqual(draft.id,retained.id);
    assert.equal(draft.values.prompt,'Preserve this draft');
});

test('an uncertain Send checks its original receipt and never starts or refreshes a chat when the outcome is unknown', async () => {
    const model = sameDraft(), retained = model.draft.submission, requests = [];
    const request = async (method,args) => { requests.push([method,args]);return {status:'unknown'}; };
    await refreshNewChatContext(options(model,request));
    assert.deepEqual(requests,[['chat.start.status',{requestId:retained.id}]]);
    assert.equal(model.draft.submission,retained);
    assert.equal(model.draft.contextRecovery.phase,'uncertain');
    await refreshNewChatContext(options(model,async()=>({status:'created',runId:'existing-run'})));
    assert.equal(model.draft.contextRecovery.runId,'existing-run');
    assert.equal(model.draft.submission,retained);
});
