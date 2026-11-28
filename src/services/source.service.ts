import { RequestValidationError } from '../errors/app-error';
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
    return this.repository.create({ title, url: url ?? null, reference: reference ?? null });
  }

  list() {
    return this.repository.findAll();
  }
}

export const sourceService = new SourceService();
