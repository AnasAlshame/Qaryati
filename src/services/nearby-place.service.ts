import { Sequelize, Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import {
  ConflictError,
  NotFoundError,
  RequestValidationError,
} from '../errors/app-error';
import type { AuditActor } from '../interfaces/audit.interface';
import type {
  CreateNearbyPlaceInput,
  NearbyPlaceValues,
} from '../interfaces/nearby-place.interface';
import type { NearbyPlace, NearbyPlaceType } from '../models/nearby-place.model';
import {
  NearbyPlaceRepository,
  nearbyPlaceRepository,
} from '../repositories/nearby-place.repository';
import { AuditService, auditService } from './audit.service';

export class NearbyPlaceService {
  constructor(
    private readonly repository: NearbyPlaceRepository = nearbyPlaceRepository,
    private readonly database: Sequelize = sequelize,
    private readonly audit: AuditService = auditService,
  ) {}

  private async validateRelatedVillage(
    villageId: string,
    relatedVillageId: string | null,
    type: NearbyPlaceType,
    transaction: Transaction,
  ): Promise<void> {
    if (!relatedVillageId) return;

    // Consistency rule: a link to a stored village only makes sense for VILLAGE places.
    if (type !== 'VILLAGE') {
      throw new RequestValidationError('Request validation failed', [
        {
          path: 'body.relatedVillageId',
          message: 'relatedVillageId is only allowed when type is VILLAGE',
        },
      ]);
    }

    if (relatedVillageId === villageId) {
      throw new RequestValidationError('Request validation failed', [
        {
          path: 'body.relatedVillageId',
          message: 'A village cannot be related to itself',
        },
      ]);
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

  private async ensureNoDuplicate(
    villageId: string,
    name: string,
    type: NearbyPlaceType,
    excludeId: string | undefined,
    transaction: Transaction,
  ): Promise<void> {
    const duplicate = await this.repository.findDuplicate(villageId, name, type, {
      excludeId,
      transaction,
    });

    if (duplicate) {
      throw new ConflictError(
        'A nearby place with this name and type already exists for the village',
        'NEARBY_PLACE_ALREADY_EXISTS',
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

  async create(villageId: string, input: CreateNearbyPlaceInput, actor: AuditActor) {
    return this.database.transaction(
      { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
      async (transaction) => {
        const village = await this.repository.findVillageById(villageId, {
          transaction,
        });

        if (!village) {
          throw new NotFoundError('Village not found', 'VILLAGE_NOT_FOUND');
        }

        const name = input.name.trim();
        const relatedVillageId = input.relatedVillageId ?? null;

        await this.validateRelatedVillage(
          villageId,
          relatedVillageId,
          input.type,
          transaction,
        );
        await this.ensureNoDuplicate(
          villageId,
          name,
          input.type,
          undefined,
          transaction,
        );

        const values: NearbyPlaceValues = {
          villageId,
          relatedVillageId,
          name,
          type: input.type,
          distanceKm: input.distanceKm ?? null,
          source: 'MANUAL',
        };

        const saved = await this.repository.createNearbyPlace(values, {
          transaction,
        });
        const after = this.serialize(saved);
        await this.audit.record(
          { actor, action: 'CREATE', entityType: 'NearbyPlace', entityId: saved.id, villageId, after },
          transaction,
        );

        return after;
      },
    );
  }

  async update(
    villageId: string,
    placeId: string,
    input: Partial<CreateNearbyPlaceInput>,
    actor: AuditActor,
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

        const before = this.serialize(place);
        // Validate the final state of the record, not just the changed fields.
        const targetName =
          input.name !== undefined ? input.name.trim() : place.name;
        const targetType = input.type ?? place.type;
        const relatedVillageId =
          input.relatedVillageId === undefined
            ? place.relatedVillageId
            : input.relatedVillageId;

        await this.validateRelatedVillage(
          villageId,
          relatedVillageId,
          targetType,
          transaction,
        );
        await this.ensureNoDuplicate(
          villageId,
          targetName,
          targetType,
          placeId,
          transaction,
        );

        const values: Partial<NearbyPlaceValues> = {};

        if (input.name !== undefined) values.name = targetName;
        if (input.type !== undefined) values.type = input.type;

        if (input.distanceKm !== undefined) {
          values.distanceKm = input.distanceKm;
        }

        if (input.relatedVillageId !== undefined) {
          values.relatedVillageId = input.relatedVillageId;
        }

        // Design decision (document in an ADR): a manual edit marks the record as
        // MANUAL, so it is not later overwritten by the external provider.
        values.source = 'MANUAL';

        const updated = await this.repository.updateNearbyPlace(
          place,
          values,
          { transaction },
        );
        const after = this.serialize(updated);
        await this.audit.record(
          { actor, action: 'UPDATE', entityType: 'NearbyPlace', entityId: placeId, villageId, before, after },
          transaction,
        );

        return after;
      },
    );
  }

  async delete(villageId: string, placeId: string, actor: AuditActor): Promise<void> {
    await this.database.transaction(async (transaction) => {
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

      const before = this.serialize(place);
      await this.repository.deleteNearbyPlace(place, { transaction });
      await this.audit.record(
        { actor, action: 'DELETE', entityType: 'NearbyPlace', entityId: placeId, villageId, before },
        transaction,
      );
    });
  }
}

export const nearbyPlaceService = new NearbyPlaceService();