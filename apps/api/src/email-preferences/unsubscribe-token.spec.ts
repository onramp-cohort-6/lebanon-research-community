import { signUnsubscribe, verifyUnsubscribe } from './unsubscribe-token';

const SECRET = 'a-test-secret-of-at-least-32-characters';
const USER = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';

describe('unsubscribe token', () => {
  it('round-trips the user and the category', () => {
    const token = signUnsubscribe(USER, 'CLUB_UPDATES', SECRET);
    expect(verifyUnsubscribe(token, SECRET)).toEqual({
      userId: USER,
      category: 'CLUB_UPDATES',
    });
  });

  it('is safe in a URL', () => {
    expect(signUnsubscribe(USER, 'NEWS', SECRET)).toMatch(/^[\w-]+\.[\w-]+$/);
  });

  it('rejects a tampered signature', () => {
    const token = signUnsubscribe(USER, 'NEWS', SECRET);
    const [payload, mac = ''] = token.split('.');
    const flipped = (mac[0] === 'A' ? 'B' : 'A') + mac.slice(1);
    expect(verifyUnsubscribe(`${payload}.${flipped}`, SECRET)).toBeNull();
    expect(verifyUnsubscribe(`${payload}.${mac.slice(1)}`, SECRET)).toBeNull();
  });

  it('rejects a tampered payload', () => {
    const [, mac = ''] = signUnsubscribe(USER, 'NEWS', SECRET).split('.');
    const other = Buffer.from(`${USER}.NOTIFICATIONS`).toString('base64url');
    expect(verifyUnsubscribe(`${other}.${mac}`, SECRET)).toBeNull();
  });

  it('rejects a token signed with another secret', () => {
    const token = signUnsubscribe(
      USER,
      'NEWS',
      'another-secret-of-32-characters-xx',
    );
    expect(verifyUnsubscribe(token, SECRET)).toBeNull();
  });

  it('rejects an unknown category, even when correctly signed', () => {
    const payload = `${USER}.SPAM`;
    const { createHmac } =
      jest.requireActual<typeof import('node:crypto')>('node:crypto');
    const mac = createHmac('sha256', SECRET)
      .update(payload)
      .digest('base64url');
    const token = `${Buffer.from(payload).toString('base64url')}.${mac}`;
    expect(verifyUnsubscribe(token, SECRET)).toBeNull();
  });

  it('rejects a user id that is not a UUID, even when correctly signed', () => {
    const token = signUnsubscribe('not-a-uuid', 'NEWS', SECRET);
    expect(verifyUnsubscribe(token, SECRET)).toBeNull();
  });

  it.each(['', 'garbage', '.', 'a.b.c', '%%%.%%%', 'YQ.'])(
    'rejects %j',
    (token) => {
      expect(verifyUnsubscribe(token, SECRET)).toBeNull();
    },
  );
});
