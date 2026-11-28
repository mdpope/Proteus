import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';

const recentInputs = 2048;
const legacyInputs = 16384;

/** A committed claim survives uncertain delivery. Only the original caller
 * can look up a receipt, and a retry can never send its bytes again. */
export class TerminalInputReceipts {
 constructor(file){this.file=file;}
 open(){
  if(this.db)return this.db;
  fs.closeSync(fs.openSync(this.file,'a',0o600));
  const db=new DatabaseSync(this.file);
  try{
   db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA journal_size_limit=1048576;
    CREATE TABLE IF NOT EXISTS input_receipts (
     terminal TEXT NOT NULL, operation TEXT NOT NULL, owner TEXT NOT NULL,
     digest TEXT NOT NULL, sequence INTEGER, accepted INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (terminal,operation)
    ) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS terminal_input_sequence ON input_receipts (terminal,sequence);`);
   this.lookup=db.prepare('SELECT owner,digest,accepted FROM input_receipts WHERE terminal=? AND operation=?');
   this.trim=db.prepare('DELETE FROM input_receipts WHERE terminal=? AND sequence<=? AND sequence IS NOT NULL');
   this.count=db.prepare('SELECT count(*) AS total FROM input_receipts WHERE terminal=? AND sequence IS NULL');
   this.insert=db.prepare('INSERT INTO input_receipts (terminal,operation,owner,digest,sequence) VALUES (?,?,?,?,?)');
   this.mark=db.prepare('UPDATE input_receipts SET accepted=1 WHERE terminal=? AND operation=?');
   return this.db=db;
  }catch(error){db.close();throw error;}
 }
 get(terminal,operation){
  if(!this.db&&!fs.existsSync(this.file))return undefined;
  this.open();return this.lookup.get(terminal,operation);
 }
 claim(terminal,operation,owner,digest,sequence){
  const db=this.open();
  db.exec('BEGIN IMMEDIATE');
  try{
   if(sequence===null&&this.count.get(terminal).total>=legacyInputs)
    throw Error('This terminal reached its legacy UUID receipt limit. Take a fresh snapshot and use the writeOperationId it provides to continue in the same terminal.');
   if(sequence!==null)this.trim.run(terminal,sequence-recentInputs);
   this.insert.run(terminal,operation,owner,digest,sequence);
   db.exec('COMMIT');
  }catch(error){db.exec('ROLLBACK');throw error;}
 }
 accept(terminal,operation){this.mark.run(terminal,operation);}
 prune(ids){
  if(!this.db&&!fs.existsSync(this.file))return;
  const db=this.open(),remove=db.prepare('DELETE FROM input_receipts WHERE terminal=?');
  for(const {terminal} of db.prepare('SELECT DISTINCT terminal FROM input_receipts').all()){
   if(!ids.has(terminal))remove.run(terminal);
  }
 }
 close(){this.db?.close();this.db=undefined;}
}
