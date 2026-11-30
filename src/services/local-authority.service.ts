import type { Sequelize, Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import { ConflictError, NotFoundError } from '../errors/app-error';
import type { AuditActor } from '../interfaces/audit.interface';
import type { Pagination } from '../interfaces/pagination.interface';
import type { LocalAuthority, LocalAuthorityType } from '../models';
import {
  LocalAuthorityRepository,
  localAuthorityRepository,
} from '../repositories/local-authority.repository';
import { AuditService, auditService } from './audit.service';

export interface CreateLocalAuthorityInput {
  governorateId: string;
  nameAr: string;
  nameEn?: string | null;
  authorityType: LocalAuthorityType;
}

export type UpdateLocalAuthorityInput = Partial<Omit<CreateLocalAuthorityInput, 'governorateId'>>;

export interface ListLocalAuthoritiesInput {
  page: number;
  limit: number;
  governorateId?: string;
  search?: string;
}

export const serializeLocalAuthority = (authority: LocalAuthority) => ({
  id: authority.id,
  governorateId: authority.governorateId,
  nameAr: authority.nameAr,
  nameEn: authority.nameEn,
  authorityType: authority.authorityType,
  createdAt: authority.createdAt,
  updatedAt: authority.updatedAt,
});

const notFound = () => new NotFoundError('Local authority not found', 'LOCAL_AUTHORITY_NOT_FOUND');
const duplicate = () =>
  new ConflictError(
    'A local authority with this Arabic name already exists in the governorate',
    'LOCAL_AUTHORITY_ALREADY_EXISTS',
  );

export class LocalAuthorityService {
  constructor(
    private readonly repository: LocalAuthorityRepository = localAuthorityRepository,
    private readonly audit: AuditService = auditService,
    private readonly database: Sequelize = sequelize,
  ) {}

  async listGovernorates() {
    const governorates = await this.repository.listGovernorates();
    return governorates.map(({ id, nameAr, nameEn }) => ({ id, nameAr, nameEn }));
  }

  async list(input: ListLocalAuthoritiesInput): Promise<{
    items: ReturnType<typeof serializeLocalAuthority>[];
    pagination: Pagination;
  }> {
    const { rows, count } = await this.repository.findPage({
      governorateId: input.governorateId,
      search: input.search,
      offset: (input.page - 1) * input.limit,
      limit: input.limit,
    });
    return {
      items: rows.map(serializeLocalAuthority),
      pagination: {
        page: input.page,
        limit: input.limit,
        totalItems: count,
        totalPages: Math.ceil(count / input.limit),
      },
    };
  }

  async getById(id: string) {
    const authority = await this.repository.findById(id);
    if (!authority) throw notFound();
    return serializeLocalAuthority(authority);
  }

  async create(input: CreateLocalAuthorityInput, actor: AuditActor) {
    return this.database.transaction(async (transaction) => {
      const governorate = await this.repository.findGovernorateById(input.governorateId, { transaction });
      if (!governorate) throw new NotFoundError('Governorate not found', 'GOVERNORATE_NOT_FOUND');
      await this.ensureUnique(input.governorateId, input.nameAr, undefined, transaction);

      const authority = await this.repository.create(
        {
          governorateId: input.governorateId,
          nameAr: input.nameAr,
          nameEn: input.nameEn ?? null,
          authorityType: input.authorityType,
        },
        { transaction },
      );
      const after = serializeLocalAuthority(authority);
      await this.audit.record(
        { actor, action: 'CREATE', entityType: 'LocalAuthority', entityId: authority.id, after },
        transaction,
      );
      return after;
    });
  }

  async update(id: string, input: UpdateLocalAuthorityInput, actor: AuditActor) {
    return this.database.transaction(async (transaction) => {
      const authority = await this.repository.findById(id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!authority) throw notFound();
      const before = serializeLocalAuthority(authority);
      if (input.nameAr !== undefined) {
        await this.ensureUnique(authority.governorateId, input.nameAr, id, transaction);
      }

      await this.repository.update(authority, input, { transaction });
      const after = serializeLocalAuthority(authority);
      await this.audit.record(
        { actor, action: 'UPDATE', entityType: 'LocalAuthority', entityId: id, before, after },
        transaction,
      );
      return after;
    });
  }

  /** Villages it served keep existing; the database clears their link (SET NULL). */
  async delete(id: string, actor: AuditActor): Promise<void> {
    await this.database.transaction(async (transaction) => {
      const authority = await this.repository.findById(id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!authority) throw notFound();
      const unlinkedVillages = await this.repository.countVillages(id, { transaction });
      const before = { ...serializeLocalAuthority(authority), unlinkedVillages };
      await this.repository.delete(authority, { transaction });
      await this.audit.record(
        { actor, action: 'DELETE', entityType: 'LocalAuthority', entityId: id, before },
        transaction,
      );
    });
  }

  private async ensureUnique(
    governorateId: string,
    nameAr: string,
    excludeId: string | undefined,
    transaction: Transaction,
  ): Promise<void> {
    if (await this.repository.findDuplicate(governorateId, nameAr, excludeId, { transaction })) {
      throw duplicate();
    }
  }
}

export const localAuthorityService = new LocalAuthorityService();
