// Runs on Node's own test runner against the built package: React's server
// renderer loads through a dynamic import that Jest's CommonJS sandbox refuses.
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
