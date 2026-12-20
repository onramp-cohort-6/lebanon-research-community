// Runs on Node's own test runner against the built package, so it checks the
// same dist the API loads.
const test = require('node:test');
const assert = require('node:assert/strict');
const { renderEmail } = require('../dist');

const magicLink = 'http://localhost:3000/auth/verify?token=abc123';

test('the sign-in email has the link in both versions', async () => {
  const { subject, html, text } = await renderEmail('magic-link', {
    magicLink,
    userName: 'Layla',
  });

  assert.equal(subject, 'Sign in to CedarScholar');
  assert.ok(html.includes(magicLink));
  assert.ok(html.includes('Hello Layla,'));
  assert.ok(text.includes(magicLink));
  assert.doesNotMatch(text, /<[a-z!/][^>]*>/i);
});

test('a new account gets its own subject and wording', async () => {
  const { subject, text } = await renderEmail('magic-link', {
    magicLink,
    isNewAccount: true,
  });

  assert.equal(subject, 'Create your CedarScholar account');
  assert.ok(text.includes('create your account'));
});

test('a consented email names the category and links to unsubscribe', async () => {
  const unsubscribeUrl = 'http://localhost:3000/email/unsubscribe?token=t.s';
  const settingsUrl = 'http://localhost:3000/settings';
  const { html, text } = await renderEmail(
    'magic-link',
    { magicLink },
    {
      unsubscribe: {
        unsubscribeUrl,
        settingsUrl,
        categoryLabel: 'club updates',
      },
    },
  );

  for (const version of [html, text]) {
    assert.ok(version.includes(unsubscribeUrl));
    assert.ok(version.includes(settingsUrl));
    assert.ok(version.includes('you turned on'));
    assert.ok(version.includes('club updates'));
  }
});

test('the sign-in email has no unsubscribe line', async () => {
  const { html } = await renderEmail('magic-link', { magicLink });

  assert.doesNotMatch(html, /Unsubscribe/);
});

test('a notification email has the sentence as subject and a button to the page', async () => {
  const url = 'http://localhost:3000/connections';
  const text = 'Karim Nasser asked to connect with you';
  const {
    subject,
    html,
    text: plain,
  } = await renderEmail('notification', {
    name: 'Layla',
    text,
    url,
  });

  assert.equal(subject, text);
  assert.ok(html.includes('Hello Layla,'));
  assert.ok(html.includes(url));
  assert.ok(html.includes('Open CedarScholar'));
  assert.ok(plain.includes(text));
});

test('a notification email with no name greets without one', async () => {
  const { html } = await renderEmail('notification', {
    text: 'x',
    url: 'http://localhost:3000/',
  });

  assert.ok(html.includes('Hello,'));
});
