import UIKit
import Capacitor

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Override point for customization after application launch.
        return true
    }

    func applicationWillResignActive(_ application: UIApplication) {
        // Sent when the application is about to move from active to inactive state. This can occur for certain types of temporary interruptions (such as an incoming phone call or SMS message) or when the user quits the application and it begins the transition to the background state.
        // Use this method to pause ongoing tasks, disable timers, and invalidate graphics rendering callbacks. Games should use this method to pause the game.
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        // Use this method to release shared resources, save user data, invalidate timers, and store enough application state information to restore your application to its current state in case it is terminated later.
        // If your application supports background execution, this method is called instead of applicationWillTerminate: when the user quits.
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        // Called as part of the transition from the background to the active state; here you can undo many of the changes made on entering the background.
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        // Restart any tasks that were paused (or not yet started) while the application was inactive. If the application was previously in the background, optionally refresh the user interface.
    }

    func applicationWillTerminate(_ application: UIApplication) {
        // Called when the application is about to terminate. Save data if appropriate. See also applicationDidEnterBackground:.
    }

    func application(_ application: UIApplication,
                     configurationForConnecting connectingSceneSession: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let config = UISceneConfiguration(name: "Default Configuration",
                                          sessionRole: connectingSceneSession.role)
        config.delegateClass = SceneDelegate.self
        return config
    }
}
import AuthenticationServices
import UIKit
import WebKit

/// 通过 Apple 登录 for the AI allowance. The page (src/cloudAi.ts) asks with
/// `webkit.messageHandlers.account.postMessage({ type: 'signIn' })`; the identity token Apple returns goes back
/// to `window.xbCloud.apple({ identityToken })` (or `{ error }`), and the page trades it for a session at the
/// BoomVoy Worker (cloud/). Nothing about the account is stored here.
final class AppleSignIn: NSObject, WKScriptMessageHandler, ASAuthorizationControllerDelegate,
                         ASAuthorizationControllerPresentationContextProviding {
    static let handlerName = "account"
    private weak var web: WKWebView?
    private var controller: ASAuthorizationController?

    init(web: WKWebView) {
        self.web = web
        super.init()
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.frameInfo.securityOrigin.protocol == "capacitor",
              message.frameInfo.securityOrigin.host == "localhost" else { return }
        guard let body = message.body as? [String: Any], body["type"] as? String == "signIn", self.controller == nil else { return }
        let request = ASAuthorizationAppleIDProvider().createRequest()
        request.requestedScopes = [.email]
        let auth = ASAuthorizationController(authorizationRequests: [request])
        auth.delegate = self
        auth.presentationContextProvider = self
        self.controller = auth
        auth.performRequests()
    }

    func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        web?.window ?? ASPresentationAnchor()
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        self.controller = nil
        guard let credential = authorization.credential as? ASAuthorizationAppleIDCredential,
              let data = credential.identityToken, let token = String(data: data, encoding: .utf8) else {
            reply(["error": "Apple 没有返回登录凭证，请再试一次。"])
            return
        }
        reply(["identityToken": token])
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        self.controller = nil
        // The page shows its own message in the interface language: "cancelled" stays quiet, apple-<code> picks the hint.
        let code = (error as? ASAuthorizationError)?.code
        reply(["error": code == .canceled ? "cancelled" : "apple-\(code?.rawValue ?? (error as NSError).code)"])
    }

    private func reply(_ result: [String: String]) {
        guard let json = try? JSONSerialization.data(withJSONObject: result),
              let text = String(data: json, encoding: .utf8) else { return }
        web?.evaluateJavaScript("window.xbCloud && window.xbCloud.apple(\(text))")
    }
}

final class BoomVoyController: CAPBridgeViewController {
    private var account: AppleSignIn?
    private var calendar: TripCalendar?
    private var printer: PagePrinter?
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        guard let web = webView else { return }
        // Edge swipe goes back a page, as in other iOS apps (the page itself has no back button on iPad).
        web.allowsBackForwardNavigationGestures = true
        let account = AppleSignIn(web: web)
        self.account = account
        web.configuration.userContentController.add(account, name: AppleSignIn.handlerName)
        let calendar = TripCalendar(web: web)
        self.calendar = calendar
        web.configuration.userContentController.add(calendar, name: TripCalendar.handlerName)
        let printer = PagePrinter(web: web)
        self.printer = printer
        web.configuration.userContentController.add(printer, name: PagePrinter.handlerName)
    }
}

/// 分享页的「打印」. WKWebView ignores `window.print()`, so the page (src/printPage.ts) sends
/// `webkit.messageHandlers.print.postMessage({ title })` and the system print panel (AirPrint / save as PDF) opens here.
final class PagePrinter: NSObject, WKScriptMessageHandler {
    static let handlerName = "print"
    private weak var web: WKWebView?

    init(web: WKWebView) {
        self.web = web
        super.init()
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.frameInfo.securityOrigin.protocol == "capacitor",
              message.frameInfo.securityOrigin.host == "localhost", let web, UIPrintInteractionController.isPrintingAvailable else { return }
        let info = UIPrintInfo(dictionary: nil)
        info.outputType = .general
        info.jobName = String((((message.body as? [String: Any])?["title"] as? String) ?? "BoomVoy").prefix(80))
        let panel = UIPrintInteractionController.shared
        panel.printInfo = info
        let formatter = web.viewPrintFormatter()
        formatter.perPageContentInsets = UIEdgeInsets(top: 28, left: 28, bottom: 28, right: 28)
        let renderer = UIPrintPageRenderer()
        renderer.addPrintFormatter(formatter, startingAtPageAt: 0)
        panel.printPageRenderer = renderer
        if UIDevice.current.userInterfaceIdiom == .pad {
            // iPad shows the panel as a popover, so it needs a place to point at: the top right, where the button is.
            panel.present(from: CGRect(x: web.bounds.maxX - 180, y: web.safeAreaInsets.top + 60, width: 1, height: 1), in: web, animated: true)
        } else {
            panel.present(animated: true)
        }
    }
}

import EventKit

/// 日历和提醒 (docs/CALENDAR.md). The page (src/calendarBridge.ts) sends
/// `webkit.messageHandlers.calendar.postMessage({ type: 'add', kind: 'events' | 'reminders', tag, listName, items })`.
/// Items go into a "BoomVoy" calendar / Reminders list. Everything this trip added before (notes carry the
/// `#boomvoy-<trip>` tag) is replaced, so tapping again updates instead of duplicating; reminders already ticked off
/// are kept and not added again. The answer goes to `window.xbCalendar.done({ ok, added, removed, error })`.
final class TripCalendar: NSObject, WKScriptMessageHandler {
    static let handlerName = "calendar"
    private weak var web: WKWebView?
    private let store = EKEventStore()
    private var busy = false

    init(web: WKWebView) {
        self.web = web
        super.init()
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.frameInfo.securityOrigin.protocol == "capacitor",
              message.frameInfo.securityOrigin.host == "localhost" else { return }
        guard let body = message.body as? [String: Any], body["type"] as? String == "add",
              let kind = body["kind"] as? String, kind == "events" || kind == "reminders",
              let tag = body["tag"] as? String, tag.range(of: #"^#boomvoy-[A-Za-z0-9_-]{1,60}$"#, options: .regularExpression) != nil,
              let items = body["items"] as? [[String: Any]], !items.isEmpty else {
            reply(["ok": false, "error": "bad-request"])
            return
        }
        guard !busy else { reply(["ok": false, "error": "busy"]); return }
        let name = String(((body["listName"] as? String) ?? "BoomVoy").prefix(40))
        let entity: EKEntityType = kind == "events" ? .event : .reminder
        busy = true
        Task { @MainActor in
            defer { self.busy = false }
            do {
                guard try await self.authorize(entity) else { self.reply(["ok": false, "error": "denied"]); return }
                let calendar = try self.ownCalendar(entity, name: name.isEmpty ? "BoomVoy" : name)
                let selectedDate = body["selectedDate"] as? String
                let key = "BoomVoy.Calendar." + tag
                var previous = UserDefaults.standard.dictionary(forKey: key) as? [String: String] ?? [:]
                let (removed, keep) = try await self.removeOld(entity, calendar: calendar, tag: tag,
                    selectedDate: selectedDate, previous: &previous, items: items)
                var newEvents: [(EKEvent, String)] = []
                var added = 0
                for item in items where !keep.contains(item["uid"] as? String ?? "") {
                    guard try self.add(item, entity: entity, calendar: calendar, tag: tag, newEvents: &newEvents) else {
                        throw NSError(domain: "BoomVoy", code: 2)
                    }
                    added += 1
                }
                try self.store.commit()
                if entity == .event {
                    for (event, date) in newEvents {
                        if let id = event.eventIdentifier { previous[id] = date }
                    }
                    UserDefaults.standard.set(previous, forKey: key)
                }
                self.reply(["ok": true, "added": added, "removed": removed])
            } catch {
                self.store.reset()
                self.reply(["ok": false, "error": error.localizedDescription])
            }
        }
    }

    private func authorize(_ entity: EKEntityType) async throws -> Bool {
        let status = EKEventStore.authorizationStatus(for: entity)
        if #available(iOS 17, *) {
            if status == .fullAccess { return true }
        } else if status == .authorized {
            return true
        }
        if status == .denied || status == .restricted { return false }
        if #available(iOS 17, *) {
            return entity == .event ? try await store.requestFullAccessToEvents() : try await store.requestFullAccessToReminders()
        }
        return try await store.requestAccess(to: entity)
    }

    private func ownCalendar(_ entity: EKEntityType, name: String) throws -> EKCalendar {
        if let found = store.calendars(for: entity).first(where: { $0.title == name && $0.allowsContentModifications }) { return found }
        let calendar = EKCalendar(for: entity, eventStore: store)
        calendar.title = name
        calendar.cgColor = UIColor(red: 1, green: 0.6, blue: 0.52, alpha: 1).cgColor
        let preferred = entity == .event ? store.defaultCalendarForNewEvents : store.defaultCalendarForNewReminders()
        guard let source = preferred?.source ?? store.sources.first(where: { $0.sourceType == .local }) ?? store.sources.first else {
            throw NSError(domain: "BoomVoy", code: 1, userInfo: [NSLocalizedDescriptionKey: "no calendar account"])
        }
        calendar.source = source
        try store.saveCalendar(calendar, commit: true)
        return calendar
    }

    private func owned(_ item: EKCalendarItem, tag: String) -> Bool {
        item.url?.scheme == "boomvoy" && item.url?.host == "item" && item.notes?.components(separatedBy: "\n").last == tag
    }

    private func removeOld(_ entity: EKEntityType, calendar: EKCalendar, tag: String,
                           selectedDate: String?, previous: inout [String: String], items: [[String: Any]]) async throws -> (Int, Set<String>) {
        var removed = 0
        var keep = Set<String>()
        if entity == .event {
            var matches: [String: EKEvent] = [:]
            for (id, date) in previous where selectedDate == nil || selectedDate == date {
                previous.removeValue(forKey: id)
                if let event = store.event(withIdentifier: id), event.calendar.calendarIdentifier == calendar.calendarIdentifier,
                   owned(event, tag: tag) { matches[id] = event }
            }
            // Recover events after a reinstall or an account resync changes EventKit identifiers.
            for date in Set(items.compactMap({ $0["date"] as? String })) {
                guard let parts = components(date, nil), let start = Calendar.current.date(from: parts),
                      let end = Calendar.current.date(byAdding: .day, value: 1, to: start) else { continue }
                let predicate = store.predicateForEvents(withStart: start, end: end, calendars: [calendar])
                for event in store.events(matching: predicate) where owned(event, tag: tag) {
                    if selectedDate == nil || (!event.isAllDay && Calendar.current.isDate(event.startDate, inSameDayAs: start)) {
                        matches[event.eventIdentifier] = event
                    }
                }
            }
            for event in matches.values {
                try store.remove(event, span: .thisEvent, commit: false)
                removed += 1
            }
        } else {
            let reminders: [EKReminder] = await withCheckedContinuation { done in
                store.fetchReminders(matching: store.predicateForReminders(in: [calendar])) { done.resume(returning: $0 ?? []) }
            }
            for reminder in reminders where owned(reminder, tag: tag) {
                if reminder.isCompleted, let uid = reminder.url?.lastPathComponent { keep.insert(uid); continue }
                try store.remove(reminder, commit: false)
                removed += 1
            }
        }
        return (removed, keep)
    }

    private func components(_ date: String, _ time: String?) -> DateComponents? {
        let d = date.split(separator: "-").compactMap { Int($0) }
        guard d.count == 3 else { return nil }
        var parts = DateComponents(year: d[0], month: d[1], day: d[2])
        if let time {
            let t = time.split(separator: ":").compactMap { Int($0) }
            guard t.count == 2 else { return nil }
            parts.hour = t[0]
            parts.minute = t[1]
        }
        return parts
    }

    private func add(_ item: [String: Any], entity: EKEntityType, calendar: EKCalendar, tag: String, newEvents: inout [(EKEvent, String)]) throws -> Bool {
        guard let uid = item["uid"] as? String, let title = item["title"] as? String, !title.isEmpty,
              let date = item["date"] as? String else { return false }
        let time = item["time"] as? String
        guard let parts = components(date, time), let start = Calendar.current.date(from: parts) else { return false }
        let notes = [item["notes"] as? String, tag].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: "\n")
        let link = URL(string: "boomvoy://item/" + (uid.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? "item"))
        if entity == .event {
            let event = EKEvent(eventStore: store)
            event.calendar = calendar
            event.title = String(title.prefix(200))
            event.notes = notes
            event.url = link
            event.location = (item["location"] as? String).map { String($0.prefix(300)) }
            event.timeZone = nil // floating: the trip's local time wherever the phone is
            if time != nil {
                let minutes = max(15, min(720, item["durationMin"] as? Int ?? 60))
                event.startDate = start
                event.endDate = start.addingTimeInterval(TimeInterval(minutes * 60))
            } else {
                event.isAllDay = true
                event.startDate = start
                let last = (item["endDate"] as? String).flatMap { components($0, nil) }.flatMap { Calendar.current.date(from: $0) }
                event.endDate = Calendar.current.date(byAdding: .day, value: 1, to: max(start, last ?? start))
            }
            if let before = item["alarmMin"] as? Int { event.addAlarm(EKAlarm(relativeOffset: TimeInterval(-max(0, before) * 60))) }
            try store.save(event, span: .thisEvent, commit: false)
            newEvents.append((event, event.isAllDay ? "all" : date))
        } else {
            let reminder = EKReminder(eventStore: store)
            reminder.calendar = calendar
            reminder.title = String(title.prefix(200))
            reminder.notes = notes
            reminder.url = link
            reminder.dueDateComponents = parts
            if time != nil { reminder.addAlarm(EKAlarm(absoluteDate: start)) }
            try store.save(reminder, commit: false)
        }
        return true
    }

    private func reply(_ result: [String: Any]) {
        guard let json = try? JSONSerialization.data(withJSONObject: result),
              let text = String(data: json, encoding: .utf8) else { return }
        web?.evaluateJavaScript("window.xbCalendar && window.xbCalendar.done(\(text))")
    }
}
