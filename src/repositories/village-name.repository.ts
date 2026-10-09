import { col, fn, Op, Transaction, where } from 'sequelize';
import { sequelize } from '../config/database';
import type { VillageNameInput } from '../interfaces/village.interface';
import { initializeModels, Village, VillageName } from '../models';

interface QueryOptions {
  transaction?: Transaction;
  lock?: Transaction['LOCK'][keyof Transaction['LOCK']];
}

interface DuplicateNameOptions extends QueryOptions {
  excludeNameId?: string;
}

export class VillageNameRepository {
  private initializeModels(): void {
    initializeModels(sequelize);
  }

  findEntityById(id: string, options: QueryOptions = {}) {
    this.initializeModels();
    return Village.findByPk(id, options);
  }

  findManageableNames(villageId: string, options: QueryOptions = {}) {
    this.initializeModels();
    return VillageName.findAll({
      where: { villageId, type: { [Op.ne]: 'CURRENT' } },
      order: [
        ['type', 'ASC'],
        ['language', 'ASC'],
        ['name', 'ASC'],
      ],
      ...options,
    });
  }

  findManageableNameById(
    villageId: string,
    nameId: string,
    options: QueryOptions = {},
  ) {
    this.initializeModels();
    return VillageName.findOne({
      where: { id: nameId, villageId, type: { [Op.ne]: 'CURRENT' } },
      ...options,
    });
  }

  findDuplicateName(
    villageId: string,
    values: VillageNameInput,
    options: DuplicateNameOptions = {},
  ) {
    this.initializeModels();
    return VillageName.findOne({
      where: {
        villageId,
        language: values.language,
        type: values.type,
        [Op.and]: where(fn('lower', col('name')), values.name.toLowerCase()),
        ...(options.excludeNameId
          ? { id: { [Op.ne]: options.excludeNameId } }
          : {}),
      },
      transaction: options.transaction,
    });
  }

  createName(
    values: VillageNameInput & { villageId: string },
    options: QueryOptions = {},
  ) {
    this.initializeModels();
    return VillageName.create(values, options);
  }

  updateName(
    villageName: VillageName,
    values: Partial<VillageNameInput>,
    options: QueryOptions = {},
  ) {
    return villageName.update(values, options);
  }

  deleteName(villageName: VillageName, options: QueryOptions = {}) {
    return villageName.destroy(options);
  }
}

export const villageNameRepository = new VillageNameRepository();
