import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model,
  NonAttribute,
  Sequelize,
} from 'sequelize';
import type { SourceReference } from '../interfaces/source-reference.interface';
import type { Village } from './village.model';

/** Intangible cultural practices. Physical places belong in Landmark instead. */
export const HERITAGE_CATEGORIES = [
  'CRAFT',
  'FOOD',
  'AGRICULTURAL_PRACTICE',
  'CUSTOM',
  'FOLKLORE',
  'MUSIC_DANCE',
  'DRESS',
  'OTHER',
] as const;

export class HeritageItem extends Model<
  InferAttributes<HeritageItem>,
  InferCreationAttributes<HeritageItem>
> {
  declare id: CreationOptional<string>;
  declare villageId: string;
  declare category: (typeof HERITAGE_CATEGORIES)[number];
  declare name: string;
  declare description: string | null;
  declare sources: CreationOptional<SourceReference[]>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare village?: NonAttribute<Village>;

  static initModel(sequelize: Sequelize): typeof HeritageItem {
    HeritageItem.init(
      {
        id: {
          type: DataTypes.UUID,
          defaultValue: DataTypes.UUIDV4,
          primaryKey: true,
          allowNull: false,
        },
        villageId: { type: DataTypes.UUID, allowNull: false },
        category: { type: DataTypes.ENUM(...HERITAGE_CATEGORIES), allowNull: false },
        name: {
          type: DataTypes.STRING(255),
          allowNull: false,
          validate: { notEmpty: true },
        },
        description: { type: DataTypes.TEXT, allowNull: true },
        sources: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      {
        sequelize,
        modelName: 'HeritageItem',
        tableName: 'heritage_items',
        underscored: true,
        timestamps: true,
      },
    );

    return HeritageItem;
  }
}
