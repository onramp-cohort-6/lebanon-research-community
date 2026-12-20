import { Button, Link, Text } from '@react-email/components';
import { EmailLayout } from '../layout';

export interface InvitationEmailProps {
  /** The invited person's name, when the invitation went to an account. */
  userName?: string;
  inviterName: string;
  clubName: string;
  /** The role as it reads in a sentence: "a member", "an admin". */
  role: string;
  acceptUrl: string;
  /** The address the person must sign in with. */
  email: string;
  /** The last day the link works, already written for a reader. */
  until: string;
}

const paragraph = { margin: '0 0 16px', fontSize: '15px', lineHeight: '24px' };

export function InvitationEmail({
  userName,
  inviterName,
  clubName,
  role,
  acceptUrl,
  email,
  until,
}: InvitationEmailProps) {
  return (
    <EmailLayout preview={`${inviterName} invited you to join ${clubName}`}>
      <Text style={paragraph}>
        {userName ? `Hello ${userName},` : 'Hello,'}
      </Text>
      <Text style={paragraph}>
        {`${inviterName} invited you to join ${clubName} as ${role}. Open this link to accept:`}
      </Text>
      <Button
        href={acceptUrl}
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
        Accept the invitation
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
          href={acceptUrl}
          style={{ color: '#0b7a55', wordBreak: 'break-all' }}
        >
          {acceptUrl}
        </Link>
      </Text>
      <Text style={paragraph}>
        {`Sign in with this email address (${email}); if you are new to CedarScholar, signing in creates your account. The link works once, until ${until}.`}
      </Text>
      <Text style={{ ...paragraph, margin: 0 }}>
        If you do not want to join, ignore this email and nothing will happen.
      </Text>
    </EmailLayout>
  );
}

InvitationEmail.PreviewProps = {
  userName: 'Omar Khalil',
  inviterName: 'Layla Haddad',
  clubName: 'Beirut NLP Reading Group',
  role: 'a member',
  acceptUrl: 'http://localhost:3000/invitations/accept?token=sample-token',
  email: 'omar@example.com',
  until: '3 January 2027',
} satisfies InvitationEmailProps;

export default InvitationEmail;
