#import <AppKit/AppKit.h>
#include <node_api.h>
#include <cmath>
#include <cstring>

// Chromium delivers the wheel deltas and handles scrolling. Only AppKit knows whether
// fingers actually stayed down. Send boundaries and elapsed still time for this window.
struct Boundary { const char *phase; double quietMs; double beganAt; };
struct Observer {
    id monitor = nil;
    napi_threadsafe_function callback = nullptr;
    void stop() {
        if (monitor) { [NSEvent removeMonitor:monitor]; monitor = nil; }
        if (callback) { napi_release_threadsafe_function(callback, napi_tsfn_abort); callback = nullptr; }
    }
    void send(const char *phase, double quietMs = 0, double beganAt = 0) {
        auto *value = new Boundary{phase, quietMs, beganAt};
        if (napi_call_threadsafe_function(callback, value, napi_tsfn_nonblocking) != napi_ok) delete value;
    }
};

static void deliver(napi_env env, napi_value fn, void *, void *data) {
    auto *value = static_cast<Boundary *>(data);
    if (env && fn) {
        napi_value args[3], receiver;
        napi_create_string_utf8(env, value->phase, NAPI_AUTO_LENGTH, &args[0]);
        napi_create_double(env, value->quietMs, &args[1]);
        napi_create_double(env, value->beganAt, &args[2]);
        napi_get_undefined(env, &receiver);
        napi_call_function(env, receiver, fn, 3, args, nullptr);
    }
    delete value;
}

static napi_value stop(napi_env env, napi_callback_info info) {
    void *data;
    napi_get_cb_info(env, info, nullptr, nullptr, nullptr, &data);
    static_cast<Observer *>(data)->stop();
    return nullptr;
}

static napi_value watch(napi_env env, napi_callback_info info) {
    napi_value args[2], name, cleanup;
    size_t argc = 2, size = 0;
    void *bytes = nullptr;
    napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
    if (argc != 2 || napi_get_buffer_info(env, args[0], &bytes, &size) != napi_ok || size != sizeof(void *)) {
        napi_throw_type_error(env, nullptr, "Expected an Electron native window handle and callback.");
        return nullptr;
    }
    void *handle;
    std::memcpy(&handle, bytes, sizeof(handle));
    __weak NSWindow *window = [(__bridge NSView *)handle window];
    if (!window) { napi_throw_error(env, nullptr, "App window is unavailable."); return nullptr; }
    auto *observer = new Observer();
    napi_create_string_utf8(env, "Proteus scroll contact", NAPI_AUTO_LENGTH, &name);
    if (napi_create_threadsafe_function(env, args[1], nullptr, name, 0, 1, nullptr, nullptr, nullptr,
                                        deliver, &observer->callback) != napi_ok) {
        delete observer;
        napi_throw_error(env, nullptr, "Could not observe trackpad contact.");
        return nullptr;
    }
    napi_unref_threadsafe_function(env, observer->callback);
    __block bool down = false;
    __block double lastMotion = 0, jitter = 0;
    observer->monitor = [NSEvent addLocalMonitorForEventsMatchingMask:NSEventMaskScrollWheel handler:^NSEvent *(NSEvent *event) {
        if (!window || event.window != window) return event;
        const NSEventPhase phase = event.phase;
        const auto modifiers = NSEventModifierFlagShift | NSEventModifierFlagControl | NSEventModifierFlagOption | NSEventModifierFlagCommand;
        if (!window.isKeyWindow || !event.hasPreciseScrollingDeltas || event.momentumPhase != NSEventPhaseNone ||
            (event.modifierFlags & modifiers) || phase == NSEventPhaseNone || (phase & NSEventPhaseCancelled)) {
            if (down) observer->send("cancel");
            down = false;
            return event;
        }
        if (phase & NSEventPhaseBegan) {
            down = true; lastMotion = event.timestamp; jitter = 0;
            // Give the renderer a common time origin if Chromium delivers the first
            // wheel delta before the local monitor's queued callback reaches Node.
            double eventEpoch = NSDate.date.timeIntervalSince1970 - (NSProcessInfo.processInfo.systemUptime - event.timestamp);
            observer->send("begin", 0, eventEpoch * 1000);
        }
        if (down) {
            jitter += std::abs(event.scrollingDeltaX) + std::abs(event.scrollingDeltaY);
            if (jitter >= 3) { lastMotion = event.timestamp; jitter = 0; }
            if (phase & NSEventPhaseEnded) {
                observer->send("end", (event.timestamp - lastMotion) * 1000);
                down = false;
            }
        }
        return event;
    }];
    napi_create_function(env, "stop", NAPI_AUTO_LENGTH, stop, observer, &cleanup);
    napi_add_finalizer(env, cleanup, observer, [](napi_env, void *data, void *) {
        auto *owner = static_cast<Observer *>(data);
        owner->stop(); delete owner;
    }, nullptr, nullptr);
    return cleanup;
}

NAPI_MODULE_INIT() {
    napi_value fn;
    napi_create_function(env, "watch", NAPI_AUTO_LENGTH, watch, nullptr, &fn);
    napi_set_named_property(env, exports, "watch", fn);
    return exports;
}
