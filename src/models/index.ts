import type { Sequelize } from 'sequelize';
import { AuditLog } from './audit-log.model';
import { Governorate } from './governorate.model';
import { HeritageItem } from './heritage-item.model';
import { HistoricalEvent } from './historical-event.model';
import { HistoricalOverview } from './historical-overview.model';
import { Landmark } from './landmark.model';
import { Village } from './village.model';
import { VillageName } from './village-name.model';

export const initializeModels = (sequelize: Sequelize) => {
  if (!Governorate.sequelize) {
    Governorate.initModel(sequelize);
    Village.initModel(sequelize);
    VillageName.initModel(sequelize);
    HistoricalOverview.initModel(sequelize);
    HistoricalEvent.initModel(sequelize);
    HeritageItem.initModel(sequelize);
    Landmark.initModel(sequelize);
    // Shared audit trail; intentionally not associated so records outlive their subject.
    AuditLog.initModel(sequelize);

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
    HistoricalOverview,
    HistoricalEvent,
    HeritageItem,
    Landmark,
    AuditLog,
  };
};

export {
  AuditLog,
  Governorate,
  HeritageItem,
  HistoricalEvent,
  HistoricalOverview,
  Landmark,
  Village,
  VillageName,
};
export { VILLAGE_NAME_TYPES } from './village-name.model';
