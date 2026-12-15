import type { AppConfig } from './config'
import { APP_TZ } from './config'
import { createDb } from './db/client'
import { AgendaManager } from './managers/agenda-manager'
import { AuthManager } from './managers/auth-manager'
import { CatalogManager } from './managers/catalog-manager'
import { EventManager } from './managers/event-manager'
import { AdminManager } from './managers/admin-manager'
import { CalendarManager } from './managers/calendar-manager'
import { CommentManager } from './managers/comment-manager'
import { NotificationManager } from './managers/notification-manager'
import { PreferencesManager } from './managers/preferences-manager'
import { MaterialManager } from './managers/material-manager'
import { SearchManager } from './managers/search-manager'
import { HistoryManager } from './managers/history-manager'
import { DigestManager } from './managers/digest-manager'
import { PushManager } from './managers/push-manager'
import { ReviewManager } from './managers/review-manager'
import { DefaultReviewRepository } from './repositories/review-repository'
import { DefaultPushRepository } from './repositories/push-repository'
import { DisabledPushSender, WebPushSender } from './services/push-sender'
import { vapidSubject } from './lib/channel-rules'
import { DefaultHistoryRepository } from './repositories/history-repository'
import { DefaultSearchRepository } from './repositories/search-repository'
import { DisabledFileStorage, LocalDiskStorage, SupabaseFileStorage } from './services/file-storage'
import { pickStorageDriver } from './lib/storage-rules'
import { DefaultNotificationRepository } from './repositories/notification-repository'
import { EmailLoginManager } from './managers/email-login-manager'
import { DefaultEmailCodeRepository } from './repositories/email-code-repository'
import { BrevoApiMailer, ConsoleMailer, DisabledMailer, SmtpMailer } from './services/mailer'
import { DefaultCommentRepository } from './repositories/comment-repository'
import { NotesManager } from './managers/notes-manager'
import { ScheduleManager } from './managers/schedule-manager'
import { TaskManager } from './managers/task-manager'
import { DefaultAdminRepository } from './repositories/admin-repository'
import { DefaultClassLogRepository } from './repositories/class-log-repository'
import { DefaultMaterialRepository } from './repositories/material-repository'
import { DefaultTaskRepository } from './repositories/task-repository'
import { SessionManager } from './managers/session-manager'
import { SessionEvents } from './lib/realtime'
import { DefaultRoomRepository } from './repositories/room-repository'
import { DefaultScheduleRepository } from './repositories/schedule-repository'
import { DefaultWorkGroupRepository } from './repositories/work-group-repository'
import { DefaultAccessRequestRepository } from './repositories/access-request-repository'
import { DefaultAgendaRepository } from './repositories/agenda-repository'
import { DefaultCatalogRepository } from './repositories/catalog-repository'
import { DefaultEventRepository } from './repositories/event-repository'
import { DefaultLoginFailureRepository, DefaultPasswordRepository } from './repositories/password-repository'
import { PasswordManager } from './managers/password-manager'
import { DefaultSessionRepository } from './repositories/session-repository'
import { DefaultStudentRepository } from './repositories/student-repository'
import { DefaultUserRepository } from './repositories/user-repository'
import { GoogleIdentityService } from './services/google-identity-service'
import { DefaultDivisionRepository } from './repositories/division-repository'
import { DefaultWallRepository } from './repositories/wall-repository'
import { WallManager } from './managers/wall-manager'
import { ProfessorManager } from './managers/professor-manager'
import { DefaultProfessorRepository } from './repositories/professor-repository'
import { DefaultCohortRepository } from './repositories/cohort-repository'
import { DefaultRosterRepository } from './repositories/roster-repository'
import { RosterManager } from './managers/roster-manager'
import { DefaultTermRepository } from './repositories/term-repository'
import { TermManager } from './managers/term-manager'
import { DefaultAuditRepository } from './repositories/audit-repository'
import { ActivityRecorder } from './services/activity-recorder'
import { DefaultPlatformStatsRepository } from './repositories/platform-stats-repository'
import { PlatformStatsManager } from './managers/platform-stats-manager'
import { DefaultAccountRepository } from './repositories/account-repository'
import { AccountManager } from './managers/account-manager'
import { InviteManager } from './managers/invite-manager'
import { BrandingManager } from './managers/branding-manager'
import { DefaultInviteRepository } from './repositories/invite-repository'
import { DefaultCohortRequestRepository } from './repositories/cohort-request-repository'
import { CohortRequestManager } from './managers/cohort-request-manager'
import { GENERAL_ACCESS_EMAIL, GeneralAccessManager } from './managers/general-access-manager'
import { demoLoginAllowed } from './lib/demo-rules'

export function createContainer(config: AppConfig) {
  const { db, pool } = createDb(config.DATABASE_URL, config.DATABASE_SSL)

  const cohorts = new DefaultCohortRepository(db)
  const users = new DefaultUserRepository(db)
  const students = new DefaultStudentRepository(db)
  const sessions = new DefaultSessionRepository(db, config.SESSION_TTL_DAYS)
  const passwords = new DefaultPasswordRepository(db)
  const catalogRepo = new DefaultCatalogRepository(db)
  const agendaRepo = new DefaultAgendaRepository(db)
  const scheduleRepo = new DefaultScheduleRepository(db)
  const roomRepo = new DefaultRoomRepository(db)

  const mailer = config.BREVO_API_KEY
    ? new BrevoApiMailer(config.BREVO_API_KEY, config.MAIL_FROM)
    : config.SMTP_USER && config.SMTP_PASS
      ? new SmtpMailer({ host: config.SMTP_HOST, port: config.SMTP_PORT, user: config.SMTP_USER, pass: config.SMTP_PASS, from: config.MAIL_FROM || config.SMTP_USER })
      : config.NODE_ENV === 'development'
        ? new ConsoleMailer((msg) => console.log(msg))
        : new DisabledMailer()

  const realtime = new SessionEvents()
  const notificationRepo = new DefaultNotificationRepository(db)
  const pushSender =
    config.VAPID_PUBLIC_KEY && config.VAPID_PRIVATE_KEY
      ? new WebPushSender(config.VAPID_PUBLIC_KEY, config.VAPID_PRIVATE_KEY, vapidSubject(config.VAPID_SUBJECT, config.WEB_ORIGIN))
      : new DisabledPushSender()
  const pushManager = new PushManager(new DefaultPushRepository(db), pushSender)
  const notificationManager = new NotificationManager(notificationRepo, catalogRepo, mailer, realtime, config.WEB_ORIGIN, pushManager)
  const sessionManager = new SessionManager(agendaRepo, scheduleRepo, catalogRepo, roomRepo, new DefaultWorkGroupRepository(db), realtime, notificationManager)
  const taskRepo = new DefaultTaskRepository(db)
  const materialRepo = new DefaultMaterialRepository(db)
  const eventRepo = new DefaultEventRepository(db)
  const historyManager = new HistoryManager(new DefaultHistoryRepository(db), catalogRepo, eventRepo)
  const taskManager = new TaskManager(taskRepo, materialRepo, catalogRepo, sessionManager, notificationManager, historyManager)
  const storageDriver = pickStorageDriver({
    driver: config.STORAGE_DRIVER,
    nodeEnv: config.NODE_ENV,
    hasSupabase: Boolean(config.SUPABASE_URL && config.SUPABASE_SERVICE_ROLE_KEY),
  })
  const fileStorage =
    storageDriver === 'supabase'
      ? new SupabaseFileStorage(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY, config.STORAGE_BUCKET)
      : storageDriver === 'local'
        ? new LocalDiskStorage(config.LOCAL_UPLOAD_DIR, config.PUBLIC_API_URL, config.SESSION_SECRET)
        : new DisabledFileStorage()
  const agendaManager = new AgendaManager(agendaRepo, catalogRepo, APP_TZ)

  const authManager = new AuthManager({
    repos: { users, students, sessions, passwords, accessRequests: new DefaultAccessRequestRepository(db) },
    allowedDomain: config.ALLOWED_EMAIL_DOMAIN,
    roleGrants: { admin: config.ADMIN_EMAILS, lider: config.LIDER_EMAILS, vice_lider: config.VICE_LIDER_EMAILS },
  })

  return {
    config,
    db,
    pool,
    cohorts,
    users,
    students,
    sessions,
    google: new GoogleIdentityService(config.GOOGLE_CLIENT_ID),
    authManager,
    emailLoginManager: new EmailLoginManager({
      codes: new DefaultEmailCodeRepository(db),
      mailer,
      login: (identity, userAgent, method) => authManager.login(identity, userAgent, method),
      allowedDomain: config.ALLOWED_EMAIL_DOMAIN,
      secret: config.SESSION_SECRET,
      knownEmail: async (email) => Boolean(await users.byEmail(email)),
    }),
    passwordManager: new PasswordManager({
      passwords,
      failures: new DefaultLoginFailureRepository(db),
      users,
      sessions,
      auth: authManager,
      mailer,
      allowedDomain: config.ALLOWED_EMAIL_DOMAIN,
      log: (msg, err) => console.error(msg, err),
    }),
    catalogManager: new CatalogManager(catalogRepo),
    professorManager: new ProfessorManager(new DefaultProfessorRepository(db), catalogRepo),
    agendaManager,
    scheduleManager: new ScheduleManager(scheduleRepo, catalogRepo, roomRepo),
    sessionManager,
    taskManager,
    fileStorage,
    searchManager: new SearchManager(new DefaultSearchRepository(db), catalogRepo),
    materialManager: new MaterialManager(materialRepo, taskRepo, catalogRepo, sessionManager, fileStorage, historyManager),
    historyManager,
    notesManager: new NotesManager(new DefaultClassLogRepository(db), materialRepo, catalogRepo, sessionManager, taskManager),
    adminManager: new AdminManager(new DefaultAdminRepository(db), users, students, catalogRepo),
    eventManager: new EventManager(eventRepo, catalogRepo, notificationManager, historyManager),
    notificationManager,
    pushManager,
    wallManager: new WallManager(new DefaultWallRepository(db), new DefaultDivisionRepository(db), catalogRepo, notificationManager, realtime, fileStorage),
    digestManager: new DigestManager(notificationRepo, users, agendaManager, taskManager, mailer, pushManager, config.WEB_ORIGIN),
    preferencesManager: new PreferencesManager(users),
    reviewManager: new ReviewManager(new DefaultReviewRepository(db), agendaManager),
    commentManager: new CommentManager(new DefaultCommentRepository(db), taskRepo, eventRepo, catalogRepo, sessionManager),
    brandingManager: new BrandingManager(cohorts),
    inviteManager: new InviteManager(new DefaultInviteRepository(db)),
    rosterManager: new RosterManager(new DefaultRosterRepository(db), catalogRepo),
    auditRepo: new DefaultAuditRepository(db),
    activity: new ActivityRecorder(db),
    platformStatsManager: new PlatformStatsManager(cohorts, new DefaultPlatformStatsRepository(db), config),
    accountManager: new AccountManager(new DefaultAccountRepository(db), cohorts),
    termManager: new TermManager(catalogRepo, new DefaultTermRepository(db)),
    generalAccessManager: new GeneralAccessManager({
      login: config.GENERAL_ACCESS_LOGIN,
      setupToken: config.GENERAL_ACCESS_SETUP_TOKEN,
      users,
      passwords,
      failures: new DefaultLoginFailureRepository(db),
      auth: authManager,
    }),
    cohortRequestManager: new CohortRequestManager({
      repo: new DefaultCohortRequestRepository(db),
      mailer,
      secret: config.SESSION_SECRET,
      // A conta do acesso geral também aprova pedidos de turma.
      platformAdmins: config.GENERAL_ACCESS_LOGIN ? [...config.PLATFORM_ADMIN_EMAILS, GENERAL_ACCESS_EMAIL] : config.PLATFORM_ADMIN_EMAILS,
      baseDomain: config.TENANT_BASE_DOMAIN,
      exposeCode: demoLoginAllowed(config),
      onCreated: (_id, slug) => cohorts.forget(slug),
    }),
    calendarManager: new CalendarManager(agendaManager, taskManager, catalogRepo, users, config.PUBLIC_API_URL),
  }
}

export type Container = ReturnType<typeof createContainer>
