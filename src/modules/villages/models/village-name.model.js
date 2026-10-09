const { Model, DataTypes } = require('sequelize');

const VILLAGE_NAME_TYPES = Object.freeze([
  'CURRENT',
  'ALTERNATIVE',
  'TRANSLITERATION',
  'FORMER',
  'HISTORICAL',
]);

class VillageName extends Model {
  static initModel(sequelize) {
    VillageName.init(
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
        name: {
          type: DataTypes.STRING(255),
          allowNull: false,
          validate: { notEmpty: true },
        },
        language: {
          type: DataTypes.STRING(10),
          allowNull: false,
          validate: {
            notEmpty: true,
            is: /^[a-z]{2,3}(?:-[A-Za-z0-9]+)*$/,
          },
        },
        type: {
          type: DataTypes.ENUM(...VILLAGE_NAME_TYPES),
          allowNull: false,
        },
      },
      {
        sequelize,
        modelName: 'VillageName',
        tableName: 'village_names',
        underscored: true,
        timestamps: true,
        indexes: [
          { fields: ['village_id'] },
          { fields: ['village_id', 'type'] },
          // The case-insensitive unique expression index is migration-owned.
          // Sequelize model indexes cannot represent lower(name) portably.
          {
            unique: true,
            fields: ['village_id', 'language'],
            where: { type: 'CURRENT' },
            name: 'village_names_one_current_per_language',
          },
        ],
      },
    );

    return VillageName;
  }
}

module.exports = { VillageName, VILLAGE_NAME_TYPES };
