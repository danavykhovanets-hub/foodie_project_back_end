import type { Request, Response } from "express";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getTestimonials } from "../../../src/controllers/testimonialsController.ts";
import * as testimonialsService from "../../../src/services/testimonialsService.ts";
import { showRequestInfoLog } from "../../../src/utils/loggers.ts";
import type { Testimonial } from "../../../src/validators/testimonialsValidator.ts";

vi.mock("../../../src/services/testimonialsService.ts", () => ({
  getTestimonials: vi.fn(),
}));

vi.mock("../../../src/utils/loggers.ts", () => ({
  showRequestInfoLog: vi.fn(),
}));

const getTestimonialsMock = vi.mocked(testimonialsService.getTestimonials);

const testimonials: Testimonial[] = [
  {
    id: "647495d0c825f1570b04182d",
    testimonial: "Foodies has transformed my cooking experience!",
    owner: { id: "64c8d958249fae54bae90bb9", name: "John Doe", avatar: null },
  },
];

const req = {} as Request;
const json = vi.fn();
const status = vi.fn(() => ({ json }));
const res = { status, json } as unknown as Response;

describe("Testimonials controller: get testimonials", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("responds 200 with the testimonials and logs it as info", async () => {
    getTestimonialsMock.mockResolvedValue(testimonials);

    await getTestimonials(req, res);

    expect(getTestimonialsMock).toHaveBeenCalled();
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(testimonials);
    expect(showRequestInfoLog).toHaveBeenCalledWith(
      "Testimonials fetched",
      req,
      { count: testimonials.length },
    );
  });

  it("passes database errors on to the error handler", async () => {
    getTestimonialsMock.mockRejectedValue(
      Object.assign(new Error("Failed to retrieve testimonials"), {
        status: 500,
      }),
    );

    await expect(getTestimonials(req, res)).rejects.toMatchObject({
      status: 500,
    });
    expect(json).not.toHaveBeenCalled();
    expect(showRequestInfoLog).not.toHaveBeenCalled();
  });
});
