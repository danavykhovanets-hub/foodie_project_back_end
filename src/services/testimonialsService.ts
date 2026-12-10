import createHttpError from "http-errors";
import prisma from "../../prisma/client.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import type { Testimonial } from "../validators/testimonialsValidator.ts";

const testimonialSelect = {
  id: true,
  testimonial: true,
  owner: { select: { id: true, name: true, avatar: true } },
} satisfies Prisma.TestimonialSelect;

export const getTestimonials = async (): Promise<Testimonial[]> => {
  try {
    return await prisma.testimonial.findMany({
      select: testimonialSelect,
      orderBy: { createdAt: "desc" },
    });
  } catch (error) {
    throw createHttpError(500, "Failed to retrieve testimonials", {
      cause: error,
    });
  }
};
