
import type { Sequelize, Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import type { AuditActor } from '../interfaces/audit.interface';
import { AuditService, auditService } from './audit.service';
import { NotFoundError } from '../errors/app-error';
import type { Pagination } from '../interfaces/pagination.interface';
import type { AgriculturalProduct } from '../models';
import {
  AgriculturalProductRepository,
  agriculturalProductRepository,
} from '../repositories/agricultural-product.repository';

export interface CreateAgriculturalProductInput {
  nameAr: string;
  nameEn?: string | null;
  description?: string | null;
}

export type UpdateAgriculturalProductInput =
  Partial<CreateAgriculturalProductInput>;

export interface ListAgriculturalProductsInput {
  page: number;
  limit: number;
}

export const serializeAgriculturalProduct = (
  product: AgriculturalProduct,
) => ({
  id: product.id,
  villageId: product.villageId,
  nameAr: product.nameAr,
  nameEn: product.nameEn,
  description: product.description,
  createdAt: product.createdAt,
  updatedAt: product.updatedAt,
});

export class AgriculturalProductService {
  constructor(
    private readonly repository: AgriculturalProductRepository =
      agriculturalProductRepository,
    private readonly audit: AuditService = auditService,
    private readonly database: Sequelize = sequelize,
  ) {}

  async list(
    villageId: string,
    options: ListAgriculturalProductsInput,
  ): Promise<{
    agriculturalProducts: ReturnType<
      typeof serializeAgriculturalProduct
    >[];
    pagination: Pagination;
  }> {
    await this.ensureVillageExists(villageId);

    const { page, limit } = options;

    const result = await this.repository.findPageByVillage(
      villageId,
      {
        offset: (page - 1) * limit,
        limit,
      },
    );

    return {
      agriculturalProducts: result.rows.map(
        serializeAgriculturalProduct,
      ),
      pagination: {
        page,
        limit,
        totalItems: result.count,
        totalPages: Math.ceil(result.count / limit),
      },
    };
  }

  async getById(villageId: string, productId: string) {
    await this.ensureVillageExists(villageId);

    const product = await this.repository.findById(
      villageId,
      productId,
    );

    if (!product) {
      throw new NotFoundError(
        'Agricultural product not found',
        'AGRICULTURAL_PRODUCT_NOT_FOUND',
      );
    }

    return serializeAgriculturalProduct(product);
  }

  async create(
    villageId: string,
    input: CreateAgriculturalProductInput,
    actor: AuditActor,
  ) {
    return this.database.transaction(async (transaction) => {
      await this.ensureVillageExists(villageId, transaction);

      const product = await this.repository.createProduct(
        {
          villageId,
          nameAr: input.nameAr,
          nameEn: input.nameEn ?? null,
          description: input.description ?? null,
        },
        { transaction },
      );
      const after = serializeAgriculturalProduct(product);
      await this.audit.record(
        { actor, action: 'CREATE', entityType: 'AgriculturalProduct', entityId: product.id, villageId, after },
        transaction,
      );
      return after;
    });
  }

  async update(
    villageId: string,
    productId: string,
    input: UpdateAgriculturalProductInput,
    actor: AuditActor,
  ) {
    return this.database.transaction(async (transaction) => {
      await this.ensureVillageExists(villageId, transaction);
      const product = await this.findForWrite(villageId, productId, transaction);
      const before = serializeAgriculturalProduct(product);

      const updated = await this.repository.updateProduct(product, input, { transaction });
      const after = serializeAgriculturalProduct(updated);
      await this.audit.record(
        { actor, action: 'UPDATE', entityType: 'AgriculturalProduct', entityId: productId, villageId, before, after },
        transaction,
      );
      return after;
    });
  }

  async delete(
    villageId: string,
    productId: string,
    actor: AuditActor,
  ): Promise<void> {
    await this.database.transaction(async (transaction) => {
      await this.ensureVillageExists(villageId, transaction);
      const product = await this.findForWrite(villageId, productId, transaction);
      const before = serializeAgriculturalProduct(product);

      await this.repository.deleteProduct(product, { transaction });
      await this.audit.record(
        { actor, action: 'DELETE', entityType: 'AgriculturalProduct', entityId: productId, villageId, before },
        transaction,
      );
    });
  }

  private async findForWrite(
    villageId: string,
    productId: string,
    transaction: Transaction,
  ): Promise<AgriculturalProduct> {
    const product = await this.repository.findById(villageId, productId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!product) {
      throw new NotFoundError(
        'Agricultural product not found',
        'AGRICULTURAL_PRODUCT_NOT_FOUND',
      );
    }
    return product;
  }

  private async ensureVillageExists(
    villageId: string,
    transaction?: Transaction,
  ): Promise<void> {
    const village = transaction
      ? await this.repository.findVillageById(villageId, { transaction })
      : await this.repository.findVillageById(villageId);

    if (!village) {
      throw new NotFoundError(
        'Village not found',
        'VILLAGE_NOT_FOUND',
      );
    }
  }
}

export const agriculturalProductService =
  new AgriculturalProductService();
