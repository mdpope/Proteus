import {randomUUID} from 'node:crypto';
import {revision} from '../scheduling/schedules.js';
import {normalizeProviderUsage} from '../telemetry/usage.js';
import {chatRecoveryState} from '../../../public/features/chats/chat-recovery-state.js';
export const allowanceFailure=error=>['usageLimitExceeded','rateLimitExceeded','usage_limit_reached','rate_limit','quota_exceeded','session_quota_exceeded','user_weekly_rate_limited','user_global_rate_limited','user_model_rate_limited','rate_limited'].includes(error?.code)||/^(?:Claude\s+rate_limit\b)|(?:usage|allowance|premium requests?|quota) (?:limit (?:has been )?(?:reached|exceeded)|exhausted|exceeded|used up)|(?:you(?:'ve| have) (?:hit|reached) your (?:usage|rate) limit)|\b(?:exceeded|exhausted|used up)\b.{0,60}\b(?:quota|allowance|premium requests?)\b/i.test(error?.message||'');
const prompt='Continue this conversation from where the allowance-limited turn left off. Preserve completed work and do not repeat completed external actions. Finish the current work before queued follow-up messages.';
const failed=run=>['failed','interrupted'].includes(run.status)&&!run.archivedAt;
const applicable=(run,windows)=>{
 const model=run.modelCapabilities?.id||run.schedule.model,family=String(model).match(/opus|sonnet|haiku/i)?.[0].toLowerCase();
 return windows.filter(w=>!w.modelId||!model||model==='default'||w.modelId===model).filter(w=>run.schedule.provider!=='claude'||!family||!(/(?:opus|sonnet|haiku)/i.test(w.modelFamily||w.id)&&!(w.modelFamily||w.id).toLowerCase().includes(family)));
};
const fresh=(quota,now)=>quota?.available&&!quota.stale&&!quota.error&&(!quota.observedAt||Number.isFinite(Date.parse(quota.observedAt))&&Math.abs(now-Date.parse(quota.observedAt))<300000);
// A window is exhausted at 0% remaining or when the provider rejected requests in it.
const exhausted=w=>!w.unlimited&&(w.remainingPercent===0||w.status==='rejected');
const FALLBACK_MS=60*60*1000,UNAVAILABLE_GRACE_MS=30*60*1000;
export function allowanceReset(run,quota,now){
 if(!fresh(quota,now))return null;
 const windows=applicable(run,quota.windows||[]),blocked=windows.filter(exhausted);
 if(!blocked.length||blocked.some(w=>!Number.isFinite(Date.parse(w.resetAt))||Date.parse(w.resetAt)<=now||w.resetSource&&w.resetSource!=='provider'))return null;
 return {resetAt:new Date(Math.max(...blocked.map(w=>Date.parse(w.resetAt)))).toISOString(),windowIds:blocked.map(w=>w.id)};
}
/** The provider reset recorded on the failure itself (for example Claude's rate-limit event). */
export function failureReset(run){
 const state=chatRecoveryState(run);if(!state)return null;
 const event=run.events.findLast?.(e=>e.at===state.eventAt&&e.data?.failure?.kind==='allowance')||run.events.filter(e=>e.at===state.eventAt&&e.data?.failure?.kind==='allowance').pop();
 const value=Date.parse(event?.data?.failure?.resetAt);return Number.isFinite(value)?value:null;
}
/**
 * When to continue an allowance-limited turn, in order of evidence:
 * a fresh quota with a provider reset; a fresh quota showing allowance is already
 * back (continue now); the reset the provider reported with the failure; and,
 * only when the owner opted in and nothing else is known, an hourly retry.
 */
export function continuationPlan(run,quota,now,{fallback=false}={}){
 const reset=allowanceReset(run,quota,now);if(reset)return {...reset,source:'quota'};
 if(fresh(quota,now)&&!applicable(run,quota.windows||[]).some(exhausted))return {resetAt:new Date(now).toISOString(),windowIds:[],source:'available'};
 const reported=failureReset(run);if(reported)return {resetAt:new Date(Math.max(reported,now)).toISOString(),windowIds:[],source:'failure'};
 return fallback?{resetAt:new Date(now+FALLBACK_MS).toISOString(),windowIds:[],source:'fallback'}:null;
}
const planNote=plan=>!plan?'Provider-reported allowance reset is unavailable. Manual continuation is still available.':plan.source==='available'?'Allowance is available again.':plan.source==='fallback'?'The provider did not report a reset time. Proteus will try again every hour.':null;
// One owner/runner persists intent and delivery in the same run record. A fresh
// quota check never performs a model turn. Timers scan UTC instants, so long waits,
// restart and sleep do not depend on a renderer or a platform timeout limit.
export class AllowanceContinuation {
 constructor(engine,{readQuota,intervalMs=1000,delayMs=5000}={}){
  Object.assign(this,{engine,delayMs,readQuota:readQuota||this.providerQuota.bind(this)});this.inflight=new Map();
  this.timer=setInterval(()=>void this.tick(),intervalMs);this.timer.unref?.();
 }
 now(){return Date.parse(this.engine.now());}
 fingerprint(run){const schedule=structuredClone(run.schedule);if(schedule.context)delete schedule.context.suppliedAt;const profile=this.engine.describePermissions(run),permissions={id:profile.id,mode:profile.mode,folders:profile.folders,rules:profile.rules,readOnlyTools:profile.readOnlyTools};return revision({schedule,sessionId:run.providerSessionId,permissions,chatPermissionRevision:run.chatPermissionRevision,chatPermission:run.chatPermission});}
 async providerQuota(run){
  const provider=this.engine.providers[run.schedule.provider];if(!provider?.quota)return {available:false};
  let timer;try{return normalizeProviderUsage(run.schedule.provider,await Promise.race([provider.quota(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Allowance check timed out.')),10000);timer.unref?.();})]),this.now());}finally{clearTimeout(timer);}
 }
 isAllowanceFailure(run){const state=chatRecoveryState(run);return !!state&&(run.events.some(e=>e.data?.failure?.kind==='allowance'&&e.at===state.eventAt)||allowanceFailure({message:state.eventText}));}
 onInput(run,messageId){const pending=run.allowanceContinuation?.pending;if(pending&&pending.id!==messageId&&!['delivered','cancelled'].includes(pending.state)){pending.state='cancelled';pending.reason='New input or manual continuation superseded this wait.';}}
 async command(id,{action,enabled,expectedFailureEventAt}={}){
  const run=this.engine.getRun(id);if(this.engine.stopping||this.engine.updateBarrier)throw Error('Wait for the current application transition.');this.engine.updateGuard?.();
  if(!['chat','manual','scheduled','schedule'].includes(run.trigger))throw Error('Open an eligible conversation before configuring allowance continuation.');
  run.allowanceContinuation??={enabled:false};const policy=run.allowanceContinuation;policy.version=(policy.version||0)+1;
  if(action==='allowance-auto'){
   if(typeof enabled!=='boolean')throw Error('Choose whether automatic allowance continuation is enabled.');policy.enabled=enabled;
   if(!enabled&&policy.pending)policy.pending.state='cancelled';this.engine.persist(run);
   if(enabled&&failed(run)&&this.isAllowanceFailure(run))await this.refresh(run,true);return run;
  }
  if(action==='allowance-cancel'){if(policy.pending)policy.pending.state='cancelled';this.engine.persist(run);return run;}
  if(!['allowance-arm','allowance-check'].includes(action)||!failed(run)||run.failureEventAt!==expectedFailureEventAt||!this.isAllowanceFailure(run))throw Error('The allowance failure changed. Refresh this chat before scheduling continuation.');
  await this.refresh(run,action==='allowance-arm');if(action==='allowance-arm'&&!['waiting','delivered'].includes(policy.pending?.state))throw Error(run.allowanceStatus?.note||'A provider-reported reset time is unavailable.');return run;
 }
 async refresh(run,arm=false){
  const failure=run.failureEventAt,signature=this.fingerprint(run),version=run.allowanceContinuation?.version,quota=await this.readQuota(run);
  if(this.engine.stopping||!failed(run)||run.failureEventAt!==failure||this.fingerprint(run)!==signature||run.allowanceContinuation?.version!==version)return;
  // The hourly fallback is only for the opt-in preference, never a one-shot request.
  const reset=continuationPlan(run,quota,this.now(),{fallback:arm&&run.allowanceContinuation?.enabled===true});
  run.allowanceStatus={failureEventAt:failure,...reset,note:planNote(reset),checkedAt:this.engine.now()};
  if(reset&&arm){
   run.allowanceContinuation??={enabled:false};const old=run.allowanceContinuation.pending;
   if(!old||old.failureEventAt!==failure||old.state==='cancelled')run.allowanceContinuation.pending={id:'allowance_'+randomUUID().replaceAll('-',''),state:'waiting',failureEventAt:failure,fingerprint:signature,...reset,checkedAt:this.engine.now(),nextAttemptAt:new Date(Date.parse(reset.resetAt)+this.delayMs).toISOString()};
  }
  this.engine.persist(run);
 }
 settled(run){if(failed(run)&&this.isAllowanceFailure(run)&&!this.engine.stopping)void this.once(run.id,()=>this.refresh(run,run.allowanceContinuation?.enabled===true));}
 once(id,fn){if(this.inflight.has(id))return this.inflight.get(id);const task=Promise.resolve().then(fn).catch(error=>{const run=this.engine.runs.get(id);if(run&&!this.engine.stopping){run.allowanceStatus={...run.allowanceStatus,note:error.message};try{this.engine.persist(run);}catch{}}}).finally(()=>this.inflight.delete(id));this.inflight.set(id,task);return task;}
 async tick(){
  if(this.engine.stopping||this.engine.updateBarrier)return;
  // Recover opt-in intent if shutdown interrupted discovery before a wait could
  // be saved. A cancelled wait for this failure is never silently re-armed.
  for(const run of this.engine.runs.values())if(run.allowanceContinuation?.enabled&&failed(run)&&run.allowanceContinuation.pending?.failureEventAt!==run.failureEventAt&&!this.inflight.has(run.id)&&(!run.allowanceStatus?.checkedAt||this.now()-Date.parse(run.allowanceStatus.checkedAt)>=60000)&&this.isAllowanceFailure(run))this.settled(run);
  // An hourly fallback has no provider reset; look for returned allowance every five minutes.
  for(const run of this.engine.runs.values()){const pending=run.allowanceContinuation?.pending;if(pending?.state==='waiting'&&pending.source==='fallback'&&Date.parse(pending.nextAttemptAt)>this.now()&&!(this.now()-Date.parse(pending.checkedAt)<300000)&&!this.inflight.has(run.id))void this.once(run.id,()=>this.recheck(run,pending));}
  await Promise.all([...this.engine.runs.values()].filter(run=>run.allowanceContinuation?.pending?.state==='waiting'&&Date.parse(run.allowanceContinuation.pending.nextAttemptAt)<=this.now()).map(run=>this.once(run.id,()=>this.attempt(run))));
 }
 async recheck(run,pending){
  pending.checkedAt=this.engine.now();const quota=await this.readQuota(run);
  if(this.engine.stopping||run.allowanceContinuation?.pending!==pending||pending.state!=='waiting')return;
  if(continuationPlan(run,quota,this.now())?.source==='available')Object.assign(pending,{source:'available',resetAt:this.engine.now(),nextAttemptAt:this.engine.now()});
  this.engine.persist(run);
 }
 async attempt(run){
  const pending=run.allowanceContinuation.pending;
  if(run.events.some(e=>e.data?.delivery?.id===pending.id)){pending.state='delivered';this.engine.persist(run);return;}
  if(!failed(run)||run.failureEventAt!==pending.failureEventAt||this.fingerprint(run)!==pending.fingerprint){pending.state='cancelled';pending.reason='Chat/session or permissions changed.';this.engine.persist(run);return;}
  const quota=await this.readQuota(run);
  // Manual input, permission/context changes and an update can arrive during I/O.
  if(this.engine.stopping||this.engine.updateBarrier)return;
  if(run.allowanceContinuation.pending!==pending||pending.state!=='waiting'||!failed(run)||run.failureEventAt!==pending.failureEventAt||this.fingerprint(run)!==pending.fingerprint)return;
  const windows=applicable(run,quota?.windows||[]),required=pending.windowIds.map(id=>windows.find(w=>w.id===id)),now=this.now();
  // A fresh quota decides. Without one, continue only on the provider's own evidence:
  // a reset reported with the failure (or the opted-in hourly retry) has passed, or a
  // quota-based reset passed long enough ago that the usage service itself is down.
  // The continued turn is then the authoritative allowance check.
  const due=Date.parse(pending.resetAt);
  const ready=fresh(quota,now)?required.every(w=>w&&(w.unlimited||Number.isFinite(w.remainingPercent)&&w.remainingPercent>0))&&!windows.some(exhausted)
   :Number.isFinite(due)&&(['failure','fallback'].includes(pending.source)?due<=now:due+UNAVAILABLE_GRACE_MS<=now);
  if(!ready){const reset=allowanceReset(run,quota,now);Object.assign(pending,reset||{}, {nextAttemptAt:new Date(reset?Date.parse(reset.resetAt)+this.delayMs:now+60000).toISOString(),reason:quota?.error||'Waiting for fresh available allowance.'});this.engine.persist(run);return;}
  pending.state='delivered';pending.dispatchedAt=this.engine.now();
  // A follow-up queued during the failed turn can select a different next model.
  // Recover this turn with its own options; queued messages retain their options.
  try{await this.engine.send(run.id,prompt,'queue',pending.id,run.schedule);}
  catch(error){pending.state='attention';pending.reason='Continuation delivery requires inspection: '+error.message;if(run.status==='queued')run.deferredStart=true;try{this.engine.persist(run);}catch{}throw error;}
 }
 close(){clearInterval(this.timer);return Promise.allSettled([...this.inflight.values()]);}
}
