
import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model,
  NonAttribute,
  Sequelize,
} from 'sequelize';
import type { Village } from './village.model';

export class AgriculturalProduct extends Model<
  InferAttributes<AgriculturalProduct>,
  InferCreationAttributes<AgriculturalProduct>
> {
  declare id: CreationOptional<string>;
  declare villageId: string;
  declare nameAr: string;
  declare nameEn: string | null;
  declare description: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare village?: NonAttribute<Village>;

  static initModel(sequelize: Sequelize): typeof AgriculturalProduct {
    AgriculturalProduct.init(
      {
        id: {
          type: DataTypes.UUID,
          defaultValue: DataTypes.UUIDV4,
          primaryKey: true,
          allowNull: false,
        },
        villageId: {
          type: DataTypes.UUID,
          allowNull: false,
        },
        nameAr: {
          type: DataTypes.STRING(150),
          allowNull: false,
          validate: {
            notEmpty: true,
          },
        },
        nameEn: {
          type: DataTypes.STRING(150),
          allowNull: true,
        },
        description: {
          type: DataTypes.TEXT,
          allowNull: true,
        },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      {
        sequelize,
        modelName: 'AgriculturalProduct',
        tableName: 'agricultural_products',
        underscored: true,
        timestamps: true,
        indexes: [
          {
            name: 'agricultural_products_village_id_idx',
            fields: ['village_id'],
          },
        ],
      },
    );

    return AgriculturalProduct;
  }
}
