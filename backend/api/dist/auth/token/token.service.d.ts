import { JwtService } from '@nestjs/jwt';
import { AppConfigService } from '../../config/app-config.service';
import { type SignAccessTokenInput, type VerifiedAccessToken } from './token.types';
export declare const ACCESS_TOKEN_ALGORITHM: "HS256";
export declare const REFRESH_TOKEN_BYTES = 32;
export declare const REFRESH_TOKEN_HASH_LENGTH = 64;
export declare class InvalidAccessTokenError extends Error {
    constructor();
}
export declare class TokenService {
    private readonly jwtService;
    private readonly appConfig;
    constructor(jwtService: JwtService, appConfig: AppConfigService);
    signAccessToken(input: SignAccessTokenInput): Promise<string>;
    verifyAccessToken(token: string): Promise<VerifiedAccessToken>;
    generateRefreshToken(): string;
    hashRefreshToken(token: string): string;
    private toVerifiedAccessToken;
}
