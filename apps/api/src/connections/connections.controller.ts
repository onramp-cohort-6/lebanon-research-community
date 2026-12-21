import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  connectionAnswerRequestSchema,
  connectionPageRequestSchema,
  connectionRemoveRequestSchema,
  connectionRequestListRequestSchema,
  type ConnectionAnswerRequest,
  type ConnectionListResponse,
  type ConnectionPageRequest,
  type ConnectionRemoveQuery,
  type ConnectionRequestListRequest,
  type ConnectionRequestListResponse,
  type ConnectionStateResponse,
} from '@repo/contracts';
import { CurrentUser, RateLimit } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import { ConnectionsService } from './connections.service';

const Person = () => new ParseUUIDPipe();

// Connections between researchers (task-11). Every action is "me and this
// person", so the routes hang off the other person's id.
@Controller()
export class ConnectionsController {
  constructor(private readonly connections: ConnectionsService) {}

  /**
   * Send a request, or accept the one they already sent. A new request emails
   * the other person, so one account cannot make the site email hundreds.
   */
  @Post('researchers/:id/connection')
  @HttpCode(200)
  @RateLimit({ limit: 30, windowSeconds: 60 * 60 })
  send(
    @CurrentUser('id') me: string,
    @Param('id', Person()) id: string,
  ): Promise<ConnectionStateResponse> {
    return this.connections.send(me, id.toLowerCase());
  }

  @Post('researchers/:id/connection/accept')
  @HttpCode(200)
  accept(
    @CurrentUser('id') me: string,
    @Param('id', Person()) id: string,
    @Body(new ZodValidationPipe(connectionAnswerRequestSchema))
    body: ConnectionAnswerRequest,
  ): Promise<ConnectionStateResponse> {
    return this.connections.accept(me, id.toLowerCase(), body.requestId);
  }

  @Post('researchers/:id/connection/decline')
  @HttpCode(200)
  decline(
    @CurrentUser('id') me: string,
    @Param('id', Person()) id: string,
    @Body(new ZodValidationPipe(connectionAnswerRequestSchema))
    body: ConnectionAnswerRequest,
  ): Promise<ConnectionStateResponse> {
    return this.connections.decline(me, id.toLowerCase(), body.requestId);
  }

  /**
   * Withdraw the request I sent, or with `?target=CONNECTION` end our
   * connection (task-66): only what the caller names.
   */
  @Delete('researchers/:id/connection')
  remove(
    @CurrentUser('id') me: string,
    @Param('id', Person()) id: string,
    @Query(new ZodValidationPipe(connectionRemoveRequestSchema))
    query: ConnectionRemoveQuery,
  ): Promise<ConnectionStateResponse> {
    return this.connections.remove(me, id.toLowerCase(), query.target);
  }

  @Get('researchers/:id/connections')
  list(
    @CurrentUser('id') me: string,
    @Param('id', Person()) id: string,
    @Query(new ZodValidationPipe(connectionPageRequestSchema))
    query: ConnectionPageRequest,
  ): Promise<ConnectionListResponse> {
    return this.connections.listConnections(me, id.toLowerCase(), query);
  }

  /** The requests page and the account menu badge. */
  @Get('me/connection-requests')
  requests(
    @CurrentUser('id') me: string,
    @Query(new ZodValidationPipe(connectionRequestListRequestSchema))
    query: ConnectionRequestListRequest,
  ): Promise<ConnectionRequestListResponse> {
    return this.connections.listRequests(me, query);
  }
}
