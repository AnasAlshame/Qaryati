import { UniqueConstraintError, type Sequelize } from 'sequelize';
import { sequelize } from '../config/database';
import { ConflictError } from '../errors/app-error';
import type { AuditActor } from '../interfaces/audit.interface';
import type { Pagination } from '../interfaces/pagination.interface';
import { SourceRepository, sourceRepository } from '../repositories/source.repository';
import type { ListSourcesInput, SourceInput } from '../validators/source.validator';
import { AuditService, auditService } from './audit.service';

/** Citations shared by population records (and referenced in provenance). */
export class SourceService {
  constructor(
    private readonly repository: SourceRepository = sourceRepository,
    private readonly audit: AuditService = auditService,
    private readonly database: Sequelize = sequelize,
  ) {}

  /** `input` has already been validated and trimmed by `createSourceSchema`. */
  async create(input: SourceInput, actor: AuditActor) {
    try {
      return await this.database.transaction(async (transaction) => {
        const source = await this.repository.create(
          { title: input.title, url: input.url ?? null, reference: input.reference ?? null },
          { transaction },
        );
        await this.audit.record(
          {
            actor,
            action: 'CREATE',
            entityType: 'Source',
            entityId: source.id,
            after: { title: source.title, url: source.url, reference: source.reference },
          },
          transaction,
        );
        return source;
      });
    } catch (error) {
      if (error instanceof UniqueConstraintError
        && 'constraint' in error.parent
        && error.parent.constraint === 'sources_citation_unique') {
        throw new ConflictError('A source with this citation already exists', 'SOURCE_ALREADY_EXISTS');
      }
      throw error;
    }
  }

  async list(input: ListSourcesInput): Promise<{ sources: unknown[]; pagination: Pagination }> {
    const { rows, count } = await this.repository.findPage({
      offset: (input.page - 1) * input.limit,
      limit: input.limit,
      search: input.search,
    });
    return {
      sources: rows,
      pagination: {
        page: input.page,
        limit: input.limit,
        totalItems: count,
        totalPages: Math.ceil(count / input.limit),
      },
    };
  }
}

export const sourceService = new SourceService();
