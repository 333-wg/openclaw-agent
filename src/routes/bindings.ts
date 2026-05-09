import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { IdentityBindingService } from "../domain/identity-binding.js";
import { authorizeInternalRequest } from "./internal-auth.js";

const requestBindingSchema = z.object({
  wecom_userid: z.string().trim().min(1),
  wecom_chatid: z.string().trim().min(1).optional()
});

const confirmBindingSchema = z.object({
  binding_token: z.string().trim().min(1),
  openclaw_user_id: z.string().trim().min(1),
  email: z.string().trim().min(1).optional(),
  phone: z.string().trim().min(1).optional(),
  company: z.string().trim().min(1).optional(),
  plan: z.string().trim().min(1).optional(),
  account_status: z.string().trim().min(1).optional()
});

export function registerBindingRoutes(
  app: FastifyInstance,
  bindingService: IdentityBindingService,
  internalApiToken?: string
) {
  app.post("/api/internal/bindings/request", async (request, reply) => {
    if (!authorizeInternalRequest(request, reply, internalApiToken)) {
      return reply;
    }

    const parsed = requestBindingSchema.safeParse(request.body);

    if (!parsed.success) {
      return reply.status(400).send({ ok: false, error: "invalid_binding_request_payload" });
    }

    const result = await bindingService.createBindingRequest({
      wecomUserId: parsed.data.wecom_userid,
      wecomChatId: parsed.data.wecom_chatid
    });

    return {
      ok: true,
      binding_token: result.token,
      binding_url: result.url
    };
  });

  app.post("/api/internal/bindings/confirm", async (request, reply) => {
    if (!authorizeInternalRequest(request, reply, internalApiToken)) {
      return reply;
    }

    const parsed = confirmBindingSchema.safeParse(request.body);

    if (!parsed.success) {
      return reply.status(400).send({ ok: false, error: "invalid_binding_confirm_payload" });
    }

    const result = await bindingService.confirmBinding({
      token: parsed.data.binding_token,
      openclawUserId: parsed.data.openclaw_user_id,
      profile: {
        ...(parsed.data.email ? { email: parsed.data.email } : {}),
        ...(parsed.data.phone ? { phone: parsed.data.phone } : {}),
        ...(parsed.data.company ? { company: parsed.data.company } : {}),
        ...(parsed.data.plan ? { plan: parsed.data.plan } : {}),
        ...(parsed.data.account_status ? { accountStatus: parsed.data.account_status } : {})
      }
    });

    return {
      ok: true,
      wecom_userid: result.wecomUserId,
      openclaw_user_id: result.openclawUserId
    };
  });
}
