import { Button, Link, Text } from '@react-email/components';
import { EmailLayout } from '../layout';

export interface MagicLinkEmailProps {
  magicLink: string;
  userName?: string;
  isNewAccount?: boolean;
}

const paragraph = { margin: '0 0 16px', fontSize: '15px', lineHeight: '24px' };

export function MagicLinkEmail({
  magicLink,
  userName,
  isNewAccount,
}: MagicLinkEmailProps) {
  const greeting = userName ? `Hello ${userName},` : 'Hello,';
  const intro = isNewAccount
    ? 'Welcome to CedarScholar, the research community of Lebanon and its diaspora. Open this link to create your account:'
    : 'Open this link to sign in to CedarScholar:';

  return (
    <EmailLayout
      preview={isNewAccount ? 'Create your account' : 'Your sign-in link'}
    >
      <Text style={paragraph}>{greeting}</Text>
      <Text style={paragraph}>{intro}</Text>
      <Button
        href={magicLink}
        style={{
          backgroundColor: '#0b7a55',
          color: '#ffffff',
          borderRadius: '9999px',
          padding: '12px 24px',
          fontSize: '15px',
          fontWeight: 600,
          textDecoration: 'none',
        }}
      >
        {isNewAccount ? 'Create your account' : 'Sign in'}
      </Button>
      <Text
        style={{
          ...paragraph,
          margin: '16px 0',
          fontSize: '13px',
          color: '#6b7280',
        }}
      >
        <Link
          href={magicLink}
          style={{ color: '#0b7a55', wordBreak: 'break-all' }}
        >
          {magicLink}
        </Link>
      </Text>
      <Text style={paragraph}>
        The link works once and expires in 15 minutes.
      </Text>
      <Text style={{ ...paragraph, margin: 0 }}>
        If you did not ask for it, ignore this email and nothing will happen.
      </Text>
    </EmailLayout>
  );
}

MagicLinkEmail.PreviewProps = {
  magicLink: 'http://localhost:3000/auth/verify?token=sample-token',
  userName: 'Layla Haddad',
  isNewAccount: false,
} satisfies MagicLinkEmailProps;

export default MagicLinkEmail;
