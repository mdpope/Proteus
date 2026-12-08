import SwiftUI
import UniformTypeIdentifiers
import QuickLook
import WebKit
import PhotosUI

private struct InstantMessageGroupAttempt:Codable { var operationID:String;var title:String;var memberIDs:[String] }
struct NativeIMDestination:Equatable { let token=UUID();let conversationID:String;let messageID:String;let parentID:String }

/// The Life account, rather than a paired computer, owns these conversations.
struct LifeInstantMessagesView: View {
    @EnvironmentObject private var life: LifeStore
    @State private var conversations: [JSON] = []
    @State private var friends: [JSON] = []
    @State private var inviters: [String: String] = [:]
    @State private var email = ""
    @State private var groupName = ""
    @State private var selectedFriends: Set<String> = []
    @State private var failure: String?
    @State private var busy = false
    @State private var unconfirmedInvitation = false
    @State private var groupAttempt:InstantMessageGroupAttempt?
    let openConversation: (JSON) -> Void

    private var accepted: [JSON] { friends.filter { $0["status"].string == "accepted" } }
    var body: some View {
        NativeList {
            if let failure { Section { Text(failure).foregroundStyle(.orange) } }
            Section("Availability") {
                Picker("Status", selection: Binding(get:{ let value=life.instantMessagesSettings["availability"].string;return value.isEmpty ? "automatic" : value },set:{ value in Task { do { try await life.setInstantMessageAvailability(value) } catch { failure=life.display(error) } } })) {
                    Text("Automatic").tag("automatic");Text("Available").tag("available");Text("Away").tag("away");Text("Appear offline").tag("offline")
                }.disabled(busy)
            }
            Section("Conversations") {
                Button("Message yourself", systemImage:"person.crop.circle") { Task { await create(["type":.string("self")]) } }.accessibilityIdentifier("im-message-yourself").disabled(busy)
                ForEach(conversations.filter { $0["type"].string != "self" }, id:\.self) { row in
                    if row["membership"].string == "pending" {
                        VStack(alignment: .leading, spacing: 6) {
                            Text(title(row))
                            if let inviter = inviters[row["inviteId"].string], !inviter.isEmpty {
                                Text("Invited by \(inviter)").font(.caption).foregroundStyle(NativeTheme.muted)
                            }
                            HStack {
                                Button("Accept") { Task { await respondToGroup(row, accept: true) } }
                                Button("Decline") { Task { await respondToGroup(row, accept: false) } }
                            }.buttonStyle(.borderless).disabled(busy)
                        }
                    } else {
                        Button(title(row)) { openConversation(row) }
                    }
                }
            }
            Section("Friends") {
                ForEach(accepted, id:\.self) { row in
                    HStack { Button("Message " + row["displayName"].string) { Task { await create(["type":.string("direct"),"memberIds":.array([row["accountId"]])]) } };if !row["presence"].string.isEmpty { Text(row["presence"].string.capitalized).font(.caption).foregroundStyle(NativeTheme.muted) };Spacer();Menu("Manage") { Button("Remove friend",role:.destructive) { Task { await friendAction("remove",row) } };Button("Block",role:.destructive) { Task { await friendAction("block",row) } } } }.disabled(busy)
                }
                ForEach(friends.filter { $0["status"].string == "pending" && $0["direction"].string == "incoming" }, id:\.self) { row in
                    HStack { Text(row["displayName"].string); Spacer(); Button("Accept") { Task { await acceptFriend(row) } };Button("Decline") { Task { await friendAction("decline",row) } } }.disabled(busy)
                }
                ForEach(friends.filter { $0["status"].string == "blocked" },id:\.self) { row in HStack { Text(row["displayName"].string+" · Blocked");Spacer();Button("Unblock") { Task { await friendAction("unblock",row) } } }.disabled(busy) }
                TextField("Friend's email",text:$email).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
                Button("Send invitation") { Task { await invite() } }.disabled(busy || unconfirmedInvitation || email.isEmpty)
                if unconfirmedInvitation { Text("Invitation delivery was not confirmed. Confirm with the recipient before resending.").font(.footnote).foregroundStyle(NativeTheme.muted) }
            }
            if accepted.count >= 2 {
                Section("New group") {
                    TextField("Group name",text:$groupName)
                    ForEach(accepted,id:\.self) { row in
                        let id=row["accountId"].string
                        Toggle(row["displayName"].string,isOn:Binding(get:{selectedFriends.contains(id)},set:{ if $0 { selectedFriends.insert(id) } else { selectedFriends.remove(id) } }))
                    }
                    Button("Create group") { Task { await create(["type":.string("group"),"title":.string(groupName.trimmingCharacters(in:.whitespacesAndNewlines)),"memberIds":.array(selectedFriends.sorted().map { .string($0) })]) } }.disabled(busy || selectedFriends.count < 2 || groupName.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty)
                }
            }
        }.scrollContentBackground(.hidden).background(NativeTheme.background).navigationTitle("Instant Messages")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { Button("Refresh",systemImage:"arrow.clockwise") { Task { await load() } } }
            .task(id:life.accountIdentity) { if let data=UserDefaults.standard.data(forKey:groupStorageKey),let attempt=try? JSONDecoder().decode(InstantMessageGroupAttempt.self,from:data){groupAttempt=attempt;groupName=attempt.title;selectedFriends=Set(attempt.memberIDs)};await load() }
            .onReceive(NotificationCenter.default.publisher(for:.instantMessageChanged)) { event in if event.userInfo?["accountId"] as? String == life.signedInAccountID { Task { await load() } } }
            .onChange(of:life.accountIdentity) { _,_ in conversations=[];friends=[];inviters=[:];groupAttempt=nil;groupName="";selectedFriends=[] }
    }
    private func title(_ row:JSON)->String { row["title"].string.isEmpty ? (row["type"].string == "self" ? "Message yourself" : "Conversation") : row["title"].string }
    private func load() async {
        let account=life.accountIdentity
        do {
            async let c = life.appRequest("/im/conversations")
            async let f = life.appRequest("/im/friends")
            let (conversationsResult, friendsResult) = try await (c, f)
            guard account == life.accountIdentity else { return }
            let rows = conversationsResult["items"].array
            var names: [String: String] = [:]
            if rows.contains(where: { $0["membership"].string == "pending" }),
               let pending = try? await life.appRequest("/im/invitations") {
                for invitation in pending["groups"].array {
                    names[invitation["inviteId"].string] = invitation["creatorName"].string
                }
            }
            guard account == life.accountIdentity else { return }
            conversations = rows
            friends = friendsResult["items"].array
            inviters = names
            failure = nil
        }
        catch { if account==life.accountIdentity { failure=life.display(error) } }
    }
    private var groupStorageKey:String { "proteus.im.group|"+life.accountIdentity }
    private func create(_ fields:[String:JSON]) async {
        guard !busy else{return};var input=fields
        if fields["type"]?.string == "group" {
            let title=fields["title"]?.string ?? "", members=(fields["memberIds"]?.array ?? []).map(\.string).sorted()
            if let attempt=groupAttempt,attempt.title != title || attempt.memberIDs != members { failure="The previous group creation is unconfirmed. Restore its name and members to retry.";return }
            if groupAttempt == nil { groupAttempt=InstantMessageGroupAttempt(operationID:UUID().uuidString,title:title,memberIDs:members) }
            guard let attempt=groupAttempt,let data=try? JSONEncoder().encode(attempt) else { failure="Could not save the group retry.";return }
            UserDefaults.standard.set(data,forKey:groupStorageKey);input["operationId"] = .string(attempt.operationID)
        }
        let account = life.accountIdentity
        busy=true;defer{busy=false}
        do {
            let row = try await life.appRequest("/im/conversations",method:"POST",body:.object(input))
            guard account == life.accountIdentity else { return }
            if input["type"]?.string == "group" { groupAttempt=nil;UserDefaults.standard.removeObject(forKey:groupStorageKey) }
            openConversation(row)
        } catch { if account == life.accountIdentity { failure="Conversation creation was not confirmed: " + life.display(error) } }
    }
    private func invite() async { guard !busy else{return};busy=true;defer{busy=false};do { _=try await life.appRequest("/im/friends",method:"POST",body:.object(["email":.string(email)]));email="";await load() } catch { unconfirmedInvitation=true;failure="Invitation was not confirmed: " + life.display(error) } }
    private func acceptFriend(_ row:JSON) async { guard !busy, row["id"].string.allSatisfy(\.isNumber) else{return};busy=true;defer{busy=false};do { _=try await life.appRequest("/im/friends/"+row["id"].string+"/accept",method:"POST",body:.object([:]));await load() } catch { failure=life.display(error) } }
    private func friendAction(_ action:String,_ row:JSON) async { guard !busy,["decline","remove","block","unblock"].contains(action),!row["id"].string.isEmpty,row["id"].string.allSatisfy(\.isNumber) else{return};busy=true;defer{busy=false};do { _=try await life.appRequest("/im/friends/"+row["id"].string+"/"+action,method:"POST",body:.object([:]));await load() } catch { failure=life.display(error) } }
    private func respondToGroup(_ row: JSON, accept: Bool) async {
        let id = row["id"].string, inviteID = row["inviteId"].string
        guard !busy, UUID(uuidString: id) != nil, UUID(uuidString: inviteID) != nil else { return }
        busy = true
        defer { busy = false }
        do {
            let applied = try await life.instantMessageMembership(accept ? "accept" : "leave", conversationID: id, inviteID: inviteID)
            await load()
            if !applied { failure = "The previous action was confirmed. Review the current invitation before trying again." }
        } catch { failure = life.display(error) }
    }
}

struct LifeInstantMessagesFeatureView:View {
    @EnvironmentObject private var life:LifeStore
    var destination:NativeIMDestination? = nil
    var storageNamespace: String?
    var restoredConversationID = ""
    @State private var selected="master"
    @State private var records:[JSON]=[]
    @State private var failure:String?
    private var storageKey:String { "proteus.im.feature-tabs|"+life.accountIdentity+(storageNamespace.map { "|"+$0 } ?? "") }
    private var tabs:[NativeContentTab] { records.map { NativeContentTab(id:$0["tabID"].string,title:$0["title"].string,kind:"instant-message",hostID:nil) } }
    var body:some View {
        VStack(spacing: 0) {
            if let failure { Text(failure).foregroundStyle(.orange) }
            NativeFeatureWorkspace(title: "Instant Messages", symbol: "bubble.left.and.bubble.right",
                namespace: "instant-messages:" + life.accountIdentity + (storageNamespace ?? ""),
                scopeOverride: storageNamespace == nil ? "feature:instant-messages:" + life.accountIdentity : nil,
                registersFeatureOverview: storageNamespace == nil,
                records: tabs, selected: $selected, selectRecord: { selected = $0 }, closeRecord: { id, _ in close(id) },
                master: { NavigationStack { LifeInstantMessagesView(openConversation: open) } },
                detail: { id in
                    if let record = records.first(where: { $0["tabID"].string == id }) {
                        let target = destination?.conversationID == record["conversation"]["id"].string ? destination : nil
                        NavigationStack {
                            LifeInstantConversationView(conversation: record["conversation"], targetMessageID: target?.messageID ?? "",
                                targetParentID: target?.parentID ?? "", storageNamespace: storageNamespace ?? "feature:" + id,
                                showConversations: { selected = "master" })
                        }.id(id)
                    }
                })
        }
        .ignoresSafeArea(UIDevice.current.userInterfaceIdiom == .pad ? .keyboard : [], edges: .bottom)
        .task(id:storageKey) {
            let needsMigration = UserDefaults.standard.data(forKey: storageKey) == nil
            restore()
            if needsMigration, !restoredConversationID.isEmpty { await openConversation(restoredConversationID) }
        }
        .task(id:destination?.token) { if let destination { await openConversation(destination.conversationID) } }
        .onChange(of:life.accountIdentity) { _,_ in selected="master";records=[];restore() }
    }
    private func restore(){if let data=UserDefaults.standard.data(forKey:storageKey),let rows=try? JSONDecoder().decode([JSON].self,from:data){records=rows}else{records=[]}}
    private func save(){if let data=try? JSONEncoder().encode(records){UserDefaults.standard.set(data,forKey:storageKey)}}
    private func open(_ row:JSON){if let existing=records.first(where:{$0["conversation"]["id"]==row["id"]}) { selected=existing["tabID"].string;return };let id="im:"+UUID().uuidString,title=row["title"].string.isEmpty ? (row["type"].string == "self" ? "Message yourself":"Conversation") : row["title"].string;records.append(.object(["tabID":.string(id),"title":.string(title),"conversation":row]));selected=id;save()}
    private func close(_ id:String){records.removeAll{$0["tabID"].string==id};if selected==id { selected="master" };save()}
    private func openConversation(_ id: String) async {
        let account = life.accountIdentity
        do {
            let result = try await life.appRequest("/im/conversations")
            guard !Task.isCancelled, account == life.accountIdentity else { return }
            guard let row = result["items"].array.first(where: { $0["id"].string == id && $0["membership"].string != "pending" }) else {
                throw RemoteError(message: "This conversation is unavailable to this account.")
            }
            open(row)
        } catch { if !Task.isCancelled, account == life.accountIdentity { failure = life.display(error) } }
    }
}

private struct NativeIMAttachment:Codable { var id:String;var name:String;var mime:String;var size:Int }
private struct InstantMessageDraft: Codable { var text=""; var pendingID:String?; var pendingText:String?;var sourceDeviceID:String?;var attachments:[NativeIMAttachment]?;var pendingAttachmentIDs:[String]?;var gifID:String?;var pendingGIFID:String? }
private enum NativeGiphy {
    static func valid(_ id:String)->Bool { !id.isEmpty && id.count<=100 && id.unicodeScalars.allSatisfy { CharacterSet(charactersIn:"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789").contains($0) } }
    static func request(_ path:String,key:String,query:[URLQueryItem]=[]) async throws -> JSON { guard !key.isEmpty,var components=URLComponents(string:"https://api.giphy.com/v1/gifs"+path) else { throw RemoteError(message:"GIPHY is not configured.") };components.queryItems=[URLQueryItem(name:"api_key",value:key)]+query;guard let url=components.url else { throw RemoteError(message:"GIPHY is unavailable.") };let configuration=URLSessionConfiguration.ephemeral;configuration.urlCache=nil;let session=URLSession(configuration:configuration);defer{session.invalidateAndCancel()};var request=URLRequest(url:url,cachePolicy:.reloadIgnoringLocalCacheData);request.setValue("application/json",forHTTPHeaderField:"Accept");let (data,response)=try await session.data(for:request);guard (response as? HTTPURLResponse)?.statusCode==200 else { throw RemoteError(message:"GIPHY is unavailable.") };return try JSONDecoder().decode(JSON.self,from:data) }
    static func media(_ value:JSON)->URL? { let raw=value["images"]["fixed_width"]["url"].string;guard let url=URL(string:raw),url.scheme=="https",let host=url.host,host=="giphy.com" || host.hasSuffix(".giphy.com") else{return nil};return url }
}
private struct NativeGiphyImage:View {
    let id:String;let key:String
    @State private var url:URL?
    var body:some View { VStack(alignment:.leading) { if let url { AsyncImage(url:url) { image in image.resizable().scaledToFit() } placeholder:{ProgressView()} .frame(maxWidth:220,maxHeight:180) } else { Text("GIF unavailable").font(.caption) };Text("Powered by GIPHY").font(.caption2) }.task(id:id+key) { guard NativeGiphy.valid(id),!key.isEmpty else{return};do { let value=try await NativeGiphy.request("/"+id,key:key);url=NativeGiphy.media(value["data"]) } catch { url=nil } } }
}
private struct NativeGiphyPicker:View {
    @Environment(\.dismiss) private var dismiss
    let key:String;let select:(String)->Void
    @State private var query="";@State private var results:[JSON]=[];@State private var failure:String?
    var body:some View { NavigationStack { VStack { HStack { TextField("Search GIFs",text:$query);Button("Search") { Task { await search() } }.disabled(query.isEmpty || key.isEmpty) };if let failure { Text(failure).foregroundStyle(.orange) };ScrollView { LazyVGrid(columns:[GridItem(.adaptive(minimum:120))]) { ForEach(results,id:\.self) { row in if NativeGiphy.valid(row["id"].string),let url=NativeGiphy.media(row) { Button { select(row["id"].string);dismiss() } label: { AsyncImage(url:url) { image in image.resizable().scaledToFit() } placeholder:{ProgressView()} }.accessibilityLabel(row["title"].string.isEmpty ? "Choose GIF" : row["title"].string) } } } };Text("Powered by GIPHY").font(.caption) }.padding().navigationTitle("GIPHY").toolbar { Button("Close") { dismiss() } }.task { if key.isEmpty { failure="GIPHY is not configured for this Life service." } } } }
    private func search() async { do { let value=try await NativeGiphy.request("/search",key:key,query:[URLQueryItem(name:"q",value:query),URLQueryItem(name:"limit",value:"20"),URLQueryItem(name:"rating",value:"pg-13")]);results=value["data"].array;failure=results.isEmpty ? "No GIFs found." : nil } catch { failure="GIPHY is unavailable. Try again later." } }
}
private struct NativeIMPreview:Identifiable { let id=UUID();let url:URL;let expiresAt:Date? }
private struct NativeIMEditCommand { let id=UUID();let kind:String }
private struct NativeIMEditor:UIViewRepresentable {
    @Binding var text:String
    let source:Bool
    let command:NativeIMEditCommand?
    let send:()->Void
    let stage:(String,String,Data)->Void
    func makeCoordinator()->Coordinator { Coordinator(self) }
    func makeUIView(context:Context)->WKWebView { let configuration=WKWebViewConfiguration();configuration.websiteDataStore = .nonPersistent();configuration.userContentController.add(context.coordinator,name:"imEdit");configuration.userContentController.add(context.coordinator,name:"imSend");configuration.userContentController.add(context.coordinator,name:"imFile");let web=WKWebView(frame:.zero,configuration:configuration);web.isOpaque=false;web.tintColor=UIColor(NativeTheme.accent);web.backgroundColor = .clear;web.scrollView.backgroundColor = .clear;web.navigationDelegate=context.coordinator;if let file=Bundle.main.url(forResource:"im-editor",withExtension:"html",subdirectory:"markdown") { web.loadFileURL(file,allowingReadAccessTo:file.deletingLastPathComponent()) };return web }
    func updateUIView(_ web:WKWebView,context:Context) { web.tintColor=UIColor(NativeTheme.accent);context.coordinator.parent=self;context.coordinator.update(web) }
    static func dismantleUIView(_ web:WKWebView,coordinator:Coordinator) { for name in ["imEdit","imSend","imFile"] { web.configuration.userContentController.removeScriptMessageHandler(forName:name) };web.stopLoading();web.loadHTMLString("",baseURL:nil);web.navigationDelegate=nil }
    @MainActor final class Coordinator:NSObject,WKNavigationDelegate,WKScriptMessageHandler {
        var parent:NativeIMEditor;var loaded=false;var delivered="";var deliveredSource:Bool?;var deliveredCommand:UUID?;var deliveredColors:[String:String]=[:]
        init(_ parent:NativeIMEditor){self.parent=parent}
        func webView(_ webView:WKWebView,didFinish navigation:WKNavigation!){loaded=true;deliveredSource=nil;update(webView)}
        func update(_ web:WKWebView){guard loaded else{return};var colors=Dictionary(uniqueKeysWithValues:["text","muted","accent"].map { key in let color=UIColor(NativePalette.shared.color(key)).resolvedColor(with:web.traitCollection);var r:CGFloat=0,g:CGFloat=0,b:CGFloat=0,a:CGFloat=0;color.getRed(&r,green:&g,blue:&b,alpha:&a);return ("--proteus-"+(key == "text" ? "ink":key),"rgba(\(Int(r*255)),\(Int(g*255)),\(Int(b*255)),\(a))") });colors["color-scheme"] = NativePalette.shared.colorScheme == .dark ? "dark" : "light";let command=parent.command.flatMap{$0.id != deliveredCommand ? $0:nil};guard delivered != parent.text || deliveredSource != parent.source || command != nil || deliveredColors != colors else{return};let expected=delivered;let value:Any=delivered != parent.text ? parent.text as Any:NSNull();delivered=parent.text;deliveredSource=parent.source;deliveredColors=colors;if let command { deliveredCommand=command.id };web.callAsyncJavaScript("window.configureIM(value,source,colors,expected);if(command)window.formatIM(command)",arguments:["value":value,"source":parent.source,"colors":colors,"expected":expected,"command":command?.kind ?? ""],in:nil,in:.page){_ in} }
        func userContentController(_ userContentController:WKUserContentController,didReceive message:WKScriptMessage){if message.name=="imSend" { parent.send();return };if message.name=="imFile",let fields=message.body as? [String:String],let base64=fields["base64"],base64.utf8.count<=26_214_400,let data=Data(base64Encoded:base64) { parent.stage(fields["name"] ?? "Pasted file",fields["mime"] ?? "application/octet-stream",data);return };guard message.name=="imEdit",let value=message.body as? String,value.utf8.count<=200_000 else{return};delivered=value;parent.text=value}
    }
}
private struct NativeIMQuickLook:UIViewControllerRepresentable {
    let url:URL
    func makeCoordinator()->Coordinator { Coordinator(url) }
    func makeUIViewController(context:Context)->QLPreviewController { let view=QLPreviewController();view.dataSource=context.coordinator;return view }
    func updateUIViewController(_ view:QLPreviewController,context:Context) {}
    final class Coordinator:NSObject,QLPreviewControllerDataSource { let url:URL;init(_ url:URL){self.url=url};func numberOfPreviewItems(in controller:QLPreviewController)->Int{1};func previewController(_ controller:QLPreviewController,previewItemAt index:Int)->QLPreviewItem{url as NSURL} }
}

/// Copies selected owner data into the protected message draft; no path or grant is sent to Life.
private struct NativeIMSourcePicker:View {
    @EnvironmentObject private var destinations:DestinationStore
    @Environment(\.dismiss) private var dismiss
    let scratch:Bool
    let add:(Data,String,String)throws->Void
    @State private var owner=""
    @State private var workspace=""
    @State private var root=""
    @State private var directory=""
    @State private var roots:[JSON]=[]
    @State private var rows:[JSON]=[]
    @State private var tree:[JSON]=[]
    @State private var failure=""
    @State private var busy=false
    private var remote:RemoteStore? { destinations.remote(for:owner) }
    private var workspaces:[JSON] { remote?.stateValue("context")["workspaces"].array ?? [] }
    var body:some View {
        NavigationStack { NativeList {
            Picker("Computer",selection:$owner) { Text("Choose a computer").tag("");ForEach(destinations.destinations) { host in Text(host.label).tag(host.id) } }
            if !scratch { Picker("Workspace",selection:$workspace) { Text("Choose a workspace").tag("");ForEach(workspaces,id:\.self) { row in Text(row["name"].string).tag(row["id"].string) } };if !roots.isEmpty { Picker("Folder",selection:$root) { ForEach(roots,id:\.self) { row in Text(row["name"].string).tag(row["id"].string) } } } }
            if !directory.isEmpty { Button("Parent folder",systemImage:"chevron.up") { rows=[];directory=directory.split(separator:"/").dropLast().joined(separator:"/");Task { await browse() } } }
            if !failure.isEmpty { Text(failure).foregroundStyle(.orange) }
            ForEach(rows,id:\.self) { row in
                let folder=row["kind"].string == "folder" || row["kind"].string == "directory"
                Button { if folder { rows=[];directory=row["path"].string;Task { await browse() } } else { Task { await copy(row) } } } label: { Label(row["scratchTitle"].string.isEmpty ? (row["name"].string.isEmpty ? row["path"].string.split(separator:"/").last.map(String.init) ?? "File" : row["name"].string) : row["scratchTitle"].string,systemImage:folder ? "folder":"doc") }.disabled(busy || (scratch && !folder && row["scratchId"].string.isEmpty))
            }
        }.navigationTitle(scratch ? "Attach from Scratchpad":"Attach from Workspace Files").toolbar { ToolbarItem(placement:.cancellationAction) { Button("Close") { dismiss() } };ToolbarItem(placement:.primaryAction) { Button("Refresh",systemImage:"arrow.clockwise") { destinations.activateVisibleOwner(owner);Task { if scratch { await setupScratch() } else { await setupWorkspace() } } }.disabled(owner.isEmpty || busy) } }
            .onAppear { owner=destinations.selectedID ?? destinations.destinations.first?.id ?? "" }
            .onChange(of:owner) { _,_ in workspace="";root="";directory="";rows=[];tree=[];if !owner.isEmpty { destinations.activateVisibleOwner(owner);if scratch { Task { await setupScratch() } } else { workspace=remote?.stateValue("context")["defaultWorkspaceId"].string ?? "" } } }
            .onChange(of:workspace) { _,_ in if !scratch { rows=[];roots=[];root="";Task { await setupWorkspace() } } }
            .onChange(of:root) { _,_ in if !scratch { rows=[];directory="";Task { await browse() } } }
        }
    }
    private func setupScratch() async { guard let remote,remote.connected else { failure="Connect the owning computer first.";return };let captured=owner;do { let status=try await remote.request("scratchpad.command",["action":.string("status")]);let nextRoot=status["rootId"].string;guard !nextRoot.isEmpty else { throw RemoteError(message:"Configure Scratchpad on this computer first.") };let result=try await remote.request("scratchpad.command",["action":.string("tree"),"rootId":.string(nextRoot)]);guard owner==captured else{return};root=nextRoot;tree=result["items"].array;failure="";await browse() } catch { if owner==captured { failure=error.localizedDescription } } }
    private func setupWorkspace() async { guard let remote,remote.connected,!workspace.isEmpty else { roots=[];rows=[];return };let capturedOwner=owner,capturedWorkspace=workspace;do { let result=try await remote.request("files.roots",["workspaceId":.string(capturedWorkspace)]);guard owner==capturedOwner,workspace==capturedWorkspace else{return};roots=result["roots"].array.filter{$0["available"].bool};root=roots.first?["id"].string ?? "";if root.isEmpty { failure="No shared folders are available." } else { failure="";await browse() } } catch { if owner==capturedOwner,workspace==capturedWorkspace { failure=error.localizedDescription } } }
    private func browse() async { guard let remote,!root.isEmpty else{return};let capturedOwner=owner,capturedWorkspace=workspace,capturedRoot=root,capturedDirectory=directory;do { if scratch { let prefix=capturedDirectory.isEmpty ? "":capturedDirectory+"/";rows=tree.filter { let path=$0["path"].string;return path.hasPrefix(prefix) && !path.dropFirst(prefix.count).contains("/") } } else { var all:[JSON]=[],offset=0;repeat { let page=try await remote.request("files.browse",["workspaceId":.string(capturedWorkspace),"rootId":.string(capturedRoot),"directory":.string(capturedDirectory),"offset":.number(Double(offset))]);all += page["entries"].array;if page["nextOffset"] == .null { break };let next=page["nextOffset"].int;guard next>offset,next<=5000 else { throw RemoteError(message:"Folder listing is incomplete.") };offset=next } while true;guard owner==capturedOwner,workspace==capturedWorkspace,root==capturedRoot,directory==capturedDirectory else{return};rows=all };failure="" } catch { if owner==capturedOwner,workspace==capturedWorkspace,root==capturedRoot,directory==capturedDirectory { failure=error.localizedDescription } } }
    private func copy(_ row:JSON) async { guard !busy,let remote,remote.connected else{return};busy=true;defer{busy=false};let capturedOwner=owner,capturedRoot=root,capturedWorkspace=workspace;do { let data:Data,name:String,mime:String;if scratch { let result=try await remote.request("scratchpad.command",["action":.string("read"),"rootId":.string(capturedRoot),"id":row["scratchId"]]);data=Data(result["body"].string.utf8);name=(result["title"].string.isEmpty ? "Scratch":result["title"].string)+".md";mime="text/markdown" } else { var bytes=Data(),offset=0,last:JSON = .null;repeat { last=try await remote.request("files.read-copy",["workspaceId":.string(capturedWorkspace),"rootId":.string(capturedRoot),"file":row["path"],"identity":row["identity"],"offset":.number(Double(offset))]);guard let part=Data(base64Encoded:last["base64"].string),bytes.count+part.count<=192*1024*100 else { throw RemoteError(message:"The selected file could not be copied.") };bytes.append(part);let next=last["nextOffset"].int;guard last["done"].bool || next>offset else { throw RemoteError(message:"The selected file could not be copied.") };offset=next } while !last["done"].bool;data=bytes;name=last["name"].string;mime=last["mimeType"].string };guard owner==capturedOwner,root==capturedRoot,(scratch || workspace==capturedWorkspace) else { throw RemoteError(message:"The source changed. Choose the file again.") };try add(data,name,mime);dismiss() } catch { failure=error.localizedDescription } }
}

private struct LifeInstantConversationView: View {
    @EnvironmentObject private var life:LifeStore
    @Environment(\.dismiss) private var dismiss
    let conversation:JSON
    var parent:JSON? = nil
    var targetMessageID:String = ""
    var targetParentID:String = ""
    var storageNamespace:String = "feature"
    var showConversations: (() -> Void)?
    @State private var messages:[JSON]=[]
    @State private var draft=InstantMessageDraft()
    @State private var failure:String?
    @State private var busy=false
    @State private var showFiles=false
    @State private var showGiphy=false
    @State private var showScratchSource=false
    @State private var showWorkspaceSource=false
    @State private var selectedPhotos:[PhotosPickerItem]=[]
    @State private var progress=""
    @State private var preview:NativeIMPreview?
    @State private var previewFileURL:URL?
    @State private var friendOptions:[JSON]=[]
    @State private var currentConversation:JSON?
    private var group:JSON { currentConversation ?? conversation }
    @State private var confirmLeave=false
    @State private var targetParent:JSON?
    @State private var targetHandled=false
    @State private var readMessages:Set<String>=[]
    @State private var visible=false
    @State private var sourceMode=false
    @State private var formatCommand:NativeIMEditCommand?
    @State private var boundAccount:String?
    @State private var invalidAccount=false
    private var id:String { conversation["id"].string }
    private var parentID:String? { parent?["id"].string }
    private var storageKey:String { "proteus.im.draft|"+life.accountIdentity+"|"+storageNamespace+"|"+id+"|"+(parentID ?? "main") }
    var body:some View {
        Group { if invalidAccount { ContentUnavailableView("Life account changed",systemImage:"person.crop.circle",description:Text("Sign in to the account that owns this conversation.")) } else { VStack(spacing:0) {
            if let showConversations, parentID == nil {
                Button("Conversations", systemImage: "chevron.left", action: showConversations)
                    .buttonStyle(.plain).padding(.horizontal, 12).frame(minHeight: 44)
                    .foregroundStyle(NativeTheme.accent)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .accessibilityIdentifier("im-conversations")
            }
            if let failure { Text(failure).foregroundStyle(.orange).padding(8) }
            messageList
            composer
        } } }.background(NativeTheme.background).navigationTitle(invalidAccount ? "Instant Messages" : parentID == nil ? (conversation["title"].string.isEmpty ? "Conversation" : conversation["title"].string) : "Thread")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement:.primaryAction) { HStack { if conversation["type"].string == "group" { Menu("Group",systemImage:"person.2") { ForEach(group["members"].array,id:\.self) { member in if group["creatorId"].string == life.signedInAccountID && member["accountId"].string != life.signedInAccountID { Button("Remove "+member["displayName"].string,role:.destructive) { Task { await removeMember(member) } } } else { Text(member["displayName"].string+(member["membership"].string == "pending" ? " · Invited" : "")) } };if group["creatorId"].string == life.signedInAccountID { ForEach(friendOptions,id:\.self) { friend in Button("Invite "+friend["displayName"].string) { Task { await inviteMember(friend) } } } };Button("Leave group",role:.destructive) { confirmLeave=true } } };Button("Refresh",systemImage:"arrow.clockwise") { Task { await load() } } } } }
            .confirmationDialog("Leave this group?",isPresented:$confirmLeave) { Button("Leave group",role:.destructive) { Task { await leave() } } }
            .navigationDestination(item:$targetParent) { row in AnyView(LifeInstantConversationView(conversation:conversation,parent:row,targetMessageID:targetMessageID,storageNamespace:storageNamespace)) }
            .task(id:storageKey) { if boundAccount == nil { boundAccount=life.accountIdentity };guard boundAccount==life.accountIdentity,!invalidAccount else{return};if let data=UserDefaults.standard.data(forKey:storageKey),let saved=try? JSONDecoder().decode(InstantMessageDraft.self,from:data){draft=saved};sourceMode=UserDefaults.standard.bool(forKey:storageKey+"|source");await load() }
            .onChange(of:draft.text) { _,_ in saveDraft() }
            .onChange(of:sourceMode) { _,value in if boundAccount==life.accountIdentity && !invalidAccount { UserDefaults.standard.set(value,forKey:storageKey+"|source") } }
            .onChange(of:life.accountIdentity) { _,value in if let boundAccount,boundAccount != value { invalidAccount=true;visible=false;messages=[];draft=InstantMessageDraft();targetParent=nil;cleanPreview();preview=nil } }
            .onChange(of:selectedPhotos) { _,items in Task { await stagePhotos(items) } }
            .onAppear { visible=true }.onDisappear { visible=false;cleanPreview() }
            .onReceive(NotificationCenter.default.publisher(for:.instantMessageChanged)) { event in if visible,event.userInfo?["accountId"] as? String == life.signedInAccountID,event.userInfo?["conversationId"] as? String == id { Task { await load() } } }
            .fileImporter(isPresented:$showFiles,allowedContentTypes:[.item],allowsMultipleSelection:true) { result in do { try stage(result.get()) } catch { failure=error.localizedDescription } }
            .nativeSheet(isPresented:$showGiphy) { NativeGiphyPicker(key:life.instantMessagesSettings["giphyKey"].string) { value in draft.gifID=value;saveDraft() } }
            .nativeSheet(isPresented:$showScratchSource) { NativeIMSourcePicker(scratch:true) { data,name,mime in try stageData(data,name:name,mime:mime) } }
            .nativeSheet(isPresented:$showWorkspaceSource) { NativeIMSourcePicker(scratch:false) { data,name,mime in try stageData(data,name:name,mime:mime) } }
            .nativeSheet(item:$preview,onDismiss:cleanPreview) { value in NavigationStack { NativeIMQuickLook(url:value.url).navigationTitle(value.url.lastPathComponent).toolbar { ShareLink(item:value.url) } }.task { if let deadline=value.expiresAt { let seconds=deadline.timeIntervalSinceNow;if seconds>0 { try? await Task.sleep(for:.seconds(seconds)) };if !Task.isCancelled,preview?.id==value.id { cleanPreview();preview=nil } } } }.disabled(invalidAccount)
    }
    private var messageList:some View {
        ScrollViewReader { proxy in
            ScrollView { LazyVStack(alignment:.leading,spacing:10) {
                if let parent { bubble(parent) }
                ForEach(messages,id:\.self) { row in messageRow(row).id(row["id"].string).onAppear { Task { await Task.yield();await markRead(row) } } }
            }.frame(maxWidth: 940, alignment: .leading).padding().frame(maxWidth: .infinity) }
            .onChange(of:messages) { _,rows in
                if !targetHandled && targetParentID.isEmpty && !targetMessageID.isEmpty && rows.contains(where:{$0["id"].string==targetMessageID}) { targetHandled=true;proxy.scrollTo(targetMessageID,anchor:.center) }
            }
        }
    }
    @ViewBuilder private func messageRow(_ row:JSON)->some View {
        bubble(row, canReply: parentID == nil)
    }
    private var composer:some View {
        VStack(alignment:.trailing) {
            ForEach(draft.attachments ?? [],id:\.id) { file in HStack { Text(file.name).lineLimit(1);Spacer();Button("Remove",systemImage:"xmark") { remove(file) }.labelStyle(.iconOnly).disabled(draft.pendingID != nil) } }
            if let gifID=draft.gifID { HStack { NativeGiphyImage(id:gifID,key:life.instantMessagesSettings["giphyKey"].string);Button("Remove GIF") { draft.gifID=nil;saveDraft() }.disabled(draft.pendingID != nil) } }
            if !progress.isEmpty { Text(progress).font(.caption).foregroundStyle(NativeTheme.muted) }
            ScrollView(.horizontal,showsIndicators:false) { HStack { Button { sourceMode.toggle() } label: { Image(systemName:"doc.text") }.accessibilityLabel("Source").accessibilityValue(sourceMode ? "On" : "Off").tint(sourceMode ? NativeTheme.accent : .secondary);ForEach(Array([("bold","Bold","bold"),("italic","Italic","italic"),("underline","Underline","underline"),("strike","Strikethrough","strikethrough"),("heading","Heading","textformat.size"),("link","Link","link"),("ordered","Numbered list","list.number"),("bullet","Bulleted list","list.bullet"),("quote","Quote","text.quote"),("inline","Inline code","chevron.left.forwardslash.chevron.right"),("block","Code block","curlybraces")].enumerated()),id:\.offset) { _,item in Button { formatCommand=NativeIMEditCommand(kind:item.0) } label: { Image(systemName:item.2) }.accessibilityLabel(item.1) } } }
            NativeIMEditor(text:$draft.text,source:sourceMode,command:formatCommand,send:{Task { await send() }},stage:{name,mime,data in do { try stageData(data,name:name,mime:mime) } catch { failure=life.display(error) }}).frame(height: 82).background(NativeTheme.input, in: RoundedRectangle(cornerRadius: 8)).accessibilityLabel(parentID == nil ? "Message" : "Reply")
            HStack { NativeStableMenu(key:"attach") { Button("Files") { showFiles=true };Button("Scratchpad") { showScratchSource=true };Button("Workspace Files") { showWorkspaceSource=true } } label: { Label("Attach",systemImage:"plus") }.disabled(busy || draft.pendingID != nil);PhotosPicker(selection:$selectedPhotos,maxSelectionCount:10,matching:.images) { Image(systemName:"photo") }.accessibilityLabel("Attach photos").disabled(busy || draft.pendingID != nil);Button("GIPHY") { showGiphy=true }.disabled(busy || draft.pendingID != nil);Spacer();Button("Send",systemImage:"arrow.up") { Task { await send() } }.buttonStyle(.borderedProminent).disabled(busy || (draft.text.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty && (draft.attachments ?? []).isEmpty && draft.gifID == nil)) }
            #if DEBUG
            if ProcessInfo.processInfo.arguments.contains("--synthetic-im") { Button("Stage synthetic file") { do { let url=FileManager.default.temporaryDirectory.appendingPathComponent("synthetic-im.txt");try Data("Synthetic attachment".utf8).write(to:url,options:.atomic);defer{try? FileManager.default.removeItem(at:url)};try stage([url]) } catch { failure=life.display(error) } } }
            #endif
        }.padding(12).frame(maxWidth: 940).frame(maxWidth: .infinity)
            .background(NativePalette.shared.color("composer")).overlay(alignment: .top) { Divider() }
    }
    private func bubble(_ row: JSON, canReply: Bool = false) -> some View {
        let mine = !life.signedInAccountID.isEmpty && row["senderId"].string == life.signedInAccountID
        let member = group["members"].array.first { $0["accountId"].string == row["senderId"].string }
        let name = row["senderName"].string.isEmpty ? member?["displayName"].string ?? "Member" : row["senderName"].string
        let count = row["replyCount"].int
        return VStack(alignment: .leading, spacing: 7) {
            HStack(spacing: 14) {
                Text(mine ? "You" : name).fontWeight(.semibold).textCase(.uppercase).tracking(0.6)
                if let timestamp = messageDate(row["createdAt"].string) { Text(timestamp, style: .time) }
            }.font(.caption).foregroundStyle(NativeTheme.muted)
            if !row["body"].string.isEmpty { NativeIMMessageText(source: row["body"].string) }
            if !row["gifId"].string.isEmpty { NativeGiphyImage(id: row["gifId"].string, key: life.instantMessagesSettings["giphyKey"].string) }
            ForEach(row["attachments"].array, id: \.self) { file in attachmentRow(file) }
            if canReply {
                NavigationLink(count == 0 ? "Reply in thread" : count == 1 ? "1 reply" : "\(count) replies") {
                    AnyView(LifeInstantConversationView(conversation: conversation, parent: row, storageNamespace: storageNamespace))
                }.font(.caption)
            }
        }
        .padding(12)
        .background(NativePalette.shared.color(mine ? "user" : "assistant"), in: RoundedRectangle(cornerRadius: 10))
        .overlay(alignment: .leading) {
            Capsule().fill(NativePalette.shared.color(mine ? "userEdge" : "assistantEdge"))
                .frame(width: 3).padding(.vertical, 5).accessibilityHidden(true)
        }
        .frame(maxWidth: 640, alignment: mine ? .trailing : .leading)
        .frame(maxWidth: .infinity, alignment: mine ? .trailing : .leading)
    }
    private func attachmentRow(_ file: JSON) -> some View {
        TimelineView(.periodic(from: .now, by: 1)) { context in
            let deadline = expiry(file)
            let expired = file["expired"].bool || (deadline.map { $0 <= context.date } ?? false)
            HStack {
                Button(file["name"].string) { Task { await open(file) } }.disabled(expired)
                if expired { Text("Attachment expired") }
                else if let deadline {
                    let days = max(1, Int(ceil(deadline.timeIntervalSince(context.date) / 86400)))
                    Text("\(days) \(days == 1 ? "day" : "days") remaining").accessibilityLabel("Expires " + deadline.formatted())
                } else if file["revision"].int > 1 { Text("Edited") }
            }.font(.caption)
        }
    }
    private func messageDate(_ value: String) -> Date? {
        (try? Date.ISO8601FormatStyle(includingFractionalSeconds: true).parse(value)) ?? (try? Date.ISO8601FormatStyle().parse(value))
    }
    private func expiry(_ file:JSON)->Date? { let value=file["expiresAt"].string;guard !value.isEmpty else{return nil};let formatter=ISO8601DateFormatter();formatter.formatOptions=[.withInternetDateTime,.withFractionalSeconds];return formatter.date(from:value) ?? ISO8601DateFormatter().date(from:value) }
    private func cleanPreview() { if let url=previewFileURL { try? FileManager.default.removeItem(at:url);previewFileURL=nil } }
    private func open(_ file:JSON) async { let fileID=file["id"].string,account=life.accountIdentity,deadline=expiry(file);guard UUID(uuidString:fileID) != nil,!file["expired"].bool,deadline.map({$0>Date()}) ?? true else { failure="Attachment expired.";return };do { var data=Data();for index in 0..<file["parts"].int { let value=try await life.appRequest("/im/conversations/"+id+"/attachments/"+fileID+"/parts/"+String(index));guard account==life.accountIdentity,value["revision"].int==file["revision"].int,let bytes=Data(base64Encoded:value["base64"].string) else { throw RemoteError(message:"The attachment changed. Reopen it.") };data.append(bytes) };guard data.count==file["size"].int,deadline.map({$0>Date()}) ?? true else { throw RemoteError(message:"Attachment expired or changed.") };let safeName=URL(fileURLWithPath:file["name"].string).lastPathComponent,url=FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString+"-"+safeName);try data.write(to:url,options:[.atomic,.completeFileProtection]);previewFileURL=url;preview=NativeIMPreview(url:url,expiresAt:deadline) } catch { failure=life.display(error) } }
    private func saveDraft() { guard boundAccount==life.accountIdentity,!invalidAccount else{return};if let data=try? JSONEncoder().encode(draft){UserDefaults.standard.set(data,forKey:storageKey)} }
    private func localFile(_ id:String)throws->URL { guard UUID(uuidString:id) != nil else { throw RemoteError(message:"Invalid attachment.") };let directory=FileManager.default.urls(for:.applicationSupportDirectory,in:.userDomainMask)[0].appendingPathComponent("InstantMessageDrafts",isDirectory:true);try FileManager.default.createDirectory(at:directory,withIntermediateDirectories:true,attributes:[.protectionKey:FileProtectionType.completeUntilFirstUserAuthentication]);return directory.appendingPathComponent(id) }
    private func stageData(_ data:Data,name:String,mime:String)throws { guard boundAccount==life.accountIdentity,!invalidAccount else { throw RemoteError(message:"The Life account changed. The file was not attached.") };guard draft.pendingID == nil else { throw RemoteError(message:"Resolve the unconfirmed send before changing attachments.") };guard (draft.attachments ?? []).count<10,data.count<=192*1024*100 else { throw RemoteError(message:"Choose at most 10 files, each no larger than 18.75 MiB.") };let id=UUID().uuidString;try data.write(to:localFile(id),options:[.atomic,.completeFileProtection]);draft.attachments=(draft.attachments ?? [])+[NativeIMAttachment(id:id,name:URL(fileURLWithPath:name).lastPathComponent,mime:mime,size:data.count)];saveDraft() }
    private func stage(_ urls:[URL])throws { guard (draft.attachments ?? []).count+urls.count<=10 else { throw RemoteError(message:"Choose at most 10 attachments.") };for url in urls { let access=url.startAccessingSecurityScopedResource();defer{if access { url.stopAccessingSecurityScopedResource() }};let values=try url.resourceValues(forKeys:[.fileSizeKey,.contentTypeKey,.isRegularFileKey]);guard values.isRegularFile == true,(values.fileSize ?? 0)<=192*1024*100 else { throw RemoteError(message:"Choose a file no larger than 18.75 MiB.") };let data=try Data(contentsOf:url,options:.mappedIfSafe);try stageData(data,name:url.lastPathComponent,mime:values.contentType?.preferredMIMEType ?? "application/octet-stream") } }
    private func stagePhotos(_ items:[PhotosPickerItem]) async { guard !items.isEmpty else{return};let account=life.accountIdentity;defer{selectedPhotos=[]};do { guard (draft.attachments ?? []).count+items.count<=10 else { throw RemoteError(message:"Choose at most 10 attachments.") };for (index,item) in items.enumerated() { guard let data=try await item.loadTransferable(type:Data.self),account==life.accountIdentity else { throw RemoteError(message:"The photo is unavailable or the Life account changed.") };let type=item.supportedContentTypes.first,mime=type?.preferredMIMEType ?? "application/octet-stream",extensionName=type?.preferredFilenameExtension ?? "image";try stageData(data,name:"Photo \(index+1).\(extensionName)",mime:mime) } } catch { failure=life.display(error) } }
    private func remove(_ file:NativeIMAttachment) { guard draft.pendingID == nil else{return};draft.attachments=(draft.attachments ?? []).filter{$0.id != file.id};saveDraft();if let url=try? localFile(file.id){try? FileManager.default.removeItem(at:url)} }
    private func load() async { guard UUID(uuidString:id) != nil else{return};let account=life.accountIdentity;do { let value=try await life.instantMessageHistory(conversationID:id,parentID:parentID);guard account==life.accountIdentity else{return};messages=value["items"].array;if conversation["type"].string == "group" { let catalog=try await life.appRequest("/im/conversations");currentConversation=catalog["items"].array.first(where:{$0["id"].string==id}) };if !targetHandled && parentID == nil && !targetParentID.isEmpty { targetHandled=true;if let row=messages.first(where:{$0["id"].string==targetParentID}) { targetParent=row } else { failure="This thread is unavailable to this account.";return } };if conversation["type"].string == "group",group["creatorId"].string == life.signedInAccountID { let people=try await life.appRequest("/im/friends"),members=Set(group["members"].array.map{$0["accountId"].string});friendOptions=people["items"].array.filter{$0["status"].string == "accepted" && !members.contains($0["accountId"].string)} };failure=nil } catch { failure=life.display(error) } }
    private func markRead(_ row:JSON) async { let messageID=row["id"].string;guard visible,UUID(uuidString:messageID) != nil,!readMessages.contains(messageID),UIApplication.shared.applicationState == .active else{return};readMessages.insert(messageID);do { _=try await life.appRequest("/im/conversations/"+id+"/read",method:"POST",body:.object(["messageId":.string(messageID),"sourceDeviceId":.string(NativeNotifications.shared.deviceID)])) } catch { readMessages.remove(messageID) } }
    private func inviteMember(_ friend:JSON) async { do { let applied=try await life.instantMessageMembership("invite",conversationID:id,accountID:friend["accountId"].string);if !applied { failure="The previous invitation was confirmed. Refresh the group before trying again." } } catch { failure=life.display(error) } }
    private func removeMember(_ member:JSON) async { do { let applied=try await life.instantMessageMembership("remove-member",conversationID:id,accountID:member["accountId"].string);if applied { await load() } else { failure="The previous removal was confirmed. Refresh membership before trying again." } } catch { failure=life.display(error) } }
    private func leave() async { do { let applied=try await life.instantMessageMembership("leave",conversationID:id);if applied { if let showConversations { showConversations() } else { dismiss() } } else { failure="The previous leave was confirmed. Refresh membership before trying again." } } catch { failure=life.display(error) } }
    private func send() async {
        guard !busy,!invalidAccount,boundAccount==life.accountIdentity,UUID(uuidString:id) != nil else{return};let account=life.accountIdentity,snapshot=draft.text
        let files=draft.attachments ?? [],ids=files.map(\.id)
        if let pending=draft.pendingText,pending != snapshot || (draft.pendingAttachmentIDs ?? []) != ids || draft.pendingGIFID != draft.gifID { failure="The previous send is unconfirmed. Restore its text and attachments to retry.";return }
        if draft.pendingID == nil { let key="notificationDeviceID",device=UserDefaults.standard.string(forKey:key) ?? UUID().uuidString.lowercased();UserDefaults.standard.set(device,forKey:key);draft.pendingID=UUID().uuidString;draft.pendingText=snapshot;draft.pendingAttachmentIDs=ids;draft.pendingGIFID=draft.gifID;draft.sourceDeviceID=device;saveDraft() }
        var fields:[String:JSON]=["id":.string(draft.pendingID!),"body":.string(snapshot)];if let parentID { fields["parentId"] = .string(parentID) };if let device=draft.sourceDeviceID { fields["sourceDeviceId"] = .string(device) }
        if !ids.isEmpty { fields["attachmentIds"] = .array(ids.map{.string($0)}) }
        if let gifID=draft.pendingGIFID { fields["gifId"] = .string(gifID) }
        busy=true;defer{busy=false;progress=""};do { for file in files { let data=try Data(contentsOf:localFile(file.id));guard data.count==file.size else { throw RemoteError(message:"The draft attachment changed. Attach it again.") };let parts=max(1,(data.count+192*1024-1)/(192*1024)),base="/im/conversations/"+id+"/attachments/"+file.id;_ = try await life.appRequest(base,method:"PUT",body:.object(["kind":.string("file"),"name":.string(file.name),"mime":.string(file.mime),"size":.number(Double(file.size)),"parts":.number(Double(parts))]));for index in 0..<parts { let start=index*192*1024,end=min(start+192*1024,data.count),chunk=data.subdata(in:start..<end);_ = try await life.appRequest(base+"/parts/"+String(index),method:"PUT",body:.object(["base64":.string(chunk.base64EncodedString())]));progress="Uploading \(file.name) · \(index+1)/\(parts)" } };_ = try await life.appRequest("/im/conversations/"+id+"/messages",method:"POST",body:.object(fields));guard account==life.accountIdentity else{return};draft.pendingID=nil;draft.pendingText=nil;draft.pendingAttachmentIDs=nil;draft.pendingGIFID=nil;draft.gifID=nil;draft.sourceDeviceID=nil;draft.attachments=[];if draft.text==snapshot { draft.text="" };saveDraft();for file in files { if let url=try? localFile(file.id){try? FileManager.default.removeItem(at:url)} };await load() } catch { failure=life.display(error) }
    }
}

private struct NativeIMMessageText: View {
    private struct Block {
        let intent: PresentationIntent?
        var text = AttributedString()
    }

    private let blocks: [Block]

    init(source: String) {
        guard let markdown = try? AttributedString(markdown: source), !markdown.characters.isEmpty else {
            blocks = [Block(intent: nil, text: AttributedString(source))]
            return
        }
        var parsed: [Block] = []
        for run in markdown.runs {
            var text = AttributedString(markdown[run.range])
            if let link = run.link, !["https", "http", "mailto"].contains(link.scheme?.lowercased() ?? "") { text.link = nil }
            text.presentationIntent = nil
            if let last = parsed.last, last.intent == run.presentationIntent {
                parsed[parsed.count - 1].text.append(text)
            } else {
                parsed.append(Block(intent: run.presentationIntent, text: text))
            }
        }
        blocks = parsed
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 7) {
            ForEach(Array(blocks.enumerated()), id: \.offset) { _, block in
                let components = block.intent?.components ?? []
                let code = components.contains { if case .codeBlock = $0.kind { true } else { false } }
                let heading = components.contains { if case .header = $0.kind { true } else { false } }
                let quoted = components.contains { if case .blockQuote = $0.kind { true } else { false } }
                let ordered = components.contains { if case .orderedList = $0.kind { true } else { false } }
                let ordinal = components.compactMap { component -> Int? in
                    if case let .listItem(ordinal) = component.kind { return ordinal }
                    return nil
                }.first
                if code {
                    ScrollView(.horizontal) {
                        Text(String(block.text.characters)).font(.body.monospaced()).textSelection(.enabled).padding(8)
                    }.background(NativeTheme.background, in: RoundedRectangle(cornerRadius: 6))
                } else {
                    HStack(alignment: .firstTextBaseline, spacing: 6) {
                        if let ordinal { Text(ordered ? "\(ordinal)." : "•").foregroundStyle(NativeTheme.muted) }
                        Text(block.text).font(heading ? .headline : .body).textSelection(.enabled)
                    }.padding(.leading, quoted ? 9 : 0)
                      .overlay(alignment: .leading) { if quoted { Rectangle().fill(NativeTheme.accent).frame(width: 2) } }
                }
            }
        }
    }
}
