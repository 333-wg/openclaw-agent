import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { UnhandledIssueProcessor } from "../domain/issue-processor.js";

const unhandledIssueSchema = z.object({
  wecom_userid: z.string().min(1),
  wecom_chatid: z.string().min(1).optional(),
  question: z.string().min(1),
  reason: z.string().optional(),
  context: z.record(z.string(), z.unknown()).optional()
});

export function registerWecomRoutes(app: FastifyInstance, issueProcessor: UnhandledIssueProcessor) {
  app.post("/api/wecom/unhandled-issue", async (request, reply) => {
    const parsed = unhandledIssueSchema.safeParse(request.body);

    if (!parsed.success) {
      return reply.status(400).send({
        ok: false,
        error: "invalid_unhandled_issue_payload"
      });
    }

    const result = await issueProcessor.processUnhandledIssue(parsed.data);

    return {
      ok: true,
      case_no: result.caseNo,
      message: result.message,
      decision: result.decision
    };
  });
}
