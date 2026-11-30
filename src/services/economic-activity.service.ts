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
  ) {}

  private async assertVillageExists(villageId: string): Promise<void> {
    const village = await this.repository.findVillageById(villageId);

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
  ): Promise<EconomicActivity> {
    const activity = await this.repository.findById(
      villageId,
      activityId,
    );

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
  ) {
    await this.assertVillageExists(villageId);

    const activity = await this.repository.createActivity({
      villageId,
      nameAr: input.nameAr,
      nameEn: input.nameEn ?? null,
      sector: input.sector,
      description: input.description ?? null,
    });

    return serializeActivity(activity);
  }

  async update(
    villageId: string,
    activityId: string,
    input: UpdateEconomicActivityInput,
  ) {
    await this.assertVillageExists(villageId);

    const activity = await this.findActivityOrThrow(
      villageId,
      activityId,
    );

    const updated = await this.repository.updateActivity(
      activity,
      input,
    );

    return serializeActivity(updated);
  }

  async delete(
    villageId: string,
    activityId: string,
  ): Promise<void> {
    await this.assertVillageExists(villageId);

    const activity = await this.findActivityOrThrow(
      villageId,
      activityId,
    );

    await this.repository.deleteActivity(activity);
  }
}

export const economicActivityService =
  new EconomicActivityService();
