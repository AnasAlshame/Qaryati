import { Op, type Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import { initializeModels, Source } from '../models';

interface QueryOptions {
  transaction?: Transaction;
}

export class SourceRepository {
  create(values: Pick<Source, 'title' | 'url' | 'reference'>, options: QueryOptions = {}) {
    initializeModels(sequelize);
    return Source.create(values, options);
  }

  findPage(filters: { offset: number; limit: number; search?: string }) {
    initializeModels(sequelize);
    const pattern = filters.search
      ? `%${filters.search.replace(/[%_\\]/g, '\\$&')}%`
      : undefined;
    return Source.findAndCountAll({
      where: pattern
        ? { [Op.or]: [{ title: { [Op.iLike]: pattern } }, { reference: { [Op.iLike]: pattern } }] }
        : {},
      order: [['title', 'ASC'], ['id', 'ASC']],
      offset: filters.offset,
      limit: filters.limit,
    });
  }

  findById(id: string, options: QueryOptions = {}) {
    initializeModels(sequelize);
    return Source.findByPk(id, options);
  }
}

export const sourceRepository = new SourceRepository();
