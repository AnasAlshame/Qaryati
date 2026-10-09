import type { Sequelize } from 'sequelize';
import { Governorate } from './governorate.model';
import { Village } from './village.model';
import { VillageName } from './village-name.model';

export const initializeModels = (sequelize: Sequelize) => {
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

export { Governorate, Village, VillageName };
export { VILLAGE_NAME_TYPES } from './village-name.model';
