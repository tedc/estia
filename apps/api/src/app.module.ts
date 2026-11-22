import { type DynamicModule, Module, type OnApplicationShutdown } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { createDatabase, type DatabaseHandle } from '@registro/db';
import {
  AccessibilityController,
  AccessibilityPublicController,
} from './accessibility/accessibility.controller';
import { AccessibilityService } from './accessibility/accessibility.service';
import { AgendaController } from './agenda/agenda.controller';
import { AgendaService } from './agenda/agenda.service';
import { AlboController } from './albo/albo.controller';
import { AlboService } from './albo/albo.service';
import { PublicPagesController } from './albo/public.controller';
import { PublicPagesService } from './albo/public.service';
import { TransparencyService } from './albo/transparency.service';
import { AttachmentsController } from './attachments/attachments.controller';
import { AttachmentsService } from './attachments/attachments.service';
import { AuditLogController } from './audit-log/audit-log.controller';
import { AuditLogService } from './audit-log/audit-log.service';
import { createAuth } from './auth/auth';
import { authAuditWriter } from './auth/auth-audit';
import { BodiesController } from './bodies/bodies.controller';
import { BodiesService } from './bodies/bodies.service';
import { CalendarController } from './calendar/calendar.controller';
import { CalendarService } from './calendar/calendar.service';
import { ClassEventsController } from './class-events/class-events.controller';
import { ClassEventsService } from './class-events/class-events.service';
import { ApiClientsController } from './client-access/api-clients.controller';
import { ApiClientsService } from './client-access/api-clients.service';
import { ClientActions } from './client-access/client-actions';
import { ClientApiController } from './client-access/client-api.controller';
import { ClientApiService } from './client-access/client-api.service';
import { ClientCoverController } from './client-access/client-cover.controller';
import { ClientCoverService } from './client-access/client-cover.service';
import { ClientTimetableService } from './client-access/client-timetable.service';
import { ClientTokenGuard } from './client-access/client-token.guard';
import { OAuthController } from './client-access/oauth.controller';
import { OAuthService } from './client-access/oauth.service';
import { CollegialSignaturesController } from './collegial-signatures/collegial-signatures.controller';
import { CollegialSignaturesService } from './collegial-signatures/collegial-signatures.service';
import { SchoolActions } from './common/actions';
import { ApiExceptionFilter } from './common/api-exception.filter';
import { JsonLogger } from './common/logger';
import {
  APP_CONFIG,
  AUTH,
  AUTH_DATABASE,
  DATABASE,
  LOGGER,
  PAYMENT_GATEWAY,
  PEC_GATEWAY,
  PRESERVATION_GATEWAY,
  STORAGE,
  VIRUS_SCANNER,
} from './common/tokens';
import { CircularPaperController } from './communications/circular-paper.controller';
import { CircularPaperService } from './communications/circular-paper.service';
import { CircularsController } from './communications/circulars.controller';
import { CircularsService } from './communications/circulars.service';
import { CommunicationsController } from './communications/communications.controller';
import { CommunicationsService } from './communications/communications.service';
import { AppointmentsController } from './compensation/appointments.controller';
import { AppointmentsService } from './compensation/appointments.service';
import { CompensationController } from './compensation/compensation.controller';
import { CompensationService } from './compensation/compensation.service';
import { ReportsService } from './compensation/reports.service';
import { CompetencesController } from './competences/competences.controller';
import { CompetencesService } from './competences/competences.service';
import type { AppConfig } from './config';
import { ConsentPaperController } from './consents/consent-paper.controller';
import { ConsentPaperService } from './consents/consent-paper.service';
import { ConsentsController } from './consents/consents.controller';
import { ConsentsService } from './consents/consents.service';
import { AvailabilityTypesController } from './cover/availability-types.controller';
import { AvailabilityTypesService } from './cover/availability-types.service';
import { CoverController } from './cover/cover.controller';
import { CoverService } from './cover/cover.service';
import {
  CoverSheetController,
  CoverSheetPublicController,
} from './cover-sheet/cover-sheet.controller';
import { CoverSheetService } from './cover-sheet/cover-sheet.service';
import { DeliberationsController } from './deliberations/deliberations.controller';
import { DeliberationsService } from './deliberations/deliberations.service';
import { DeliveryCampaignsController } from './delivery-campaigns/delivery-campaigns.controller';
import { DeliveryCampaignsService } from './delivery-campaigns/delivery-campaigns.service';
import { DisciplineController } from './discipline/discipline.controller';
import { DisciplineService } from './discipline/discipline.service';
import { DisciplinePaperController } from './discipline/discipline-paper.controller';
import { DisciplinePaperService } from './discipline/discipline-paper.service';
import { DocumentSourcesController } from './document-sources/document-sources.controller';
import { DocumentSourcesService } from './document-sources/document-sources.service';
import { DocumentTemplatesController } from './document-templates/document-templates.controller';
import { DocumentTemplatesService } from './document-templates/document-templates.service';
import { DocumentsController } from './documents/documents.controller';
import { DocumentsService } from './documents/documents.service';
import { DrawerController } from './drawer/drawer.controller';
import { DrawerService } from './drawer/drawer.service';
import { FamiliesController } from './families/families.controller';
import { FamiliesService } from './families/families.service';
import { FamilyRequestsController } from './family-requests/family-requests.controller';
import { FamilyRequestsService } from './family-requests/family-requests.service';
import { GradeJudgementsController } from './grade-judgements/grade-judgements.controller';
import { GradeJudgementsService } from './grade-judgements/grade-judgements.service';
import { GradeProposalsController } from './grade-proposals/grade-proposals.controller';
import { GradeProposalsService } from './grade-proposals/grade-proposals.service';
import { HealthController } from './health/health.controller';
import { InvitationsService } from './invitations/invitations';
import { InvitationsController } from './invitations/invitations.controller';
import { LessonDecksController } from './lesson-decks/lesson-decks.controller';
import { LessonDecksService } from './lesson-decks/lesson-decks.service';
import { LevelRulesController } from './level-rules/level-rules.controller';
import { LevelRulesService } from './level-rules/level-rules.service';
import { MandatoryHoursController } from './mandatory-hours/mandatory-hours.controller';
import { MandatoryHoursService } from './mandatory-hours/mandatory-hours.service';
import { MeController } from './me/me.controller';
import { MeetingConnectionsController } from './meeting-connections/meeting-connections.controller';
import { MeetingConnectionsService } from './meeting-connections/meeting-connections.service';
import { MeetingsController } from './meetings/meetings.controller';
import { MeetingsService } from './meetings/meetings.service';
import { MessagesController } from './messages/messages.controller';
import { MessagesService } from './messages/messages.service';
import { NoteCategoriesController } from './notes/note-categories.controller';
import { NoteCategoriesService } from './notes/note-categories.service';
import { NotificationsController } from './notifications/notifications.controller';
import { NotificationsService } from './notifications/notifications.service';
import { SchoolNotificationDefaultsController } from './notifications/school-notification-defaults.controller';
import { SchoolNotificationDefaultsService } from './notifications/school-notification-defaults.service';
import { OfficeController } from './office/office.controller';
import { OfficeService } from './office/office.service';
import { OrganizationController } from './organization/organization.controller';
import { OrganizationService } from './organization/organization.service';
import { PaperRegisterController } from './paper-register/paper-register.controller';
import { PaperRegisterService } from './paper-register/paper-register.service';
import { createPaymentGateway } from './payment-gateway/gateway';
import { PaymentCallbackController, PaymentsController } from './payments/payments.controller';
import { PaymentsService } from './payments/payments.service';
import { PeopleController } from './people/people.controller';
import { PeopleService } from './people/people.service';
import { ArrangementsController } from './presence/arrangements.controller';
import { ArrangementsService } from './presence/arrangements.service';
import { PresenceController } from './presence/presence.controller';
import { PresenceService } from './presence/presence.service';
import { PrincipalDelegationsController } from './principal-delegations/principal-delegations.controller';
import { PrincipalDelegationsService } from './principal-delegations/principal-delegations.service';
import { ProtocolEmergencyController } from './protocol/emergency.controller';
import { ProtocolEmergencyService } from './protocol/emergency.service';
import { ProtocolFilesService } from './protocol/files.service';
import { PecController } from './protocol/pec.controller';
import { PecService } from './protocol/pec.service';
import { createPecGateway } from './protocol/pec-gateway';
import { PreservationController } from './protocol/preservation.controller';
import { PreservationService } from './protocol/preservation.service';
import { createPreservationGateway } from './protocol/preservation-gateway';
import { ProtocolController } from './protocol/protocol.controller';
import { ProtocolService } from './protocol/protocol.service';
import { PushSubscriptionsController } from './push/push-subscriptions.controller';
import { PushSubscriptionsService } from './push/push-subscriptions.service';
import { RegisterController } from './register/register.controller';
import { RegisterService } from './register/register.service';
import { ResourcesController } from './resources/resources.controller';
import { ResourcesService } from './resources/resources.service';
import { RollCallsController } from './safety/roll-calls.controller';
import { RollCallsService } from './safety/roll-calls.service';
import { SafetyController } from './safety/safety.controller';
import { SafetyService } from './safety/safety.service';
import { SchoolContextGuard } from './school-context/school-context.guard';
import { SchoolSettingsController } from './school-settings/school-settings.controller';
import { SchoolSettingsService } from './school-settings/school-settings.service';
import { OutcomesController } from './scrutiny/outcomes.controller';
import { OutcomesService } from './scrutiny/outcomes.service';
import { ReportCardReceiptsController } from './scrutiny/report-card-receipts.controller';
import { ReportCardReceiptsService } from './scrutiny/report-card-receipts.service';
import { ScrutinyController } from './scrutiny/scrutiny.controller';
import { ScrutinyService } from './scrutiny/scrutiny.service';
import { SecretariatController } from './secretariat/secretariat.controller';
import { SecretariatService } from './secretariat/secretariat.service';
import { MemberAccountController, MySessionsController } from './sessions/sessions.controller';
import { SessionsService } from './sessions/sessions.service';
import { StaffAttendanceController } from './staff-attendance/staff-attendance.controller';
import { StaffAttendanceService } from './staff-attendance/staff-attendance.service';
import { MadController, MadPublicController } from './staff-hiring/mad.controller';
import { MadService } from './staff-hiring/mad.service';
import { MadPublicService } from './staff-hiring/mad-public.service';
import { StaffHiringController } from './staff-hiring/staff-hiring.controller';
import { StaffHiringService } from './staff-hiring/staff-hiring.service';
import { ExtraHoursController } from './staff-records/extra-hours.controller';
import { ExtraHoursService } from './staff-records/extra-hours.service';
import { StaffCertificatesController } from './staff-records/staff-certificates.controller';
import { StaffCertificatesService } from './staff-records/staff-certificates.service';
import { StaffRecordsController } from './staff-records/staff-records.controller';
import { StaffRecordsService } from './staff-records/staff-records.service';
import { StaffRequestsController } from './staff-requests/staff-requests.controller';
import { StaffRequestsService } from './staff-requests/staff-requests.service';
import { StatisticsController } from './statistics/statistics.controller';
import { StatisticsService } from './statistics/statistics.service';
import { createStorage } from './storage/storage';
import { createVirusScanner } from './storage/virus-scanner';
import { StructureController } from './structure/structure.controller';
import { StructureService } from './structure/structure.service';
import { StudentAthletesController } from './student-athletes/student-athletes.controller';
import { StudentAthletesService } from './student-athletes/student-athletes.service';
import { PlanCycleController } from './student-plans/plan-cycle.controller';
import { PlanCycleService } from './student-plans/plan-cycle.service';
import { PlanSignaturesController } from './student-plans/plan-signatures.controller';
import { PlanSignaturesService } from './student-plans/plan-signatures.service';
import { StudentPlansController } from './student-plans/student-plans.controller';
import { StudentPlansService } from './student-plans/student-plans.service';
import { StudentAnnualMinutesController } from './students/annual-minutes.controller';
import { StudentAnnualMinutesService } from './students/annual-minutes.service';
import { StudentOverviewService } from './students/student-overview.service';
import { StudentsController } from './students/students.controller';
import { SubjectAbsencesController } from './subject-absences/subject-absences.controller';
import { SubjectAbsencesService } from './subject-absences/subject-absences.service';
import { SubstitutionsController } from './substitutions/substitutions.controller';
import { SubstitutionsService } from './substitutions/substitutions.service';
import { RecoveryOptOutController } from './support/recovery-opt-out.controller';
import { RecoveryOptOutService } from './support/recovery-opt-out.service';
import { SupportController } from './support/support.controller';
import { SupportService } from './support/support.service';
import { PublicTextbooksController } from './textbooks/public-textbooks.controller';
import { PublicTextbooksService } from './textbooks/public-textbooks.service';
import { TextbookLoansController } from './textbooks/textbook-loans.controller';
import { TextbookLoansService } from './textbooks/textbook-loans.service';
import { TextbooksController } from './textbooks/textbooks.controller';
import { TextbooksService } from './textbooks/textbooks.service';
import { TimetableController } from './timetable/timetable.controller';
import { TimetableService } from './timetable/timetable.service';
import { TimetableDraftsService } from './timetable-planning/drafts.service';
import { TimetablePlanningController } from './timetable-planning/timetable-planning.controller';
import { TimetablePlanningService } from './timetable-planning/timetable-planning.service';
import { TimetableWishesService } from './timetable-planning/wishes.service';
import { TodayController } from './today/today.controller';
import { TodayService } from './today/today.service';
import { ToolsController } from './tools/tools.controller';
import { ToolsService } from './tools/tools.service';
import { TripCommitmentsController } from './trips/trip-commitments.controller';
import { TripCommitmentsService } from './trips/trip-commitments.service';
import { TripsController } from './trips/trips.controller';
import { TripsService } from './trips/trips.service';

@Module({})
export class AppModule implements OnApplicationShutdown {
  private static handles: DatabaseHandle[] = [];

  /** Two connections on purpose: school data under RLS, and sign-in (docs/architecture.md). */
  static forRoot(
    config: AppConfig,
    logger: JsonLogger = new JsonLogger(config.LOG_LEVEL),
  ): DynamicModule {
    const app = createDatabase(config.DATABASE_URL);
    const authDb = createDatabase(config.AUTH_DATABASE_URL);
    AppModule.handles = [app, authDb];
    return {
      module: AppModule,
      controllers: [
        HealthController,
        MeController,
        InvitationsController,
        StructureController,
        PeopleController,
        RegisterController,
        ApiClientsController,
        OAuthController,
        ClientApiController,
        ClientCoverController,
        GradeProposalsController,
        StudentsController,
        StudentAnnualMinutesController,
        SubjectAbsencesController,
        TodayController,
        AgendaController,
        CommunicationsController,
        MeetingsController,
        TimetableController,
        ScrutinyController,
        StudentPlansController,
        SubstitutionsController,
        PresenceController,
        ArrangementsController,
        ClassEventsController,
        DisciplineController,
        DisciplinePaperController,
        MandatoryHoursController,
        SafetyController,
        RollCallsController,
        PaperRegisterController,
        CalendarController,
        OutcomesController,
        ReportCardReceiptsController,
        SupportController,
        RecoveryOptOutController,
        FamiliesController,
        FamilyRequestsController,
        ConsentsController,
        ConsentPaperController,
        TripsController,
        TripCommitmentsController,
        CoverController,
        CoverSheetController,
        AvailabilityTypesController,
        NoteCategoriesController,
        MessagesController,
        NotificationsController,
        PushSubscriptionsController,
        SchoolNotificationDefaultsController,
        AttachmentsController,
        DeliveryCampaignsController,
        DocumentsController,
        DocumentTemplatesController,
        DrawerController,
        LessonDecksController,
        DocumentSourcesController,
        BodiesController,
        MeetingConnectionsController,
        CollegialSignaturesController,
        SecretariatController,
        StatisticsController,
        ResourcesController,
        TextbooksController,
        TextbookLoansController,
        PublicTextbooksController,
        CompetencesController,
        CircularsController,
        CircularPaperController,
        PlanCycleController,
        StudentAthletesController,
        PlanSignaturesController,
        DeliberationsController,
        ProtocolController,
        ProtocolEmergencyController,
        PecController,
        PreservationController,
        AlboController,
        PublicPagesController,
        CoverSheetPublicController,
        AccessibilityPublicController,
        AccessibilityController,
        ToolsController,
        MadPublicController,
        MadController,
        StaffRequestsController,
        StaffAttendanceController,
        PrincipalDelegationsController,
        PaymentsController,
        SchoolSettingsController,
        LevelRulesController,
        GradeJudgementsController,
        OfficeController,
        OrganizationController,
        CompensationController,
        TimetablePlanningController,
        AppointmentsController,
        AuditLogController,
        StaffHiringController,
        StaffRecordsController,
        StaffCertificatesController,
        ExtraHoursController,
        PaymentCallbackController,
        MySessionsController,
        MemberAccountController,
      ],
      providers: [
        { provide: APP_CONFIG, useValue: config },
        { provide: DATABASE, useValue: app.db },
        { provide: AUTH_DATABASE, useValue: authDb.db },
        { provide: LOGGER, useValue: logger },
        {
          provide: AUTH,
          useValue: createAuth(config, authDb.db, logger, { onAuthEvent: authAuditWriter(app.db) }),
        },
        { provide: APP_FILTER, useClass: ApiExceptionFilter },
        { provide: STORAGE, useValue: createStorage(config) },
        { provide: VIRUS_SCANNER, useValue: createVirusScanner(config) },
        { provide: PEC_GATEWAY, useValue: createPecGateway(config) },
        PecService,
        { provide: PRESERVATION_GATEWAY, useValue: createPreservationGateway(config) },
        PreservationService,
        { provide: PAYMENT_GATEWAY, useValue: createPaymentGateway(config) },
        SchoolContextGuard,
        SessionsService,
        ClientTokenGuard,
        ClientActions,
        ApiClientsService,
        OAuthService,
        ClientApiService,
        ClientCoverService,
        ClientTimetableService,
        GradeProposalsService,
        SchoolActions,
        StructureService,
        PeopleService,
        InvitationsService,
        RegisterService,
        StudentOverviewService,
        StudentAnnualMinutesService,
        SubjectAbsencesService,
        TodayService,
        AgendaService,
        CommunicationsService,
        MeetingsService,
        TimetableService,
        ScrutinyService,
        StudentPlansService,
        SubstitutionsService,
        PresenceService,
        ArrangementsService,
        ClassEventsService,
        DisciplineService,
        DisciplinePaperService,
        MandatoryHoursService,
        SafetyService,
        RollCallsService,
        PaperRegisterService,
        CalendarService,
        OutcomesService,
        ReportCardReceiptsService,
        SupportService,
        RecoveryOptOutService,
        FamiliesService,
        FamilyRequestsService,
        ConsentsService,
        ConsentPaperService,
        TripsService,
        TripCommitmentsService,
        CoverService,
        CoverSheetService,
        AccessibilityService,
        ToolsService,
        AvailabilityTypesService,
        NoteCategoriesService,
        MessagesService,
        NotificationsService,
        PushSubscriptionsService,
        SchoolNotificationDefaultsService,
        AttachmentsService,
        DeliveryCampaignsService,
        DocumentsService,
        DocumentTemplatesService,
        DrawerService,
        LessonDecksService,
        DocumentSourcesService,
        BodiesService,
        MeetingConnectionsService,
        CollegialSignaturesService,
        SecretariatService,
        StatisticsService,
        ResourcesService,
        TextbooksService,
        TextbookLoansService,
        PublicTextbooksService,
        CompetencesService,
        CircularsService,
        CircularPaperService,
        PlanCycleService,
        StudentAthletesService,
        PlanSignaturesService,
        DeliberationsService,
        ProtocolService,
        AlboService,
        TransparencyService,
        PublicPagesService,
        MadPublicService,
        MadService,
        StaffRequestsService,
        StaffAttendanceService,
        PrincipalDelegationsService,
        PaymentsService,
        SchoolSettingsService,
        LevelRulesService,
        GradeJudgementsService,
        OfficeService,
        OrganizationService,
        CompensationService,
        TimetablePlanningService,
        TimetableDraftsService,
        TimetableWishesService,
        AppointmentsService,
        AuditLogService,
        ReportsService,
        StaffHiringService,
        StaffRecordsService,
        StaffCertificatesService,
        ExtraHoursService,
        ProtocolFilesService,
        ProtocolEmergencyService,
      ],
      exports: [AUTH],
    };
  }

  async onApplicationShutdown(): Promise<void> {
    await Promise.all(AppModule.handles.map((h) => h.close()));
  }
}
