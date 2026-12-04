
import type { Request, Response } from 'express';
import { getAuthenticatedActor } from '../middleware/require-actor';
import {
  agriculturalProductService,
  type CreateAgriculturalProductInput,
  type UpdateAgriculturalProductInput,
  type ListAgriculturalProductsInput,
} from '../services/agricultural-product.service';
import { sendSuccess } from '../utils/api-response';

export const listAgriculturalProducts = async (
  req: Request,
  res: Response,
) => {
  const result = await agriculturalProductService.list(
    req.validated.params.villageId!,
    req.validated.query as unknown as ListAgriculturalProductsInput,
  );

  return sendSuccess(res, result.agriculturalProducts, {
    pagination: result.pagination,
  });
};

export const getAgriculturalProduct = async (
  req: Request,
  res: Response,
) => {
  const product = await agriculturalProductService.getById(
    req.validated.params.villageId!,
    req.validated.params.productId!,
  );

  return sendSuccess(res, product);
};

export const createAgriculturalProduct = async (
  req: Request,
  res: Response,
) => {
  const product = await agriculturalProductService.create(
    req.validated.params.villageId!,
    req.validated.body as CreateAgriculturalProductInput,
    getAuthenticatedActor(req),
  );

  return sendSuccess(res, product, { statusCode: 201 });
};

export const updateAgriculturalProduct = async (
  req: Request,
  res: Response,
) => {
  const product = await agriculturalProductService.update(
    req.validated.params.villageId!,
    req.validated.params.productId!,
    req.validated.body as UpdateAgriculturalProductInput,
    getAuthenticatedActor(req),
  );

  return sendSuccess(res, product);
};

export const deleteAgriculturalProduct = async (
  req: Request,
  res: Response,
) => {
  await agriculturalProductService.delete(
    req.validated.params.villageId!,
    req.validated.params.productId!,
    getAuthenticatedActor(req),
  );

  return res.status(204).send();
};
