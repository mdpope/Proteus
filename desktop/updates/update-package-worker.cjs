const {parentPort,workerData}=require('node:worker_threads');
const packageTools=require('./update-package.cjs'),storage=require('./update-storage.cjs'),maintenance=require('./update-maintenance.cjs'),attention=require('./attention-reconciliation.cjs');
const archives=require('./recovery-archive.cjs');
async function work(){
 const {method,args}=workerData;
 if(!['inspectPackage','copyTree','inventoryStorage','retireStaging','maintenancePlan','applyMaintenance','attentionPlan','reconcileAttention','compressPreviousRecovery','extractVerifiedRecovery'].includes(method))throw Error('Unsupported package worker operation.');
 const result=await (packageTools[method]||storage[method]||maintenance[method]||attention[method]||archives[method])(...args);parentPort.postMessage({result});
}
void work().catch(error=>parentPort.postMessage({error:error.message,code:error.code}));
