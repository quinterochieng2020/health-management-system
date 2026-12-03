import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { $Enums } from '../../generated/prisma/client.js';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import type { AuthUser } from '../auth/auth.types.js';
import { AppointmentsService } from './appointments.service.js';

@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly appointmentsService: AppointmentsService) {}

  @Get()
  @Roles($Enums.Role.RECEPTIONIST, $Enums.Role.ADMIN)
  findAll() {
    return this.appointmentsService.findAll();
  }

  @Get('me')
  @Roles($Enums.Role.PATIENT)
  findMine(@CurrentUser() user: AuthUser) {
    return this.appointmentsService.findMine(user.id);
  }

  @Get('assigned')
  @Roles($Enums.Role.DOCTOR)
  findAssigned(@CurrentUser() user: AuthUser) {
    return this.appointmentsService.findAssigned(user.id);
  }

  @Post()
  create(@Body() dto: { patientId: string; doctorId: string; dateTime: string; reason: string }, @CurrentUser() actor: AuthUser) {
    return this.appointmentsService.create(dto, actor);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: Partial<{ dateTime: string; reason: string; status: $Enums.AppointmentStatus }>, @CurrentUser() actor: AuthUser) {
    return this.appointmentsService.update(id, dto, actor);
  }

  @Patch(':id/cancel')
  cancel(@Param('id') id: string, @CurrentUser() actor: AuthUser) {
    return this.appointmentsService.cancel(id, actor);
  }
}
