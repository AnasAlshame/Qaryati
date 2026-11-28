import type { Sequelize } from 'sequelize';
import { Governorate } from './governorate.model';
import { Village } from './village.model';
import { VillageName } from './village-name.model';
import { Source } from './source.model';
import { PopulationRecord } from './population-record.model';

export const initializeModels = (sequelize: Sequelize) => {
  if (!Governorate.sequelize) {
    Governorate.initModel(sequelize);
    Village.initModel(sequelize);
    VillageName.initModel(sequelize);
    Source.initModel(sequelize);
    PopulationRecord.initModel(sequelize);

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
  }

  return { Governorate, Village, VillageName, Source, PopulationRecord };
};

export { Governorate, Village, VillageName, Source, PopulationRecord };
export { VILLAGE_NAME_TYPES } from './village-name.model';
