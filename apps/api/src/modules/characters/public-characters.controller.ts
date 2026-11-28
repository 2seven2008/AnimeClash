import { Controller, Get } from '@nestjs/common';
import { CharactersService } from './characters.service';

/** Público e somente leitura: alimenta a roleta com nomes/imagens. Nunca inclui atributos nem ids. */
@Controller('public/characters')
export class PublicCharactersController {
  constructor(private readonly service: CharactersService) {}
  @Get() list() { return this.service.showcase(); }
}
