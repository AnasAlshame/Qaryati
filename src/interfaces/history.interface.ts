import type { HISTORICAL_EVENT_CERTAINTY } from '../models/historical-event.model';
import type { SourceReference } from './source-reference.interface';

export type HistoricalEventCertainty = (typeof HISTORICAL_EVENT_CERTAINTY)[number];

export interface PartialDate {
  year: number;
  month?: number;
  day?: number;
}

export interface CreateOverviewInput {
  entryType: 'OVERVIEW';
  villageId: string;
  summary: string;
  /** Revision the client based its edit on; null/omitted only when none exists yet. */
  baseRevision?: number | null;
  sources?: SourceReference[];
}

export interface CreateHistoricalEventInput {
  entryType: 'EVENT';
  villageId: string;
  title: string;
  description?: string | null;
  startDate: PartialDate;
  endDate?: PartialDate | null;
  isApproximate?: boolean;
  certainty?: HistoricalEventCertainty;
  sources?: SourceReference[];
}

export type CreateHistoryEntryInput = CreateOverviewInput | CreateHistoricalEventInput;

export interface GetHistoryInput {
  page: number;
  limit: number;
}
