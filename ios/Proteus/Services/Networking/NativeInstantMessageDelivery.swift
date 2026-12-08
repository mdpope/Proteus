import Foundation

extension Notification.Name { static let instantMessageChanged = Notification.Name("ProteusInstantMessageChanged") }

/// One foreground Life relay connection per native client. The relay is only a
/// nudge: the authenticated event feed supplies ordering and membership checks.
@MainActor enum NativeInstantMessageDelivery {
    static func run(life:LifeStore) async {
        let account=life.accountIdentity,accountID=life.credential?.accountID ?? "",epoch=life.beginInstantDelivery(),device=NativeNotifications.shared.deviceID
        guard !accountID.isEmpty else{return}
        let heartbeat=Task { @MainActor in
            while !Task.isCancelled && life.isInstantDeliveryCurrent(epoch,account:account) {
                await life.refreshInstantMessagesSettings()
                guard !Task.isCancelled,life.instantMessagesSettings["enabled"].bool,life.instantMessagesSettings["available"].bool,life.isInstantDeliveryCurrent(epoch,account:account) else{return}
                _ = try? await life.appRequest("/im/presence",method:"PUT",body:.object(["deviceId":.string(device),"active":.bool(true)]))
                try? await Task.sleep(for:.seconds(40))
            }
        }
        defer { heartbeat.cancel();Task { @MainActor in if life.isInstantDeliveryCurrent(epoch,account:account) { _ = try? await life.appRequest("/im/presence",method:"PUT",body:.object(["deviceId":.string(device),"active":.bool(false)])) } } }
        var cursor:UInt64=0,delay=1.0
        func catchUp() async throws {
            for _ in 0..<1000 {
                try Task.checkCancellation();guard life.isInstantDeliveryCurrent(epoch,account:account) else { throw CancellationError() }
                let value=try await life.instantMessageEvents(after:String(cursor)),events=value["items"].array
                let previous=cursor
                for event in events { guard let next=UInt64(event["cursor"].string),next>cursor,UUID(uuidString:event["conversationId"].string) != nil,UUID(uuidString:event["messageId"].string) != nil else { continue };cursor=next;NotificationCenter.default.post(name:.instantMessageChanged,object:nil,userInfo:["accountId":accountID,"conversationId":event["conversationId"].string,"messageId":event["messageId"].string,"parentId":event["parentId"].string]) }
                if events.count<100{return};if previous==cursor { throw RemoteError(message:"Messaging synchronization made no progress.") }
            }
            throw RemoteError(message:"Messaging synchronization exceeded its page limit.")
        }
        while !Task.isCancelled && life.isInstantDeliveryCurrent(epoch,account:account) {
            do {
                let ticket=try await life.appRequest("/im/relay-ticket")
                guard let components=URLComponents(string:ticket["url"].string),components.scheme=="wss",components.host != nil,components.user==nil,components.password==nil,components.query==nil,components.fragment==nil,let url=components.url,!ticket["ticket"].string.isEmpty else { throw RemoteError(message:"Messaging relay is unavailable.") }
                let socket=URLSession.shared.webSocketTask(with:url);socket.resume()
                try await withTaskCancellationHandler {
                    let auth=try JSONSerialization.data(withJSONObject:["type":"authenticate","ticket":ticket["ticket"].string]);try await socket.send(.string(String(decoding:auth,as:UTF8.self)))
                    var ready=false
                    while !Task.isCancelled {
                        let frame=try await socket.receive(),data:Data
                        switch frame { case .string(let text):data=Data(text.utf8);case .data(let bytes):data=bytes;@unknown default:continue }
                        let value=try JSONDecoder().decode(JSON.self,from:data),type=value["type"].string
                        if type=="ready" && !ready { ready=true;try await catchUp();delay=1 }
                        else if ready && ["im.message","im.updated","im.read"].contains(type) { try await catchUp() }
                    }
                } onCancel: { socket.cancel(with:.goingAway,reason:nil) }
                socket.cancel(with:.goingAway,reason:nil)
            } catch is CancellationError { break }
            catch { if Task.isCancelled { break };try? await Task.sleep(for:.seconds(delay));delay=min(delay*2,60) }
        }
    }
}
