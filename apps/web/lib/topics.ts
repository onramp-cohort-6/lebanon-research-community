/** Topic names. Topics are labels only; colour stays in the brand palette. */
export const TOPICS: Record<string, string> = {
  'machine-learning': 'Machine learning',
  nlp: 'Language & NLP',
  'computer-vision': 'Computer vision',
  biology: 'Biology & medicine',
  climate: 'Climate & ocean',
  materials: 'Materials & energy',
  'public-health': 'Public health',
};

export function topicName(slug: string): string {
  return TOPICS[slug] ?? 'Research';
}

const SUBTOPIC_TOPIC: Record<string, string> = {
  'Machine learning': 'machine-learning',
  'Natural language processing': 'nlp',
  'Climate science': 'climate',
  'Water resources': 'climate',
  'Biomedical engineering': 'biology',
  'Medical imaging': 'biology',
  'Public health': 'public-health',
  Epidemiology: 'public-health',
  'Materials science': 'materials',
  Robotics: 'computer-vision',
};

/** Maps a club's or researcher's first field onto a cover topic. */
export function topicFor(subtopics: string[]): string {
  for (const s of subtopics) {
    const t = SUBTOPIC_TOPIC[s];
    if (t) return t;
  }
  return 'machine-learning';
}
