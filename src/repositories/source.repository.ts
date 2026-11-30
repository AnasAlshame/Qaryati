import { sequelize } from '../config/database';
import { initializeModels, Source } from '../models';

export class SourceRepository {
  create(values: Pick<Source, 'title' | 'url' | 'reference'>) {
    initializeModels(sequelize);
    return Source.create(values);
  }

  findAll() {
    initializeModels(sequelize);
    return Source.findAll({ order: [['title', 'ASC'], ['id', 'ASC']] });
  }

  findById(id: string) {
    initializeModels(sequelize);
    return Source.findByPk(id);
  }
}

export const sourceRepository = new SourceRepository();
