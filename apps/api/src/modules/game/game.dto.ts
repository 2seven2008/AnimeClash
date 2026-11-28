import { IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

export class RoomSettingsDto {
  @IsInt() @Min(2) @Max(8) maxPlayers!: number;
  @IsOptional() @IsInt() @Min(5) @Max(300) roundSeconds?: number | null;
}
export class JoinRoomDto { @IsString() @Matches(/^[A-Za-z0-9]{4,12}$/) code!: string; }
export class KickDto { @IsString() @MinLength(1) @MaxLength(64) playerId!: string; }
export class PlaceDto {
  @IsString() @MinLength(8) @MaxLength(64) requestId!: string;
  @IsString() @MinLength(8) @MaxLength(64) drawId!: string;
  @IsString() @MaxLength(32) attribute!: string;
}
