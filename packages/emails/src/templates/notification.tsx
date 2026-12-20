import { Button, Text } from '@react-email/components';
import { EmailLayout } from '../layout';

export interface NotificationEmailProps {
  name?: string;
  /** The notification's sentence, also the subject. */
  text: string;
  /** Absolute link to the page the notification points at. */
  url: string;
}

const paragraph = { margin: '0 0 16px', fontSize: '15px', lineHeight: '24px' };

export function NotificationEmail({ name, text, url }: NotificationEmailProps) {
  const greeting = name ? `Hello ${name},` : 'Hello,';

  return (
    <EmailLayout preview={text}>
      <Text style={paragraph}>{greeting}</Text>
      <Text style={paragraph}>{text}</Text>
      <Button
        href={url}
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
        Open CedarScholar
      </Button>
    </EmailLayout>
  );
}

NotificationEmail.PreviewProps = {
  name: 'Layla Haddad',
  text: 'Karim Nasser asked to connect with you',
  url: 'http://localhost:3000/connections',
} satisfies NotificationEmailProps;

export default NotificationEmail;
