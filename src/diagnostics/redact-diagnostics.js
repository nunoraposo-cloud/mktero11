const SECRET_QUERY_KEY = /^(?:token|access_token|refresh_token|id_token|api_key|apikey|key|password|signature|sig)$/i;
const PRESIGN_QUERY_KEY = /^x-amz-/i;
const BEARER = /\bBearer\s+\S+/gi;
const JWT = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;
const PROVIDER_KEY = /\b(?:sk|rk|pk|ak)-[A-Za-z0-9_-]{8,}\b/g;
const EMAIL = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const ASSIGNED_SECRET = /\b(api[_-]?key|access[_-]?token|refresh[_-]?token|id[_-]?token|token|authorization|secret|password)\b(\s*[:=]\s*)(?:"[^"]*"|'[^']*'|\S+)/gi;
const URL_TEXT = /\bhttps?:\/\/[^\s<>"']+/gi;

// A path starts at a file or jar URL, a drive letter, a UNC share, or a Unix
// root with at least two segments. A slash inside a word or URL is not one.
const PATH_START = /(?:jar:)?file:\/|(?<![\p{L}\p{N}])[A-Za-z]:[\\/]|\\\\[^\s\\]|(?<![\p{L}\p{N}_/.])(?:~\/|\/(?=[^\s/][^/\n]*\/))/iu;
const FILE_EXTENSION = /\.(?:pdf|epub|html?|md|txt|docx?|json|jsonl|jsm?|mjs|xpi|zip|sqlite|png|jpe?g|webp|tmp)(?![\p{L}\p{N}])/giu;
const DOCUMENT_EXTENSION = /\.(?:pdf|epub|docx?)(?![\p{L}\p{N}])/giu;
const ERROR_LABEL = /^\w*(?:Error|Exception)(?: \[[^\]]*\])?: /;
const MIN_PRIVATE_TERM_LENGTH = 8;
// Reports keep at most 4,000 characters of any text. The rest is dropped before
// matching so that hostile input cannot make the patterns slow.
const MAX_INPUT_LENGTH = 16_000;

// redactDiagnosticText removes credentials, presigned URLs, emails, file
// paths, and document file names from text that may later be copied out of Zotero. It keeps job
// ids, item keys, and ordinary error text.
export function redactDiagnosticText(value) {
    return boundedText(value)
        .replace(URL_TEXT, redactUrl)
        .replace(BEARER, 'Bearer [redacted]')
        .replace(JWT, '[redacted-jwt]')
        .replace(PROVIDER_KEY, '[redacted-key]')
        .replace(ASSIGNED_SECRET, '$1$2[redacted]')
        .replace(EMAIL, '[redacted-email]')
        .split('\n')
        .map(line => redactFileName(redactPath(line)))
        .join('\n');
}

// redactPrivateTerms removes titles the caller knows. Short terms are kept:
// they are ordinary words, and removing them would garble the log.
export function redactPrivateTerms(value, terms = []) {
    let text = boundedText(value);
    const known = [...new Set((Array.isArray(terms) ? terms : [])
        .map(term => String(term || '').trim())
        .filter(term => term.length >= MIN_PRIVATE_TERM_LENGTH))]
        .sort((left, right) => right.length - left.length);
    for (const term of known) {
        const pattern = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
            .replace(/\s+/g, '\\s+');
        text = text.replace(new RegExp(pattern, 'giu'), '[redacted-title]');
    }
    return text;
}

// File names contain spaces, quotes, and dots, so a path has no reliable end.
// Removal runs to the last known extension, or to the end of the line.
function redactPath(line) {
    const start = line.search(PATH_START);
    if (start < 0) return line;
    const end = lastMatchEnd(line, FILE_EXTENSION, start);
    return `${line.slice(0, start)}[redacted-path]${end < 0 ? '' : line.slice(end)}`;
}

// A bare file name has no reliable start either. Only an error label before
// it is kept.
function redactFileName(line) {
    const end = lastMatchEnd(line, DOCUMENT_EXTENSION);
    if (end < 0) return line;
    const label = ERROR_LABEL.exec(line)?.[0] || '';
    return `${label}[redacted-file]${line.slice(end)}`;
}

function boundedText(value) {
    return String(value ?? '').slice(0, MAX_INPUT_LENGTH);
}

function lastMatchEnd(line, pattern, from = 0) {
    let end = -1;
    for (const match of line.slice(from).matchAll(pattern)) {
        end = from + match.index + match[0].length;
    }
    return end;
}

function redactUrl(url) {
    let parsed;
    try {
        parsed = new URL(url);
    }
    catch {
        return url;
    }
    const presigned = [...parsed.searchParams.keys()].some(key => (
        PRESIGN_QUERY_KEY.test(key)
        || SECRET_QUERY_KEY.test(key)
        || /signature|credential|token/i.test(key)
    ));
    if (presigned) {
        return `${parsed.origin}${parsed.pathname}?[redacted-url]`;
    }
    if (parsed.username || parsed.password) {
        parsed.username = '';
        parsed.password = '';
        parsed.hash = '';
        return parsed.toString();
    }
    return url;
}
