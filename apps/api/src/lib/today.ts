import { APP_TIMEZONE, localDateInZone } from '@turma/shared'

export const todayLocal = () => localDateInZone(new Date(), APP_TIMEZONE)
