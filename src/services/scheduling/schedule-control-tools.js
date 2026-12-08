import {managedRequirementsSchema} from '../integrations/managed-requirements.js';
import {workspaceSourcesSchema,executionPermissionsSchema} from './schedule-tool-schemas.js';

// The provider replaces thrown tool errors with a generic failure. Return
// reviewed diagnostics as a structured failure, without source bytes or
// exception details from filesystem, provider, or credential adapters.
const failures=[
 ['Schedule changed. Read the current revision before proceeding.','SCHEDULE_REVISION_CHANGED','Read the schedule again and retry with its current revision.'],
 ['Schedule access is not authorized for this exact scope.','SCHEDULE_ACCESS_REQUIRED','Request the exact required actions for this schedule on its owner.'],
 ['Choose this owning computer from computers.','SCHEDULE_WRONG_OWNER','Schedule controls are local to the owner returned by computers. Use that owner’s approved chat to request access.'],
 ['Schedule access was denied.','SCHEDULE_ACCESS_DENIED','The owner declined this exact schedule scope.'],
 ['Paused schedule creation was denied.','SCHEDULE_CREATE_DENIED','The owner declined creating this paused schedule.'],
 ['The originating context or schedule workspace changed during approval.','SCHEDULE_CREATE_SCOPE_CHANGED','Review the current owner workspace and request creation again.'],
 ['Choose an export inside this schedule','SCHEDULE_EXPORT_LOCATION','Place the export inside one of the schedule’s configured working folders.'],
 ['Source/export changed.','SCHEDULE_EXPORT_CHANGED','Regenerate the export, verify its hashes, and preview again.'],
 ['Source ownership mismatch.','SCHEDULE_SOURCE_MISMATCH','Use an export from this schedule’s original source manifest.'],
 ['Schedule resources changed. Review or revoke its saved access overlay','SCHEDULE_SAVED_ACCESS_REVIEW_REQUIRED','The proposed sources change the identity covered by saved approvals. Review saved schedule access before reconciling.'],
 ['Saved schedule access is missing managed connection identity pins.','SCHEDULE_SAVED_ACCESS_REVIEW_REQUIRED','Saved schedule approvals lack current managed connection identity pins. Review saved schedule access.'],
 ['Refresh the context list before selecting sources.','SCHEDULE_SOURCE_NOT_IN_CATALOG','An explicit source ID is absent from the execution catalog. Refresh the catalog and compare the selected IDs.'],
 ['A selected source is disabled.','SCHEDULE_SOURCE_DISABLED','A selected source is disabled in the execution workspace. Check the exact source ID and loading mode.'],
 ['A selected source registration was removed.','SCHEDULE_SOURCE_REMOVED','A selected source folder is no longer registered or available. Review the source registration.'],
 ['A selected source is unavailable.','SCHEDULE_SOURCE_UNAVAILABLE','A selected source was omitted from the prepared context. Refresh sources before testing.'],
 ['Selected sources have loading errors.','SCHEDULE_SOURCE_LOADING_FAILED','Review the configured source and working folders for loading errors.'],
 ['A source was disabled.','SCHEDULE_SOURCE_DISABLED','A captured source was disabled in the execution workspace. Review its loading mode and refresh the selection.'],
 ['A selected MCP source is disabled on this owner.','SCHEDULE_MCP_DISABLED','A saved MCP server name matches a disabled source in the execution catalog. Review the named server and its selected source.'],
 ['Two selected MCP sources have the same name.','SCHEDULE_MCP_NAME_CONFLICT','Two selected MCP definitions share a server name. Review the exact source IDs.'],
 ['MCP definition changed.','SCHEDULE_MCP_CHANGED','The selected MCP definition changed on disk. Refresh its captured source.'],
 ['Selected MCP source or folder changed.','SCHEDULE_MCP_PATH_CHANGED','The selected MCP source or folder path changed. Refresh its captured source.'],
 ['Missing environment variable for ','SCHEDULE_MCP_ENVIRONMENT','A selected MCP needs an environment variable on the owner. Check its configuration there.'],
 ['This schedule already has an active run.','SCHEDULE_RUN_ACTIVE','Wait for the active run to finish before starting a test.'],
 ['The schedule or its resources changed.','SCHEDULE_ACCESS_REVIEW_CHANGED','Review saved access again before requesting the reset.'],
 ['The saved access reset was denied.','SCHEDULE_ACCESS_RESET_DENIED','The owner declined the saved access reset.'],
 ['Reset saved access from the schedule editor','SCHEDULE_ACCESS_RESET_REQUIRES_CHAT','Use the schedule editor or an ordinary owner chat so the owner can approve the exact reset.'],
];
const preflightStages=new Set(['configuration','source-selection','command-runtime','working-folders','provider-model','mcp-sources','managed-connections','effective-permissions']);
function operationFailure(error){
 const runtime={
  SCHEDULE_EXECUTION_UNSUPPORTED:'The provider cannot enforce the configured command sandbox on this owner.',
  SCHEDULE_EXECUTOR_UNAVAILABLE:'The owner could not verify its command sandbox runtime.',
 };
 const known=typeof error?.message==='string'?failures.find(([prefix])=>error.message.startsWith(prefix)):null;
 const runtimeMessage=Object.hasOwn(runtime,error?.code)?runtime[error.code]:null;
 const code=known?.[1]||(runtimeMessage?error.code:'SCHEDULE_CONFIGURATION_FAILED');
 const message=known?.[2]||runtimeMessage||'The owner rejected the schedule operation. Review its configuration and the failed stage.';
 const stage=code==='SCHEDULE_SAVED_ACCESS_REVIEW_REQUIRED'?'saved-access':preflightStages.has(error?.scheduleStage)?error.scheduleStage:'schedule-operation';
 return {resultType:'failure',textResultForLlm:JSON.stringify({error:{code,stage,message}}),sessionLog:'Schedule operation failed: '+code};
}
export function scheduleControlTools(control,runId){
 if(!control)return [];
 const turn=runId?control.service?.engine.running.get(runId):null;
 return [{name:'proteus_schedules',defer:'never',description:'Control schedules on this explicit owning computer. Discover computers, request exact schedule-read/update/test/stop/refresh access for named schedule IDs, then list/read fresh revisions. create-paused creates a new paused schedule on the owner in its configured default workspace. Supply a stable UUID operationId and changes with a name and optional schedule fields. The originating chat gets read access after explicit owner approval. review-access previews the saved approvals for one schedule. In an ordinary chat on its owner, reset-access requires schedule-configure-permissions, future-runs, the observed expectedRevision and reviewDigest, a stable operationId, and separate human approval. It clears the saved access overlay for that schedule. The owner can also reset it under Saved workflow access in the schedule editor. Source reconciliation requires exact export/manifest hashes, expectedRevision and future-runs scope; preview-reconcile returns planDigest, reconcile requires it plus operationId and preserves enabled/history. Both require schedule-configure-permissions. refresh-catalog rescans configured sources without editing schedule selections. Status pages newest runs first. Read includes saved and resolved configuration; sources pages metadata in the base/referenced workspace catalogs. Preview validates changes without saving or starting a run and uses future-runs scope plus expectedRevision. Preflight and test receipts include resolved folders, sources and permissions; these do not guarantee unattended execution. Internal agents require approved owner scopes; a chat grant or filesystem access does not grant schedule control. Changing future permission profiles additionally requires schedule-configure-permissions; no action answers pending approvals. Updates/enabling/disabling require expectedRevision and future-runs scope; they never rewrite captured runs. Preflight/start-test uses current model/source/permission checks, preserves paused recurring triggers, rejects native service replacements and overlapping runs. Start/retry require stable operationId and return durable task/run receipts, not completion. Retry explicitly selects future-runs or captured-run settings. Status exposes run linkage, model completion, results and human-only pending approvals. Stop-test targets an exact owner-started manual/test run and its captured revision; it cannot stop arbitrary recurring jobs. Source refresh explicitly chooses future-runs or an idle existing-run with expectedRunRevision. Never approve another agent request, raw-edit run JSON, introduce blanket shell approvals or migrate native service ownership.',parameters:{type:'object',properties:{
 action:{type:'string',enum:['computers','request-access','create-paused','list','read','review-access','reset-access','sources','preview','refresh-catalog','preview-reconcile','reconcile','update','enable','disable','preflight','start-test','status','retry-test','stop-test','refresh-sources']},hostId:{type:'string'},scheduleId:{type:'string'},limit:{type:'integer',minimum:1,maximum:100},cursor:{type:'string'},scheduleIds:{type:'array',minItems:1,maxItems:100,items:{type:'string'}},actions:{type:'array',minItems:1,items:{type:'string',enum:['schedule-read','schedule-update','schedule-test','schedule-stop','schedule-refresh','schedule-configure-permissions']}},sourceExport:{type:'object',required:['exportPath','exportSha256','manifestSha256'],additionalProperties:false,properties:{exportPath:{type:'string'},exportSha256:{type:'string'},manifestSha256:{type:'string'}}},planDigest:{type:'string'},reviewDigest:{type:'string'},expectedRevision:{type:'string'},operationId:{type:'string'},runId:{type:'string'},retryOf:{type:'string'},expectedRunRevision:{type:'string'},settingsScope:{type:'string',enum:['future-runs','captured-run','existing-run']},changes:{type:'object',additionalProperties:false,properties:{name:{type:'string'},cron:{type:'string'},timezone:{type:'string'},provider:{type:'string'},model:{type:'string'},reasoningMode:{type:'string'},reasoningEffort:{type:'string'},contextTier:{type:'string'},serviceTier:{type:'string'},prompt:{type:'string'},misfire:{type:'string',enum:['skip','coalesce']},autoRefreshSources:{type:'boolean'},contextSelection:{type:'object',additionalProperties:false,properties:{selectedIds:{type:'array',items:{type:'string'}},agentId:{type:['string','null']},includeDefaults:{type:'boolean'}}},mcpServerNames:{type:'array',items:{type:'string'}},managedConnections:managedRequirementsSchema,managedConnectionWorkspaceId:{type:'string'},workspaceSources:workspaceSourcesSchema,executionPermissions:executionPermissionsSchema,notifications:{type:'object'}}}
 },required:['action'],additionalProperties:false},handler:async args=>{
  if(runId&&control.service&&(control.service.engine.running.get(runId)!==turn||!turn||turn.controller.signal.aborted))throw Error('This schedule tool no longer belongs to an active turn.');
  try{return JSON.stringify(await control.handle(args,runId||'operator'));}
  catch(error){return operationFailure(error);}
 }}];
}
