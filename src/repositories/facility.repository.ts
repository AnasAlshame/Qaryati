import type { Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import {
  Facility,
  Village,
  initializeModels,
} from '../models';
import type { FacilityCategory } from '../models';

interface QueryOptions {
  transaction?: Transaction;
  lock?: Transaction['LOCK'][keyof Transaction['LOCK']];
}

interface FacilityPageOptions {
  offset: number;
  limit: number;
  category?: FacilityCategory;
}

export type CreateFacilityValues = Pick<
  Facility,
  | 'villageId'
  | 'nameAr'
  | 'nameEn'
  | 'category'
  | 'description'
  | 'addressAr'
  | 'contactPhone'
>;

export type UpdateFacilityValues = Partial<
  Pick<
    Facility,
    | 'nameAr'
    | 'nameEn'
    | 'category'
    | 'description'
    | 'addressAr'
    | 'contactPhone'
  >
>;

export class FacilityRepository {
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
    { offset, limit, category }: FacilityPageOptions,
  ) {
    this.initializeModels();

    return Facility.findAndCountAll({
      where: {
        villageId,
        ...(category ? { category } : {}),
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
    facilityId: string,
    options: QueryOptions = {},
  ) {
    this.initializeModels();

    return Facility.findByPk(facilityId, options);
  }

  createFacility(
    values: CreateFacilityValues,
    options: QueryOptions = {},
  ) {
    this.initializeModels();

    return Facility.create(values, options);
  }

  updateFacility(
    facility: Facility,
    values: UpdateFacilityValues,
    options: QueryOptions = {},
  ) {
    return facility.update(values, options);
  }

  deleteFacility(
    facility: Facility,
    options: QueryOptions = {},
  ) {
    return facility.destroy(options);
  }
}

export const facilityRepository = new FacilityRepository();
