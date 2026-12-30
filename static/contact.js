// The site is static, so the form hands the message to the visitor's email app.
const form = document.getElementById('contact-form');

form.addEventListener('submit', (event) => {
  event.preventDefault();

  const { email, message } = Object.fromEntries(new FormData(form));
  const subject = encodeURIComponent('Message from pedrojimenezp.com');
  const body = encodeURIComponent(`${message}\n\nReply to: ${email}`);

  window.location.href = `${form.getAttribute('action')}?subject=${subject}&body=${body}`;
});
