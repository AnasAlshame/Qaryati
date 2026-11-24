import { col, fn, Op, Transaction, where } from 'sequelize';
import { sequelize } from '../config/database';
import type { PartialDate } from '../interfaces/history.interface';
import type { SourceReference } from '../interfaces/source-reference.interface';
import {
  HistoricalEvent,
  HistoricalOverview,
  initializeModels,
  Village,
} from '../models';

interface QueryOptions {
  transaction?: Transaction;
  lock?: Transaction['LOCK'][keyof Transaction['LOCK']];
}

export interface HistoricalEventValues {
  villageId: string;
  title: string;
  description: string | null;
  startYear: number;
  startMonth: number | null;
  startDay: number | null;
  endYear: number | null;
  endMonth: number | null;
  endDay: number | null;
  isApproximate: boolean;
  certainty: HistoricalEvent['certainty'];
  sources: SourceReference[];
}

export class HistoryRepository {
  private initializeModels(): void {
    initializeModels(sequelize);
  }

  findVillageById(id: string, options: QueryOptions = {}) {
    this.initializeModels();
    return Village.findByPk(id, { attributes: ['id'], ...options });
  }

  findCurrentOverview(villageId: string, options: QueryOptions = {}) {
    this.initializeModels();
    return HistoricalOverview.findOne({
      where: { villageId },
      order: [['revision', 'DESC']],
      ...options,
    });
  }

  createOverview(
    values: { villageId: string; revision: number; summary: string; sources: SourceReference[] },
    options: QueryOptions = {},
  ) {
    this.initializeModels();
    return HistoricalOverview.create(values, options);
  }

  findDuplicateEvent(
    villageId: string,
    title: string,
    startDate: PartialDate,
    options: QueryOptions = {},
  ) {
    this.initializeModels();
    return HistoricalEvent.findOne({
      where: {
        villageId,
        startYear: startDate.year,
        startMonth: startDate.month ?? null,
        startDay: startDate.day ?? null,
        [Op.and]: where(fn('lower', col('title')), title.toLowerCase()),
      },
      transaction: options.transaction,
    });
  }

  createEvent(values: HistoricalEventValues, options: QueryOptions = {}) {
    this.initializeModels();
    return HistoricalEvent.create(values, options);
  }

  /** Chronological timeline; unknown months/days sort before known ones in the same year. */
  findEventsPage(villageId: string, page: { offset: number; limit: number }) {
    this.initializeModels();
    return HistoricalEvent.findAndCountAll({
      where: { villageId },
      order: [
        ['startYear', 'ASC'],
        ['startMonth', 'ASC NULLS FIRST'],
        ['startDay', 'ASC NULLS FIRST'],
        ['createdAt', 'ASC'],
        ['id', 'ASC'],
      ],
      offset: page.offset,
      limit: page.limit,
    });
  }
}

export const historyRepository = new HistoryRepository();
