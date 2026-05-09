import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { CaseNotFoundError, type CaseResolver } from "../domain/case-resolution.js";
import { authorizeInternalRequest } from "./internal-auth.js";

const resolveCaseParamsSchema = z.object({
  caseNo: z.string().min(1)
});

const resolveCaseBodySchema = z.object({
  resolution: z.string().trim().min(1),
  operator_userid: z.string().trim().min(1).optional()
});

export function registerCaseRoutes(
  app: FastifyInstance,
  caseResolver: CaseResolver,
  internalApiToken?: string
) {
  app.post("/api/internal/cases/:caseNo/resolve", async (request, reply) => {
    if (!authorizeInternalRequest(request, reply, internalApiToken)) {
      return reply;
    }

    const parsedParams = resolveCaseParamsSchema.safeParse(request.params);
    const parsedBody = resolveCaseBodySchema.safeParse(request.body);

    if (!parsedParams.success || !parsedBody.success) {
      return reply.status(400).send({
        ok: false,
        error: "invalid_case_resolution_payload"
      });
    }

    try {
      const result = await caseResolver.resolveCase({
        caseNo: parsedParams.data.caseNo,
        resolution: parsedBody.data.resolution,
        operatorUserId: parsedBody.data.operator_userid
      });

      return {
        ok: true,
        case_no: result.caseNo,
        message: result.message
      };
    } catch (error) {
      if (error instanceof CaseNotFoundError) {
        return reply.status(404).send({
          ok: false,
          error: "case_not_found"
        });
      }

      throw error;
    }
  });
}
