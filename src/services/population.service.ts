import {
  ForeignKeyConstraintError,
  UniqueConstraintError,
  type Sequelize,
  type Transaction,
} from 'sequelize';
import { sequelize } from '../config/database';
import { ConflictError, NotFoundError } from '../errors/app-error';
import type { AuditActor } from '../interfaces/audit.interface';
import type { PopulationRecord } from '../models';
import { PopulationRepository, populationRepository } from '../repositories/population.repository';
import { SourceRepository, sourceRepository } from '../repositories/source.repository';
import { VillageRepository, villageRepository } from '../repositories/village.repository';
import type { PopulationInput } from '../validators/population.validator';
import { AuditService, auditService } from './audit.service';

const villageNotFound = () => new NotFoundError('Village not found', 'VILLAGE_NOT_FOUND');
const sourceNotFound = () => new NotFoundError('Source not found', 'SOURCE_NOT_FOUND');
const recordNotFound = () => new NotFoundError(
  'Population record not found',
  'POPULATION_RECORD_NOT_FOUND',
);

const rethrowWriteError = (error: unknown): never => {
  if (error instanceof UniqueConstraintError
    && 'constraint' in error.parent
    && error.parent.constraint === 'population_records_village_year_source_unique') {
    throw new ConflictError(
      'This source already has a population record for the village and year',
      'POPULATION_RECORD_ALREADY_EXISTS',
    );
  }
  if (error instanceof ForeignKeyConstraintError) {
    if (error.index === 'population_records_village_id_fkey') throw villageNotFound();
    if (error.index === 'population_records_source_id_fkey') throw sourceNotFound();
  }
  throw error;
};

const auditView = (record: PopulationRecord) => ({
  villageId: record.villageId,
  sourceId: record.sourceId,
  year: record.year,
  population: record.population,
});

/**
 * Population estimates per village, year and source. Several sources may disagree
 * about the same year; each estimate is kept with its source rather than merged.
 */
export class PopulationService {
  constructor(
    private readonly repository: PopulationRepository = populationRepository,
    private readonly villages: Pick<VillageRepository, 'findEntityById'> = villageRepository,
    private readonly sources: Pick<SourceRepository, 'findById'> = sourceRepository,
    private readonly audit: AuditService = auditService,
    private readonly database: Sequelize = sequelize,
  ) {}

  async create(input: PopulationInput, actor: AuditActor) {
    return this.database
      .transaction(async (transaction) => {
        await this.ensureReferences(input, transaction);
        const record = await this.repository.create(input, { transaction });
        await this.audit.record(
          {
            actor,
            action: 'CREATE',
            entityType: 'PopulationRecord',
            entityId: record.id,
            villageId: record.villageId,
            after: auditView(record),
          },
          transaction,
        );
        return record;
      })
      .catch(rethrowWriteError);
  }

  async list(villageId: string) {
    await this.ensureVillage(villageId);
    return this.repository.findByVillage(villageId);
  }

  async update(id: string, input: PopulationInput, actor: AuditActor) {
    return this.database
      .transaction(async (transaction) => {
        const existing = await this.repository.findById(id, { transaction, lock: transaction.LOCK.UPDATE });
        if (!existing) throw recordNotFound();
        const before = auditView(existing);
        await this.ensureReferences(input, transaction);
        const updated = await this.repository.replace(id, input, { transaction });
        if (!updated) throw recordNotFound();
        await this.audit.record(
          {
            actor,
            action: 'UPDATE',
            entityType: 'PopulationRecord',
            entityId: id,
            villageId: updated.villageId,
            before,
            after: auditView(updated),
          },
          transaction,
        );
        return updated;
      })
      .catch(rethrowWriteError);
  }

  async delete(id: string, actor: AuditActor) {
    await this.database.transaction(async (transaction) => {
      const existing = await this.repository.findById(id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!existing) throw recordNotFound();
      await this.repository.delete(id, { transaction });
      await this.audit.record(
        {
          actor,
          action: 'DELETE',
          entityType: 'PopulationRecord',
          entityId: id,
          villageId: existing.villageId,
          before: auditView(existing),
        },
        transaction,
      );
    });
  }

  private async ensureVillage(id: string, transaction?: Transaction) {
    if (!(await this.villages.findEntityById(id, { transaction }))) throw villageNotFound();
  }

  private async ensureReferences(input: PopulationInput, transaction?: Transaction) {
    await this.ensureVillage(input.villageId, transaction);
    if (!(await this.sources.findById(input.sourceId, { transaction }))) throw sourceNotFound();
  }
}

export const populationService = new PopulationService();
