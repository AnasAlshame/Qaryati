import type { Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import {
  EconomicActivity,
  Village,
  initializeModels,
} from '../models';
import type { EconomicSector } from '../models';

interface QueryOptions {
  transaction?: Transaction;
  lock?: Transaction['LOCK'][keyof Transaction['LOCK']];
}

interface PageOptions {
  offset: number;
  limit: number;
  sector?: EconomicSector;
}

export type CreateEconomicActivityValues =
  Pick<
    EconomicActivity,
    | 'villageId'
    | 'nameAr'
    | 'nameEn'
    | 'sector'
    | 'description'
  >;

export type UpdateEconomicActivityValues =
  Partial<
    Pick<
      EconomicActivity,
      | 'nameAr'
      | 'nameEn'
      | 'sector'
      | 'description'
    >
  >;

export class EconomicActivityRepository {
  private initializeModels(): void {
    initializeModels(sequelize);
  }

  findVillageById(
    villageId: string,
    options: QueryOptions = {},
  ) {
    this.initializeModels();

    return Village.findByPk(villageId, options);
  }

  findPageByVillage(
    villageId: string,
    { offset, limit, sector }: PageOptions,
  ) {
    this.initializeModels();

    return EconomicActivity.findAndCountAll({
      where: {
        villageId,
        ...(sector ? { sector } : {}),
      },
      offset,
      limit,
      order: [
        ['createdAt', 'DESC'],
        ['id', 'ASC'],
      ],
    });
  }

  findById(
    villageId: string,
    activityId: string,
    options: QueryOptions = {},
  ) {
    this.initializeModels();

    return EconomicActivity.findOne({
      where: {
        id: activityId,
        villageId,
      },
      ...options,
    });
  }

  createActivity(
    values: CreateEconomicActivityValues,
    options: QueryOptions = {},
  ) {
    this.initializeModels();

    return EconomicActivity.create(values, options);
  }

  updateActivity(
    activity: EconomicActivity,
    values: UpdateEconomicActivityValues,
    options: QueryOptions = {},
  ) {
    return activity.update(values, options);
  }

  deleteActivity(
    activity: EconomicActivity,
    options: QueryOptions = {},
  ) {
    return activity.destroy(options);
  }
}

export const economicActivityRepository =
  new EconomicActivityRepository();
