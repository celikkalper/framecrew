// A page on this computer where the user pastes a secret, so it never passes through the chat, a command line or a project file.
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';

const esc = (text) => String(text).replace(/[&<>"']/g, (sign) => `&#${sign.charCodeAt(0)};`);
const page = (body) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>FrameCrew</title><link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Cpath fill='%23ff4d3d' fill-rule='evenodd' d='M16 2a14 14 0 1 0 0 28 14 14 0 0 0 0-28m0 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8m-7 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8m14 0a4 4 0 1 1 0 8 4 4 0 0 1 0-8m-7 6a3 3 0 1 1 0 6 3 3 0 0 1 0-6'/%3E%3C/svg%3E">
<style>body{font:17px/1.55 system-ui;margin:0;background:#e2efef;color:#10282f}main{max-width:560px;margin:8vh auto;padding:36px;background:#fff;border-radius:16px}h1{font-size:26px;line-height:1.2;margin:0 0 12px}label{display:block;font-weight:600;margin:20px 0 6px}input{width:100%;box-sizing:border-box;font:inherit;padding:12px;border:1px solid #6b7f84;border-radius:8px}button{font:inherit;font-weight:600;margin-top:16px;padding:11px 20px;border:0;border-radius:8px;background:#c92f1f;color:#fff;cursor:pointer}.choice{display:block;width:100%;text-align:left;background:#e2efef;color:#10282f}.bad{padding:12px;border-radius:8px;background:#fde8e5}small{color:#4b6066}</style><main>${body}</main>`;

/**
 * Opens the page and waits. `check(secret)` returns a list of { id, label } to choose from, or throws an Error whose message is shown.
 * With `texts.name` it also asks for a second value that is no secret; `check(secret, name)` gets both.
 * Resolves to { secret, choice }, and `name` when asked for.
 */
export function askForSecret({ open, texts, check, minutes = 15 }) {
  return new Promise((resolve, reject) => {
    const key = randomBytes(18).toString('base64url');
    let secret = null;
    let name = '';
    let choices = [];
    const form = (problem) => page(`<h1>${esc(texts.title)}</h1><p>${esc(texts.intro)}</p>${problem ? `<p class="bad" role="alert">${esc(problem)}</p>` : ''}<form method="post">${texts.name ? `<label for="name">${esc(texts.name)}</label><input id="name" name="name" autocomplete="off" required autofocus>` : ''}<label for="secret">${esc(texts.label)}</label><input id="secret" name="secret" type="password" autocomplete="off" required${texts.name ? '' : ' autofocus'}><button>${esc(texts.button)}</button></form><p><small>${esc(texts.safe)}</small></p>`);
    const server = createServer(async (request, response) => {
      const html = (text, status = 200) => response.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'" }).end(text);
      if (request.url !== `/${key}` || request.headers.host !== `127.0.0.1:${server.address().port}`) { response.writeHead(404).end(); return; }
      if (request.method === 'GET') { html(form()); return; }
      if (request.method !== 'POST') { response.writeHead(405).end(); return; }
      let body = '';
      for await (const chunk of request) { body += chunk; if (body.length > 10_000) { response.writeHead(413).end(); request.destroy(); return; } }
      const sent = new URLSearchParams(body);
      const done = (choice) => { html(page(`<h1>${esc(texts.done(choice.label))}</h1><p>${esc(texts.close)}</p>`)); clearTimeout(timer); server.close(); resolve({ secret, ...(texts.name && { name }), choice }); };
      const chosen = choices.find((item) => item.id === sent.get('choice'));
      if (secret && chosen) { done(chosen); return; }
      try {
        const value = (sent.get('secret') ?? '').replace(/\s+/g, '');
        name = (sent.get('name') ?? '').replace(/\s+/g, '');
        choices = await check(value, name);
        secret = value;
      } catch (error) { html(form(error.message)); return; }
      if (choices.length === 1) { done(choices[0]); return; }
      html(page(`<h1>${esc(texts.which)}</h1><form method="post">${choices.map((item) => `<button class="choice" name="choice" value="${esc(item.id)}">${esc(item.label)}</button>`).join('')}</form>`));
    });
    const timer = setTimeout(() => { server.closeAllConnections(); server.close(); reject(new Error(texts.timeout)); }, minutes * 60_000);
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => open(`http://127.0.0.1:${server.address().port}/${key}`));
  });
}
