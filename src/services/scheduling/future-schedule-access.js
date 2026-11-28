import {applyFutureScheduleAccess,reviewFutureScheduleAccess} from './access-overlay.js';
import {inspectSchedule} from './schedule-inspection.js';
import {revision} from './schedules.js';

// The editor and agent tool review the same saved overlay, even when the
// overlay itself prevents preflight. Inspect the configured inputs separately.
export function futureScheduleAccessReview(service,schedule){
 const base={...schedule,accessOverlay:undefined};
 let resolved;
 try{resolved=inspectSchedule(service,base);}catch{resolved={mcpServerNames:[],sources:[]};}
 const registry=service.managedConnections?.registry;
 const managed=(schedule.managedConnections||[]).map(({name})=>{
  try{return {name,binding:registry.capture({ownerId:registry.ownerId,workspaceId:schedule.managedConnectionWorkspaceId||resolved.managedConnectionWorkspaceId,names:[name]})[0]};}
  catch{return {name};}
 });
 return reviewFutureScheduleAccess(schedule,{revision:revision(schedule),sourcePins:resolved.sources,mcpNames:resolved.mcpServerNames,managed});
}

export function saveFutureScheduleAccess(engine,schedule,review,value){
 const next=applyFutureScheduleAccess(schedule,review,value);
 const saved=engine.schedules.saveAccessOverlay(schedule.id,next.accessOverlay,review.revision);
 engine.recheckPermissions();engine.emit('change');
 return saved;
}
