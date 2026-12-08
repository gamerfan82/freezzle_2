import type { Request, Response } from 'express';
import { AppConfigService } from '../config/app-config.service';
import { AuthService } from './auth.service';
import type { AuthenticatedUser } from './auth.types';
import { AuthResponseDto, MeResponseDto } from './dto/auth-response.dto';
import { ListSessionsQueryDto } from './dto/list-sessions-query.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { LogoutAllResponseDto, SessionPageDto } from './dto/session-response.dto';
export declare class AuthController {
    private readonly authService;
    private readonly appConfig;
    constructor(authService: AuthService, appConfig: AppConfigService);
    register(dto: RegisterDto, request: Request, response: Response): Promise<AuthResponseDto>;
    login(dto: LoginDto, request: Request, response: Response): Promise<AuthResponseDto>;
    refresh(request: Request, response: Response): Promise<AuthResponseDto>;
    logout(request: Request, response: Response): Promise<void>;
    listSessions(user: AuthenticatedUser, query: ListSessionsQueryDto): Promise<SessionPageDto>;
    revokeSession(user: AuthenticatedUser, sessionId: string): Promise<void>;
    logoutAll(user: AuthenticatedUser, response: Response): Promise<LogoutAllResponseDto>;
    me(user: AuthenticatedUser): MeResponseDto;
}
