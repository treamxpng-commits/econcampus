import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRecordingsService } from '../server-recordings.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const handleApiRequest = createRecordingsService(rootDir);

export function resolveApiUrlPath(reqUrl) {
  try {
    const parsed = new URL(reqUrl || '/', 'http://localhost');
    const rewritten = parsed.searchParams.get('__api_path');
    if (rewritten) {
      const normalized = rewritten.startsWith('/') ? rewritten : `/${rewritten}`;
      return normalized.startsWith('/api/') ? normalized : `/api${normalized}`;
    }
    return parsed.pathname || '/';
  } catch (_err) {
    return (reqUrl || '/').split('?')[0];
  }
}

export default async function handler(req, res) {
  const urlPath = resolveApiUrlPath(req.url);
  await handleApiRequest(req, res, urlPath);
}
