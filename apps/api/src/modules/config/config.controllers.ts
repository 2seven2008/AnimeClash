import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsArray, IsInt, IsObject, IsOptional, IsString, Max, Min, ValidateNested } from 'class-validator';
import { JwtAuthGuard, Roles, RolesGuard } from '../auth/auth.guard';
import { GameConfigService } from './game-config.service';

class ThresholdDto {
  @IsString() rank!: string;
  @IsInt() @Min(0) @Max(100) min!: number;
}

/** Forma geral; o serviço valida cada chave (raridades, limites dos efeitos). */
export class UpdateConfigDto {
  @IsOptional() @IsObject() rarityWeights?: Record<string, number>;
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => ThresholdDto) rankThresholds?: ThresholdDto[];
  @IsOptional() @IsObject() effects?: Record<string, unknown>;
}

@Controller('admin/config')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AdminConfigController {
  constructor(private readonly config: GameConfigService) {}
  @Get() get() { return this.config.get(); }
  @Patch() update(@Body() dto: UpdateConfigDto) { return this.config.update(dto as never); }
}

/** Só o que o cliente precisa para desenhar a partida. Nada sobre pesos ou atributos. */
@Controller('public/config')
export class PublicConfigController {
  constructor(private readonly config: GameConfigService) {}
  @Get() async get() { return { effects: (await this.config.get()).effects }; }
}
