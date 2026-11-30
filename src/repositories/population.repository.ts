import { sequelize } from '../config/database';
import type { PopulationInput } from '../validators/population.validator';
import { initializeModels, PopulationRecord, Source } from '../models';

export class PopulationRepository {
  findByVillage(villageId: string, logging?: (sql: string) => void) {
    initializeModels(sequelize);
    return PopulationRecord.findAll({
      where: { villageId },
      include: [{
        model: Source,
        as: 'source',
        required: true,
        attributes: ['id', 'title', 'url', 'reference'],
      }],
      order: [['year', 'ASC'], ['sourceId', 'ASC']],
      // This read-only endpoint returns JSON and does not use Sequelize instance methods.
      raw: true,
      nest: true,
      logging,
    });
  }

  findById(id: string) {
    initializeModels(sequelize);
    return PopulationRecord.findByPk(id);
  }

  create(values: PopulationInput) {
    initializeModels(sequelize);
    return PopulationRecord.create(values);
  }

  async replace(id: string, values: PopulationInput) {
    initializeModels(sequelize);
    const [, records] = await PopulationRecord.update(values, {
      where: { id },
      returning: true,
    });
    return records[0];
  }

  delete(id: string) {
    initializeModels(sequelize);
    return PopulationRecord.destroy({ where: { id } });
  }
}

export const populationRepository = new PopulationRepository();
