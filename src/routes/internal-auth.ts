import type { FastifyReply, FastifyRequest } from "fastify";

export function authorizeInternalRequest(
  request: FastifyRequest,
  reply: FastifyReply,
  internalApiToken?: string
) {
  if (!internalApiToken) {
    return true;
  }

  if (request.headers.authorization === `Bearer ${internalApiToken}`) {
    return true;
  }

  reply.status(401).send({
    ok: false,
    error: "unauthorized"
  });
  return false;
}
