export type RejectReason = 'not_in_session' | 'in_other_group' | 'group_full'

export interface MemberPlan {
  accepted: string[]
  rejected: { studentId: string; reason: RejectReason }[]
}

/** Decide quem pode entrar num grupo (novo: targetGroupId null). A palavra final é do índice único no banco. */
export function planMembers(input: {
  requested: string[]
  eligible: ReadonlySet<string>
  takenBy: ReadonlyMap<string, string>
  targetGroupId: string | null
  currentSize: number
  maxSize: number
}): MemberPlan {
  const accepted: string[] = []
  const rejected: MemberPlan['rejected'] = []
  for (const id of new Set(input.requested)) {
    const group = input.takenBy.get(id)
    if (group && group === input.targetGroupId) {
      continue
    }
    if (!input.eligible.has(id)) {
      rejected.push({ studentId: id, reason: 'not_in_session' })
    } else if (group) {
      rejected.push({ studentId: id, reason: 'in_other_group' })
    } else if (input.currentSize + accepted.length >= input.maxSize) {
      rejected.push({ studentId: id, reason: 'group_full' })
    } else {
      accepted.push(id)
    }
  }
  return { accepted, rejected }
}

export function canCreateGroup(input: {
  isPublisher: boolean
  myStudentId: string | null
  requested: string[]
  sessionPast: boolean
}): 'must_include_self' | 'session_past' | null {
  if (input.isPublisher) {
    return null
  }
  if (input.sessionPast) {
    return 'session_past'
  }
  if (!input.myStudentId || !input.requested.includes(input.myStudentId)) {
    return 'must_include_self'
  }
  return null
}

export function canEditGroup(input: { isPublisher: boolean; isMember: boolean; sessionPast: boolean }): boolean {
  return input.isPublisher || (!input.sessionPast && input.isMember)
}

export function canRemoveMember(input: { isPublisher: boolean; isMember: boolean; isSelf: boolean; sessionPast: boolean }): boolean {
  return input.isPublisher || (!input.sessionPast && (input.isSelf || input.isMember))
}

export function nextGroupName(existing: string[]): string {
  const used = new Set(existing)
  let n = 1
  while (used.has(`Grupo ${n}`)) {
    n++
  }
  return `Grupo ${n}`
}
