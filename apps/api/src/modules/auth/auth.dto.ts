import { IsEmail, IsString, Length, Matches, MaxLength, MinLength } from 'class-validator';

export class RegisterDto {
  @IsEmail() @MaxLength(120) email!: string;
  @IsString() @Length(3, 24) @Matches(/^[\w-]+$/) nickname!: string;
  @IsString() @MinLength(8) @MaxLength(128) password!: string;
}

export class GuestDto {
  @IsString() @Length(3, 20) @Matches(/^[\w-]+$/) nickname!: string;
}

export class LoginDto {
  @IsEmail() email!: string;
  @IsString() @MaxLength(128) password!: string;
}
