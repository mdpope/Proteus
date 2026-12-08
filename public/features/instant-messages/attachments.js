const chunkBytes = 192 * 1024;

export function remainingAttachmentDays(expiresAt, now = Date.now()) {
    if (!expiresAt) return null;
    return Math.max(0, Math.ceil((Date.parse(expiresAt) - now) / 86400000));
}

function base64(bytes) {
    let binary = '';
    for (let offset = 0; offset < bytes.length; offset += 8192) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
    }
    return btoa(binary);
}

export async function uploadMessageAttachment(request, conversationId, {id,kind='file',name,blob}, onProgress) {
    const parts = Math.max(1, Math.ceil(blob.size / chunkBytes));
    if (parts > 100 || (kind === 'scratch' && parts > 1)) throw Error('The attachment exceeds the upload limit.');
    const metadata = await request('attachments.stage', {
        conversationId,id,kind,name,mime:blob.type.split(';')[0] || 'application/octet-stream',size:blob.size,parts
    });
    for (let index = 0; index < parts; index++) {
        const chunk = blob.slice(index * chunkBytes, (index + 1) * chunkBytes);
        await request('attachments.part', {conversationId,id,index,base64:base64(new Uint8Array(await chunk.arrayBuffer()))});
        onProgress?.(Math.min((index+1)*chunkBytes, blob.size), blob.size);
    }
    return metadata;
}

export async function readMessageAttachment(request, conversationId, metadata) {
    if (remainingAttachmentDays(metadata.expiresAt) === 0) throw Error('Attachment expired.');
    const chunks = [];
    for (let index = 0; index < metadata.parts; index++) {
        const part = await request('attachments.read', {conversationId,id:metadata.id,index});
        if (part.revision !== metadata.revision) throw Error('The attachment changed. Reopen its preview.');
        chunks.push(Uint8Array.from(atob(part.base64), char => char.charCodeAt(0)));
    }
    return new Blob(chunks, {type:metadata.mime});
}
