import type { Sequelize } from 'sequelize';
import { Governorate } from './governorate.model';
import { Village } from './village.model';
import { VillageName } from './village-name.model';
import { AgriculturalProduct } from './agricultural-product.model';
import { EconomicActivity } from './economic-activity.model';
import { Facility } from './facility.model';
import { Role } from './role.model';
import { User } from './user.model';

export const initializeModels = (sequelize: Sequelize) => {
  if (!Governorate.sequelize) {
    Governorate.initModel(sequelize);
    Village.initModel(sequelize);
    VillageName.initModel(sequelize);
    AgriculturalProduct.initModel(sequelize);
    EconomicActivity.initModel(sequelize);
    Facility.initModel(sequelize);
    Role.initModel(sequelize);
    User.initModel(sequelize);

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

    Village.hasMany(AgriculturalProduct, {
      as: 'agriculturalProducts',
      foreignKey: 'villageId',
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    });

    AgriculturalProduct.belongsTo(Village, {
      as: 'village',
      foreignKey: 'villageId',
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    });

    Village.hasMany(EconomicActivity, {
      as: 'economicActivities',
      foreignKey: 'villageId',
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    });

    EconomicActivity.belongsTo(Village, {
      as: 'village',
      foreignKey: 'villageId',
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    });

    Village.hasMany(Facility, {
      as: 'facilities',
      foreignKey: 'villageId',
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    });

    Facility.belongsTo(Village, {
      as: 'village',
      foreignKey: 'villageId',
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    });

    Role.hasMany(User, {
      as: 'users',
      foreignKey: 'roleId',
      onUpdate: 'CASCADE',
      onDelete: 'RESTRICT',
    });

    User.belongsTo(Role, {
      as: 'role',
      foreignKey: 'roleId',
      onUpdate: 'CASCADE',
      onDelete: 'RESTRICT',
    });
  }

  return {
    Governorate,
    Village,
    VillageName,
    AgriculturalProduct,
    EconomicActivity,
    Facility,
    Role,
    User,
  };
};

export {
  Governorate,
  Village,
  VillageName,
  AgriculturalProduct,
  EconomicActivity,
  Facility,
  Role,
  User,
};

export { VILLAGE_NAME_TYPES } from './village-name.model';
export { ROLE_CODES } from './role.model';
export type { RoleCode } from './role.model';

export { ECONOMIC_SECTORS } from './economic-activity.model';
export type { EconomicSector } from './economic-activity.model';

export { FACILITY_CATEGORIES } from './facility.model';
export type { FacilityCategory } from './facility.model';
