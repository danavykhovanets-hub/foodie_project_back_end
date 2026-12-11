import { describe, it, expect, vi } from "vitest";
import { z } from "zod";
import {
  validateBody,
  validateQuery,
  validateParams,
} from "../../../src/middleware/validate.ts";

const makeRes = () => {
  const res: any = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res;
};

const cases = [
  ["body", validateBody],
  ["query", validateQuery],
  ["params", validateParams],
] as const;

describe.each(cases)("%s middleware", (source, middleware) => {
  const schema = z.object({ email: z.email() });

  it("calls next() when data is valid", () => {
    const req: any = { [source]: { email: "a@b.com" } };
    const res = makeRes();
    const next = vi.fn();

    middleware(schema)(req, res, next);

    expect(next).toHaveBeenCalledWith();
    expect(res.status).not.toHaveBeenCalled();
    expect(req[source]).toEqual({ email: "a@b.com" });
  });

  it("returns 400 with field and message when data is invalid", () => {
    const req: any = { [source]: { email: "abc" } };
    const res = makeRes();
    const next = vi.fn();

    middleware(schema)(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      error: "Validation failed",
      details: { email: [expect.any(String)] },
    });
  });

  it("passes unexpected errors to next(error)", () => {
    const boom = new Error("boom");
    const badSchema: any = {
      safeParse: () => {
        throw boom;
      },
    };
    const req: any = { [source]: {} };
    const next = vi.fn();

    middleware(badSchema)(req, makeRes(), next);

    expect(next).toHaveBeenCalledWith(boom);
  });
});
