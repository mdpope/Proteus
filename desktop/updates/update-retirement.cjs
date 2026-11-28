const fs = require('node:fs');
const path = require('node:path');
const {atomic, digest, fileDigest, recoveryPolicy, tree} = require('./update-package.cjs');

const blocked = new Set(['EACCES', 'EBUSY', 'EPERM', 'ENOTEMPTY']);
const filesFor = job => {
  const base = path.dirname(job.file);
  return {base, intent: path.join(base, 'recovery-retirement-intent.json'), receipt: path.join(base, 'recovery-retirement.json'), progress: path.join(base, 'recovery-retirement-progress.json')};
};
function ordinaryJSON(file, maxBytes) {
  const info = fs.lstatSync(file);
  if (!info.isFile() || info.isSymbolicLink() || info.size > maxBytes) throw Error('Recovery retirement record is invalid.');
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}
function pending(job) {
  const {intent, receipt} = filesFor(job);
  return job.platform === 'win32' && fs.existsSync(intent) && !fs.existsSync(receipt) && ordinaryJSON(intent, 1024 * 1024).schemaVersion === 2;
}
function begin(job, inventory, targets, survivors, damaged) {
  const files = filesFor(job);
  if (fs.existsSync(files.intent) || fs.existsSync(files.receipt)) throw Error('A retirement already exists for this update.');
  const retiredReceipts = targets.map((row, index) => {
    const snapshot = tree(row.directory, {entries: true});
    const info = fs.lstatSync(row.directory, {bigint: true});
    const raw = fs.readFileSync(row.receiptFile, 'utf8');
    if (digest(raw) !== row.receiptHash || damaged.some(item => item.id === row.id && item.actualTree.hash !== snapshot.hash)) throw Error('An older recovery changed before retirement.');
    const snapshotFile = path.join(files.base, `recovery-retirement-tree-${index}.json`);
    if (Buffer.byteLength(JSON.stringify(snapshot.entries, null, 2)) > 32 * 1024 * 1024 - 1) throw Error('An older recovery is too large to record a resumable deletion.');
    atomic(snapshotFile, snapshot.entries);
    return {id: row.id, raw, receipt: JSON.parse(raw), receiptHash: row.receiptHash, snapshotHash: fileDigest(snapshotFile), device: String(info.dev), inode: String(info.ino)};
  });
  const intent = {schemaVersion: 2, jobId: job.id, at: new Date().toISOString(), policyBefore: inventory, retiredReceipts, survivors: survivors.map(row => ({id: row.id, receiptHash: row.receiptHash}))};
  if (Buffer.byteLength(JSON.stringify(intent, null, 2)) > 1024 * 1024 - 1) throw Error('Recovery retirement intent exceeds its supported size.');
  atomic(files.intent, intent);
}
function inspectRetirement(job, {inspect} = {}) {
  const files = filesFor(job), intent = ordinaryJSON(files.intent, 1024 * 1024), inventory = recoveryPolicy(job.recoveryPolicy, job);
  const original = intent.policyBefore;
  if (job.platform !== 'win32' || !job.health || !['verifying', 'awaiting-chat-resume', 'complete'].includes(job.phase) || intent.schemaVersion !== 2 || intent.jobId !== job.id || original?.home !== job.home || original?.installation !== job.installation || !Array.isArray(original.generations) || !Array.isArray(intent.retiredReceipts) || !intent.retiredReceipts.length || intent.retiredReceipts.length > 98 || intent.survivors?.length !== 2) throw Error('Recovery retirement is missing its verified binding.');
  const originalRows = new Map(original.generations.map(row => [row.id, row]));
  const ids = [...intent.retiredReceipts, ...intent.survivors].map(row => row.id);
  if (new Set(ids).size !== ids.length || ids.length !== original.generations.length || inventory.generations.some(row => JSON.stringify(row) !== JSON.stringify(originalRows.get(row.id)))) throw Error('The recovery inventory changed during retirement.');
  const {verifyGeneration} = require('./update-maintenance.cjs');
  const survivors = intent.survivors.map(record => {
    const row = inventory.generations.find(row => row.id === record.id);
    if (!row || row.receiptHash !== record.receiptHash) throw Error('A surviving recovery changed during retirement.');
    return verifyGeneration(row, job, {inspect});
  });
  if (!survivors.some(row => row.directory === job.recovery)) throw Error('The new recovery must survive retirement.');
  const targets = intent.retiredReceipts.map((record, index) => {
    const row = originalRows.get(record.id);
    const snapshotFile = path.join(files.base, `recovery-retirement-tree-${index}.json`);
    if (!row?.eligible || row.directory === job.recovery || !path.isAbsolute(row.directory) || row.receiptFile !== path.join(row.directory, 'recovery.json') || row.receiptHash !== record.receiptHash || digest(record.raw) !== record.receiptHash || fileDigest(snapshotFile) !== record.snapshotHash || [job.home, job.browserHome, job.installation, files.base, ...survivors.map(row => row.directory)].filter(Boolean).some(root => root === row.directory || root.startsWith(row.directory + path.sep) || row.directory.startsWith(root + path.sep))) throw Error('A recovery retirement target changed.');
    const snapshot = ordinaryJSON(snapshotFile, 32 * 1024 * 1024);
    const exists = fs.existsSync(row.directory);
    let remaining = 0;
    if (exists) {
      if (!inventory.generations.some(entry => entry.id === row.id)) throw Error('A retired recovery directory reappeared.');
      const info = fs.lstatSync(row.directory, {bigint: true});
      if (!info.isDirectory() || fs.realpathSync(row.directory) !== row.directory || String(info.dev) !== record.device || String(info.ino) !== record.inode) throw Error('An older recovery directory was replaced.');
      const before = new Map(snapshot.map(entry => [entry[0], JSON.stringify(entry)]));
      const actual = tree(row.directory, {entries: true});
      if (actual.entries.some(entry => before.get(entry[0]) !== JSON.stringify(entry))) throw Error('The older recovery contains new or modified files.');
      remaining = actual.files;
    }
    return {...row, index, exists, remaining, originalFiles: snapshot.length};
  });
  return {files, inventory, intentHash: fileDigest(files.intent), targets};
}
function resume(job, dependencies = {}) {
  const {files, inventory, targets, intentHash} = inspectRetirement(job, dependencies);
  const inUse = dependencies.inUse || require('./windows-installation.cjs').inUse;
  const remove = dependencies.removeDirectory || (directory => fs.rmSync(directory, {recursive: true}));
  const retired = [];
  for (const row of targets) {
    try {
      if (row.exists && inUse(row.directory)) throw Object.assign(Error('Older recovery application is in use.'), {code: 'EBUSY'});
      if (row.exists) remove(row.directory);
    } catch (error) {
      if (!blocked.has(error.code)) throw error;
      // Recheck the exact directory and both surviving recoveries before
      // allowing this installation to resume with cleanup still pending.
      const current = inspectRetirement(job, dependencies).targets.find(target => target.id === row.id);
      const progress = {schemaVersion: 1, jobId: job.id, intentHash, generation: row.id, code: error.code, operation: 'remove older recovery', partial: current.remaining < current.originalFiles, retired, at: new Date().toISOString()};
      atomic(files.progress, progress);
      return {...inventory, pendingRetirement: progress};
    }
    inventory.generations = inventory.generations.filter(item => item.id !== row.id);
    atomic(job.recoveryPolicy, inventory);
    retired.push(row.id);
  }
  atomic(files.receipt, {schemaVersion: 2, jobId: job.id, intentHash, at: new Date().toISOString(), retired, retained: inventory.generations.map(row => row.id)});
  return inventory;
}
function status(job) {
  try {
    if (!pending(job)) return null;
    const files = filesFor(job), progress = ordinaryJSON(files.progress, 32 * 1024);
    if (progress.jobId !== job.id || progress.intentHash !== fileDigest(files.intent) || !blocked.has(progress.code)) return null;
    return {generation: progress.generation, code: progress.code, operation: 'remove older recovery', partial: progress.partial === true};
  } catch { return null; }
}
module.exports = {begin, inspectRetirement, pending, resume, status};
