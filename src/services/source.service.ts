import { UniqueConstraintError } from 'sequelize';
import { ConflictError, RequestValidationError } from '../errors/app-error';
import { SourceRepository, sourceRepository } from '../repositories/source.repository';
import { sourceInput } from '../validators/source.validator';

export class SourceService {
  constructor(private readonly repository: SourceRepository = sourceRepository) {}

  async create(input: unknown) {
    const result = sourceInput.safeParse(input);
    if (!result.success) {
      throw new RequestValidationError(
        'Request validation failed',
        result.error.issues.map(({ path, message }) => ({
          path: ['body', ...path].join('.'),
          message,
        })),
      );
    }
    const { title, url, reference } = result.data;
    try {
      return await this.repository.create({ title, url: url ?? null, reference: reference ?? null });
    } catch (error) {
      if (error instanceof UniqueConstraintError
        && 'constraint' in error.parent
        && error.parent.constraint === 'sources_citation_unique') {
        throw new ConflictError('A source with this citation already exists', 'SOURCE_ALREADY_EXISTS');
      }
      throw error;
    }
  }

  list() {
    return this.repository.findAll();
  }
}

export const sourceService = new SourceService();
