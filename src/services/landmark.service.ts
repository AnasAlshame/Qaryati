import type { Sequelize, Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import { ConflictError, NotFoundError } from '../errors/app-error';
import type { AuditActor } from '../interfaces/audit.interface';
import type { CreateLandmarkInput, ListLandmarksInput } from '../interfaces/landmark.interface';
import type { Pagination } from '../interfaces/pagination.interface';
import type { SourceReference } from '../interfaces/source-reference.interface';
import { LandmarkRepository, landmarkRepository } from '../repositories/landmark.repository';
import { AuditService, auditService } from './audit.service';

interface LandmarkPlain {
  id: string;
  villageId: string;
  type: string;
  name: string;
  description: string | null;
  historicalPeriod: string | null;
  latitude: string | number | null;
  longitude: string | number | null;
  sources: SourceReference[];
  createdAt: Date;
  updatedAt: Date;
}

export const serializeLandmark = (landmark: {
  get(options: { plain: true }): LandmarkPlain;
}) => {
  const plain = landmark.get({ plain: true });
  return {
    id: plain.id,
    villageId: plain.villageId,
    type: plain.type,
    name: plain.name,
    description: plain.description,
    historicalPeriod: plain.historicalPeriod,
    coordinates:
      plain.latitude === null || plain.longitude === null
        ? null
        : { latitude: Number(plain.latitude), longitude: Number(plain.longitude) },
    sources: plain.sources ?? [],
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
};

/** Physical, locatable places of a village (springs, sites, buildings, ...). */
export class LandmarkService {
  constructor(
    private readonly repository: LandmarkRepository = landmarkRepository,
    private readonly database: Pick<Sequelize, 'transaction'> = sequelize,
    private readonly audit: AuditService = auditService,
  ) {}

  /** The write and its audit record commit or roll back together. */
  create(input: CreateLandmarkInput, actor: AuditActor) {
    return this.database.transaction(async (transaction) => {
      await this.ensureVillageExists(input.villageId, transaction);
      const duplicate = await this.repository.findDuplicate(
        input.villageId,
        input.type,
        input.name,
        { transaction },
      );
      if (duplicate) {
        throw new ConflictError(
          'This landmark already exists for the village and type',
          'LANDMARK_ALREADY_EXISTS',
          { existingLandmarkId: duplicate.id },
        );
      }

      const created = await this.repository.create(
        {
          villageId: input.villageId,
          type: input.type,
          name: input.name,
          description: input.description ?? null,
          historicalPeriod: input.historicalPeriod ?? null,
          latitude: input.coordinates?.latitude ?? null,
          longitude: input.coordinates?.longitude ?? null,
          sources: input.sources ?? [],
        },
        { transaction },
      );
      const landmark = serializeLandmark(created);
      await this.audit.record(
        {
          actor,
          action: 'CREATE',
          entityType: 'Landmark',
          entityId: landmark.id,
          villageId: input.villageId,
          before: null,
          after: landmark,
        },
        transaction,
      );
      return landmark;
    });
  }

  async listByVillage(villageId: string, options: ListLandmarksInput) {
    await this.ensureVillageExists(villageId);
    const { page, limit, type } = options;
    const result = await this.repository.findPage(villageId, {
      offset: (page - 1) * limit,
      limit,
      type,
    });
    const pagination: Pagination = {
      page,
      limit,
      totalItems: result.count,
      totalPages: Math.ceil(result.count / limit),
    };
    return { landmarks: result.rows.map(serializeLandmark), pagination };
  }

  private async ensureVillageExists(villageId: string, transaction?: Transaction) {
    // KEY SHARE blocks a concurrent village delete until this transaction finishes.
    const village = await this.repository.findVillageById(
      villageId,
      transaction ? { transaction, lock: transaction.LOCK.KEY_SHARE } : {},
    );
    if (!village) throw new NotFoundError('Village not found', 'VILLAGE_NOT_FOUND');
  }
}

export const landmarkService = new LandmarkService();
