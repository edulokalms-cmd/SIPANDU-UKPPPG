import type { IncomingMessage, ServerResponse } from 'http';
import { OAUTH_CALLBACK_HTML } from './_app.ts';

export default function handler(_req: IncomingMessage, res: ServerResponse) {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.end(OAUTH_CALLBACK_HTML);
}
