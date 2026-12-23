import test from 'node:test';
import assert from 'node:assert/strict';
import {
    redactDiagnosticText,
    redactPrivateTerms,
} from '../src/diagnostics/redact-diagnostics.js';

test('redacts credentials, presigned URLs, emails, and file paths', () => {
    const redacted = redactDiagnosticText([
        'Bearer secret-token',
        'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signaturevalue',
        'sk-live-secretvalue',
        'apiKey: "mineru-secret"',
        'https://user:pass@files.example/object',
        'https://r2.example/upload?X-Amz-Signature=abc&X-Amz-Credential=role',
        'reader@example.com',
        '/Users/tenglvjun/Zotero/paper.pdf',
        'C:\\Users\\tenglvjun\\Zotero\\paper.pdf',
        'file:///Users/tenglvjun/Zotero/paper.pdf',
        'job 6f1c0b5e-2a4d-4c8e-9b1a-0d3e5f7a9c2b',
    ].join('\n'));

    assert.equal(redacted.includes('secret-token'), false);
    assert.equal(redacted.includes('eyJhbGci'), false);
    assert.equal(redacted.includes('sk-live-secretvalue'), false);
    assert.equal(redacted.includes('mineru-secret'), false);
    assert.equal(redacted.includes('user:pass'), false);
    assert.equal(redacted.includes('X-Amz-Signature'), false);
    assert.equal(redacted.includes('reader@example.com'), false);
    assert.equal(redacted.includes('tenglvjun'), false);
    assert.equal(redacted.includes('file://'), false);
    assert.match(redacted, /Bearer \[redacted\]/);
    assert.match(redacted, /\[redacted-url\]/);
    assert.match(redacted, /\[redacted-email\]/);
    assert.equal(redacted.includes('Zotero'), false);
    assert.equal(redacted.includes('paper.pdf'), false);
    assert.match(redacted, /6f1c0b5e-2a4d-4c8e-9b1a-0d3e5f7a9c2b/);
});

test('removes whole paths and file names, including spaces and punctuation', () => {
    const name = "Smith et al. - 2020 - Parkinson's v1.2 (final) trial.pdf";
    for (const [input, expected] of [
        [`Could not open '/home/ada/Zotero/storage/AB12/${name}': missing`,
            "Could not open '[redacted-path]': missing"],
        [`path:/Volumes/My Disk/${name}`, 'path:[redacted-path]'],
        [`at C:\\Users\\Ada L\\${name} NS_ERROR_FAILURE`,
            'at [redacted-path] NS_ERROR_FAILURE'],
        [`\\\\server\\share\\${name}`, '[redacted-path]'],
        [`~/Papers/${name}`, '[redacted-path]'],
        ['jar:file:///Users/ada/p/x.xpi!/bootstrap.js:10:5', '[redacted-path]:10:5'],
        ['Cannot read /home/ada/Secret trial data', 'Cannot read [redacted-path]'],
        [`Error [E1]: Attachment ${name} is missing`,
            'Error [E1]: [redacted-file] is missing'],
    ]) {
        assert.equal(redactDiagnosticText(input), expected);
    }
});

test('keeps ordinary text, URLs, and code locations', () => {
    for (const text of [
        'MinerU returned HTTP 502 and/or timed out 10/12/2026',
        'https://api.example.com:8080/v1/uploads failed',
        'chrome://mktero/content/bootstrap.js:1:2',
        'Mktero: item 42 stage 3 / 4',
    ]) {
        assert.equal(redactDiagnosticText(text), text);
    }
});

test('bounds the work done on long untrusted text', () => {
    const started = Date.now();
    for (const text of ['/a '.repeat(100_000), '.pdf'.repeat(100_000),
        'C:/'.repeat(100_000), `/${'a'.repeat(300_000)}`]) {
        redactDiagnosticText(text);
    }
    assert.ok(Date.now() - started < 5_000);
});

test('removes known paper titles without treating them as patterns', () => {
    assert.equal(
        redactPrivateTerms('Failed: a  SECRET (trial)? of x', [
            'A secret (trial)?', 'of', null,
        ]),
        'Failed: [redacted-title] of x'
    );
    assert.equal(redactPrivateTerms('$& kept', undefined), '$& kept');
});
