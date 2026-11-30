
import type { Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import {
  AgriculturalProduct,
  Village,
  initializeModels,
} from '../models';

interface QueryOptions {
  transaction?: Transaction;
  lock?: Transaction['LOCK'][keyof Transaction['LOCK']];
}

interface PageOptions {
  offset: number;
  limit: number;
}

type CreateProductValues = Pick<
  AgriculturalProduct,
  'villageId' | 'nameAr' | 'nameEn' | 'description'
>;

type UpdateProductValues = Partial<
  Pick<AgriculturalProduct, 'nameAr' | 'nameEn' | 'description'>
>;

export class AgriculturalProductRepository {
  private initializeModels(): void {
    initializeModels(sequelize);
  }

  findVillageById(
    villageId: string,
    options: QueryOptions = {},
  ) {
    this.initializeModels();

    return Village.findByPk(villageId, options);
  }

  findPageByVillage(
    villageId: string,
    { offset, limit }: PageOptions,
  ) {
    this.initializeModels();

    return AgriculturalProduct.findAndCountAll({
      where: { villageId },
      offset,
      limit,
      order: [
        ['createdAt', 'DESC'],
        ['id', 'ASC'],
      ],
    });
  }

  findById(
    villageId: string,
    productId: string,
    options: QueryOptions = {},
  ) {
    this.initializeModels();

    return AgriculturalProduct.findOne({
      where: {
        id: productId,
        villageId,
      },
      ...options,
    });
  }

  createProduct(
    values: CreateProductValues,
    options: QueryOptions = {},
  ) {
    this.initializeModels();

    return AgriculturalProduct.create(values, options);
  }

  updateProduct(
    product: AgriculturalProduct,
    values: UpdateProductValues,
    options: QueryOptions = {},
  ) {
    return product.update(values, options);
  }

  deleteProduct(
    product: AgriculturalProduct,
    options: QueryOptions = {},
  ) {
    return product.destroy(options);
  }
}

export const agriculturalProductRepository =
  new AgriculturalProductRepository();
