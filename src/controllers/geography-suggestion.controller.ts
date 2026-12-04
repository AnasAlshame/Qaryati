import type { Request, Response } from 'express';
import { geographySuggestionService } from '../services/geography-suggestion.service';
import type { SuggestionOptions } from '../services/geography-suggestion.service';
import { sendSuccess } from '../utils/api-response';

export const getGeographySuggestions = async (req: Request, res: Response) => {
  const result = await geographySuggestionService.suggest(
    req.validated.params.villageId!,
    req.validated.query as unknown as SuggestionOptions,
  );

  return sendSuccess(res, result);
};
