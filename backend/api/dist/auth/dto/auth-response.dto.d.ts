export declare class UserResponseDto {
    id: string;
    email: string;
    name: string | null;
    role: string;
    status: string;
    createdAt: Date;
}
export declare class AuthResponseDto {
    accessToken: string;
    tokenType: string;
    expiresIn: number;
    user: UserResponseDto;
}
export declare class MeResponseDto extends UserResponseDto {
}
