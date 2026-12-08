// Draft bytes remain local until Send. Keys include account and view identity.
const database=()=>new Promise((resolve,reject)=>{const request=indexedDB.open('proteus-im-draft-attachments',1);request.onupgradeneeded=()=>request.result.createObjectStore('files');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
async function transaction(mode,operation){const db=await database();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('files',mode),request=operation(tx.objectStore('files'));let value;request.onsuccess=()=>{value=request.result;};request.onerror=()=>reject(request.error);tx.oncomplete=()=>resolve(value);tx.onabort=()=>reject(tx.error||new Error('Draft attachment storage failed.'));tx.onerror=()=>reject(tx.error);});}finally{db.close();}}
export const saveDraftAttachment=(key,id,file)=>transaction('readwrite',store=>store.put(file,JSON.stringify([key,id])));
export const readDraftAttachment=(key,id)=>transaction('readonly',store=>store.get(JSON.stringify([key,id])));
export const removeDraftAttachment=(key,id)=>transaction('readwrite',store=>store.delete(JSON.stringify([key,id])));
