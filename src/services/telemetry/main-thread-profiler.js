import inspector from 'node:inspector';
import fs from 'node:fs/promises';
import path from 'node:path';
import { PerformanceObserver } from 'node:perf_hooks';

// Owner-process profiling for unexplained event-loop stalls. Profiles contain only
// function names, source locations and sample counts; never request or page data.
// Captures are automatic, bounded and rate-limited, and failures are recorded rather
// than thrown so diagnostics can never take the owner down.
const gcKinds = { 1: 'minor', 2: 'major', 4: 'incremental', 8: 'weakcb', 16: 'all' };
const round = value => Math.round(Math.max(0, Number.isFinite(value) ? value : 0) * 100) / 100;

export class MainThreadProfiler {
  constructor({ home, durationMs = 20000, cooldownMs = 30 * 60000, keep = 4, clusterCount = 4, clusterWindowMs = 10000,
    now = () => Date.now(), session = () => new inspector.Session(), io = fs } = {}) {
    this.directory = path.join(home, 'diagnostics'); this.durationMs = durationMs; this.cooldownMs = cooldownMs; this.keep = keep;
    this.clusterCount = clusterCount; this.clusterWindowMs = clusterWindowMs; this.now = now; this.session = session; this.io = io;
    this.lags = []; this.capturing = false; this.lastCaptureAt = -Infinity; this.captures = []; this.error = null;
    this.gc = { windowStartedAt: now(), windows: [], current: { pauses: 0, totalMs: 0, maxMs: 0, byKind: {} }, recent: [] };
  }
  start() {
    try {
      this.observer = new PerformanceObserver(list => { for (const entry of list.getEntries()) this.recordGc(entry); });
      this.observer.observe({ entryTypes: ['gc'] });
    } catch (error) { this.error = 'gc-observer: ' + (error.code || error.name || 'failed'); }
    return this;
  }
  close() { this.observer?.disconnect(); }
  recordGc(entry) {
    const kind = gcKinds[entry.detail?.kind ?? entry.kind] || 'other', duration = entry.duration, now = this.now(), gc = this.gc;
    if (now - gc.windowStartedAt >= 10000) {
      gc.windows.push({ at: gc.windowStartedAt, ...gc.current, totalMs: round(gc.current.totalMs), maxMs: round(gc.current.maxMs) });
      if (gc.windows.length > 30) gc.windows.shift();
      gc.windowStartedAt = now; gc.current = { pauses: 0, totalMs: 0, maxMs: 0, byKind: {} };
    }
    const current = gc.current; current.pauses++; current.totalMs += duration; current.maxMs = Math.max(current.maxMs, duration);
    current.byKind[kind] = round((current.byKind[kind] || 0) + duration);
    if (duration >= 50) { gc.recent.push({ at: now, kind, durationMs: round(duration) }); if (gc.recent.length > 32) gc.recent.shift(); }
  }
  /** Called for each recorded event-loop stall; captures once stalls cluster. */
  observeLag(event) {
    const now = this.now();
    this.lags = this.lags.filter(at => now - at < this.clusterWindowMs); this.lags.push(now);
    if (this.lags.length >= this.clusterCount && !this.capturing && now - this.lastCaptureAt >= this.cooldownMs) void this.capture('stall-cluster');
  }
  async capture(reason) {
    if (this.capturing) return null;
    this.capturing = true; this.lastCaptureAt = this.now();
    const stamp = new Date(this.lastCaptureAt).toISOString().replace(/[:.]/g, '-'), base = path.join(this.directory, 'profile-' + stamp);
    let session;
    try {
      session = this.session(); session.connect();
      const post = (method, params = {}) => new Promise((resolve, reject) => session.post(method, params, (error, result) => error ? reject(error) : resolve(result)));
      await post('Profiler.enable'); await post('Profiler.setSamplingInterval', { interval: 1000 }); await post('Profiler.start');
      await post('HeapProfiler.enable'); await post('HeapProfiler.startSampling', { samplingInterval: 128 * 1024 });
      await new Promise(resolve => setTimeout(resolve, this.durationMs).unref?.());
      const { profile } = await post('Profiler.stop'); const heap = await post('HeapProfiler.stopSampling');
      await this.io.mkdir(this.directory, { recursive: true, mode: 0o700 });
      await this.io.writeFile(base + '.cpuprofile', JSON.stringify(profile), { mode: 0o600 });
      await this.io.writeFile(base + '.heapprofile', JSON.stringify(heap.profile), { mode: 0o600 });
      const record = { at: this.lastCaptureAt, reason, durationMs: this.durationMs, files: [path.basename(base) + '.cpuprofile', path.basename(base) + '.heapprofile'] };
      this.captures.push(record);
      while (this.captures.length > this.keep) { const old = this.captures.shift(); for (const file of old.files) await this.io.rm(path.join(this.directory, file), { force: true }); }
      return record;
    } catch (error) { this.error = 'capture: ' + (error.code || error.message || 'failed').slice(0, 120); return null; }
    finally { try { session?.disconnect(); } catch {} this.capturing = false; }
  }
  snapshot() {
    return { capturing: this.capturing, captures: structuredClone(this.captures), error: this.error,
      gc: { windows: structuredClone(this.gc.windows), current: { ...this.gc.current, totalMs: round(this.gc.current.totalMs), maxMs: round(this.gc.current.maxMs) }, recent: structuredClone(this.gc.recent) } };
  }
}
