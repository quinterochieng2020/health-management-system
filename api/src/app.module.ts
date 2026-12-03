import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { createObserveModule } from '@nestjs/observe';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthController } from './auth/auth.controller.js';
import { AuthService } from './auth/auth.service.js';
import { AuthGuard } from './auth/auth.guard.js';
import { PrismaService } from './prisma/prisma.service.js';
import { UsersController } from './users/users.controller.js';
import { UsersService } from './users/users.service.js';
import { AppointmentsController } from './appointments/appointments.controller.js';
import { AppointmentsService } from './appointments/appointments.service.js';
import { VisitNotesController } from './visit-notes/visit-notes.controller.js';
import { VisitNotesService } from './visit-notes/visit-notes.service.js';
import { AuditLogsController } from './audit-logs/audit-logs.controller.js';
import { AuditLogsService } from './audit-logs/audit-logs.service.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com,
    // then run `npx @nestjs/observe link` to write your key pair into .env.
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'api',
    }),
  ],
  controllers: [
    AppController,
    AuthController,
    UsersController,
    AppointmentsController,
    VisitNotesController,
    AuditLogsController,
  ],
  providers: [
    AppService,
    PrismaService,
    AuthService,
    UsersService,
    AppointmentsService,
    VisitNotesService,
    AuditLogsService,
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class AppModule {}
