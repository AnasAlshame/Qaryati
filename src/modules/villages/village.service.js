const { Transaction } = require('sequelize');
const { sequelize } = require('../../config/database');
const {
  NotFoundError,
  ConflictError,
} = require('../../shared/errors/app-error');
const { villageRepository } = require('./village.repository');

const serializeVillage = (village) => {
  const plain = village.get({ plain: true });
  const names = plain.names || [];
  const currentNameAr = names.find(
    (entry) => entry.type === 'CURRENT' && entry.language === 'ar',
  );
  const currentNameEn = names.find(
    (entry) => entry.type === 'CURRENT' && entry.language === 'en',
  );

  return {
    id: plain.id,
    currentNameAr: currentNameAr?.name || null,
    currentNameEn: currentNameEn?.name || null,
    nameOrigin: plain.nameOrigin,
    governorate: plain.governorate,
    names,
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
};

class VillageService {
  constructor(repository = villageRepository, database = sequelize) {
    this.repository = repository;
    this.database = database;
  }

  async create(input) {
    return this.database.transaction(
      { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
      async (transaction) => {
        await this.ensureGovernorateExists(input.governorateId, transaction);
        await this.ensureNoDuplicate(
          input.currentNameAr,
          input.governorateId,
          undefined,
          transaction,
        );

        const village = await this.repository.createVillage(
          {
            governorateId: input.governorateId,
            nameOrigin: input.nameOrigin ?? null,
          },
          { transaction },
        );

        const names = [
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
        return serializeVillage(created);
      },
    );
  }

  async list(options) {
    const { page, limit, search, governorateId, sort, order } = options;
    const result = await this.repository.findPage({
      offset: (page - 1) * limit,
      limit,
      search,
      governorateId,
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

  async getById(id) {
    const village = await this.repository.findById(id);

    if (!village) {
      throw new NotFoundError('Village not found', 'VILLAGE_NOT_FOUND');
    }

    return serializeVillage(village);
  }

  async update(id, input) {
    return this.database.transaction(
      { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
      async (transaction) => {
        const village = await this.repository.findEntityById(id, {
          transaction,
          lock: transaction.LOCK.UPDATE,
        });

        if (!village) {
          throw new NotFoundError('Village not found', 'VILLAGE_NOT_FOUND');
        }

        const targetGovernorateId = input.governorateId || village.governorateId;

        if (input.governorateId) {
          await this.ensureGovernorateExists(input.governorateId, transaction);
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

        const villageChanges = {};
        if (Object.prototype.hasOwnProperty.call(input, 'nameOrigin')) {
          villageChanges.nameOrigin = input.nameOrigin;
        }
        if (input.governorateId) {
          villageChanges.governorateId = input.governorateId;
        }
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
        return serializeVillage(updated);
      },
    );
  }

  async delete(id) {
    return this.database.transaction(async (transaction) => {
      const village = await this.repository.findEntityById(id, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!village) {
        throw new NotFoundError('Village not found', 'VILLAGE_NOT_FOUND');
      }

      await this.repository.deleteVillage(village, { transaction });
    });
  }

  async ensureGovernorateExists(governorateId, transaction) {
    const governorate = await this.repository.findGovernorateById(governorateId, {
      transaction,
    });

    if (!governorate) {
      throw new NotFoundError('Governorate not found', 'GOVERNORATE_NOT_FOUND');
    }
  }

  async ensureNoDuplicate(name, governorateId, excludeVillageId, transaction) {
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

module.exports = {
  VillageService,
  villageService: new VillageService(),
  serializeVillage,
};
