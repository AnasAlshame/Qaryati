import { Sequelize, Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import { AppError, ConflictError, NotFoundError } from '../errors/app-error';
import type { AuditActor } from '../interfaces/audit.interface';
import type {
  CreateVillageInput,
  ListVillagesInput,
  Pagination,
  UpdateVillageInput,
} from '../interfaces/village.interface';
import type { Governorate, LocalAuthority, VillageName } from '../models';
import { VillageRepository, villageRepository } from '../repositories/village.repository';
import { AuditService, auditService } from './audit.service';

interface VillagePlain {
  id: string;
  nameOrigin: string | null;
  governorate?: Pick<Governorate, 'id' | 'nameAr' | 'nameEn'>;
  localAuthority?: Pick<LocalAuthority, 'id' | 'nameAr' | 'nameEn' | 'authorityType'> | null;
  names?: Array<Pick<VillageName, 'id' | 'name' | 'language' | 'type' | 'createdAt' | 'updatedAt'>>;
  createdAt: Date;
  updatedAt: Date;
}

interface VillageLike {
  get(options: { plain: true }): VillagePlain;
}

export const serializeVillage = (village: VillageLike) => {
  const plain = village.get({ plain: true });
  const names = plain.names ?? [];
  const currentNameAr = names.find(
    (entry) => entry.type === 'CURRENT' && entry.language === 'ar',
  );
  const currentNameEn = names.find(
    (entry) => entry.type === 'CURRENT' && entry.language === 'en',
  );

  return {
    id: plain.id,
    currentNameAr: currentNameAr?.name ?? null,
    currentNameEn: currentNameEn?.name ?? null,
    nameOrigin: plain.nameOrigin,
    governorate: plain.governorate,
    localAuthority: plain.localAuthority ?? null,
    names,
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
};

/** Audit view of a village: identity fields and names, without volatile timestamps. */
const auditSnapshot = (village: ReturnType<typeof serializeVillage>) => ({
  currentNameAr: village.currentNameAr,
  currentNameEn: village.currentNameEn,
  nameOrigin: village.nameOrigin,
  governorateId: village.governorate?.id ?? null,
  localAuthorityId: village.localAuthority?.id ?? null,
  names: village.names.map(({ name, language, type }) => ({ name, language, type })),
});

export class VillageService {
  constructor(
    private readonly repository: VillageRepository = villageRepository,
    private readonly database: Sequelize = sequelize,
    private readonly audit: AuditService = auditService,
  ) {}

  async create(input: CreateVillageInput, actor: AuditActor) {
    return this.database.transaction(
      { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
      async (transaction) => {
        await this.ensureGovernorateExists(input.governorateId, transaction);
        if (input.localAuthorityId) {
          await this.ensureLocalAuthorityInGovernorate(
            input.localAuthorityId,
            input.governorateId,
            transaction,
          );
        }
        await this.ensureNoDuplicate(
          input.currentNameAr,
          input.governorateId,
          undefined,
          transaction,
        );

        const village = await this.repository.createVillage(
          {
            governorateId: input.governorateId,
            localAuthorityId: input.localAuthorityId ?? null,
            nameOrigin: input.nameOrigin ?? null,
          },
          { transaction },
        );

        const names: Parameters<VillageRepository['createNames']>[0] = [
          {
            villageId: village.id,
            name: input.currentNameAr,
            language: 'ar',
            type: 'CURRENT',
          },
        ];
        if (input.currentNameEn) {
          names.push({
            villageId: village.id,
            name: input.currentNameEn,
            language: 'en',
            type: 'CURRENT',
          });
        }

        await this.repository.createNames(names, { transaction });
        const created = await this.repository.findById(village.id, { transaction });
        if (!created) throw new NotFoundError('Village not found', 'VILLAGE_NOT_FOUND');
        const after = serializeVillage(created);
        await this.audit.record(
          {
            actor,
            action: 'CREATE',
            entityType: 'Village',
            entityId: village.id,
            villageId: village.id,
            after: auditSnapshot(after),
          },
          transaction,
        );
        return after;
      },
    );
  }

  async list(options: ListVillagesInput): Promise<{
    villages: ReturnType<typeof serializeVillage>[];
    pagination: Pagination;
  }> {
    const { page, limit, search, governorateId, localAuthorityId, sort, order } = options;
    const result = await this.repository.findPage({
      offset: (page - 1) * limit,
      limit,
      search,
      governorateId,
      localAuthorityId,
      sort,
      order,
    });

    return {
      villages: result.rows.map(serializeVillage),
      pagination: {
        page,
        limit,
        totalItems: result.count,
        totalPages: Math.ceil(result.count / limit),
      },
    };
  }

  async getById(id: string) {
    const village = await this.repository.findById(id);
    if (!village) throw new NotFoundError('Village not found', 'VILLAGE_NOT_FOUND');
    return serializeVillage(village);
  }

  async update(id: string, input: UpdateVillageInput, actor: AuditActor) {
    return this.database.transaction(
      { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
      async (transaction) => {
        const village = await this.repository.findEntityById(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!village) throw new NotFoundError('Village not found', 'VILLAGE_NOT_FOUND');
        const beforeEntity = await this.repository.findById(id, { transaction });
        const before = beforeEntity ? auditSnapshot(serializeVillage(beforeEntity)) : null;

        const targetGovernorateId = input.governorateId ?? village.governorateId;
        if (input.governorateId) {
          await this.ensureGovernorateExists(input.governorateId, transaction);
        }
        const hasLocalAuthorityChange = Object.prototype.hasOwnProperty.call(
          input,
          'localAuthorityId',
        );
        const targetLocalAuthorityId = hasLocalAuthorityChange
          ? (input.localAuthorityId ?? null)
          : (village.localAuthorityId ?? null);
        if (targetLocalAuthorityId) {
          await this.ensureLocalAuthorityInGovernorate(
            targetLocalAuthorityId,
            targetGovernorateId,
            transaction,
          );
        }

        let targetArabicName = input.currentNameAr;
        if (!targetArabicName && input.governorateId) {
          const currentArabicName = await this.repository.findCurrentName(id, 'ar', {
            transaction,
          });
          targetArabicName = currentArabicName?.name;
        }
        if (targetArabicName) {
          await this.ensureNoDuplicate(
            targetArabicName,
            targetGovernorateId,
            id,
            transaction,
          );
        }

        const villageChanges: Partial<
          Pick<typeof village, 'nameOrigin' | 'governorateId' | 'localAuthorityId'>
        > = {};
        if (Object.prototype.hasOwnProperty.call(input, 'nameOrigin')) {
          villageChanges.nameOrigin = input.nameOrigin ?? null;
        }
        if (input.governorateId) villageChanges.governorateId = input.governorateId;
        if (hasLocalAuthorityChange) villageChanges.localAuthorityId = input.localAuthorityId ?? null;
        if (Object.keys(villageChanges).length > 0) {
          await this.repository.updateVillage(village, villageChanges, { transaction });
        }

        if (input.currentNameAr) {
          await this.repository.upsertCurrentName(id, 'ar', input.currentNameAr, {
            transaction,
          });
        }
        if (input.currentNameEn === null) {
          await this.repository.deleteCurrentName(id, 'en', { transaction });
        } else if (input.currentNameEn) {
          await this.repository.upsertCurrentName(id, 'en', input.currentNameEn, {
            transaction,
          });
        }

        const updated = await this.repository.findById(id, { transaction });
        if (!updated) throw new NotFoundError('Village not found', 'VILLAGE_NOT_FOUND');
        const after = serializeVillage(updated);
        await this.audit.record(
          {
            actor,
            action: 'UPDATE',
            entityType: 'Village',
            entityId: id,
            villageId: id,
            before,
            after: auditSnapshot(after),
          },
          transaction,
        );
        return after;
      },
    );
  }

  async delete(id: string, actor: AuditActor): Promise<void> {
    await this.database.transaction(async (transaction) => {
      const village = await this.repository.findEntityById(id, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!village) throw new NotFoundError('Village not found', 'VILLAGE_NOT_FOUND');
      const snapshot = await this.repository.findById(id, { transaction });
      // Rows removed by ON DELETE CASCADE are not audited one by one; their counts are
      // recorded on the village's DELETE entry (and the village row is locked above).
      const cascaded = await this.repository.countDependents(id, { transaction });
      await this.repository.deleteVillage(village, { transaction });
      // The audit row has no foreign key to villages, so it outlives the deletion.
      await this.audit.record(
        {
          actor,
          action: 'DELETE',
          entityType: 'Village',
          entityId: id,
          villageId: id,
          before: snapshot ? { ...auditSnapshot(serializeVillage(snapshot)), cascaded } : { cascaded },
        },
        transaction,
      );
    });
  }

  private async ensureLocalAuthorityInGovernorate(
    localAuthorityId: string,
    governorateId: string,
    transaction?: Transaction,
  ): Promise<void> {
    const authority = await this.repository.findLocalAuthorityById(localAuthorityId, {
      transaction,
    });
    if (!authority) {
      throw new NotFoundError('Local authority not found', 'LOCAL_AUTHORITY_NOT_FOUND');
    }
    if (authority.governorateId !== governorateId) {
      throw new AppError(
        'The local authority belongs to a different governorate than the village',
        400,
        'LOCAL_AUTHORITY_GOVERNORATE_MISMATCH',
      );
    }
  }

  private async ensureGovernorateExists(
    governorateId: string,
    transaction?: Transaction,
  ): Promise<void> {
    const governorate = await this.repository.findGovernorateById(governorateId, {
      transaction,
    });
    if (!governorate) {
      throw new NotFoundError('Governorate not found', 'GOVERNORATE_NOT_FOUND');
    }
  }

  private async ensureNoDuplicate(
    name: string,
    governorateId: string,
    excludeVillageId?: string,
    transaction?: Transaction,
  ): Promise<void> {
    const duplicate = await this.repository.findDuplicateByArabicName(
      name,
      governorateId,
      { excludeVillageId, transaction },
    );
    if (duplicate) {
      throw new ConflictError(
        'A village with this Arabic name already exists in the governorate',
        'VILLAGE_ALREADY_EXISTS',
      );
    }
  }
}

export const villageService = new VillageService();
