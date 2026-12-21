import { useContext, type ReactNode } from 'react';
import {
  Body,
  Container,
  Head,
  Html,
  Link,
  Preview,
  Section,
  Text,
} from '@react-email/components';

import { EmailFooterContext } from './footer-context';

const FONT =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

export interface EmailLayoutProps {
  /** The line mail apps show next to the subject. */
  preview: string;
  children: ReactNode;
  /** Extra footer content, such as the manage-preferences and unsubscribe links. */
  footer?: ReactNode;
}

/** One branded frame for every email: a white card on a light gray page. */
export function EmailLayout({ preview, children, footer }: EmailLayoutProps) {
  const unsubscribe = useContext(EmailFooterContext);
  return (
    <Html lang="en">
      <Head />
      <Preview>{preview}</Preview>
      <Body
        style={{
          backgroundColor: '#f3f4f6',
          margin: 0,
          padding: '32px 12px',
          fontFamily: FONT,
          color: '#374151',
        }}
      >
        <Container style={{ maxWidth: '560px', margin: '0 auto' }}>
          <Section
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              padding: '32px',
            }}
          >
            <Text
              style={{
                margin: '0 0 24px',
                fontSize: '20px',
                fontWeight: 700,
                color: '#0b7a55',
              }}
            >
              CedarScholar
            </Text>
            {children}
          </Section>
          <Section style={{ padding: '16px 8px 0' }}>
            <Text
              style={{
                margin: 0,
                fontSize: '12px',
                lineHeight: '18px',
                color: '#6b7280',
              }}
            >
              CedarScholar, the research community of Lebanon and its diaspora.
            </Text>
            {unsubscribe && (
              <Text
                style={{
                  margin: '8px 0 0',
                  fontSize: '12px',
                  lineHeight: '18px',
                  color: '#6b7280',
                }}
              >
                You get this email because you turned on{' '}
                {unsubscribe.categoryLabel}.{' '}
                <Link
                  href={unsubscribe.unsubscribeUrl}
                  style={{ color: '#0b7a55' }}
                >
                  Unsubscribe
                </Link>
                {' · '}
                <Link
                  href={unsubscribe.settingsUrl}
                  style={{ color: '#0b7a55' }}
                >
                  Email settings
                </Link>
              </Text>
            )}
            {footer}
          </Section>
        </Container>
      </Body>
    </Html>
  );
}
