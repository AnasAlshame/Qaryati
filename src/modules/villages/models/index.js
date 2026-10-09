const { Governorate } = require('./governorate.model');
const { Village } = require('./village.model');
const { VillageName, VILLAGE_NAME_TYPES } = require('./village-name.model');

const initializeVillageModels = (sequelize) => {
  if (!Governorate.sequelize) {
    Governorate.initModel(sequelize);
    Village.initModel(sequelize);
    VillageName.initModel(sequelize);

    Governorate.hasMany(Village, {
      as: 'villages',
      foreignKey: 'governorateId',
      onUpdate: 'CASCADE',
      onDelete: 'RESTRICT',
    });
    Village.belongsTo(Governorate, {
      as: 'governorate',
      foreignKey: 'governorateId',
      onUpdate: 'CASCADE',
      onDelete: 'RESTRICT',
    });

    Village.hasMany(VillageName, {
      as: 'names',
      foreignKey: 'villageId',
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    });
    VillageName.belongsTo(Village, {
      as: 'village',
      foreignKey: 'villageId',
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    });
  }

  return { Governorate, Village, VillageName };
};

module.exports = {
  initializeVillageModels,
  Governorate,
  Village,
  VillageName,
  VILLAGE_NAME_TYPES,
};

