import { PartialType } from '@nestjs/mapped-types';
import { RARITIES, Rarity } from '@anime-rank/shared';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsOptional, IsString, IsUrl, Max, MaxLength, Min, ValidateNested } from 'class-validator';

export class AttributesDto {
  @IsInt() @Min(0) @Max(100) forca!: number;
  @IsInt() @Min(0) @Max(100) velocidade!: number;
  @IsInt() @Min(0) @Max(100) resistencia!: number;
  @IsInt() @Min(0) @Max(100) inteligencia!: number;
  @IsInt() @Min(0) @Max(100) habilidade!: number;
}

export class CreateCharacterDto {
  @IsString() @MaxLength(120) name!: string;
  @IsString() @MaxLength(120) anime!: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsUrl({ require_protocol: true, protocols: ['https'] }) imageUrl?: string;
  @IsOptional() @IsString() @MaxLength(200) imageLicense?: string;
  @IsIn(RARITIES as unknown as string[]) rarity!: Rarity;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) tags?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) categories?: string[];
  @ValidateNested() @Type(() => AttributesDto) attributes!: AttributesDto;
}

export class UpdateCharacterDto extends PartialType(CreateCharacterDto) {}

export class SetStatusDto {
  @IsIn(['draft', 'review', 'approved']) status!: 'draft' | 'review' | 'approved';
}
