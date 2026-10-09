const { Transaction } = require('sequelize');
const { sequelize } = require('../../config/database');
const {
  NotFoundError,
  ConflictError,
} = require('../../shared/errors/app-error');
const { villageRepository } = require('./village.repository');

const serializeName = (villageName) => {
  const plain = villageName.get({ plain: true });
  return {
    id: plain.id,
    villageId: plain.villageId,
    name: plain.name,
    language: plain.language,
    type: plain.type,
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
};

class VillageNameService {
  constructor(repository = villageRepository, database = sequelize) {
    this.repository = repository;
    this.database = database;
  }

  async list(villageId) {
    await this.ensureVillageExists(villageId);
    const names = await this.repository.findManageableNames(villageId);
    return names.map(serializeName);
  }

  async create(villageId, input) {
    return this.database.transaction(
      { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
      async (transaction) => {
        await this.ensureVillageExists(villageId, transaction);
        await this.ensureNoDuplicate(villageId, input, undefined, transaction);

        const villageName = await this.repository.createName(
          { villageId, ...input },
          { transaction },
        );
        return serializeName(villageName);
      },
    );
  }

  async update(villageId, nameId, input) {
    return this.database.transaction(
      { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
      async (transaction) => {
        await this.ensureVillageExists(villageId, transaction);
        const villageName = await this.repository.findManageableNameById(
          villageId,
          nameId,
          { transaction, lock: transaction.LOCK.UPDATE },
        );

        if (!villageName) {
          throw new NotFoundError(
            'Village name not found',
            'VILLAGE_NAME_NOT_FOUND',
          );
        }

        const candidate = {
          name: input.name ?? villageName.name,
          language: input.language ?? villageName.language,
          type: input.type ?? villageName.type,
        };
        await this.ensureNoDuplicate(
          villageId,
          candidate,
          nameId,
          transaction,
        );

        const updated = await this.repository.updateName(villageName, input, {
          transaction,
        });
        return serializeName(updated);
      },
    );
  }

  async delete(villageId, nameId) {
    return this.database.transaction(async (transaction) => {
      await this.ensureVillageExists(villageId, transaction);
      const villageName = await this.repository.findManageableNameById(
        villageId,
        nameId,
        { transaction, lock: transaction.LOCK.UPDATE },
      );

      if (!villageName) {
        throw new NotFoundError(
          'Village name not found',
          'VILLAGE_NAME_NOT_FOUND',
        );
      }

      await this.repository.deleteName(villageName, { transaction });
    });
  }

  async ensureVillageExists(villageId, transaction) {
    const village = await this.repository.findEntityById(villageId, { transaction });

    if (!village) {
      throw new NotFoundError('Village not found', 'VILLAGE_NOT_FOUND');
    }
  }

  async ensureNoDuplicate(villageId, values, excludeNameId, transaction) {
    const duplicate = await this.repository.findDuplicateName(villageId, values, {
      excludeNameId,
      transaction,
    });

    if (duplicate) {
      throw new ConflictError(
        'This village name already exists for the same language and type',
        'VILLAGE_NAME_ALREADY_EXISTS',
      );
    }
  }
}

module.exports = {
  VillageNameService,
  villageNameService: new VillageNameService(),
  serializeName,
};

