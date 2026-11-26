import { Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import type { NearbyPlaceValues } from '../interfaces/nearby-place.interface';
import { initializeModels, NearbyPlace, Village } from '../models';

interface QueryOptions {
  transaction?: Transaction;
  lock?: Transaction['LOCK'][keyof Transaction['LOCK']];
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