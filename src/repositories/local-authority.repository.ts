import { fn, col, Op, Transaction, where, type WhereOptions } from 'sequelize';
import { sequelize } from '../config/database';
import { Governorate, initializeModels, LocalAuthority, Village } from '../models';
import type { LocalAuthorityType } from '../models';

interface QueryOptions {
  transaction?: Transaction;
  lock?: Transaction['LOCK'][keyof Transaction['LOCK']];
}

export interface LocalAuthorityValues {
  governorateId: string;
  nameAr: string;
  nameEn: string | null;
  authorityType: LocalAuthorityType;
}

export class LocalAuthorityRepository {
  private initializeModels(): void {
    initializeModels(sequelize);
  }

  findGovernorateById(id: string, options: QueryOptions = {}) {
    this.initializeModels();
    return Governorate.findByPk(id, options);
  }

  listGovernorates() {
    this.initializeModels();
    return Governorate.findAll({
      attributes: ['id', 'nameAr', 'nameEn'],
      order: [['nameEn', 'ASC']],
    });
  }

  findPage(filters: { governorateId?: string; search?: string; offset: number; limit: number }) {
    this.initializeModels();
    const conditions: WhereOptions[] = [];
    if (filters.governorateId) conditions.push({ governorateId: filters.governorateId });
    if (filters.search) {
      const pattern = `%${filters.search.replace(/[%_\\]/g, '\\$&')}%`;
      conditions.push({
        [Op.or]: [{ nameAr: { [Op.iLike]: pattern } }, { nameEn: { [Op.iLike]: pattern } }],
      });
    }
    return LocalAuthority.findAndCountAll({
      where: { [Op.and]: conditions },
      order: [
        ['nameAr', 'ASC'],
        ['id', 'ASC'],
      ],
      offset: filters.offset,
      limit: filters.limit,
    });
  }

  findById(id: string, options: QueryOptions = {}) {
    this.initializeModels();
    return LocalAuthority.findByPk(id, options);
  }

  findDuplicate(governorateId: string, nameAr: string, excludeId?: string, options: QueryOptions = {}) {
    this.initializeModels();
    return LocalAuthority.findOne({
      where: {
        governorateId,
        ...(excludeId ? { id: { [Op.ne]: excludeId } } : {}),
        [Op.and]: [where(fn('lower', fn('btrim', col('name_ar'))), nameAr.trim().toLowerCase())],
      },
      transaction: options.transaction,
    });
  }

  countVillages(localAuthorityId: string, options: QueryOptions = {}) {
    this.initializeModels();
    return Village.count({ where: { localAuthorityId }, transaction: options.transaction });
  }

  create(values: LocalAuthorityValues, options: QueryOptions = {}) {
    this.initializeModels();
    return LocalAuthority.create(values, options);
  }

  update(
    authority: LocalAuthority,
    values: Partial<Omit<LocalAuthorityValues, 'governorateId'>>,
    options: QueryOptions = {},
  ) {
    return authority.update(values, options);
  }

  delete(authority: LocalAuthority, options: QueryOptions = {}) {
    return authority.destroy(options);
  }
}

export const localAuthorityRepository = new LocalAuthorityRepository();
