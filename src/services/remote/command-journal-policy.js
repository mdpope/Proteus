// Classification is derived by the owner after command authorization, never from a
// caller-supplied priority flag. Chat delivery and recovery each have a reserve.
export function journalMethod(method,args={}) {
  return method==='chat.start'&&args.purpose==='update'?'update.start':method;
}
export const recoveryJournalMethods=new Set(['update.start','chat.cancel','chat.recover','connection.revoke']);
const chatDeliveryMethods = new Set([
  'chat.start', 'chat.send', 'chat.reply', 'chat.answer-question',
  'chat.attachments.begin', 'chat.attachments.chunk', 'chat.attachments.finish', 'chat.attachments.authorize',
]);
export function journalAdmissionLimits(limits,method) {
  const recoveryBytes = Math.min(32 * 1024 * 1024, Math.floor(limits.maxBytes / 16));
  const recoveryRecords = Math.min(256, Math.floor(limits.maxRecords / 16));
  const critical = recoveryJournalMethods.has(method);
  const ordinary = !critical && !chatDeliveryMethods.has(method);
  const reservedBytes = critical ? 0 : recoveryBytes * (ordinary ? 2 : 1);
  const reservedRecords = critical ? 0 : recoveryRecords * (ordinary ? 2 : 1);
  return {maxBytes:limits.maxBytes-reservedBytes,maxRecords:limits.maxRecords-reservedRecords,reservedBytes,reservedRecords,critical};
}
