// Saving the ai33 key: a page on this computer takes it, so it passes neither through the chat nor through the office's screen.
import { askForSecret } from '../../server/src/tokenPage.js';
import { msg } from '../../../scripts/lang.mjs';
import { credits, readKey, saveKey } from './api.js';

/** `open` gets the address of the page. Ends when a key that ai33 accepts was saved, and returns the credits that are left. */
export async function askForKey(open) {
  const { secret, choice } = await askForSecret({
    open,
    texts: {
      title: msg('ai33 anahtarı', 'ai33 key'),
      intro: msg('ai33.pro/app sayfasındaki "API Key" bölümünden anahtarını kopyala ve buraya yapıştır. Daha önce kaydedilmiş bir anahtar varsa yerine bu geçer.', 'Copy your key from "API Key" on ai33.pro/app and paste it here. It takes the place of a key that was saved before.'),
      label: msg('Anahtar', 'Key'), button: msg('Kaydet', 'Save'), which: '',
      safe: msg('Anahtar yalnızca bu bilgisayarda saklanır ve yalnızca ai33\'e gönderilir.', 'The key is kept only on this computer and sent only to ai33.'),
      done: (label) => msg(`Kaydedildi. ${label}`, `Saved. ${label}`), close: msg('Bu sayfayı kapatabilirsin.', 'You can close this page.'),
      timeout: msg('Süre doldu; anahtar girilmedi.', 'Time is up; no key was entered.'),
    },
    check: async (value) => {
      if (!/^[\x21-\x7e]{8,512}$/.test(value)) throw new Error(msg('Bu bir ai33 anahtarına benzemiyor.', 'This does not look like an ai33 key.'));
      const left = await credits(value).catch((error) => { throw new Error([401, 403].includes(error.status) ? msg('ai33 bu anahtarı tanımadı. Tamamını kopyaladığından emin ol.', 'ai33 did not recognise this key. Make sure you copied all of it.') : error.message); });
      saveKey(value);
      return [{ id: 'ai33', label: msg(`Kalan kredi: ${left}`, `Credits left: ${left}`) }];
    },
  });
  return { saved: Boolean(secret), label: choice.label };
}

let page = null;
/** The address of the page, for a button. A page that is still open is used again. */
export const openKeyPage = () => (page ??= new Promise((resolve, reject) => {
  askForKey(resolve).catch(reject).finally(() => { page = null; });
}));

/** Is a key saved, does ai33 accept it, and how many credits are left. Never the key itself. */
export async function keyState() {
  if (!readKey()) return { saved: false, accepted: null, credits: null };
  try {
    return { saved: true, accepted: true, credits: await Promise.race([credits(), new Promise((_, reject) => { setTimeout(reject, 5000, new Error('slow')).unref(); })]) };
  } catch (error) { return { saved: true, accepted: [401, 403].includes(error.status) ? false : null, credits: null }; }
}
