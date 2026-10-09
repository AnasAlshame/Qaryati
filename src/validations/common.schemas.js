const { z } = require('zod');

const emptyRequestSchema = z.object({
  body: z.object({}).passthrough(),
  params: z.object({}),
  query: z.object({}),
});

const idParamSchema = z.object({
  body: z.object({}).passthrough(),
  params: z.object({ id: z.string().uuid() }),
  query: z.object({}).passthrough(),
});

module.exports = { emptyRequestSchema, idParamSchema };

