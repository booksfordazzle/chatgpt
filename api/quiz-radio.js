import {Readable} from 'node:stream';

const streamUrl = 'http://www1.radionoordvaarder.nl:8300/;';

export default async function quizRadio(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).end();
  }

  const connection = new AbortController();
  const close = () => connection.abort();
  res.once('close', close);
  const timeout = setTimeout(close, 50_000);
  try {
    const upstream = await fetch(streamUrl, {
      signal: connection.signal,
      redirect: 'error',
      headers: {'Icy-MetaData': '0'}
    });
    if (!upstream.ok || !upstream.body || !upstream.headers.get('content-type')?.startsWith('audio/mpeg')) {
      connection.abort();
      return res.status(502).end();
    }
    res.setHeader('Content-Type', 'audio/mpeg');
    const audio = Readable.fromWeb(upstream.body);
    // End the response before the hosting runtime terminates the function.
    await new Promise(resolve => {
      const finish = () => {
        connection.signal.removeEventListener('abort', finish);
        audio.unpipe(res);
        audio.destroy();
        if (!res.destroyed) res.end();
        resolve();
      };
      connection.signal.addEventListener('abort', finish, {once: true});
      audio.once('end', finish);
      audio.once('error', () => {
        if (!res.headersSent) res.statusCode = 502;
        finish();
      });
      audio.pipe(res);
    });
  } catch {
    if (!res.destroyed && !res.headersSent) res.status(502).end();
  } finally {
    clearTimeout(timeout);
    res.off('close', close);
    connection.abort();
  }
}
