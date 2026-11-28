const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {privateTemporaryDirectory}=require('../../src/shared/private-paths.cjs');

const extensions={'image/png':'png','image/jpeg':'jpg','image/gif':'gif','image/webp':'webp','image/heic':'heic','image/heif':'heif'};

async function writePreviewSource(source,file){
 if(typeof file.readRange!=='function'){
  await fs.promises.writeFile(source,file.bytes,{flag:'wx',mode:0o600});
  return;
 }
 const hash=createHash('sha256'),handle=await fs.promises.open(source,'wx',0o600);
 try{
  for(let offset=0;offset<file.size;){
   const length=Math.min(256*1024,file.size-offset),chunk=file.readRange(offset,length);
   if(chunk.length!==length)throw Error('Staged attachment changed.');
   hash.update(chunk);await handle.writeFile(chunk);offset+=length;
  }
  if(hash.digest('hex')!==file.sha256)throw Error('Staged attachment changed.');
 }finally{await handle.close();}
}

async function prepareAttachmentPreview(nativeImage,file){
 const extension=extensions[file.mediaType];
 if(!extension||!['darwin','win32'].includes(process.platform)||!Number.isSafeInteger(file.size)||file.size>64*1024*1024)return null;
 // Quick Look needs a recognizable filename. Only copy the current verified
 // attachment, and never expose the owner's attachment store to a renderer.
 const folder=privateTemporaryDirectory(path.join(os.tmpdir(),'proteus-attachment-preview-'));
 try{
  const source=path.join(folder,'photo.'+extension);
  await writePreviewSource(source,file);
  const image=await nativeImage.createThumbnailFromPath(source,{width:2048,height:2048});
  return image.isEmpty()?null:image.toJPEG(88);
 }finally{await fs.promises.rm(folder,{recursive:true,force:true});}
}

module.exports={prepareAttachmentPreview};
