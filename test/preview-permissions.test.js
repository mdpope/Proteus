import test from 'node:test';
import assert from 'node:assert/strict';
import {approvalDetails,mcpConnectionRows,renderRunDetails} from '../public/features/chats/chat-details.js';
import {previewApprovalChoices,previewApprovalRequest,previewRememberChoices,previewRememberDialog,previewRememberEffect,previewPermissionHelp,previewChatModeToggle} from '../public/shared/navigation/preview-permissions.js';

test('schedule reset confirmation shows the exact scope and only a one-time decision',()=>{
 const request={question:'Clear 1 saved approval for Example <schedule> on this owner?',details:{kind:'schedule-access-reset',managedApprovalRequired:true},permissionChoices:[]};
 const html=previewApprovalChoices(request);
 assert.match(html,/Clear 1 saved approval for Example &lt;schedule&gt; on this owner/);
 assert.match(html,/id="approve">Reset saved permissions/);
 assert.doesNotMatch(html,/data-preview-remember/);
});
const context={id:'context',workspaceId:'original',mode:'custom',workspaceMode:'custom',folders:[{path:'/synthetic/project',access:'read'}],rules:[],chatFolders:[]};
test('details collapse long lists and preserve the actions for a captured chat',()=>{
 const run={id:'test',status:'completed',contextUsage:{modelContextWindow:10000,last:{totalTokens:2100}},schedule:{model:'model',context:{sourceWorkspaces:[{workspaceName:'Shared workspace',categories:['mcps']}],entries:[{kind:'mcp',name:'Test tool',path:'/test/path'}]}},permissionContext:context};
 const html=renderRunDetails(run,{mcp:true,desktopPreview:true});
 assert.match(html,/<section class="card chat-detail-sections" data-chat-detail="permissions">/);
 assert.match(html,/<h2>Context &amp; tools<\/h2>[\s\S]*value="0.21"/);
 assert.match(html,/<h2>Run tools<\/h2>[\s\S]*Automatic continuation[\s\S]*Files &amp; exports[\s\S]*Diagnostics/);
 assert.match(html,/Inherited workspace settings[\s\S]*Shared workspace/);
 assert.match(html,/Test tool[\s\S]*Copy path/);
 assert.match(html,/data-export="markdown"/);
 assert.match(html,/Manage connections/);
 assert.doesNotThrow(()=>renderRunDetails({id:'legacy',schedule:{}}));
});
test('tool connections show prior failures separately and only selected tools can start sign-in',()=>{
 const html=mcpConnectionRows([{name:'Slack',status:'needs-auth',selected:false,remote:true},{name:'Test',status:'needs-auth',remote:true,canLogin:true}]);
 assert.match(html,/Slack[\s\S]*Previously reported: Needs sign-in/);
 assert.doesNotMatch(html,/data-connect-mcp="Slack"/);
 assert.match(html,/data-connect-mcp="Test"/);
});
test('preview sidebar is one compact destination without workspace mutations or embedded dialogs',()=>{
 const normal=approvalDetails(context),preview=approvalDetails(context,{desktopPreview:true,workspaceName:'Original workspace'});
 assert.match(normal,/Workspace tool approvals/);assert.match(preview,/Original workspace defaults/);
 assert.match(preview,/Saved permissions/);assert.match(preview,/data-preview-add-folder/);assert.match(preview,/data-preview-workspace-permissions/);
 assert.match(preview,/<details class="chat-detail-list" data-chat-detail="folder-access"><summary>Folder access/);
 for(const absent of ['Bounded Autopilot','data-permission-mode','data-save-permissions','data-chat-folder-path','data-chat-autoapprove'])assert.ok(!preview.includes(absent),absent+' must stay out of the sidebar');
 assert.match(previewPermissionHelp('codex'),/each approval request received from the provider/);assert.match(previewPermissionHelp('codex'),/Codex/);
 assert.match(previewChatModeToggle(context),/data-preview-chat-mode="autopilot"/);assert.match(previewChatModeToggle(context),/data-preview-chat-mode="custom"/);assert.match(previewChatModeToggle(context),/data-preview-chat-mode="ask"/);assert.doesNotMatch(previewChatModeToggle(context),/<select/);
});
test('Remember shows exactly supported narrow host scopes, keeping broad mode switches out of requests',()=>{
 const request={details:{kind:'shell',fullCommandText:'node fixture.js'},permissionChoices:[{value:'always-tool',label:'Always allow command'},{value:'autopilot-workspace',label:'Auto approve'}]};
 const html=previewApprovalChoices(request);assert.match(html,/Allow once/);assert.match(html,/data-preview-remember/);assert.doesNotMatch(html,/<details|Auto-approve|data-permission-answer/);
 assert.deepEqual(previewRememberChoices(request).map(choice=>choice.value),['always-tool']);
 assert.match(previewRememberDialog(request),/This workspace · This exact command/);assert.doesNotMatch(previewRememberDialog(request),/This chat/);
 assert.match(previewRememberEffect(request,'always-tool'),/scripts or inputs can change later/);
 assert.doesNotMatch(previewApprovalChoices({details:{kind:'shell',requestSandboxBypass:true},permissionChoices:[]}),/data-preview-remember/);
});
test('server-wide MCP breadth remains in the compact action and untrusted request text is escaped',()=>{
 const pending={details:{kind:'mcp',serverName:'synthetic <script>',toolName:'*'},permissionReason:'No saved approval'};
 const html=previewApprovalRequest(pending);assert.match(html,/Enable all connection tools/);assert.match(html,/All tools/);assert.match(html,/synthetic &lt;script&gt;/);assert.doesNotMatch(html,/<script>/);
 assert.match(previewRememberEffect(pending,'always-tool'),/every tool/);
});
test('removing a chat folder exception does not promise to revoke inherited access',()=>{
 const inherited={...context,chatFolders:[{path:'/synthetic/project/helper',access:'read'}],workspaceFolders:context.folders};
 assert.match(approvalDetails(inherited,{desktopPreview:true}),/Remove exception/);
 assert.match(approvalDetails({...inherited,workspaceMode:'ask'},{desktopPreview:true}),/>Revoke</);
});

test('effective inherited Auto-approve makes read-only inclusion clear and immutable',()=>{
 const html=approvalDetails({...context,chatMode:'inherit',mode:'autopilot',workspaceMode:'autopilot',readOnlyTools:false},{desktopPreview:true});
 assert.match(html,/including service changes/);assert.match(html,/data-preview-read-only checked disabled/);
});

test('scoped runs can remove an old override and remember the exact owner-offered command',()=>{
 const scoped={...context,scopedCommands:true,chatMode:'autopilot'};
 assert.match(previewChatModeToggle(scoped),/Use schedule permissions/);
 assert.doesNotMatch(previewChatModeToggle(scoped),/data-preview-chat-mode="autopilot"/);
 const request={question:'Allow this scoped command? "fixture" "<path>"',details:{kind:'scoped-command'},permissionChoices:[{value:'allow-schedule',label:'Exact command'}]};
 assert.match(previewApprovalChoices(request),/data-preview-allow-exact-command/);
 assert.match(previewApprovalChoices(request),/&lt;path&gt;/);
 assert.doesNotMatch(previewApprovalChoices({...request,permissionChoices:[]}),/data-preview-allow-exact-command/);
 const variants={...request,permissionChoices:[...request.permissionChoices,{value:'allow-schedule-scoped',label:'Variations'}]};
 assert.match(previewApprovalChoices(variants),/Remember variations/);
 assert.match(previewRememberEffect(variants,'allow-schedule-scoped'),/writable folders/);
 const entrypoint={...request,permissionChoices:[...request.permissionChoices,{value:'allow-schedule-entrypoint',label:'Read files'}]};
 assert.match(previewRememberDialog(entrypoint),/approved data files with cat/);assert.match(previewRememberEffect(entrypoint,'allow-schedule-entrypoint'),/JSON stdin/);
 const structured={...request,details:{...request.details,commandIdentity:{input:'json-stdin'}}};
 assert.match(previewApprovalChoices(structured),/Remember this command with JSON input/);
 assert.doesNotMatch(previewApprovalChoices(structured),/Remember variations/);
 const edit={details:{kind:'write'},permissionChoices:[{value:'allow-schedule',label:'Allow writing for this schedule (saved automatically)'},{value:'autopilot-workspace',label:'Save auto-approval'}]};
 assert.deepEqual(previewRememberChoices(edit).map(choice=>choice.value),['allow-schedule']);
 assert.match(previewRememberDialog(edit),/This schedule/);
});
