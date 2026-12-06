export const metadata = { title: 'Privacy and AI · CedarScholar' };

const sections = [
  {
    title: 'What is public',
    body: 'Your profile, connections, public posts, published achievements and the papers in the public catalog. Club directory cards show only a name, topics, member count, join policy and rating.',
  },
  {
    title: 'What stays inside a club or lab',
    body: 'Its papers, notes, sessions, members-only posts, and every AI question and answer asked there. People outside the club cannot open these, even with a direct link.',
  },
  {
    title: 'How AI uses your data',
    body: 'Summaries are generated from a paper’s own text and cached, so everyone reading the same paper sees the same explanation. Questions you ask inside a workspace are answered only from that workspace’s copy of the paper and are stored there. Your posts and private papers are not used to train models.',
  },
  {
    title: 'Limits',
    body: 'Each member can ask 20 AI questions per hour per club. AI text is marked as AI-generated and can be wrong, so check the cited section before relying on it.',
  },
];

export default function PrivacyPage() {
  return (
    <article className="mx-auto max-w-2xl space-y-10">
      <header className="space-y-3">
        <p className="eyebrow">Privacy and AI</p>
        <h1 className="text-4xl">Who sees what</h1>
      </header>
      {sections.map((s) => (
        <section key={s.title} className="space-y-2">
          <h2 className="text-xl">{s.title}</h2>
          <p className="leading-relaxed text-gray-700">{s.body}</p>
        </section>
      ))}
    </article>
  );
}
