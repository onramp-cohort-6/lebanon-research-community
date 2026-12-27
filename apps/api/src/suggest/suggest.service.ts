import { Injectable } from '@nestjs/common';
import type { SearchSuggestResponse } from '@repo/contracts';
import { CatalogService } from '../catalog/catalog.service';
import { OrganizationsService } from '../organizations/organizations.service';
import { ResearchersService } from '../researchers/researchers.service';
import { ClubsService } from '../workspaces/clubs.service';

const PAPERS = 4;
const OTHERS = 3; // of each other kind

/**
 * The best matches of each kind while someone types (task-111). It asks the
 * same services as the full lists, so who may be seen, and what happens
 * without Meilisearch, is decided in one place.
 */
@Injectable()
export class SuggestService {
  constructor(
    private readonly catalog: CatalogService,
    private readonly researchers: ResearchersService,
    private readonly clubs: ClubsService,
    private readonly organizations: OrganizationsService,
  ) {}

  async suggest(userId: string, q: string): Promise<SearchSuggestResponse> {
    const [papers, people, clubs, institutions] = await Promise.all([
      this.catalog.list(userId, { q }),
      this.researchers.list({ q }),
      this.clubs.list({ q, sort: 'score', limit: OTHERS }, userId),
      this.organizations.findActive(q),
    ]);
    return {
      papers: papers.papers.slice(0, PAPERS).map((paper) => ({
        id: paper.id,
        title: paper.title,
        firstAuthor: paper.authors[0]?.name ?? null,
        year: paper.year,
      })),
      people: people.researchers
        .slice(0, OTHERS)
        .map(({ id, name, headline }) => ({ id, name, headline })),
      clubs: clubs.clubs.map(({ id, slug, name }) => ({ id, slug, name })),
      institutions: institutions.institutions.slice(0, OTHERS),
    };
  }
}
