import { Sequelize, Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import { ConflictError, NotFoundError } from '../errors/app-error';
import type { AuditActor } from '../interfaces/audit.interface';
import type {
  UpdateVillageNameInput,
  VillageNameInput,
} from '../interfaces/village.interface';
import type { VillageName } from '../models';
import {
  VillageNameRepository,
  villageNameRepository,
} from '../repositories/village-name.repository';
import { AuditService, auditService } from './audit.service';

interface VillageNamePlain {
  id: string;
  villageId: string;
  name: string;
  language: string;
  type: VillageName['type'];
  createdAt: Date;
  updatedAt: Date;
}

interface VillageNameLike {
  get(options: { plain: true }): VillageNamePlain;
}

export const serializeName = (villageName: VillageNameLike) => {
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

export class VillageNameService {
  constructor(
    private readonly repository: VillageNameRepository = villageNameRepository,
    private readonly database: Sequelize = sequelize,
    private readonly audit: AuditService = auditService,
  ) {}

  async list(villageId: string) {
    await this.ensureVillageExists(villageId);
    const names = await this.repository.findManageableNames(villageId);
    return names.map(serializeName);
  }

  async create(villageId: string, input: VillageNameInput, actor: AuditActor) {
    return this.database.transaction(
      { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
      async (transaction) => {
        await this.ensureVillageExists(villageId, transaction);
        await this.ensureNoDuplicate(villageId, input, undefined, transaction);
        const villageName = await this.repository.createName(
          { villageId, ...input },
          { transaction },
        );
        const after = serializeName(villageName);
        await this.audit.record(
          { actor, action: 'CREATE', entityType: 'VillageName', entityId: after.id, villageId, after },
          transaction,
        );
        return after;
      },
    );
  }

  async update(
    villageId: string,
    nameId: string,
    input: UpdateVillageNameInput,
    actor: AuditActor,
  ) {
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
          throw new NotFoundError('Village name not found', 'VILLAGE_NAME_NOT_FOUND');
        }

        const before = serializeName(villageName);
        const candidate: VillageNameInput = {
          name: input.name ?? villageName.name,
          language: input.language ?? villageName.language,
          type: input.type ?? (villageName.type as VillageNameInput['type']),
        };
        await this.ensureNoDuplicate(villageId, candidate, nameId, transaction);
        const updated = await this.repository.updateName(villageName, input, {
          transaction,
        });
        const after = serializeName(updated);
        await this.audit.record(
          { actor, action: 'UPDATE', entityType: 'VillageName', entityId: nameId, villageId, before, after },
          transaction,
        );
        return after;
      },
    );
  }

  async delete(villageId: string, nameId: string, actor: AuditActor): Promise<void> {
    await this.database.transaction(async (transaction) => {
      await this.ensureVillageExists(villageId, transaction);
      const villageName = await this.repository.findManageableNameById(
        villageId,
        nameId,
        { transaction, lock: transaction.LOCK.UPDATE },
      );
      if (!villageName) {
        throw new NotFoundError('Village name not found', 'VILLAGE_NAME_NOT_FOUND');
      }
      const before = serializeName(villageName);
      await this.repository.deleteName(villageName, { transaction });
      await this.audit.record(
        { actor, action: 'DELETE', entityType: 'VillageName', entityId: nameId, villageId, before },
        transaction,
      );
    });
  }

  private async ensureVillageExists(
    villageId: string,
    transaction?: Transaction,
  ): Promise<void> {
    const village = await this.repository.findEntityById(villageId, { transaction });
    if (!village) throw new NotFoundError('Village not found', 'VILLAGE_NOT_FOUND');
  }

  private async ensureNoDuplicate(
    villageId: string,
    values: VillageNameInput,
    excludeNameId?: string,
    transaction?: Transaction,
  ): Promise<void> {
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

export const villageNameService = new VillageNameService();
