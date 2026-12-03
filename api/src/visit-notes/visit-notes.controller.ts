import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { $Enums } from '../../generated/prisma/client.js';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import type { AuthUser } from '../auth/auth.types.js';
import { VisitNotesService } from './visit-notes.service.js';

@Controller('visit-notes')
export class VisitNotesController {
  constructor(private readonly visitNotesService: VisitNotesService) {}

  @Get('me')
  @Roles($Enums.Role.PATIENT)
  findMine(@CurrentUser() user: AuthUser) {
    return this.visitNotesService.findMine(user.id);
  }

  @Get('patient/:patientId')
  findPatient(@Param('patientId') patientId: string, @CurrentUser() user: AuthUser) {
    return this.visitNotesService.findPatient(patientId, user);
  }

  @Post()
  create(@Body() dto: { appointmentId: string; patientId: string; doctorId: string; diagnosis: string; clinicalNotes: string; prescription: string }, @CurrentUser() actor: AuthUser) {
    return this.visitNotesService.create(dto, actor);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: Partial<{ appointmentId: string; patientId: string; doctorId: string; diagnosis: string; clinicalNotes: string; prescription: string }>, @CurrentUser() actor: AuthUser) {
    return this.visitNotesService.update(id, dto, actor);
  }
}
