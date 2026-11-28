import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard, Roles, RolesGuard } from '../auth/auth.guard';
import { CreateCharacterDto, SetStatusDto, UpdateCharacterDto } from './characters.dto';
import { CharactersService } from './characters.service';
import { CharacterStatus } from './character.schema';

/** Todo este controller é admin-only. É o único lugar que expõe atributos via HTTP. */
@Controller('admin/characters')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AdminCharactersController {
  constructor(private readonly service: CharactersService) {}

  @Post() create(@Body() dto: CreateCharacterDto) { return this.service.create(dto); }
  @Get() list(@Query('status') status?: CharacterStatus) { return this.service.list(status); }
  @Get(':id') get(@Param('id') id: string) { return this.service.get(id); }
  @Patch(':id') update(@Param('id') id: string, @Body() dto: UpdateCharacterDto) { return this.service.update(id, dto); }
  @Patch(':id/status') setStatus(@Param('id') id: string, @Body() dto: SetStatusDto) { return this.service.setStatus(id, dto.status); }
  @Delete(':id') @HttpCode(204) remove(@Param('id') id: string) { return this.service.remove(id); }
}
