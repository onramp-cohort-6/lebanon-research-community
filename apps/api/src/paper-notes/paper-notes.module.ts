import { Module } from '@nestjs/common';
import { PaperNotesController } from './paper-notes.controller';
import { PaperNotesService } from './paper-notes.service';

@Module({
  controllers: [PaperNotesController],
  providers: [PaperNotesService],
})
export class PaperNotesModule {}
