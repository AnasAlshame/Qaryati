
import { Sequelize, Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import { NotFoundError } from '../errors/app-error';
import type {
  CreateNearbyPlaceInput,
  NearbyPlaceValues,
} from '../interfaces/nearby-place.interface';
import type { NearbyPlace } from '../models/nearby-place.model';
import {
  NearbyPlaceRepository,
  nearbyPlaceRepository,
} from '../repositories/nearby-place.repository';

export class NearbyPlaceService {
  constructor(
    private readonly repository: NearbyPlaceRepository = nearbyPlaceRepository,
    private readonly database: Sequelize = sequelize,
  ) {}

  private async validateRelatedVillage(
    villageId: string,
    relatedVillageId: string | null,
    transaction: Transaction,
  ): Promise<void> {
    if (!relatedVillageId) return;

    if (relatedVillageId === villageId) {
      throw new NotFoundError(
        'A village cannot be related to itself',
        'INVALID_RELATED_VILLAGE',
      );
    }

    const relatedVillage = await this.repository.findVillageById(
      relatedVillageId,
      { transaction },
    );

    if (!relatedVillage) {
      throw new NotFoundError(
        'Related village not found',
        'RELATED_VILLAGE_NOT_FOUND',
      );
    }
  }

  private serialize(nearbyPlace: NearbyPlace) {
    return nearbyPlace.get({ plain: true });
  }

  async getByVillageId(villageId: string) {
    const village = await this.repository.findVillageById(villageId);

    if (!village) {
      throw new NotFoundError('Village not found', 'VILLAGE_NOT_FOUND');
    }

    const places = await this.repository.findByVillageId(villageId);

    return places.map((place) => this.serialize(place));
  }

  async create(villageId: string, input: CreateNearbyPlaceInput) {
    return this.database.transaction(
      { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
      async (transaction) => {
        const village = await this.repository.findVillageById(villageId, {
          transaction,
        });

        if (!village) {
          throw new NotFoundError('Village not found', 'VILLAGE_NOT_FOUND');
        }

        const relatedVillageId = input.relatedVillageId ?? null;

        await this.validateRelatedVillage(
          villageId,
          relatedVillageId,
          transaction,
        );

        const values: NearbyPlaceValues = {
          villageId,
          relatedVillageId,
          name: input.name.trim(),
          type: input.type,
          distanceKm: input.distanceKm ?? null,
          source: 'MANUAL',
        };

        const saved = await this.repository.createNearbyPlace(values, {
          transaction,
        });

        return this.serialize(saved);
      },
    );
  }

  async update(
    villageId: string,
    placeId: string,
    input: Partial<CreateNearbyPlaceInput>,
  ) {
    return this.database.transaction(
      { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
      async (transaction) => {
        const village = await this.repository.findVillageById(villageId, {
          transaction,
        });

        if (!village) {
          throw new NotFoundError('Village not found', 'VILLAGE_NOT_FOUND');
        }

        const place = await this.repository.findById(placeId, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });

        if (!place || place.villageId !== villageId) {
          throw new NotFoundError(
            'Nearby place not found for this village',
            'NEARBY_PLACE_NOT_FOUND',
          );
        }

        const relatedVillageId =
          input.relatedVillageId === undefined
            ? place.relatedVillageId
            : input.relatedVillageId;

        await this.validateRelatedVillage(
          villageId,
          relatedVillageId,
          transaction,
        );

        const values: Partial<NearbyPlaceValues> = {};

        if (input.name !== undefined) values.name = input.name.trim();
        if (input.type !== undefined) values.type = input.type;

        if (input.distanceKm !== undefined) {
          values.distanceKm = input.distanceKm;
        }

        if (input.relatedVillageId !== undefined) {
          values.relatedVillageId = input.relatedVillageId;
        }

        values.source = 'MANUAL';

        const updated = await this.repository.updateNearbyPlace(
          place,
          values,
          { transaction },
        );

        return this.serialize(updated);
      },
    );
  }

  async delete(villageId: string, placeId: string) {
    return this.database.transaction(async (transaction) => {
      const place = await this.repository.findById(placeId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!place || place.villageId !== villageId) {
        throw new NotFoundError(
          'Nearby place not found for this village',
          'NEARBY_PLACE_NOT_FOUND',
        );
      }

      await this.repository.deleteNearbyPlace(place, { transaction });

      return { deleted: true };
    });
  }
}

export const nearbyPlaceService = new NearbyPlaceService();
