import { Body, Controller, Delete, Patch, Put } from '@nestjs/common';
import type { User } from '@repo/db';
import {
  avatarSetRequestSchema,
  meUpdateRequestSchema,
  type AvatarSetRequest,
  type MeUpdateBody,
  type UserResponse,
} from '@repo/contracts';
import { CurrentUser } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import { UsersService } from './users.service';

@Controller('me')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Patch()
  updateMe(
    @CurrentUser() user: User,
    @Body(new ZodValidationPipe(meUpdateRequestSchema)) body: MeUpdateBody,
  ): Promise<UserResponse> {
    return this.usersService.updateMe(user.id, body);
  }

  @Put('avatar')
  setAvatar(
    @CurrentUser() user: User,
    @Body(new ZodValidationPipe(avatarSetRequestSchema)) body: AvatarSetRequest,
  ): Promise<UserResponse> {
    return this.usersService.setAvatar(user.id, body.fileId);
  }

  @Delete('avatar')
  removeAvatar(@CurrentUser() user: User): Promise<UserResponse> {
    return this.usersService.removeAvatar(user.id);
  }
}
