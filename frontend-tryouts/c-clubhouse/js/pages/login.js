/* Sign in with a magic link: no passwords. Email -> "Check your email" with an honest resend timer. */
(() => {
  const { S, $, save } = CS;
  const form = $('#login-form'), sent = $('#login-sent'), email = $('#email'), err = $('#email-error');
  let timer = 0;

  function countdown() {
    const btn = $('#resend');
    let s = 30;
    clearInterval(timer);
    btn.disabled = true;
    const tick = () => { btn.textContent = s > 0 ? `Resend in ${s}s` : 'Resend link'; if (s-- <= 0) { clearInterval(timer); btn.disabled = false; } };
    tick();
    timer = setInterval(tick, 1000);
  }
  form.addEventListener('submit', e => {
    e.preventDefault();
    const v = email.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) {
      err.hidden = false;
      email.setAttribute('aria-invalid', 'true');
      email.focus();
      return;
    }
    err.hidden = true;
    email.removeAttribute('aria-invalid');
    S.email = v; save();
    $('#sent-to').textContent = v;
    form.hidden = true;
    sent.hidden = false;
    $('#sent-title').focus();
    countdown();
  });
  $('#resend').addEventListener('click', () => { CS.toast(`We sent a new link to ${S.email}`); countdown(); });
  $('#change-email').addEventListener('click', () => { sent.hidden = true; form.hidden = false; email.focus(); email.select(); });
  $('#continue').addEventListener('click', () => { S.signedIn = true; save(); });
  if (S.email) email.value = S.email;
})();
