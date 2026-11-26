import { Sequelize, Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import { NotFoundError } from '../errors/app-error';
import type {
  GeographyValues,
  UpsertGeographyInput,
} from '../interfaces/geography.interface';
import type { Governorate } from '../models';
import type { CoordinateSource } from '../models/geography.model';
import {
  GeographyRepository,
  geographyRepository,
} from '../repositories/geography.repository';

interface GeographyPlain {
  id: string;
  villageId: string;
  latitude: number;
  longitude: number;
  locationDescription: string | null;
  elevationMeters: number | null;
  areaKm2: number | null;
  coordinatesSource: CoordinateSource;
  createdAt: Date;
  updatedAt: Date;
}

interface GeographyLike {
  get(options: { plain: true }): GeographyPlain;
}

export const serializeGeography = (
  geography: GeographyLike,
  governorate?: Pick<Governorate, 'id' | 'nameAr' | 'nameEn'>,
) => {
  const plain = geography.get({ plain: true });
  return {
    villageId: plain.villageId,
    latitude: plain.latitude,
    longitude: plain.longitude,
    locationDescription: plain.locationDescription,
    elevationMeters: plain.elevationMeters,
    areaKm2: plain.areaKm2,
    coordinatesSource: plain.coordinatesSource,
    // The governorate belongs to the village; it is read from there, not duplicated.
    governorate: governorate
      ? { id: governorate.id, nameAr: governorate.nameAr, nameEn: governorate.nameEn }
      : null,
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
};

export class GeographyService {
  constructor(
    private readonly repository: GeographyRepository = geographyRepository,
    private readonly database: Sequelize = sequelize,
  ) {}

  async getByVillageId(villageId: string) {
    const village = await this.repository.findVillageWithGovernorate(villageId);
    if (!village) throw new NotFoundError('Village not found', 'VILLAGE_NOT_FOUND');

    const geography = await this.repository.findByVillageId(villageId);
    if (!geography) {
      throw new NotFoundError(
        'Geography not found for this village',
        'GEOGRAPHY_NOT_FOUND',
      );
    }
    return serializeGeography(geography, village.governorate);
  }

  // PUT semantics: creates the record if missing, replaces it otherwise.
  async upsert(villageId: string, input: UpsertGeographyInput) {
    return this.database.transaction(
      { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
      async (transaction) => {
        const village = await this.repository.findVillageWithGovernorate(villageId, {
          transaction,
        });
        if (!village) throw new NotFoundError('Village not found', 'VILLAGE_NOT_FOUND');

        // Manual edits are always MANUAL. GEOCODING_PROVIDER is reserved for the
        // external-API integration, so clients cannot claim provider provenance.
        const values: GeographyValues = {
          latitude: input.latitude,
          longitude: input.longitude,
          locationDescription: input.locationDescription ?? null,
          elevationMeters: input.elevationMeters ?? null,
          areaKm2: input.areaKm2 ?? null,
          coordinatesSource: 'MANUAL',
        };

        const existing = await this.repository.findByVillageId(villageId, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });

        const saved = existing
          ? await this.repository.updateGeography(existing, values, { transaction })
          : await this.repository.createGeography(
              { villageId, ...values },
              { transaction },
            );

        return {
          created: !existing,
          geography: serializeGeography(saved, village.governorate),
        };
      },
    );
  }
}

export const geographyService = new GeographyService();
