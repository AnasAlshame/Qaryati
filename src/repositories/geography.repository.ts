import { Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import type { GeographyValues } from '../interfaces/geography.interface';
import { Geography, Governorate, initializeModels, Village } from '../models';

interface QueryOptions {
  transaction?: Transaction;
  lock?: Transaction['LOCK'][keyof Transaction['LOCK']];
}

export class GeographyRepository {
  private initializeModels(): void {
    initializeModels(sequelize);
  }

  findVillageWithGovernorate(villageId: string, options: QueryOptions = {}) {
    this.initializeModels();
    return Village.findByPk(villageId, {
      include: [
        {
          model: Governorate,
          as: 'governorate',
          attributes: ['id', 'nameAr', 'nameEn'],
        },
      ],
      ...options,
    });
  }

  findByVillageId(villageId: string, options: QueryOptions = {}) {
    this.initializeModels();
    return Geography.findOne({ where: { villageId }, ...options });
  }

  createGeography(
    values: GeographyValues & { villageId: string },
    options: QueryOptions = {},
  ) {
    this.initializeModels();
    return Geography.create(values, options);
  }

  updateGeography(
    geography: Geography,
    values: GeographyValues,
    options: QueryOptions = {},
  ) {
    return geography.update(values, options);
  }
}

export const geographyRepository = new GeographyRepository();
