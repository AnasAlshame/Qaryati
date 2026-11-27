import { col, fn, Op, Transaction, where } from 'sequelize';
import { sequelize } from '../config/database';
import type { NearbyPlaceValues } from '../interfaces/nearby-place.interface';
import { initializeModels, NearbyPlace, Village } from '../models';
import type { NearbyPlaceType } from '../models/nearby-place.model';

interface QueryOptions {
  transaction?: Transaction;
  lock?: Transaction['LOCK'][keyof Transaction['LOCK']];
}

interface DuplicateOptions extends QueryOptions {
  excludeId?: string;
}

export class NearbyPlaceRepository {
  private initializeModels(): void {
    initializeModels(sequelize);
  }

  findVillageById(villageId: string, options: QueryOptions = {}) {
    this.initializeModels();
    return Village.findByPk(villageId, options);
  }

  findById(id: string, options: QueryOptions = {}) {
    this.initializeModels();
    return NearbyPlace.findByPk(id, options);
  }

  findByVillageId(villageId: string, options: QueryOptions = {}) {
    this.initializeModels();
    return NearbyPlace.findAll({
      where: { villageId },
      order: [['name', 'ASC'], ['id', 'ASC']],
      ...options,
    });
  }

  // Mirrors the DB unique index: (village_id, lower(name), type).
  findDuplicate(
    villageId: string,
    name: string,
    type: NearbyPlaceType,
    options: DuplicateOptions = {},
  ) {
    this.initializeModels();
    return NearbyPlace.findOne({
      where: {
        villageId,
        type,
        [Op.and]: where(fn('lower', col('name')), name.toLowerCase()),
        ...(options.excludeId ? { id: { [Op.ne]: options.excludeId } } : {}),
      },
      transaction: options.transaction,
    });
  }

  createNearbyPlace(
    values: NearbyPlaceValues,
    options: QueryOptions = {},
  ) {
    this.initializeModels();
    return NearbyPlace.create(values, options);
  }

  updateNearbyPlace(
    nearbyPlace: NearbyPlace,
    values: Partial<NearbyPlaceValues>,
    options: QueryOptions = {},
  ) {
    return nearbyPlace.update(values, options);
  }

  deleteNearbyPlace(
    nearbyPlace: NearbyPlace,
    options: QueryOptions = {},
  ) {
    return nearbyPlace.destroy(options);
  }
}

export const nearbyPlaceRepository = new NearbyPlaceRepository();