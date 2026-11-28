import Foundation
import CryptoKit

extension RemoteStore {
    func attachmentSubmissionID(draftKey: String, fileIDs: Set<String>) -> String? {
        let records = draft(draftKey).array
        guard let first = records.first(where: { fileIDs.contains($0["id"].string) }) else { return nil }
        let messageID = first["submittedMessageId"].string
        guard !messageID.isEmpty,
              Set(records.filter { $0["submittedMessageId"].string == messageID }.map { $0["id"].string }) == fileIDs
        else { return nil }
        return messageID
    }

    func trackAttachmentSubmission(draftKey: String, fileIDs: Set<String>, messageID: String) {
        let records = draft(draftKey).array
        let updated = records.map { record in
            guard fileIDs.contains(record["id"].string) else { return record }
            return JSON.object(record.object.merging(["submittedMessageId": .string(messageID)]) { _, new in new })
        }
        guard updated != records else { return }
        setDraft(draftKey, .array(updated))
        flushCache()
    }

    func removeSubmittedAttachments(draftKey: String, fileIDs: Set<String>) {
        let remaining = draft(draftKey).array.filter { !fileIDs.contains($0["id"].string) }
        setDraft(draftKey, remaining.isEmpty ? .null : .array(remaining))
    }

    private static func attachmentDeliveryState(_ event: JSON) -> String? {
        guard event["role"].string == "user", !event["data"]["attachments"].array.isEmpty else { return nil }
        let delivery = event["data"]["delivery"]
        if !delivery["state"].string.isEmpty { return delivery["state"].string }
        if !delivery["questionReplyDigest"].string.isEmpty, !event["data"]["questionReply"]["requestId"].string.isEmpty {
            return "delivered"
        }
        return nil
    }

    private static func acceptedAttachmentMessageID(_ event: JSON) -> String? {
        guard let state = attachmentDeliveryState(event), ["queued", "delivered", "steered"].contains(state) else { return nil }
        let messageID = event["data"]["delivery"]["id"].string
        return messageID.isEmpty ? nil : messageID
    }

    func reconcileAttachmentSubmissions(chatID: String, events: [JSON]) {
        let accepted = Set(events.compactMap(Self.acceptedAttachmentMessageID))
        guard !accepted.isEmpty else { return }
        let keys = drafts.keys.filter { $0 == "reply-attachments:" + chatID || $0.hasPrefix("question-attachments:" + chatID + ":") }
        for key in keys {
            let fileIDs = Set(draft(key).array.filter { accepted.contains($0["submittedMessageId"].string) }.map { $0["id"].string })
            if !fileIDs.isEmpty { removeSubmittedAttachments(draftKey: key, fileIDs: fileIDs) }
        }
    }

    func ownerAttachmentDeliveryState(chatID: String, messageID: String) async throws -> String? {
        let chat = try await readChat(["id": .string(chatID)])
        mergeChat(chat)
        guard let event = chat["events"].array.first(where: { $0["data"]["delivery"]["id"].string == messageID }) else { return nil }
        return Self.attachmentDeliveryState(event)
    }

    func ownerAcceptedAttachmentSubmission(chatID: String, messageID: String) async -> Bool {
        guard let state = try? await ownerAttachmentDeliveryState(chatID: chatID, messageID: messageID) else { return false }
        return ["queued", "delivered", "steered"].contains(state)
    }

    /// The caller presents sender consent first. These requests bind exact bytes to one
    /// host/provider/chat/message; transport retries reuse the final payload unchanged.
    func prepareQuestionAttachments(chatID: String, providerID: String, messageID: String, items: [NativeDraftAttachment]) async throws -> [String: JSON] {
        let host = connection?.hostId
        func verifyHost() throws { guard connected, connection?.hostId == host else { throw RemoteError(message: "The destination changed. Review the files again.") } }
        var claims: [JSON] = [], ids: [JSON] = []
        for item in items {
            try verifyHost()
            let digest = SHA256.hash(data: item.bytes).map { String(format: "%02x", $0) }.joined()
            let begin = try await request("chat.attachments.begin", ["id": .string(chatID), "providerId": .string(providerID), "messageId": .string(messageID), "name": .string(item.name), "mediaType": .string(item.mediaType), "size": .number(Double(item.bytes.count)), "sha256": .string(digest)].merging(item.fileDates) { current, _ in current })
            let uploadID = begin["uploadId"].string, chunk = max(1, min(begin["chunkSize"].int, 256 * 1024))
            guard !uploadID.isEmpty else { throw RemoteError(message: "The computer did not create the attachment upload.") }
            for (index, offset) in stride(from: 0, to: item.bytes.count, by: chunk).enumerated() {
                try verifyHost()
                _ = try await request("chat.attachments.chunk", ["uploadId": .string(uploadID), "index": .number(Double(index)), "dataBase64": .string(item.bytes.subdata(in: offset..<min(offset + chunk, item.bytes.count)).base64EncodedString())])
            }
            let file = try await request("chat.attachments.finish", ["uploadId": .string(uploadID)])
            guard !file["attachmentId"].string.isEmpty, file["sha256"].string == digest, file["size"].int == item.bytes.count, file["mediaType"].string == item.mediaType else { throw RemoteError(message: "The computer returned different attachment metadata. Nothing was sent.") }
            ids.append(file["attachmentId"]); claims.append(file)
        }
        try verifyHost()
        let consent = try await request("chat.attachments.authorize", ["id": .string(chatID), "providerId": .string(providerID), "messageId": .string(messageID), "attachments": .array(claims)])
        try verifyHost()
        guard !consent["consentId"].string.isEmpty, consent["providerId"].string == providerID else { throw RemoteError(message: "The computer did not confirm the exact attachment destination.") }
        return ["providerId": .string(providerID), "attachments": .array(ids), "consentId": consent["consentId"]]
    }
}
