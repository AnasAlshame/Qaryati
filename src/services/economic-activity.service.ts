import type { Sequelize, Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import type { AuditActor } from '../interfaces/audit.interface';
import { AuditService, auditService } from './audit.service';
import { NotFoundError } from '../errors/app-error';
import { EconomicActivity } from '../models';
import type { EconomicSector } from '../models';
import {
  EconomicActivityRepository,
  economicActivityRepository,
} from '../repositories/economic-activity.repository';

export interface CreateEconomicActivityInput {
  nameAr: string;
  nameEn?: string | null;
  sector: EconomicSector;
  description?: string | null;
}

export type UpdateEconomicActivityInput =
  Partial<CreateEconomicActivityInput>;

export interface ListEconomicActivitiesInput {
  page: number;
  limit: number;
  sector?: EconomicSector;
}

const serializeActivity = (activity: EconomicActivity) => ({
  id: activity.id,
  villageId: activity.villageId,
  nameAr: activity.nameAr,
  nameEn: activity.nameEn,
  sector: activity.sector,
  description: activity.description,
  createdAt: activity.createdAt,
  updatedAt: activity.updatedAt,
});

export class EconomicActivityService {
  constructor(
    private readonly repository: EconomicActivityRepository =
      economicActivityRepository,
    private readonly audit: AuditService = auditService,
    private readonly database: Sequelize = sequelize,
  ) {}

  private async assertVillageExists(
    villageId: string,
    transaction?: Transaction,
  ): Promise<void> {
    const village = transaction
      ? await this.repository.findVillageById(villageId, { transaction })
      : await this.repository.findVillageById(villageId);

    if (!village) {
      throw new NotFoundError(
        'Village not found',
        'VILLAGE_NOT_FOUND',
      );
    }
  }

  private async findActivityOrThrow(
    villageId: string,
    activityId: string,
    transaction?: Transaction,
  ): Promise<EconomicActivity> {
    const activity = transaction
      ? await this.repository.findById(villageId, activityId, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        })
      : await this.repository.findById(villageId, activityId);

    if (!activity) {
      throw new NotFoundError(
        'Economic activity not found',
        'ECONOMIC_ACTIVITY_NOT_FOUND',
      );
    }

    return activity;
  }

  async list(
    villageId: string,
    options: ListEconomicActivitiesInput,
  ) {
    await this.assertVillageExists(villageId);

    const { page, limit, sector } = options;
    const offset = (page - 1) * limit;

    const { rows, count } =
      await this.repository.findPageByVillage(
        villageId,
        { offset, limit, ...(sector ? { sector } : {}) },
      );

    return {
      economicActivities: rows.map(serializeActivity),
      pagination: {
        page,
        limit,
        totalItems: count,
        totalPages: Math.ceil(count / limit),
      },
    };
  }

  async getById(villageId: string, activityId: string) {
    await this.assertVillageExists(villageId);

    const activity = await this.findActivityOrThrow(
      villageId,
      activityId,
    );

    return serializeActivity(activity);
  }

  async create(
    villageId: string,
    input: CreateEconomicActivityInput,
    actor: AuditActor,
  ) {
    return this.database.transaction(async (transaction) => {
      await this.assertVillageExists(villageId, transaction);

      const activity = await this.repository.createActivity(
        {
          villageId,
          nameAr: input.nameAr,
          nameEn: input.nameEn ?? null,
          sector: input.sector,
          description: input.description ?? null,
        },
        { transaction },
      );
      const after = serializeActivity(activity);
      await this.audit.record(
        { actor, action: 'CREATE', entityType: 'EconomicActivity', entityId: activity.id, villageId, after },
        transaction,
      );
      return after;
    });
  }

  async update(
    villageId: string,
    activityId: string,
    input: UpdateEconomicActivityInput,
    actor: AuditActor,
  ) {
    return this.database.transaction(async (transaction) => {
      await this.assertVillageExists(villageId, transaction);
      const activity = await this.findActivityOrThrow(villageId, activityId, transaction);
      const before = serializeActivity(activity);

      const updated = await this.repository.updateActivity(activity, input, { transaction });
      const after = serializeActivity(updated);
      await this.audit.record(
        { actor, action: 'UPDATE', entityType: 'EconomicActivity', entityId: activityId, villageId, before, after },
        transaction,
      );
      return after;
    });
  }

  async delete(
    villageId: string,
    activityId: string,
    actor: AuditActor,
  ): Promise<void> {
    await this.database.transaction(async (transaction) => {
      await this.assertVillageExists(villageId, transaction);
      const activity = await this.findActivityOrThrow(villageId, activityId, transaction);
      const before = serializeActivity(activity);

      await this.repository.deleteActivity(activity, { transaction });
      await this.audit.record(
        { actor, action: 'DELETE', entityType: 'EconomicActivity', entityId: activityId, villageId, before },
        transaction,
      );
    });
  }
}

export const economicActivityService =
  new EconomicActivityService();
