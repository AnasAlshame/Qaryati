import type { Sequelize } from 'sequelize';
import { Governorate } from './governorate.model';
import { Village } from './village.model';
import { VillageName } from './village-name.model';
import { Geography } from './geography.model';
import { NearbyPlace } from './nearby-place.model';

export const initializeModels = (sequelize: Sequelize) => {
  if (!Governorate.sequelize) {
    Governorate.initModel(sequelize);
    Village.initModel(sequelize);
    VillageName.initModel(sequelize);
    Geography.initModel(sequelize);
    NearbyPlace.initModel(sequelize);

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

    // Geography and NearbyPlace
    Village.hasOne(Geography, {
      as: 'geography',
      foreignKey: 'villageId',
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    });
    Geography.belongsTo(Village, {
      as: 'village',
      foreignKey: 'villageId',
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    });
    Village.hasMany(NearbyPlace, {
      as: 'nearbyPlaces',
      foreignKey: 'villageId',
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    });
    NearbyPlace.belongsTo(Village, {
      as: 'village',
      foreignKey: 'villageId',
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    });
    NearbyPlace.belongsTo(Village, {
      as: 'relatedVillage',
      foreignKey: 'relatedVillageId',
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
    });
  }

  return { Governorate, Village, VillageName, Geography, NearbyPlace };
};

export { Governorate, Village, VillageName, Geography, NearbyPlace };
export { VILLAGE_NAME_TYPES } from './village-name.model';