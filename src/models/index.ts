import type { Sequelize } from 'sequelize';
import { Governorate } from './governorate.model';
import { LocalAuthority } from './local-authority.model';
import { Village } from './village.model';
import { VillageName } from './village-name.model';
import { Geography } from './geography.model';
import { NearbyPlace } from './nearby-place.model';
import { AgriculturalProduct } from './agricultural-product.model';
import { EconomicActivity } from './economic-activity.model';
import { Facility } from './facility.model';
import { Role } from './role.model';
import { User } from './user.model';
import { Source } from './source.model';
import { PopulationRecord } from './population-record.model';
import { HistoricalOverview } from './historical-overview.model';
import { HistoricalEvent } from './historical-event.model';
import { HeritageItem } from './heritage-item.model';
import { Landmark } from './landmark.model';
import { AuditLog } from './audit-log.model';

export const initializeModels = (sequelize: Sequelize) => {
  if (!Governorate.sequelize) {
    Governorate.initModel(sequelize);
    LocalAuthority.initModel(sequelize);
    Village.initModel(sequelize);
    VillageName.initModel(sequelize);
    Geography.initModel(sequelize);
    NearbyPlace.initModel(sequelize);
    AgriculturalProduct.initModel(sequelize);
    EconomicActivity.initModel(sequelize);
    Facility.initModel(sequelize);
    Role.initModel(sequelize);
    User.initModel(sequelize);
    Source.initModel(sequelize);
    PopulationRecord.initModel(sequelize);
    HistoricalOverview.initModel(sequelize);
    HistoricalEvent.initModel(sequelize);
    HeritageItem.initModel(sequelize);
    Landmark.initModel(sequelize);
    // Shared audit trail; intentionally not associated so records outlive their subject.
    AuditLog.initModel(sequelize);

    Governorate.hasMany(LocalAuthority, {
      as: 'localAuthorities',
      foreignKey: 'governorateId',
      onUpdate: 'CASCADE',
      onDelete: 'RESTRICT',
    });
    LocalAuthority.belongsTo(Governorate, {
      as: 'governorate',
      foreignKey: 'governorateId',
      onUpdate: 'CASCADE',
      onDelete: 'RESTRICT',
    });
    // The database enforces (local_authority_id, governorate_id) as a composite key,
    // so a village and its local authority are always in the same governorate.
    LocalAuthority.hasMany(Village, { as: 'villages', foreignKey: 'localAuthorityId', constraints: false });
    Village.belongsTo(LocalAuthority, { as: 'localAuthority', foreignKey: 'localAuthorityId', constraints: false });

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

    const villageRelationship = {
      foreignKey: 'villageId',
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    };
    const sourceRelationship = {
      foreignKey: 'sourceId',
      onUpdate: 'CASCADE',
      onDelete: 'RESTRICT',
    };
    Village.hasMany(PopulationRecord, { ...villageRelationship, as: 'populationRecords' });
    PopulationRecord.belongsTo(Village, { ...villageRelationship, as: 'village' });
    Source.hasMany(PopulationRecord, { ...sourceRelationship, as: 'populationRecords' });
    PopulationRecord.belongsTo(Source, { ...sourceRelationship, as: 'source' });

    // History, heritage and landmarks (Person 4): each row is owned by its village.
    const villageOwnedAssociation = {
      foreignKey: 'villageId',
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    } as const;
    Village.hasMany(HistoricalOverview, { as: 'historicalOverviews', ...villageOwnedAssociation });
    HistoricalOverview.belongsTo(Village, { as: 'village', ...villageOwnedAssociation });
    Village.hasMany(HistoricalEvent, { as: 'historicalEvents', ...villageOwnedAssociation });
    HistoricalEvent.belongsTo(Village, { as: 'village', ...villageOwnedAssociation });
    Village.hasMany(HeritageItem, { as: 'heritageItems', ...villageOwnedAssociation });
    HeritageItem.belongsTo(Village, { as: 'village', ...villageOwnedAssociation });
    Village.hasMany(Landmark, { as: 'landmarks', ...villageOwnedAssociation });
    Landmark.belongsTo(Village, { as: 'village', ...villageOwnedAssociation });
  }

  return {
    Governorate,
    Village,
    VillageName,
    Geography,
    NearbyPlace,
    AgriculturalProduct,
    EconomicActivity,
    Facility,
    Role,
    User,
    Source,
    PopulationRecord,
    HistoricalOverview,
    HistoricalEvent,
    HeritageItem,
    Landmark,
    AuditLog,
  };
};

export {
  Governorate,
  LocalAuthority,
  Village,
  VillageName,
  Geography,
  NearbyPlace,
  AgriculturalProduct,
  EconomicActivity,
  Facility,
  Role,
  User,
  Source,
  PopulationRecord,
  HistoricalOverview,
  HistoricalEvent,
  HeritageItem,
  Landmark,
  AuditLog,
};

export { VILLAGE_NAME_TYPES } from './village-name.model';

export { ROLE_CODES } from './role.model';
export type { RoleCode } from './role.model';

export { ECONOMIC_SECTORS } from './economic-activity.model';
export type { EconomicSector } from './economic-activity.model';

export { FACILITY_CATEGORIES } from './facility.model';
export type { FacilityCategory } from './facility.model';

export { LOCAL_AUTHORITY_TYPES } from './local-authority.model';
export type { LocalAuthorityType } from './local-authority.model';
