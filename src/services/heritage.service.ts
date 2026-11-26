import type { Sequelize, Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import { ConflictError, NotFoundError } from '../errors/app-error';
import type { AuditActor } from '../interfaces/audit.interface';
import type {
  CreateHeritageItemInput,
  ListHeritageItemsInput,
} from '../interfaces/heritage.interface';
import type { Pagination } from '../interfaces/pagination.interface';
import type { SourceReference } from '../interfaces/source-reference.interface';
import { HeritageRepository, heritageRepository } from '../repositories/heritage.repository';
import { AuditService, auditService } from './audit.service';

interface HeritageItemPlain {
  id: string;
  villageId: string;
  category: string;
  name: string;
  description: string | null;
  sources: SourceReference[];
  createdAt: Date;
  updatedAt: Date;
}

export const serializeHeritageItem = (item: {
  get(options: { plain: true }): HeritageItemPlain;
}) => {
  const plain = item.get({ plain: true });
  return {
    id: plain.id,
    villageId: plain.villageId,
    category: plain.category,
    name: plain.name,
    description: plain.description,
    sources: plain.sources ?? [],
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
};

/** Intangible cultural practices of a village (crafts, foods, customs, ...). */
export class HeritageService {
  constructor(
    private readonly repository: HeritageRepository = heritageRepository,
    private readonly database: Pick<Sequelize, 'transaction'> = sequelize,
    private readonly audit: AuditService = auditService,
  ) {}

  /** The write and its audit record commit or roll back together. */
  create(input: CreateHeritageItemInput, actor: AuditActor) {
    return this.database.transaction(async (transaction) => {
      await this.ensureVillageExists(input.villageId, transaction);
      const duplicate = await this.repository.findDuplicate(
        input.villageId,
        input.category,
        input.name,
        { transaction },
      );
      if (duplicate) {
        throw new ConflictError(
          'This heritage item already exists for the village and category',
          'HERITAGE_ITEM_ALREADY_EXISTS',
          { existingHeritageItemId: duplicate.id },
        );
      }

      const created = await this.repository.create(
        {
          villageId: input.villageId,
          category: input.category,
          name: input.name,
          description: input.description ?? null,
          sources: input.sources ?? [],
        },
        { transaction },
      );
      const item = serializeHeritageItem(created);
      await this.audit.record(
        {
          actor,
          action: 'CREATE',
          entityType: 'HeritageItem',
          entityId: item.id,
          villageId: input.villageId,
          before: null,
          after: item,
        },
        transaction,
      );
      return item;
    });
  }

  async listByVillage(villageId: string, options: ListHeritageItemsInput) {
    await this.ensureVillageExists(villageId);
    const { page, limit, category } = options;
    const result = await this.repository.findPage(villageId, {
      offset: (page - 1) * limit,
      limit,
      category,
    });
    const pagination: Pagination = {
      page,
      limit,
      totalItems: result.count,
      totalPages: Math.ceil(result.count / limit),
    };
    return { items: result.rows.map(serializeHeritageItem), pagination };
  }

  private async ensureVillageExists(villageId: string, transaction?: Transaction) {
    // KEY SHARE blocks a concurrent village delete until this transaction finishes.
    const village = await this.repository.findVillageById(
      villageId,
      transaction ? { transaction, lock: transaction.LOCK.KEY_SHARE } : {},
    );
    if (!village) throw new NotFoundError('Village not found', 'VILLAGE_NOT_FOUND');
  }
}

export const heritageService = new HeritageService();
