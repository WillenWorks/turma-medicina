import { and, eq, isNull } from 'drizzle-orm'
import type { Db } from '../db/client'
import { students } from '../db/schema'
import type { StudentRepository, StudentRow } from './types'
import { STUDENT_STATUS_ACTIVE, type Role } from '@turma/shared'

const columns = {
  id: students.id,
  codigo: students.codigo,
  nome: students.nome,
  situacao: students.situacao,
  linkedUserId: students.linkedUserId,
  grantedRole: students.grantedRole,
}

export class DefaultStudentRepository implements StudentRepository {
  constructor(private readonly db: Db) {}

  async byId(id: string): Promise<StudentRow | null> {
    const [r] = await this.db.select(columns).from(students).where(and(eq(students.id, id), isNull(students.deletedAt)))
    return r ? { ...r, grantedRole: r.grantedRole as Role | null } : null
  }

  async byCodigo(codigo: string): Promise<StudentRow | null> {
    const [r] = await this.db
      .select(columns)
      .from(students)
      .where(and(eq(students.codigo, codigo), isNull(students.deletedAt)))
    return r ? { ...r, grantedRole: r.grantedRole as Role | null } : null
  }

  async listActive(): Promise<StudentRow[]> {
    const rows = await this.db
      .select(columns)
      .from(students)
      .where(and(eq(students.situacao, STUDENT_STATUS_ACTIVE), isNull(students.deletedAt)))
    return rows.map((row) => ({ ...row, grantedRole: row.grantedRole as Role | null }))
  }

  async link(studentId: string, userId: string): Promise<void> {
    await this.db
      .update(students)
      .set({ linkedUserId: userId, linkedAt: new Date() })
      .where(and(eq(students.id, studentId), isNull(students.deletedAt)))
  }
}
