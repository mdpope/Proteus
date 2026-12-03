import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const contactInputs = ['native/macos/tab-swipe/ScrollContact.mm', 'scripts/prepare-scroll-contact.mjs'];

// A Node-API component uses the same ABI in Electron and Node. Package builds put their
// own copy in Frameworks before signing. Source runs keep it outside the runtime tree.
export function prepareScrollContact(output, arch = process.arch) {
  if (process.platform !== 'darwin') return;
  const input = path.join(root, contactInputs[0]);
  const include = [
    path.resolve(path.dirname(process.execPath), '../include/node'),
    process.env.npm_config_nodedir && path.join(process.env.npm_config_nodedir, 'include/node'),
    path.join(root, 'node_modules/koffi/vendor/node-api-headers/include')
  ].find(dir => dir && fs.existsSync(path.join(dir,'node_api.h')));
  if (!include) throw Error('Node-API headers are required for Mac trackpad input.');
  fs.mkdirSync(path.dirname(output), {recursive:true});
  execFileSync('xcrun', ['clang++','-std=c++17','-fobjc-arc','-O2','-bundle','-undefined','dynamic_lookup',
    '-arch',arch === 'x64' ? 'x86_64' : arch,'-mmacosx-version-min=12.0','-I',include,'-framework','AppKit',input,'-o',output], {stdio:'inherit'});
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  prepareScrollContact(path.join(root,'.runtime','native',process.arch,'ProteusScrollContact.node'));
}
