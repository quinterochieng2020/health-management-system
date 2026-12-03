import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { $Enums } from '../../generated/prisma/client.js';
import type { AuthUser } from '../auth/auth.types.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(role?: $Enums.Role) {
    return this.prisma.user.findMany({
      where: role ? { role } : undefined,
      orderBy: { name: 'asc' },
      select: { id: true, name: true, email: true, role: true },
    });
  }

  async create(dto: { name: string; email: string; role: $Enums.Role }, actor: AuthUser) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException('A user with that email already exists');

    const user = await this.prisma.user.create({
      data: { name: dto.name.trim(), email, role: dto.role },
    });
    await this.recordAudit(actor, 'UPDATED_USER', 'USER', user.id);
    return { id: user.id, name: user.name, email: user.email, role: user.role };
  }

  async update(id: string, dto: Partial<{ name: string; email: string; role: $Enums.Role }>, actor: AuthUser) {
    const current = await this.prisma.user.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('User not found');
    const data: Partial<{ name: string; email: string; role: $Enums.Role }> = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.email !== undefined) data.email = dto.email.trim().toLowerCase();
    if (dto.role !== undefined) data.role = dto.role;

    try {
      const user = await this.prisma.user.update({ where: { id }, data });
      await this.recordAudit(actor, 'UPDATED_USER', 'USER', id);
      return { id: user.id, name: user.name, email: user.email, role: user.role };
    } catch (error: unknown) {
      if ((error as { code?: string }).code === 'P2002') throw new ConflictException('A user with that email already exists');
      throw error;
    }
  }

  async remove(id: string, actor: AuthUser) {
    const current = await this.prisma.user.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('User not found');
    await this.prisma.user.delete({ where: { id } });
    await this.recordAudit(actor, 'DELETED_USER', 'USER', id);
  }

  private recordAudit(actor: AuthUser, action: 'UPDATED_USER' | 'DELETED_USER', resourceType: 'USER', resourceId: string) {
    return this.prisma.auditLog.create({ data: { actorId: actor.id, actorName: actor.name, actorRole: actor.role, action, resourceType, resourceId } });
  }
}
