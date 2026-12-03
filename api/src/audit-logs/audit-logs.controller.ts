import { Controller, Get } from '@nestjs/common';
import { $Enums } from '../../generated/prisma/client.js';
import { Roles } from '../auth/auth.decorators.js';
import { AuditLogsService } from './audit-logs.service.js';

@Controller('audit-logs')
export class AuditLogsController {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  @Get()
  @Roles($Enums.Role.ADMIN, $Enums.Role.RECEPTIONIST)
  findAll() {
    return this.auditLogsService.findAll();
  }
}
