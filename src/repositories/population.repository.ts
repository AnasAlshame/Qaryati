import type { Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import type { PopulationInput } from '../validators/population.validator';
import { initializeModels, PopulationRecord, Source } from '../models';

interface WriteOptions {
  transaction?: Transaction;
  lock?: Transaction['LOCK'][keyof Transaction['LOCK']];
}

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

  findById(id: string, options: WriteOptions = {}) {
    initializeModels(sequelize);
    return PopulationRecord.findByPk(id, options);
  }

  create(values: PopulationInput, options: WriteOptions = {}) {
    initializeModels(sequelize);
    return PopulationRecord.create(values, { transaction: options.transaction });
  }

  async replace(id: string, values: PopulationInput, options: WriteOptions = {}) {
    initializeModels(sequelize);
    const [, records] = await PopulationRecord.update(values, {
      where: { id },
      returning: true,
      transaction: options.transaction,
    });
    return records[0];
  }

  delete(id: string, options: WriteOptions = {}) {
    initializeModels(sequelize);
    return PopulationRecord.destroy({ where: { id }, transaction: options.transaction });
  }
}

export const populationRepository = new PopulationRepository();
