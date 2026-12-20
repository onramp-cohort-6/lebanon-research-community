import { createElement, type ComponentType } from 'react';
import { render } from '@react-email/render';
import {
  MagicLinkEmail,
  type MagicLinkEmailProps,
} from './templates/magic-link';

export { EmailLayout, type EmailLayoutProps } from './layout';
export { MagicLinkEmail, type MagicLinkEmailProps };

// One entry per email. A new email adds its props type here and its component
// to the registry, and the sender's job type picks it up from this map.
interface TemplateProps {
  'magic-link': MagicLinkEmailProps;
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
};

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

/** Renders one email as HTML and as plain text from the same component. */
export async function renderEmail<T extends EmailTemplate>(
  template: T,
  props: TemplateProps[T],
): Promise<RenderedEmail> {
  const entry = registry[template];
  const element = createElement(entry.component, props);
  const [html, text] = await Promise.all([
    render(element),
    render(element, { plainText: true }),
  ]);
  return { subject: entry.subject(props), html, text };
}
