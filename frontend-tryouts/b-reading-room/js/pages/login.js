/* Sign in: a magic link by email, with a 6-digit code as the fallback. No passwords. */
(function () {
  'use strict';
  const CS = window.CS; if (!CS) return;
  const { S, $, esc, save, log } = CS;
  let email = '', timer = 0;

  const showErr = (id, msg) => { const e = $(id); e.textContent = msg; e.hidden = !msg; };

  function toCheck() {
    $('#step-email').hidden = true; $('#step-check').hidden = false;
    $('#sent-to').innerHTML = `We sent a sign-in link to <b>${esc(email)}</b>. It works once, for 15 minutes, on this device.`;
    $('#code').value = ''; showErr('#code-err', '');
    $('#check-title').focus();
    startResend();
    log('magic link requested for', email.replace(/^(.).*@/, '$1***@'));
  }
  function startResend() {
    let n = 30; const b = $('#resend');
    clearInterval(timer); b.disabled = true; b.textContent = `Resend in ${n}s`;
    timer = setInterval(() => { n--; if (n <= 0) { clearInterval(timer); b.disabled = false; b.textContent = 'Resend the link'; } else b.textContent = `Resend in ${n}s`; }, 1000);
  }

  $('#email-form').addEventListener('submit', e => {
    e.preventDefault();
    const v = $('#email').value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { showErr('#email-err', 'Enter an email address, like name@aub.edu.lb.'); $('#email').setAttribute('aria-invalid', 'true'); $('#email').focus(); return; }
    $('#email').removeAttribute('aria-invalid'); showErr('#email-err', '');
    email = v; S.digest = $('#digest').checked; save();
    toCheck();
  });
  $('#code-form').addEventListener('submit', e => {
    e.preventDefault();
    const v = $('#code').value.replace(/\s/g, '');
    if (!/^\d{6}$/.test(v)) { showErr('#code-err', 'Enter the 6 digits from the email.'); $('#code').setAttribute('aria-invalid', 'true'); $('#code').focus(); return; }
    S.signedIn = true; S.flash = `Signed in as <b>${esc(CS.person(CS.D.me).name)}</b>`; save();
    log('signed in with a code');
    location.href = 'index.html';
  });
  $('#code').addEventListener('input', e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); });
  $('#resend').addEventListener('click', () => { CS.toast(`A new link is on its way to <b>${esc(email)}</b>`); startResend(); });
  $('#change-email').addEventListener('click', () => { clearInterval(timer); $('#step-check').hidden = true; $('#step-email').hidden = false; $('#email').focus(); });
  if (!S.signedIn) $('#signed-out').hidden = false;
})();
