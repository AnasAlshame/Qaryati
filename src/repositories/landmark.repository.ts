import { col, fn, Op, Transaction, where } from 'sequelize';
import { sequelize } from '../config/database';
import type { LandmarkType } from '../interfaces/landmark.interface';
import type { SourceReference } from '../interfaces/source-reference.interface';
import { initializeModels, Landmark, Village } from '../models';

interface QueryOptions {
  transaction?: Transaction;
  lock?: Transaction['LOCK'][keyof Transaction['LOCK']];
}

export class LandmarkRepository {
  private initializeModels(): void {
    initializeModels(sequelize);
  }

  findVillageById(id: string, options: QueryOptions = {}) {
    this.initializeModels();
    return Village.findByPk(id, { attributes: ['id'], ...options });
  }

  findDuplicate(villageId: string, type: LandmarkType, name: string, options: QueryOptions = {}) {
    this.initializeModels();
    return Landmark.findOne({
      where: {
        villageId,
        type,
        [Op.and]: where(fn('lower', col('name')), name.toLowerCase()),
      },
      transaction: options.transaction,
    });
  }

  create(
    values: {
      villageId: string;
      type: LandmarkType;
      name: string;
      description: string | null;
      historicalPeriod: string | null;
      latitude: number | null;
      longitude: number | null;
      sources: SourceReference[];
    },
    options: QueryOptions = {},
  ) {
    this.initializeModels();
    return Landmark.create(values, options);
  }

  findPage(villageId: string, page: { offset: number; limit: number; type?: LandmarkType }) {
    this.initializeModels();
    return Landmark.findAndCountAll({
      where: page.type ? { villageId, type: page.type } : { villageId },
      order: [
        ['type', 'ASC'],
        ['name', 'ASC'],
        ['id', 'ASC'],
      ],
      offset: page.offset,
      limit: page.limit,
    });
  }
}

export const landmarkRepository = new LandmarkRepository();
