import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { $Enums } from '../../generated/prisma/client.js';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import type { AuthUser } from '../auth/auth.types.js';
import { UsersService } from './users.service.js';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @Roles($Enums.Role.RECEPTIONIST, $Enums.Role.ADMIN)
  findAll(@Query('role') role?: $Enums.Role) {
    return this.usersService.findAll(role);
  }

  @Post()
  @Roles($Enums.Role.RECEPTIONIST, $Enums.Role.ADMIN)
  create(@Body() dto: { name: string; email: string; role: $Enums.Role }, @CurrentUser() actor: AuthUser) {
    return this.usersService.create(dto, actor);
  }

  @Patch(':id')
  @Roles($Enums.Role.RECEPTIONIST, $Enums.Role.ADMIN)
  update(@Param('id') id: string, @Body() dto: Partial<{ name: string; email: string; role: $Enums.Role }>, @CurrentUser() actor: AuthUser) {
    return this.usersService.update(id, dto, actor);
  }

  @Delete(':id')
  @Roles($Enums.Role.ADMIN)
  remove(@Param('id') id: string, @CurrentUser() actor: AuthUser) {
    return this.usersService.remove(id, actor);
  }
}
