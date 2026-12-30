// Receives the contact form and emails it to Pedro. Nothing is stored.
const ALLOWED_HOSTNAMES = ['www.pedrojimenezp.com', 'pedrojimenezp.com'];
const FROM = { name: 'pedrojimenezp.com', email: 'contact@pedrojimenezp.com' };
const TO = 'pedroj.jimenezp@gmail.com';

const MAX_BODY_BYTES = 64 * 1024;
const MAX_EMAIL_LENGTH = 254;
const MAX_MESSAGE_LENGTH = 10_000;
const EMAIL_PATTERN = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/;

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    if (!ALLOWED_HOSTNAMES.some((hostname) => origin === `https://${hostname}`)) {
      return Response.json({ error: 'forbidden' }, { status: 403 });
    }

    const reply = (status, body) =>
      Response.json(body, {
        status,
        headers: { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' },
      });

    if (request.method !== 'POST') return reply(405, { error: 'method_not_allowed' });
    const length = request.headers.get('Content-Length');
    if (length === null || Number(length) > MAX_BODY_BYTES) {
      return reply(413, { error: 'too_large' });
    }

    let form;
    try {
      form = await request.formData();
    } catch {
      return reply(400, { error: 'invalid_form' });
    }

    const email = textField(form, 'email');
    const message = textField(form, 'message');
    if (email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) {
      return reply(400, { error: 'invalid_email' });
    }
    if (!message || message.length > MAX_MESSAGE_LENGTH) {
      return reply(400, { error: 'invalid_message' });
    }

    const token = textField(form, 'cf-turnstile-response');
    if (!(await isHuman(token, request.headers.get('CF-Connecting-IP'), env))) {
      return reply(403, { error: 'verification_failed' });
    }

    try {
      await env.EMAIL.send({
        from: FROM,
        to: TO,
        replyTo: email,
        subject: `Website message from ${email}`,
        text: `${message}\n\n--\nFrom: ${email}\nSent with the contact form on pedrojimenezp.com. Reply to this email to answer.`,
      });
    } catch (error) {
      console.error('Sending failed', error.code, error.message);
      return reply(502, { error: 'send_failed' });
    }

    return reply(200, { ok: true });
  },
};

function textField(form, name) {
  const value = form.get(name);
  return typeof value === 'string' ? value.trim() : '';
}

async function isHuman(token, ip, env) {
  if (!token || token.length > 2048) return false;

  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      signal: AbortSignal.timeout(10_000),
      body: new URLSearchParams({
        secret: env.TURNSTILE_SECRET,
        response: token,
        ...(ip && { remoteip: ip }),
      }),
    });
    const result = await response.json();
    return (
      result.success === true &&
      result.action === 'contact' &&
      ALLOWED_HOSTNAMES.includes(result.hostname)
    );
  } catch (error) {
    console.error('Turnstile check failed', error.message);
    return false;
  }
}
