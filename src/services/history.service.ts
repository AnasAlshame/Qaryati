import type { Sequelize, Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import { ConflictError, NotFoundError } from '../errors/app-error';
import type { AuditActor } from '../interfaces/audit.interface';
import type {
  CreateHistoricalEventInput,
  CreateHistoryEntryInput,
  CreateOverviewInput,
  GetHistoryInput,
} from '../interfaces/history.interface';
import type { Pagination } from '../interfaces/pagination.interface';
import type { SourceReference } from '../interfaces/source-reference.interface';
import { HistoryRepository, historyRepository } from '../repositories/history.repository';
import { AuditService, auditService } from './audit.service';

interface PlainRecord<T> {
  get(options: { plain: true }): T;
}

interface OverviewPlain {
  id: string;
  villageId: string;
  revision: number;
  summary: string;
  sources: SourceReference[];
  createdAt: Date;
  updatedAt: Date;
}

interface EventPlain {
  id: string;
  villageId: string;
  title: string;
  description: string | null;
  startYear: number;
  startMonth: number | null;
  startDay: number | null;
  endYear: number | null;
  endMonth: number | null;
  endDay: number | null;
  isApproximate: boolean;
  certainty: string;
  sources: SourceReference[];
  createdAt: Date;
  updatedAt: Date;
}

export const serializeOverview = (overview: PlainRecord<OverviewPlain>) => {
  const plain = overview.get({ plain: true });
  return {
    entryType: 'OVERVIEW' as const,
    id: plain.id,
    villageId: plain.villageId,
    revision: plain.revision,
    summary: plain.summary,
    sources: plain.sources ?? [],
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
};

export const serializeEvent = (event: PlainRecord<EventPlain>) => {
  const plain = event.get({ plain: true });
  return {
    entryType: 'EVENT' as const,
    id: plain.id,
    villageId: plain.villageId,
    title: plain.title,
    description: plain.description,
    startDate: { year: plain.startYear, month: plain.startMonth, day: plain.startDay },
    endDate:
      plain.endYear === null
        ? null
        : { year: plain.endYear, month: plain.endMonth, day: plain.endDay },
    isApproximate: plain.isApproximate,
    certainty: plain.certainty,
    sources: plain.sources ?? [],
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
};

const isUniqueViolation = (error: unknown) =>
  (error as { name?: string } | null)?.name === 'SequelizeUniqueConstraintError';

export class HistoryService {
  constructor(
    private readonly repository: HistoryRepository = historyRepository,
    private readonly database: Pick<Sequelize, 'transaction'> = sequelize,
    private readonly audit: AuditService = auditService,
  ) {}

  /**
   * Each write and its audit record run in one transaction: if auditing fails, the
   * write is rolled back.
   */
  create(input: CreateHistoryEntryInput, actor: AuditActor) {
    return input.entryType === 'OVERVIEW'
      ? this.createOverviewRevision(input, actor)
      : this.createEvent(input, actor);
  }

  async getByVillage(villageId: string, options: GetHistoryInput) {
    await this.ensureVillageExists(villageId);
    const { page, limit } = options;
    const [overview, events] = await Promise.all([
      this.repository.findCurrentOverview(villageId),
      this.repository.findEventsPage(villageId, { offset: (page - 1) * limit, limit }),
    ]);

    const pagination: Pagination = {
      page,
      limit,
      totalItems: events.count,
      totalPages: Math.ceil(events.count / limit),
    };
    return {
      history: {
        villageId,
        overview: overview ? serializeOverview(overview) : null,
        events: events.rows.map(serializeEvent),
      },
      pagination,
    };
  }

  /**
   * Overviews are never overwritten. Each write appends a new revision, and the client
   * must name the revision it edited (`baseRevision`). If someone else published a newer
   * revision in the meantime, the write is rejected with 409 instead of discarding it.
   */
  private createOverviewRevision(input: CreateOverviewInput, actor: AuditActor) {
    return this.database.transaction(async (transaction) => {
      await this.ensureVillageExists(input.villageId, transaction);
      const current = await this.repository.findCurrentOverview(input.villageId, {
        transaction,
      });
      const currentRevision = current?.revision ?? null;
      const baseRevision = input.baseRevision ?? null;
      if (baseRevision !== currentRevision) {
        throw this.revisionConflict(currentRevision, baseRevision);
      }

      let created;
      try {
        created = await this.repository.createOverview(
          {
            villageId: input.villageId,
            revision: (currentRevision ?? 0) + 1,
            summary: input.summary,
            sources: input.sources ?? [],
          },
          { transaction },
        );
      } catch (error) {
        // A concurrent writer committed the same revision number first.
        if (isUniqueViolation(error)) throw this.revisionConflict(currentRevision, baseRevision);
        throw error;
      }

      const overview = serializeOverview(created);
      await this.audit.record(
        {
          actor,
          action: 'CREATE',
          entityType: 'HistoricalOverview',
          entityId: overview.id,
          villageId: input.villageId,
          before: null,
          after: { ...overview, supersedesRevision: currentRevision },
        },
        transaction,
      );
      return overview;
    });
  }

  private createEvent(input: CreateHistoricalEventInput, actor: AuditActor) {
    return this.database.transaction(async (transaction) => {
      await this.ensureVillageExists(input.villageId, transaction);
      const duplicate = await this.repository.findDuplicateEvent(
        input.villageId,
        input.title,
        input.startDate,
        { transaction },
      );
      if (duplicate) {
        throw new ConflictError(
          'An event with this title and start date already exists for the village',
          'HISTORICAL_EVENT_ALREADY_EXISTS',
          { existingEventId: duplicate.id },
        );
      }

      const created = await this.repository.createEvent(
        {
          villageId: input.villageId,
          title: input.title,
          description: input.description ?? null,
          startYear: input.startDate.year,
          startMonth: input.startDate.month ?? null,
          startDay: input.startDate.day ?? null,
          endYear: input.endDate?.year ?? null,
          endMonth: input.endDate?.month ?? null,
          endDay: input.endDate?.day ?? null,
          isApproximate: input.isApproximate ?? false,
          certainty: input.certainty ?? 'PROBABLE',
          sources: input.sources ?? [],
        },
        { transaction },
      );

      const event = serializeEvent(created);
      await this.audit.record(
        {
          actor,
          action: 'CREATE',
          entityType: 'HistoricalEvent',
          entityId: event.id,
          villageId: input.villageId,
          before: null,
          after: event,
        },
        transaction,
      );
      return event;
    });
  }

  private revisionConflict(currentRevision: number | null, baseRevision: number | null) {
    return new ConflictError(
      'The historical overview has changed since the base revision; review the current revision and retry',
      'OVERVIEW_REVISION_CONFLICT',
      { currentRevision, baseRevision },
    );
  }

  private async ensureVillageExists(villageId: string, transaction?: Transaction) {
    // KEY SHARE blocks a concurrent village delete until this transaction finishes.
    const village = await this.repository.findVillageById(
      villageId,
      transaction ? { transaction, lock: transaction.LOCK.KEY_SHARE } : {},
    );
    if (!village) throw new NotFoundError('Village not found', 'VILLAGE_NOT_FOUND');
  }
}

export const historyService = new HistoryService();
