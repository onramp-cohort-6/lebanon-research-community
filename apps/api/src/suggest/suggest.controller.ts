import { Controller, Get, Query } from '@nestjs/common';
import {
  searchSuggestRequestSchema,
  type SearchSuggestRequest,
  type SearchSuggestResponse,
} from '@repo/contracts';
import { CurrentUser } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import { SuggestService } from './suggest.service';

@Controller('search')
export class SuggestController {
  constructor(private readonly suggestions: SuggestService) {}

  @Get('suggest')
  suggest(
    @CurrentUser('id') userId: string,
    @Query(new ZodValidationPipe(searchSuggestRequestSchema))
    query: SearchSuggestRequest,
  ): Promise<SearchSuggestResponse> {
    return this.suggestions.suggest(userId, query.q);
  }
}
