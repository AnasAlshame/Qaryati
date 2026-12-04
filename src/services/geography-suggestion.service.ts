import { geocoder } from '../external';
import type { Geocoder, GeocodeResult } from '../external';
import { VillageService, villageService } from './village.service';

export interface SuggestionOptions {
  q?: string;
  limit: number;
}

type VillageSummary = Awaited<ReturnType<VillageService['getById']>>;

export class GeographySuggestionService {
  constructor(
    // Reuses the village feature instead of duplicating its queries.
    private readonly villages: Pick<VillageService, 'getById'> = villageService,
    private readonly provider: Geocoder = geocoder,
  ) {}

  async suggest(villageId: string, options: SuggestionOptions) {
    // Throws VILLAGE_NOT_FOUND (404) for an unknown village.
    const village = await this.villages.getById(villageId);
    const query = options.q ?? this.buildQuery(village);

    const suggestions: GeocodeResult[] = await this.provider.geocode({
      query,
      countryCodes: ['ps'],
      language: 'ar',
      limit: options.limit,
    });

    // Nothing is stored here. Provider results can be wrong or empty (free-text
    // place names are ambiguous), so a person verifies a candidate and saves it
    // through PUT /geography/:villageId, which records it as MANUAL.
    return { villageId, query, suggestions };
  }

  private buildQuery(village: VillageSummary): string {
    const name = village.currentNameAr ?? village.currentNameEn ?? '';
    const governorate = village.governorate?.nameAr ?? '';
    return [name, governorate].filter((part) => part.length > 0).join(', ');
  }
}

export const geographySuggestionService = new GeographySuggestionService();
