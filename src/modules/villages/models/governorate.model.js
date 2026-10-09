const { Model, DataTypes } = require('sequelize');

class Governorate extends Model {
  static initModel(sequelize) {
    Governorate.init(
      {
        id: {
          type: DataTypes.UUID,
          defaultValue: DataTypes.UUIDV4,
          primaryKey: true,
          allowNull: false,
        },
        nameAr: {
          type: DataTypes.STRING(150),
          allowNull: false,
          unique: true,
          validate: { notEmpty: true },
        },
        nameEn: {
          type: DataTypes.STRING(150),
          allowNull: false,
          unique: true,
          validate: { notEmpty: true },
        },
      },
      {
        sequelize,
        modelName: 'Governorate',
        tableName: 'governorates',
        underscored: true,
        timestamps: true,
      },
    );

    return Governorate;
  }
}

module.exports = { Governorate };

