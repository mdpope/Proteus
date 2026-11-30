import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import packages from '../../../desktop/updates/update-package.cjs';

// The Finder download is signed by Apple Developer ID. Bind the installed app
// inside it to the publisher's existing signed update without reissuing that manifest.
export function verifyMacInstallImage(image, release) {
  if (process.platform !== 'darwin') throw Error('Verify Mac first-install images on the Mac publisher.');
  const run = (tool, args) => execFileSync(tool, args, {encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120_000});
  run('/usr/bin/xcrun', ['stapler', 'validate', image]);
  run('/usr/sbin/spctl', ['--assess', '--type', 'open', '--context', 'context:primary-signature', image]);
  const mount = fs.mkdtempSync(path.join(os.tmpdir(), 'proteus-first-install-'));
  let attached = false;
  try {
    run('/usr/bin/hdiutil', ['attach', '-quiet', '-readonly', '-nobrowse', '-mountpoint', mount, image]);
    attached = true;
    const bundle = path.join(mount, 'Proteus.app');
    if (!fs.lstatSync(bundle).isDirectory() || fs.readlinkSync(path.join(mount, 'Applications')) !== '/Applications') {
      throw Error('The disk image must contain Proteus.app and an Applications shortcut.');
    }
    const candidate = packages.inspectPackage(bundle);
    const arch = release.arch === 'x64' ? 'x86_64' : release.arch;
    if (!run('/usr/bin/lipo', ['-archs', candidate.executable]).trim().split(/\s+/).includes(arch) ||
        candidate.version !== release.version || candidate.hash !== release.packageHash ||
        candidate.sourceFingerprint !== release.sourceFingerprint || candidate.buildRevision !== release.buildRevision) {
      throw Error('The Mac first-install image differs from the signed update for this architecture.');
    }
    run('/usr/bin/xcrun', ['stapler', 'validate', bundle]);
    run('/usr/sbin/spctl', ['--assess', '--type', 'execute', bundle]);
    run('/usr/bin/codesign', ['--verify', '--strict', '-R',
      '=anchor apple generic and certificate leaf[subject.OU] = "' + candidate.signing.team + '"', image]);
  } finally {
    if (attached) run('/usr/bin/hdiutil', ['detach', '-quiet', mount]);
    fs.rmdirSync(mount);
  }
}
