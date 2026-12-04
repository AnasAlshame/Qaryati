import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model,
  NonAttribute,
  Sequelize,
} from 'sequelize';
import type { Governorate } from './governorate.model';
import type { LocalAuthority } from './local-authority.model';
import type { VillageName } from './village-name.model';

export class Village extends Model<
  InferAttributes<Village>,
  InferCreationAttributes<Village>
> {
  declare id: CreationOptional<string>;
  declare nameOrigin: string | null;
  declare governorateId: string;
  declare localAuthorityId: CreationOptional<string | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare governorate?: NonAttribute<Governorate>;
  declare localAuthority?: NonAttribute<LocalAuthority | null>;
  declare names?: NonAttribute<VillageName[]>;

  static initModel(sequelize: Sequelize): typeof Village {
    Village.init(
      {
        id: {
          type: DataTypes.UUID,
          defaultValue: DataTypes.UUIDV4,
          primaryKey: true,
          allowNull: false,
        },
        nameOrigin: {
          type: DataTypes.TEXT,
          allowNull: true,
        },
        governorateId: {
          type: DataTypes.UUID,
          allowNull: false,
        },
        localAuthorityId: {
          type: DataTypes.UUID,
          allowNull: true,
          defaultValue: null,
        },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      {
        sequelize,
        modelName: 'Village',
        tableName: 'villages',
        underscored: true,
        timestamps: true,
        indexes: [{ fields: ['governorate_id'] }],
      },
    );

    return Village;
  }
}
