import { createElement, type ComponentType } from 'react';
import { EmailFooterContext, type EmailFooterOptions } from './footer-context';
import { renderToStaticMarkup } from 'react-dom/server';
import { toPlainText } from '@react-email/render';
import {
  MagicLinkEmail,
  type MagicLinkEmailProps,
} from './templates/magic-link';
import {
  NotificationEmail,
  type NotificationEmailProps,
} from './templates/notification';
import {
  ClubUpdatesEmail,
  clubUpdatesSubject,
  type ClubUpdateItem,
  type ClubUpdatesEmailProps,
} from './templates/club-updates';
import {
  InvitationEmail,
  type InvitationEmailProps,
} from './templates/invitation';

export { EmailLayout, type EmailLayoutProps } from './layout';
export { EmailFooterContext, type EmailFooterOptions };
export { MagicLinkEmail, type MagicLinkEmailProps };
export { NotificationEmail, type NotificationEmailProps };
export { ClubUpdatesEmail, type ClubUpdateItem, type ClubUpdatesEmailProps };
export { InvitationEmail, type InvitationEmailProps };

// One entry per email. A new email adds its props type here and its component
// to the registry, and the sender's job type picks it up from this map.
interface TemplateProps {
  'magic-link': MagicLinkEmailProps;
  notification: NotificationEmailProps;
  'club-updates': ClubUpdatesEmailProps;
  invitation: InvitationEmailProps;
}

export type EmailTemplate = keyof TemplateProps;

const registry: {
  [T in EmailTemplate]: {
    subject: (props: TemplateProps[T]) => string;
    component: ComponentType<TemplateProps[T]>;
  };
} = {
  'magic-link': {
    subject: (p) =>
      p.isNewAccount
        ? 'Create your CedarScholar account'
        : 'Sign in to CedarScholar',
    component: MagicLinkEmail,
  },
  notification: {
    subject: (p) => p.text,
    component: NotificationEmail,
  },
  'club-updates': {
    subject: clubUpdatesSubject,
    component: ClubUpdatesEmail,
  },
  invitation: {
    subject: (p) => `You are invited to join ${p.clubName} on CedarScholar`,
    component: InvitationEmail,
  },
};

const DOCTYPE =
  '<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">';

export interface RenderOptions {
  /** Adds the unsubscribe line to the footer of a consented email. */
  unsubscribe?: EmailFooterOptions;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

/** Renders one email as HTML and as plain text from the same component. */
export async function renderEmail<T extends EmailTemplate>(
  template: T,
  props: TemplateProps[T],
  options: RenderOptions = {},
): Promise<RenderedEmail> {
  const entry = registry[template];
  // renderToStaticMarkup is synchronous and loads with a plain require, so
  // it runs in Jest without --experimental-vm-modules. React Email's own
  // render() imports react-dom/server dynamically. Our templates use no
  // Suspense, so nothing is lost. The doctype is the one React Email adds.
  const body = createElement(entry.component, props);
  const markup = renderToStaticMarkup(
    options.unsubscribe
      ? createElement(
          EmailFooterContext.Provider,
          { value: options.unsubscribe },
          body,
        )
      : body,
  );
  const html = `${DOCTYPE}${markup}`;
  const text = toPlainText(markup);
  return { subject: entry.subject(props), html, text };
}
