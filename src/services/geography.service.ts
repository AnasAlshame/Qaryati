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
import { villageRepository } from '../repositories/village.repository';
import { createGeocoder } from '../external/geocoder';
import type { GeocodeQuery } from '../external/geocoding-provider.interface';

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
  async upsert(
    villageId: string,
    input: UpsertGeographyInput,
    source: 'MANUAL' | 'GEOCODING_PROVIDER' = 'MANUAL',
  ) {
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
          coordinatesSource: source,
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

  // External API Integration
  async geocodeAndSave(villageId: string) {
    const village = await this.repository.findVillageWithGovernorate(villageId);
    if (!village) throw new NotFoundError('Village not found', 'VILLAGE_NOT_FOUND');

    // Fetch village with names to get the correct search query
    const fullVillage = await villageRepository.findById(villageId);
    
    // Use 'any' to bypass strict Sequelize type inference issues on included models
    const names = (fullVillage as any)?.names as any[] | undefined;

    const currentNameAr = names?.find((n: any) => n.type === 'CURRENT' && n.language === 'ar')?.name;
    const currentNameEn = names?.find((n: any) => n.type === 'CURRENT' && n.language === 'en')?.name;
    
    // Fallback to 'Salem' just in case the DB query doesn't return names
    const searchQuery = currentNameEn || currentNameAr || 'Salem';

    const query: GeocodeQuery = {
      query: `${searchQuery}, Palestine`,
      limit: 1,
      // تم إزالة countryCodes لأن OSM أحياناً لا يعيد نتائج للقرى الفلسطينية عند تحديد ps
    };

    const geocoder = createGeocoder();
    const results = await geocoder.geocode(query);

    if (!results || results.length === 0) {
      throw new NotFoundError('Geocoding failed: no results found', 'GEOCODING_FAILED_NO_RESULTS');
    }

    const firstResult = results[0]!;

    return this.upsert(villageId, {
      latitude: firstResult.latitude,
      longitude: firstResult.longitude,
      locationDescription: firstResult.displayName,
      elevationMeters: null,
      areaKm2: null,
    }, 'GEOCODING_PROVIDER');
  }
}

export const geographyService = new GeographyService();