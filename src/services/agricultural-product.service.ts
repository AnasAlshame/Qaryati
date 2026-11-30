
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
  ) {
    await this.ensureVillageExists(villageId);

    const product = await this.repository.createProduct({
      villageId,
      nameAr: input.nameAr,
      nameEn: input.nameEn ?? null,
      description: input.description ?? null,
    });

    return serializeAgriculturalProduct(product);
  }

  async update(
    villageId: string,
    productId: string,
    input: UpdateAgriculturalProductInput,
  ) {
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

    const updated = await this.repository.updateProduct(
      product,
      input,
    );

    return serializeAgriculturalProduct(updated);
  }

  async delete(
    villageId: string,
    productId: string,
  ): Promise<void> {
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

    await this.repository.deleteProduct(product);
  }

  private async ensureVillageExists(
    villageId: string,
  ): Promise<void> {
    const village = await this.repository.findVillageById(
      villageId,
    );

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
