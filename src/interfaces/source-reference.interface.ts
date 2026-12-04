/**
 * Inline citation for historical and heritage records.
 *
 * Person 3 owns the shared `Source` entity, which is not yet on main. Until it lands,
 * Person 4 records keep citation metadata inline. Migration path: add a join table
 * (e.g. `historical_event_sources`) referencing Person 3's `sources.id` and accept
 * `sourceIds` alongside or instead of this inline array.
 */
export interface SourceReference {
  title: string;
  author?: string;
  publisher?: string;
  year?: number;
  url?: string;
  pages?: string;
  note?: string;
}
