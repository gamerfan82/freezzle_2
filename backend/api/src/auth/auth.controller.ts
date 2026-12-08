import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';

import { AppConfigService } from '../config/app-config.service';
import { clearRefreshCookie, readCookie, setRefreshCookie } from './auth-cookies';
import { AuthService, toAuthContext } from './auth.service';
import type { AuthenticatedUser, PublicUser } from './auth.types';
import { CurrentUser } from './decorators/current-user.decorator';
import { Public } from './decorators/public.decorator';
import { AuthResponseDto, MeResponseDto, UserResponseDto } from './dto/auth-response.dto';
import { ListSessionsQueryDto } from './dto/list-sessions-query.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { LogoutAllResponseDto, SessionPageDto } from './dto/session-response.dto';
import { CsrfOriginGuard } from './guards/csrf-origin.guard';

function toUserResponse(user: PublicUser | AuthenticatedUser): UserResponseDto {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    status: user.status,
    createdAt: user.createdAt,
  };
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly appConfig: AppConfigService,
  ) {}

  @Public()
  @UseGuards(ThrottlerGuard)
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Register a USER account and open a session' })
  @ApiCreatedResponse({ type: AuthResponseDto })
  @ApiConflictResponse({ description: 'Email already registered' })
  @ApiBadRequestResponse({ description: 'Invalid input or weak password' })
  async register(
    @Body() dto: RegisterDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponseDto> {
    const result = await this.authService.register(dto, toAuthContext(request));
    setRefreshCookie(response, this.appConfig.auth.cookie, result.refreshToken, result.expiresAt);

    return result.response;
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Authenticate with email and password' })
  @ApiOkResponse({ type: AuthResponseDto })
  @ApiUnauthorizedResponse({ description: 'Invalid credentials' })
  @ApiForbiddenResponse({ description: 'Account is suspended or deleted' })
  async login(
    @Body() dto: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponseDto> {
    const result = await this.authService.login(dto, toAuthContext(request));
    setRefreshCookie(response, this.appConfig.auth.cookie, result.refreshToken, result.expiresAt);

    return result.response;
  }

  @Public()
  @UseGuards(ThrottlerGuard, CsrfOriginGuard)
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth('refresh')
  @ApiOperation({
    summary: 'Rotate the refresh cookie and issue a new access token',
    description: 'The refresh token is read exclusively from the HttpOnly cookie.',
  })
  @ApiOkResponse({ type: AuthResponseDto })
  @ApiUnauthorizedResponse({ description: 'Missing, expired or reused refresh token' })
  @ApiForbiddenResponse({ description: 'Foreign origin or unusable account' })
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponseDto> {
    const result = await this.authService.refresh(
      readCookie(request, this.appConfig.auth.cookie.name),
      toAuthContext(request),
    );

    setRefreshCookie(response, this.appConfig.auth.cookie, result.refreshToken, result.expiresAt);

    return result.response;
  }

  @Public()
  @UseGuards(CsrfOriginGuard)
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiCookieAuth('refresh')
  @ApiOperation({ summary: 'Revoke the current session and clear the refresh cookie' })
  @ApiNoContentResponse({ description: 'Logged out (always idempotent)' })
  @ApiForbiddenResponse({ description: 'Foreign origin' })
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.authService.logout(readCookie(request, this.appConfig.auth.cookie.name));
    clearRefreshCookie(response, this.appConfig.auth.cookie);
  }

  @Get('sessions')
  @ApiBearerAuth()
  @ApiOperation({
    summary: "List the authenticated user's sessions",
    description:
      'Cursor paginated, newest first, ordered by createdAt DESC then id DESC. ' +
      'Pass `nextCursor` back as `cursor`; `null` means the last page.',
  })
  @ApiOkResponse({ type: SessionPageDto })
  @ApiBadRequestResponse({ description: 'Invalid limit or cursor' })
  @ApiUnauthorizedResponse({ description: 'Missing, invalid or revoked access token' })
  async listSessions(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListSessionsQueryDto,
  ): Promise<SessionPageDto> {
    return this.authService.listSessions(user.id, user.sessionId, {
      limit: query.limit,
      cursor: query.cursor,
    });
  }

  @Delete('sessions/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Revoke one of the authenticated user's sessions" })
  @ApiNoContentResponse({ description: 'Session revoked (idempotent)' })
  @ApiNotFoundResponse({ description: 'Session does not exist or belongs to another user' })
  @ApiUnauthorizedResponse({ description: 'Missing, invalid or revoked access token' })
  async revokeSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') sessionId: string,
  ): Promise<void> {
    await this.authService.revokeOwnedSession(user.id, sessionId);
  }

  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke every active session of the authenticated user' })
  @ApiOkResponse({ type: LogoutAllResponseDto })
  @ApiUnauthorizedResponse({ description: 'Missing, invalid or revoked access token' })
  async logoutAll(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<LogoutAllResponseDto> {
    const revokedCount = await this.authService.revokeAllSessions(user.id);

    // Already invalid server-side; also drop the stale cookie from the client
    // using exactly the attributes it was set with.
    clearRefreshCookie(response, this.appConfig.auth.cookie);

    return { revokedCount };
  }

  @Get('me')
  @ApiCookieAuth('refresh')
  @ApiOperation({ summary: 'Return the authenticated user' })
  @ApiOkResponse({ type: MeResponseDto })
  @ApiUnauthorizedResponse({ description: 'Missing, invalid or revoked access token' })
  me(@CurrentUser() user: AuthenticatedUser): MeResponseDto {
    return toUserResponse(user);
  }
}
