import { EMBEDDING_DIMENSIONS } from '../ai/ai.constants';
import type { SearchKind } from './search.constants';

/**
 * Part of every index's name. Raise it when a setting below or the shape of a
 * document changes: the new index is then built beside the old one, which
 * answers nothing any more and is deleted by the nightly job.
 */
export const INDEX_VERSION = 1;

/** The vector source name inside the papers index. */
export const EMBEDDER = 'paper';

// "sort" first: an order the reader chose wins over relevance. It does nothing
// in a search without one.
const RANKING = [
  'sort',
  'words',
  'typo',
  'proximity',
  'attributeRank',
  'wordPosition',
  'exactness',
];

// Every word of a search must match, so words that say nothing are ignored
export const STOP_WORDS =
  'a an and are as at by for from in is of on or the to with'.split(' ');

// One wrong letter from 4 letters, two from 8. With the defaults (5 and 9) a
// short name with a letter missing is not found: "Shng" for Sheng
const typoTolerance = { minWordSizeForTypos: { oneTypo: 4, twoTypos: 8 } };

/**
 * Spellings of one name, common among Lebanese researchers, that differ by
 * more than typo tolerance forgives.
 */
const NAME_SPELLINGS = [
  ['layla', 'leila', 'laila', 'leyla'],
  ['mohamad', 'mohammad', 'mohammed', 'mohamed', 'muhammad'],
  ['hussein', 'houssein', 'hussain', 'husein'],
  ['youssef', 'yousef', 'yusuf', 'joseph'],
  ['khoury', 'khouri', 'koury'],
  ['rami', 'ramy'],
  ['hadi', 'hady'],
  ['sami', 'samy'],
  ['nour', 'noor', 'nur'],
  ['karim', 'kareem'],
  ['said', 'saeed', 'saiid'],
];
const synonyms = Object.fromEntries(
  NAME_SPELLINGS.flatMap((group) =>
    group.map((name) => [name, group.filter((other) => other !== name)]),
  ),
);

/** Settings of each index. The order of searchableAttributes is their weight. */
export const INDEX_SETTINGS: Record<SearchKind, Record<string, unknown>> = {
  PAPER: {
    searchableAttributes: ['title', 'authors', 'abstract'],
    filterableAttributes: ['topics'],
    sortableAttributes: ['year', 'citationCount', 'id'],
    rankingRules: [...RANKING, 'citationCount:desc'],
    stopWords: STOP_WORDS,
    synonyms,
    typoTolerance,
    // How far apart the words are in a long abstract was most of the time of a
    // search: that they are in the same field is enough
    proximityPrecision: 'byAttribute',
    // Then it answers with the order it has, before SEARCH_TIMEOUT_MS
    searchCutoffMs: 150,
    embedders: {
      [EMBEDDER]: { source: 'userProvided', dimensions: EMBEDDING_DIMENSIONS },
    },
  },
  PERSON: {
    searchableAttributes: ['name', 'institution', 'headline'],
    filterableAttributes: [
      'city',
      'abroad',
      'organizationIds',
      'subtopics',
      'verified',
    ],
    sortableAttributes: [],
    rankingRules: [...RANKING, 'name:asc'],
    synonyms,
    typoTolerance,
  },
  CLUB: {
    searchableAttributes: ['name', 'topics', 'description'],
    filterableAttributes: [],
    sortableAttributes: [],
    rankingRules: [...RANKING, 'rankScore:desc'],
    stopWords: STOP_WORDS,
    typoTolerance,
  },
  INSTITUTION: {
    searchableAttributes: ['shortName', 'name'],
    filterableAttributes: [],
    sortableAttributes: [],
    rankingRules: [...RANKING, 'name:asc'],
    stopWords: STOP_WORDS,
    typoTolerance,
  },
};
