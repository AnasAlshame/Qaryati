import { col, fn, Op, Transaction, where } from 'sequelize';
import { sequelize } from '../config/database';
import type { HeritageCategory } from '../interfaces/heritage.interface';
import type { SourceReference } from '../interfaces/source-reference.interface';
import { HeritageItem, initializeModels, Village } from '../models';

interface QueryOptions {
  transaction?: Transaction;
  lock?: Transaction['LOCK'][keyof Transaction['LOCK']];
}

export class HeritageRepository {
  private initializeModels(): void {
    initializeModels(sequelize);
  }

  findVillageById(id: string, options: QueryOptions = {}) {
    this.initializeModels();
    return Village.findByPk(id, { attributes: ['id'], ...options });
  }

  findDuplicate(
    villageId: string,
    category: HeritageCategory,
    name: string,
    options: QueryOptions = {},
  ) {
    this.initializeModels();
    return HeritageItem.findOne({
      where: {
        villageId,
        category,
        [Op.and]: where(fn('lower', col('name')), name.toLowerCase()),
      },
      transaction: options.transaction,
    });
  }

  create(
    values: {
      villageId: string;
      category: HeritageCategory;
      name: string;
      description: string | null;
      sources: SourceReference[];
    },
    options: QueryOptions = {},
  ) {
    this.initializeModels();
    return HeritageItem.create(values, options);
  }

  findPage(
    villageId: string,
    page: { offset: number; limit: number; category?: HeritageCategory },
  ) {
    this.initializeModels();
    return HeritageItem.findAndCountAll({
      where: page.category ? { villageId, category: page.category } : { villageId },
      order: [
        ['category', 'ASC'],
        ['name', 'ASC'],
        ['id', 'ASC'],
      ],
      offset: page.offset,
      limit: page.limit,
    });
  }
}

export const heritageRepository = new HeritageRepository();
