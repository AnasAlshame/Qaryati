const { Model, DataTypes } = require('sequelize');

class Village extends Model {
  static initModel(sequelize) {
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

module.exports = { Village };

