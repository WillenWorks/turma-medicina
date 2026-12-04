import { and, eq, isNull } from 'drizzle-orm'
import { loadConfig } from '../config'
import { createDb } from './client'
import { classGroups, disciplineProfessors, disciplines, professors, scheduleSlots, terms } from './schema'
import { DISCIPLINES, GROUPS, TERM } from './seed-data'
import { SCHEDULE, SCHEDULE_SOURCE, SCHEDULE_VALID_FROM } from './seed-schedule'

// Idempotente: pode rodar de novo sem duplicar nada.
async function main() {
  const config = loadConfig()
  const { db, pool } = createDb(config.DATABASE_URL, config.DATABASE_SSL)
  try {
    await db.transaction(async (tx) => {
      let [term] = await tx.select().from(terms).where(and(eq(terms.label, TERM.label), isNull(terms.deletedAt)))
      if (!term) {
        await tx.update(terms).set({ isCurrent: false })
        ;[term] = await tx.insert(terms).values({ ...TERM, isCurrent: true }).returning()
      }
      if (!term) {
        throw new Error('período não criado')
      }

      const groupIds = new Map<string, string>()
      for (const g of GROUPS) {
        const [existing] = await tx
          .select({ id: classGroups.id })
          .from(classGroups)
          .where(and(eq(classGroups.termId, term.id), eq(classGroups.code, g.code), isNull(classGroups.deletedAt)))
        const parentId = g.parent ? (groupIds.get(g.parent) ?? null) : null
        const values = { termId: term.id, parentId, code: g.code, name: g.name, kind: g.kind, externalCode: g.externalCode, sortOrder: g.sortOrder }
        const id = existing
          ? (await tx.update(classGroups).set(values).where(eq(classGroups.id, existing.id)).returning({ id: classGroups.id }))[0]?.id
          : (await tx.insert(classGroups).values(values).returning({ id: classGroups.id }))[0]?.id
        if (!id) {
          throw new Error(`grupo ${g.code} não salvo`)
        }
        groupIds.set(g.code, id)
      }

      const professorIds = new Map<string, string>()
      const professorNames = new Set(DISCIPLINES.flatMap((d) => d.professors.map(([name]) => name)))
      for (const name of professorNames) {
        const [existing] = await tx.select({ id: professors.id }).from(professors).where(and(eq(professors.name, name), isNull(professors.deletedAt)))
        const id = existing?.id ?? (await tx.insert(professors).values({ name }).returning({ id: professors.id }))[0]?.id
        if (!id) {
          throw new Error(`professor ${name} não salvo`)
        }
        professorIds.set(name, id)
      }

      const disciplineIds = new Map<string, string>()
      for (const d of DISCIPLINES) {
        const values = { termId: term.id, code: d.code, name: d.name, shortName: d.shortName, color: d.color }
        const [existing] = await tx
          .select({ id: disciplines.id })
          .from(disciplines)
          .where(and(eq(disciplines.termId, term.id), eq(disciplines.code, d.code), isNull(disciplines.deletedAt)))
        const disciplineId = existing
          ? (await tx.update(disciplines).set(values).where(eq(disciplines.id, existing.id)).returning({ id: disciplines.id }))[0]?.id
          : (await tx.insert(disciplines).values(values).returning({ id: disciplines.id }))[0]?.id
        if (!disciplineId) {
          throw new Error(`disciplina ${d.code} não salva`)
        }
        disciplineIds.set(d.code, disciplineId)
        // Recria os vínculos professor↔disciplina a partir do seed.
        await tx.update(disciplineProfessors).set({ deletedAt: new Date() }).where(and(eq(disciplineProfessors.disciplineId, disciplineId), isNull(disciplineProfessors.deletedAt)))
        for (const [name, groupCode] of d.professors) {
          await tx.insert(disciplineProfessors).values({
            disciplineId,
            professorId: professorIds.get(name) as string,
            groupId: groupCode ? (groupIds.get(groupCode) ?? null) : null,
          })
        }
      }
      // A grade inicial entra uma única vez. Depois disso ela é mantida pelo site (líder/admin):
      // recriar aqui apagaria essas edições e deixaria grupos sem aula.
      const [alreadyLoaded] = await tx.select({ id: scheduleSlots.id }).from(scheduleSlots).where(eq(scheduleSlots.source, SCHEDULE_SOURCE)).limit(1)
      if (alreadyLoaded) {
        console.log(`• Grade ${SCHEDULE_SOURCE} já carregada — mantida como está (edite pelo site).`)
        console.log(`✔ Período ${TERM.label}: ${GROUPS.length} turmas/subturmas, ${DISCIPLINES.length} disciplinas, ${professorNames.size} professores.`)
        return
      }
      await tx.insert(scheduleSlots).values(
        SCHEDULE.map((slot) => ({
          termId: term.id,
          disciplineId: slot.discipline ? (disciplineIds.get(slot.discipline) ?? null) : null,
          groupId: slot.group ? (groupIds.get(slot.group) ?? null) : null,
          professorId: slot.professor ? (professorIds.get(slot.professor) ?? null) : null,
          kind: slot.kind,
          weekday: slot.weekday,
          startTime: slot.start,
          endTime: slot.end,
          validFrom: SCHEDULE_VALID_FROM,
          notes: slot.notes ?? null,
          source: SCHEDULE_SOURCE,
        })),
      )
      console.log(`✔ Grade ${SCHEDULE_SOURCE}: ${SCHEDULE.length} horários semanais.`)
      console.log(`✔ Período ${TERM.label}: ${GROUPS.length} turmas/subturmas, ${DISCIPLINES.length} disciplinas, ${professorNames.size} professores.`)
    })
  } finally {
    await pool.end()
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
