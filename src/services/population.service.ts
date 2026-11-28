import { ForeignKeyConstraintError, UniqueConstraintError } from 'sequelize';
import { ConflictError, NotFoundError } from '../errors/app-error';
import { PopulationRepository, populationRepository } from '../repositories/population.repository';
import { SourceRepository, sourceRepository } from '../repositories/source.repository';
import { VillageRepository, villageRepository } from '../repositories/village.repository';
import type { PopulationInput } from '../validators/population.validator';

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

export class PopulationService {
  constructor(
    private readonly repository: PopulationRepository = populationRepository,
    private readonly villages: Pick<VillageRepository, 'findEntityById'> = villageRepository,
    private readonly sources: Pick<SourceRepository, 'findById'> = sourceRepository,
  ) {}

  async create(input: PopulationInput) {
    await this.ensureReferences(input);
    return this.repository.create(input).catch(rethrowWriteError);
  }

  async list(villageId: string) {
    await this.ensureVillage(villageId);
    return this.repository.findByVillage(villageId);
  }

  async update(id: string, input: PopulationInput) {
    if (!(await this.repository.findById(id))) throw recordNotFound();
    await this.ensureReferences(input);
    const updated = await this.repository.replace(id, input).catch(rethrowWriteError);
    if (!updated) throw recordNotFound();
    return updated;
  }

  async delete(id: string) {
    const deleted = await this.repository.delete(id);
    if (!deleted) throw recordNotFound();
  }

  private async ensureVillage(id: string) {
    if (!(await this.villages.findEntityById(id))) throw villageNotFound();
  }

  private async ensureReferences(input: PopulationInput) {
    await this.ensureVillage(input.villageId);
    if (!(await this.sources.findById(input.sourceId))) throw sourceNotFound();
  }
}

export const populationService = new PopulationService();
