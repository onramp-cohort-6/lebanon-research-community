/* Sign in: a magic link by email, no password. The email also carries a 6-digit code for signing in on another device. */
{
  const { S, $, F, A, toast, save } = CS;
  let email = S.email;
  $('#email').value = S.signedIn ? '' : S.email;

  const show = step => {
    $('#step-email').hidden = step !== 'email';
    $('#step-check').hidden = step !== 'check';
    const f = $(step === 'email' ? '#email' : '#code'); if (f) f.focus();
  };
  F.magic = f => {
    const inp = $('#email'), v = inp.value.trim();
    const bad = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
    $('#email-err').hidden = !bad; inp.setAttribute('aria-invalid', bad);
    if (bad) { inp.focus(); return; }
    email = v; $('#sent-to').textContent = v; show('check');
  };
  F.code = f => {
    const inp = $('#code'), v = inp.value.replace(/\s/g, '');
    const bad = !/^\d{6}$/.test(v);
    $('#code-err').hidden = !bad; inp.setAttribute('aria-invalid', bad);
    if (bad) { inp.focus(); return; }
    S.signedIn = true; S.email = email; save();
    location.href = 'index.html';
  };
  A.resend = () => toast(`Sent again to ${email}. It can take a minute; check spam too.`);
  A.otherEmail = () => show('email');
  CS.page(() => {});
}
