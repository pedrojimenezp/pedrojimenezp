// Sends the form to the Worker in /worker, which emails it to Pedro.
const ENDPOINT = 'https://forms.pedrojimenezp.com/';
const TURNSTILE_SITE_KEY = '0x4AAAAAAHKCiboM_Xs0AVq9';

const form = document.getElementById('contact-form');
const button = form.querySelector('button');
const status = form.querySelector('[role="status"]');
let widget;

// Cloudflare Turnstile keeps bots out. It only shows something if it needs a click.
function getToken() {
  return new Promise((resolve, reject) => {
    if (!window.turnstile) {
      reject(new Error('Turnstile did not load'));
      return;
    }
    if (widget !== undefined) window.turnstile.remove(widget);
    const container = form.querySelector('.check');
    const fail = (code) => {
      reject(new Error(`Turnstile: ${code ?? 'timeout'}`));
      return true;
    };
    widget = window.turnstile.render(container, {
      sitekey: TURNSTILE_SITE_KEY,
      action: 'contact',
      theme: 'light',
      appearance: 'interaction-only',
      size: form.clientWidth < 300 ? 'compact' : 'flexible',
      'response-field': false,
      retry: 'never',
      callback: resolve,
      'error-callback': fail,
      'timeout-callback': fail,
      'unsupported-callback': fail,
    });
  });
}

function showFailure(email, message) {
  const link = document.createElement('a');
  const subject = encodeURIComponent('Message from pedrojimenezp.com');
  const body = encodeURIComponent(`${message}\n\nReply to: ${email}`);
  link.href = `${form.getAttribute('action')}?subject=${subject}&body=${body}`;
  link.textContent = 'send it from your email app';
  status.replaceChildren("Your message wasn't sent. Please try again, or ", link, '.');
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (button.disabled) return;

  const data = new FormData(form);
  button.disabled = true;
  status.textContent = 'Sending…';

  try {
    data.set('cf-turnstile-response', await getToken());
    const response = await fetch(ENDPOINT, {
      method: 'POST',
      body: data,
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) throw new Error(`Form endpoint answered ${response.status}`);
    form.reset();
    status.textContent = "Thanks, your message was sent. I'll reply to your email.";
  } catch (error) {
    console.warn(error);
    showFailure(data.get('email'), data.get('message'));
  } finally {
    button.disabled = false;
  }
});
