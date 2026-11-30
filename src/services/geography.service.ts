import { Sequelize, Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import { NotFoundError } from '../errors/app-error';
import type { AuditActor } from '../interfaces/audit.interface';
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
import { AuditService, auditService } from './audit.service';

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
    governorate: governorate
      ? { id: governorate.id, nameAr: governorate.nameAr, nameEn: governorate.nameEn }
      : null,
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
};

/** Provenance-relevant fields recorded in the audit trail. */
const auditView = (geography: ReturnType<typeof serializeGeography>) => ({
  latitude: geography.latitude,
  longitude: geography.longitude,
  locationDescription: geography.locationDescription,
  elevationMeters: geography.elevationMeters,
  areaKm2: geography.areaKm2,
  coordinatesSource: geography.coordinatesSource,
});

export class GeographyService {
  constructor(
    private readonly repository: GeographyRepository = geographyRepository,
    private readonly database: Sequelize = sequelize,
    private readonly audit: AuditService = auditService,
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
  // Coordinates saved through the API are always MANUAL: they are entered or confirmed
  // by an editor. Geocoder results are only suggestions and are never saved
  // automatically (see docs/adr/geocoding-suggestions-not-auto-saved.md).
  async upsert(villageId: string, input: UpsertGeographyInput, actor: AuditActor) {
    return this.database.transaction(
      { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
      async (transaction) => {
        const village = await this.repository.findVillageWithGovernorate(villageId, {
          transaction,
        });
        if (!village) throw new NotFoundError('Village not found', 'VILLAGE_NOT_FOUND');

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

        const before = existing ? auditView(serializeGeography(existing)) : null;
        const saved = existing
          ? await this.repository.updateGeography(existing, values, { transaction })
          : await this.repository.createGeography(
              { villageId, ...values },
              { transaction },
            );
        const geography = serializeGeography(saved, village.governorate);
        await this.audit.record(
          {
            actor,
            action: existing ? 'UPDATE' : 'CREATE',
            entityType: 'Geography',
            entityId: saved.get({ plain: true }).id,
            villageId,
            before,
            after: auditView(geography),
          },
          transaction,
        );

        return { created: !existing, geography };
      },
    );
  }

}

export const geographyService = new GeographyService();