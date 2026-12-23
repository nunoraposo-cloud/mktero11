import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const manifest = JSON.parse(await readFile(
    new URL('../manifest.json', import.meta.url),
    'utf8'
));
const packageMetadata = JSON.parse(await readFile(
    new URL('../package.json', import.meta.url),
    'utf8'
));
const packageLock = JSON.parse(await readFile(
    new URL('../package-lock.json', import.meta.url),
    'utf8'
));

test('allows installation on the tested Zotero 11 releases', () => {
    assert.equal(manifest.applications.zotero.strict_max_version, '11.*');
});

// Zotero 9 requires an update URL. The reserved .invalid domain never resolves,
// so an upstream release cannot replace this fork.
test('provides the required update URL without following upstream releases', () => {
    const updateURL = manifest.applications.zotero.update_url;
    assert.doesNotThrow(() => new URL(updateURL));
    assert.equal(
        updateURL,
        'https://mktero-updates-disabled.invalid/updates.json'
    );
});

test('declares the scalable Mktero logo for extension surfaces', () => {
    assert.deepEqual(manifest.icons, {
        48: 'ui/icons/mktero.svg',
        96: 'ui/icons/mktero.svg',
    });
});

test('keeps the installable package version metadata valid and consistent', () => {
    assert.match(
        manifest.version,
        /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/
    );
    assert.equal(packageMetadata.version, manifest.version);
    assert.equal(packageLock.version, manifest.version);
    assert.equal(packageLock.packages[''].version, manifest.version);
});
