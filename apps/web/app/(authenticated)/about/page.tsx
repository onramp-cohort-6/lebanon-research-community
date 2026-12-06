import Link from 'next/link';

export const metadata = { title: 'About · CedarScholar' };

const sections = [
  {
    title: 'What it is',
    body: 'CedarScholar connects researchers in Lebanon and abroad. Researchers post about their work, read papers together in clubs and labs, and keep an achievement ledger that their university can verify.',
  },
  {
    title: 'Clubs and labs',
    body: 'Each club or lab has a private library, sessions and discussions that only its members see. The public directory shows a club’s name, topics, members and rating, never its papers.',
  },
  {
    title: 'Verified achievements',
    body: 'When you log a publication, grant or award and name an institution, that institution’s admins can verify it. Verified items carry the institution’s name, so readers know who checked it.',
  },
  {
    title: 'AI reading help',
    body: 'Every paper can be read as a summary, in plain English, in technical detail, or as a list of gaps and limits. Each point cites the section it came from. Inside a workspace you can ask a paper your own questions.',
  },
];

export default function AboutPage() {
  return (
    <article className="mx-auto max-w-2xl space-y-10">
      <header className="space-y-3">
        <p className="eyebrow">About</p>
        <h1 className="text-4xl">Research is better together.</h1>
      </header>
      {sections.map((s) => (
        <section key={s.title} className="space-y-2">
          <h2 className="text-xl">{s.title}</h2>
          <p className="leading-relaxed text-gray-700">{s.body}</p>
        </section>
      ))}
      <p className="text-sm text-muted-foreground">
        Read how we handle data and AI on the{' '}
        <Link
          href="/privacy"
          className="font-medium text-cedar-700 hover:underline"
        >
          privacy page
        </Link>
        .
      </p>
    </article>
  );
}
